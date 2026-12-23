// 第 5 关 · 01：手写一个迷你 CLI（对照 apps/cli/src/bin.ts）
// 运行：node mini-cli.mjs --help
//       node mini-cli.mjs session log "第一条消息"
//       node mini-cli.mjs session read

import { mkdir, appendFile, readFile, stat } from 'node:fs/promises'
import { join, resolve, basename } from 'node:path'
import { homedir } from 'node:os'

// ---- 1. 解析参数：process.argv.slice(2) 丢掉 node 和脚本路径 ----
function parseArgs(argv) {
  const positional = []
  const flags = {}
  for (const arg of argv) {
    if (arg.startsWith('--')) {
      const [key, value] = arg.slice(2).split('=')
      flags[key] = value ?? true
    } else {
      positional.push(arg)
    }
  }
  return { positional, flags }
}

// ---- 2. 数据目录：约定优于配置（Harness 用 $DSH_HOME） ----
const HOME = process.env.MINI_HOME ?? join(homedir(), '.mini-dsh')
const SESSION_FILE = join(HOME, 'session.jsonl')

async function ensureHome() {
  await mkdir(HOME, { recursive: true })   // recursive: 父目录不存在也一起建
}

// ---- 3. 追加写 JSONL：一行一个事件（Harness 的会话日志就是 JSONL） ----
async function logMessage(role, text) {
  await ensureHome()
  const event = { type: `${role}/message`, at: new Date().toISOString(), text }
  await appendFile(SESSION_FILE, JSON.stringify(event) + '\n', 'utf8')
  return event
}

async function readSession() {
  try {
    const raw = await readFile(SESSION_FILE, 'utf8')
    return raw.trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
  } catch (error) {
    if (error.code === 'ENOENT') return []   // 用错误码判断，而不是靠猜错误信息
    throw error
  }
}

// ---- 4. 命令表：一个 Map，把名字映射到处理函数（CLI 的常见骨架） ----
const commands = new Map([
  ['session log', async ([text]) => {
    if (!text) throw new Error('用法: session log "内容"')
    const e = await logMessage('user', text)
    console.log('已写入', SESSION_FILE, e)
  }],
  ['session read', async () => {
    const events = await readSession()
    console.log(`${events.length} 条事件，来自 ${basename(SESSION_FILE)}`)
    for (const e of events) console.log(` ${e.at}  ${e.type}: ${e.text}`)
  }],
  ['info', async () => {
    const exists = await stat(SESSION_FILE).then(s => s.size).catch(() => 0)
    console.log({ home: HOME, cwd: resolve('.'), sessionFile: SESSION_FILE, bytes: exists })
  }],
])

function help() {
  console.log(`mini-dsh —— 一个模仿 dsh 命令行的最小实现

用法:
  node mini-cli.mjs session log "消息"   追加一条会话事件
  node mini-cli.mjs session read         读取会话事件
  node mini-cli.mjs info                 查看运行环境
  node mini-cli.mjs --help               帮助

环境变量:
  MINI_HOME  数据目录，默认 ~/.mini-dsh`)
}

// ---- 5. 入口：解析 → 分发 → 统一错误处理 ----
async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2))
  if (flags.help || positional.length === 0) return help()

  const name = positional.slice(0, 2).join(' ')
  const handler = commands.get(name) ?? commands.get(positional[0])
  if (!handler) {
    console.error(`未知命令: ${positional.join(' ')}`)
    process.exitCode = 1         // 用退出码告诉 shell 失败了
    return help()
  }
  await handler(positional.slice(2))
}

main().catch(error => {
  console.error('启动失败:', error.message)
  process.exitCode = 1
})
