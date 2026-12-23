// 第 8 关 · 入口：把 session / model / tools / agent 组装起来
// 运行：
//   node run.mjs "看一下工作目录，然后写一个 hello.txt"
//   node run.mjs --resume <sessionId>     从日志恢复并查看轨迹
// 用真模型：DEEPSEEK_API_KEY=sk-xxx node run.mjs "..." --real

import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { Session } from './session.mjs'
import { createRegistry } from './tools.mjs'
import { createFakeModel, createDeepSeekModel } from './model.mjs'
import { runAgent } from './agent.mjs'

const WORKSPACE = join(import.meta.dirname, 'workspace')
const SESSIONS = join(import.meta.dirname, 'sessions')

const argv = process.argv.slice(2)
const useReal = argv.includes('--real')
const prompt = argv.filter(a => !a.startsWith('--')).join(' ') || '看一下工作目录，然后写一个 hello.txt'

await mkdir(WORKSPACE, { recursive: true })
await mkdir(SESSIONS, { recursive: true })

// ---- 1. 建会话 ----
const session = await new Session(SESSIONS).init()
console.log('会话 ID:', session.id, '\n日志文件:', session.file, '\n')

// ---- 2. 选模型：没有 Key 就自动退回假模型，保证一定能跑 ----
let model
if (useReal) {
  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey) {
    console.error('缺少 DEEPSEEK_API_KEY，无法使用真模型')
    process.exit(1)
  }
  model = createDeepSeekModel({ apiKey })
} else {
  model = createFakeModel()
}
console.log('使用模型:', model.name, '\n')

// ---- 3. 工具注册（root 限定工作目录，防止误伤） ----
const tools = createRegistry({ root: WORKSPACE })
console.log('可用工具:', tools.list(), '\n')

// ---- 4. 跑循环 ----
const controller = new AbortController()
process.on('SIGINT', () => controller.abort())

const answer = await runAgent({
  session, model, tools, userText: prompt, signal: controller.signal,
})

console.log('=== 最终答复 ===')
console.log(answer)
console.log('\n=== 轨迹 ===')
console.log(session.transcript())
console.log('\n=== 从日志重建的 messages（模型真正看到的） ===')
console.log(JSON.stringify(session.deriveMessages(), null, 2))
