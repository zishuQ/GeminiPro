import { codeCommand } from './config-file.mjs'
import { origin, warning } from './settings.mjs'
import { randomBytes } from 'node:crypto'
const escape = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export function render(res, { port, nonce, callback, error }) {
  const n = randomBytes(18).toString('base64')
  // Keep the POST Origin intact without sending OAuth query parameters as Referer.
  res.set('Referrer-Policy', 'strict-origin')
  res.set(
    'Content-Security-Policy',
    `default-src 'none'; style-src 'nonce-${n}'; script-src 'nonce-${n}'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`
  )
  res.send(`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>连接授权 · GeminiPro</title>
<style nonce="${n}">
*{box-sizing:border-box}body{margin:0;background:#f1f4f3;background-image:radial-gradient(#243a3812 .85px,transparent 1px);background-size:18px 18px;min-height:100svh;display:grid;place-items:center;padding:32px 16px;color:#152e30;font:15px/1.65 "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif}
main{width:min(100%,510px);min-width:0;border-radius:24px;background:white;box-shadow:0 16px 50px #173a3510,0 2px 5px #173a3509;border:1px solid #d7e2de;padding:34px 38px 26px}
header,.row,.cmd,button{display:flex;align-items:center}header{gap:13px;font:bold 20px/1.3 "Trebuchet MS",sans-serif;letter-spacing:-.5px}
.logo{width:46px;height:46px;border-radius:14px;background:#103d3c;display:grid;place-items:center}
header small{font:12px monospace;color:#54726e;display:block;letter-spacing:0;margin-top:3px}
h1{font-size:25px;line-height:1.4;margin:27px 0 12px;letter-spacing:-.6px}
p{margin:0;color:#516460}strong{color:#263e3b}
.row{margin:23px 0 8px;justify-content:space-between;font-size:14px;font-weight:600}
.cmd{background:#eff5f3;border-radius:10px;padding:10px 12px;gap:6px;justify-content:space-between}
code{font:13px/1.6 "Cascadia Code",Consolas,monospace;overflow-wrap:anywhere}
button,input{font:inherit;border:0;border-radius:10px}
button{cursor:pointer;background:none;justify-content:center;gap:5px;color:#006a60}
button:hover{filter:brightness(.84)}#copy{flex-shrink:0;font-size:13px;padding:4px}
input{width:100%;border:1px solid #c3d1ce;padding:11px 13px;color:#143934}
:focus-visible{outline:3px solid #4cbebd77;outline-offset:2px}
#submit{width:100%;background:#08665d;color:white;font-weight:bold;margin-top:18px;height:48px;gap:10px}
.note{font-size:13px;text-align:center;margin-top:12px}
details{margin-top:20px;border-top:1px solid #e3eae8;padding-top:15px;color:#59716c;font-size:13px;overflow-wrap:anywhere}
summary{cursor:pointer}details code{display:block;margin-top:10px}
.alert{color:#983b26;background:#fff2e9;padding:10px 13px;border-radius:10px;margin:12px 0;font-size:14px}
@media(max-width:500px){main{padding:24px 19px}h1{font-size:22px}body{padding:14px 10px}code{font-size:12px}}
</style>
<main>
<header><span class=logo><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><path d="M6 9l7 7-7 7M16 23h9" stroke="#ccffeb" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M23 3q0 7 7 7-7 0-7 7 0-7-7-7 7 0 7-7" fill="#99edb9"/></svg></span><div>GeminiPro<small>${escape(new URL(origin).host)}</small></div></header>
${
  nonce
    ? `<h1>允许 Gemini 访问这台电脑？</h1>
<p>${escape(warning)}仅批准你刚刚发起的连接。</p>
<form action="/approve" method="post">
<input type=hidden name=nonce value="${escape(nonce)}">
<div class=row>在本机终端运行以下命令</div>
<div class=cmd><code id=cmd>${codeCommand}</code><button type=button id=copy>复制命令</button></div>
<label for=pin class=row>本机一次性授权码</label>
<input id=pin name=pin type=password autocomplete=off required maxlength=18 placeholder="粘贴终端输出的 18 位授权码">
${error ? '<p class=alert role=alert>' + escape(error) + '</p>' : ''}
<button id=submit>确认授权并返回 Gemini <span aria-hidden=true>→</span></button>
<p class=note>重启后保持连接 · 连续 90 天未续期需重新授权</p>
</form>
<details><summary>查看 Google 回调地址</summary><code>${escape(callback)}</code></details>
<script nonce="${n}">
const copy=document.getElementById('copy')
copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(document.getElementById('cmd').textContent);copy.textContent='已复制'}
  catch{copy.textContent='请手动复制'}
  setTimeout(()=>copy.textContent='复制命令',2000)
}
</script>`
    : `<h1>请重新连接</h1><p role=alert>${escape(error)}</p>`
}
</main></html>`)
}

// Complete the local form submission before navigating to Google's redirect chain.
export function returnToGoogle(res, url) {
  const n = randomBytes(18).toString('base64')
  res.set(
    'Content-Security-Policy',
    `default-src 'none'; script-src 'nonce-${n}'; style-src 'nonce-${n}'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`
  )
  res.set('Referrer-Policy', 'no-referrer')
  res.send(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>返回 Gemini · GeminiPro</title>
  <style nonce="${n}">body{display:grid;place-content:center;min-height:90vh;background:#f1f4f3;color:#152e30;font:16px/1.7 sans-serif}main{background:white;padding:32px;border-radius:22px}a{color:#08665d}</style>
  <main><strong>本机已确认，正在返回 Gemini…</strong><p>请在 Gemini 查看最终关联结果。</p>
  <a id="callback" href="${escape(url.href)}">继续前往 Google →</a></main>
  <script nonce="${n}">location.replace(document.getElementById('callback').href)</script></html>`)
}
