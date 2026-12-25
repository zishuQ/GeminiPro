# 反重力写代码，Gemini Chat 看 diff

反重力（Antigravity）有额度，Gemini Chat 也有额度，我这个号用下来两边是分开算的。平时写代码光顾着用反重力了，Chat 那份闲着也是闲着，不用白不用。

拿 Chat 做 code review，最烦的就是搬代码。只贴个 diff 看不出上下文，再把调用方、测试挨个贴过去，我自己都快看完了。

所以我基于 CodexPro 改了个 MCP 服务，叫 GeminiPro，把网页版 Gemini 接到了本地工作区。现在反重力改完代码，哪怕还没 commit，我也可以直接在 Chat 的任务模式里问它。

> @GeminiPro 看下这次改动，顺着调用链查一下，哪些地方可能受影响？先别改代码，把漏掉的测试列给我。

我最喜欢的是中间不用先 push 一次，两个窗口看的就是同一个工作区。

我还拿论文目录试了一下，让它找 fig 开头的 PDF。根目录 9 份，previews 里另外 2 份，它都找出来了。

Windows、Linux、macOS 都能跑。npm 一条命令装好，接入还需要一个公网 HTTPS 地址，我用的是 Cloudflare Tunnel。默认只读，文件内容会发给 Gemini，接哪些项目自己选。

GitHub 搜 zishuQ/GeminiPro，MIT 开源。

#Antigravity #Gemini #MCP #开源项目 #程序员日常
