# 我把 Gemini 网页版接到了本地项目，开源了一个叫 GeminiPro 的小工具

我经常在 WSL 里写代码、整理论文。想让 Gemini 帮我看项目时，最麻烦的一步是挑文件、上传，再解释它们分别放在哪个目录里。

所以我基于 CodexPro 做了 GeminiPro。启动本地服务后，可以在 Gemini 网页版里直接 @GeminiPro，让它按需调用 MCP 工具。

我用自己的论文项目试了一次，问它「列出项目顶层的子目录和所有以 fig 开头的 PDF 文件」。它列出了两个子目录和九个顶层 PDF，我和本机逐项对过，文件名都一致。

如果你想试试，可以先拿一个小项目问它：

> @GeminiPro 请只读查看这个项目，找出启动入口和测试命令，列出依据的文件路径，先不要执行命令。

社区版默认只读。需要改文件可以切到编辑模式，完整模式还支持 Bash。首次连接需要在本机确认，授权保存在本地，正常重启不用重新填码。

有两个前提：你的 Gemini 网页端能添加自定义应用，并且你有一个能转发到本机的 HTTPS 地址。README 里写了 Cloudflare Tunnel 的配置方法。当前主要面向 Linux 和 Windows WSL 用户。

请注意，工具返回的内容会发给 Gemini，完整 Bash 拥有本机用户的权限。建议第一次用没有敏感数据的示例项目。

项目地址：https://github.com/zishuQ/GeminiPro

MIT 开源，感谢上游 [CodexPro](https://github.com/rebel0789/codexpro)。欢迎反馈不同环境下的连接情况，贴日志前记得遮住域名、授权码和个人路径。
