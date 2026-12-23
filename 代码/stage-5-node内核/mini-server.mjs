// 第 5 关 · 02：迷你 HTTP 服务 + SSE 流式接口（对照 dsh web 的 127.0.0.1:3080）
// 运行：node mini-server.mjs
// 然后另开一个终端：curl http://127.0.0.1:3080/api/info
//                   curl -N http://127.0.0.1:3080/api/stream

import { createServer } from 'node:http'

// ---- 1. 用原生 http 模块：请求进来 = (req, res) 回调 ----
const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`)
  console.log(`${req.method} ${url.pathname}`)

  // 路由：if/switch 就能表达（框架只是把这件事包装得更好看）
  if (url.pathname === '/api/info') {
    const body = JSON.stringify({ ok: true, node: process.version, pid: process.pid })
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
    res.end(body)
    return
  }

  if (url.pathname === '/api/echo' && req.method === 'POST') {
    let raw = ''
    for await (const chunk of req) raw += chunk        // 请求体是流，要自己拼
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ received: raw, parsed: safeJson(raw) }))
    return
  }

  // ---- 2. SSE：服务端持续推送（模型流式输出的标准做法） ----
  if (url.pathname === '/api/stream') {
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    })
    const chunks = ['你', '好', '，', '世界']
    for (const text of chunks) {
      await sleep(200)
      res.write(`data: ${JSON.stringify({ type: 'delta', text })}\n\n`)
    }
    res.write(`data: ${JSON.stringify({ type: 'end' })}\n\n`)
    res.end()
    return
  }

  res.writeHead(404, { 'content-type': 'text/plain' })
  res.end('404')
})

function safeJson(text) {
  try { return JSON.parse(text) } catch { return null }
}
const sleep = ms => new Promise(r => setTimeout(r, ms))

// ---- 3. 只监听本机回环地址，安全默认值（Harness 同理） ----
const HOST = '127.0.0.1'
const PORT = Number(process.env.PORT ?? 3080)

server.listen(PORT, HOST, () => {
  console.log(`▶ http://${HOST}:${PORT}  (Ctrl+C 退出)`)
})

// ---- 4. 优雅退出：收到信号先关服务器，再退出 ----
process.on('SIGINT', () => {
  console.log('\n正在关闭...')
  server.close(() => process.exit(0))
})
