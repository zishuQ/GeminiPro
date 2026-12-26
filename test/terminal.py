"""Exercise the first-run readline to raw-key transition on a real Unix PTY."""
import fcntl
import os
from pathlib import Path
import pty
import select
import shutil
import socket
import struct
import subprocess
import tempfile
import termios
import time


def terminal():
    master, slave = pty.openpty()
    fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", 32, 110, 0, 0))
    return master, slave


def expect(fd, buffer, prompt):
    # Do not print terminal output on failure. It includes the owner PIN.
    marker = prompt.encode()
    deadline = time.monotonic() + 20
    while marker not in buffer:
        if time.monotonic() >= deadline:
            raise TimeoutError(prompt)
        if select.select([fd], [], [], 1)[0]:
            chunk = os.read(fd, 4096)
            if not chunk:
                raise EOFError(prompt)
            buffer += chunk
    return buffer.split(marker, 1)[1]


def exercise(home):
    node = shutil.which("node")
    cli = Path(__file__).resolve().parents[1] / "src/cli.mjs"
    env = {k: v for k, v in os.environ.items() if not k.startswith("GEMINIPRO_")}
    env.update(HOME=str(home), GEMINIPRO_CONFIG_FILE=str(home / "settings.env"), NO_COLOR="1")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = str(sock.getsockname()[1])
    # A bare invocation with no profile must ask before saving or launching.
    master, slave = terminal()
    first = subprocess.Popen([node, cli], cwd=home, env=env, stdin=slave, stdout=slave, stderr=slave)
    os.close(slave)
    try:
        buffer = b""
        for hint, value in [("连接方式", "1"), ("主工作目录", ""), ("本地端口", port),
                            ("权限 read", "read"), ("保存配置并启动", "n")]:
            buffer = expect(master, buffer, hint)
            buffer = expect(master, buffer, " > ")
            os.write(master, (value + "\r").encode())
        expect(master, buffer, "已取消，未保存配置或启动服务。")
        assert first.wait(timeout=10) == 0
        assert not (home / "settings.env").exists()
    finally:
        if first.poll() is None:
            first.kill()
            first.wait()
        os.close(master)
    url = "https://temporary-local-test.trycloudflare.com"
    (home / "tunnel").write_text(
        "const fs = require('node:fs')\n"
        "process.on('SIGTERM', () => {fs.writeFileSync('stopped','ok'); process.exit()})\n"
        f"console.log('{url} |')\n"
        "setTimeout(() => process.exit(1), 45000)\n"
    )
    master, slave = terminal()
    app = subprocess.Popen(
        [node, cli, "setup", "--cloudflared", node, "--no-public-check"],
        env=env, cwd=home, stdin=slave, stdout=slave, stderr=slave,
    )
    os.close(slave)
    try:
        buffer = b""
        for hint, value in [
            ("连接方式", "1"),
            ("主工作目录", ""),
            ("本地端口", port),
            ("权限 read", "read"),
            ("保存配置并启动", "y"),
        ]:
            buffer = expect(master, buffer, hint)
            buffer = expect(master, buffer, " > ")
            os.write(master, (value + "\r").encode())
        for hint in ["下次启动", " doctor", "OK cloudflared", "GeminiPro ready", "Owner PIN", "q quit"]:
            buffer = expect(master, buffer, hint)
        os.write(master, b"u")
        expect(master, buffer, url + "/mcp")
        os.write(master, b"q")
        assert app.wait(timeout=10) == 0
        assert (home / "stopped").read_text() == "ok"
        print("PASS interactive setup, PIN, URL shortcut, quit and child cleanup")
    finally:
        if app.poll() is None:
            app.terminate()
            app.wait(timeout=10)
        os.close(master)


with tempfile.TemporaryDirectory() as temp:
    exercise(Path(temp).resolve())
