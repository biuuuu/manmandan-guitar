#!/bin/zsh
# 限定在本机回环地址，只提供当前目录的成品，不开放源码或本机文件列表。
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  echo '未找到 Node.js。可以直接用 Chrome 打开「慢慢弹.html」。'
  exit 1
fi
exec node --input-type=module - "$@" <<'JS'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {execFile} from 'node:child_process'
const html=readFileSync('慢慢弹.html')
const site='http://127.0.0.1:41753/'
const server=createServer((req,res)=>{
  if(req.url!=='/'||req.method!=='GET'||req.headers.host!=='127.0.0.1:41753'){
    res.writeHead(404).end()
    return
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
  res.end(html)
})
server.on('error',e=>{
  console.error(e.code==='EADDRINUSE'?'本机端口 41753 正在使用，请检查是否已经打开麦克风版。':e.message)
  process.exitCode=1
})
server.listen(41753,'127.0.0.1',()=>{
  console.log('慢慢弹已在本机打开 '+site+'\n练习期间保留这个窗口，结束后按 Control + C 退出。')
  // 这个地址与双击 HTML 属于不同来源，练习进度会分开保存。
  if(!process.argv.includes('--no-open'))execFile('/usr/bin/open',['-a','Google Chrome',site],err=>{
    if(err)execFile('/usr/bin/open',[site])
  })
})
JS
