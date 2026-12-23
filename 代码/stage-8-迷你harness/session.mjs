// 第 8 关 · 会话日志：Harness 里"唯一真相"的那个东西
// 核心思想：不存 messages 数组，只存事件流；messages 每次从事件流推导出来。
// 好处：可回放、可恢复、可 fork、可审计。

import { appendFile, mkdir, readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'

export class Session {
  #file
  #events = []

  constructor(dir, id = randomUUID().slice(0, 8)) {
    this.id = id
    this.#file = join(dir, `${id}.jsonl`)
  }

  get file() { return this.#file }

  async init() {
    await mkdir(join(this.#file, '..'), { recursive: true })
    await appendFile(this.#file, '', 'utf8')
    return this
  }

  /** 追加一个事件：先落盘，再进内存（顺序很重要，崩溃时磁盘是准的） */
  async append(event) {
    const record = { seq: this.#events.length, at: new Date().toISOString(), ...event }
    await appendFile(this.#file, JSON.stringify(record) + '\n', 'utf8')
    this.#events.push(record)
    return record
  }

  get events() { return [...this.#events] }

  static async load(file) {
    const raw = await readFile(file, 'utf8')
    const session = new Session(join(file, '..'), file.split('/').pop().replace('.jsonl', ''))
    session.#events = raw.trim().split('\n').filter(Boolean).map(l => JSON.parse(l))
    return session
  }

  /** 关键函数：把事件流投影成模型能看的 messages */
  deriveMessages() {
    const messages = []
    for (const e of this.#events) {
      switch (e.type) {
        case 'user/message':
          messages.push({ role: 'user', content: e.text })
          break
        case 'assistant/message':
          if (e.toolCalls?.length) {
            messages.push({ role: 'assistant', content: e.text ?? '', tool_calls: e.toolCalls })
          } else {
            messages.push({ role: 'assistant', content: e.text })
          }
          break
        case 'tool/result':
          messages.push({ role: 'tool', tool_call_id: e.toolCallId, content: JSON.stringify(e.output) })
          break
        default:
          break   // turn/start、step/start 等只用于 UI 和统计，不进入模型上下文
      }
    }
    return messages
  }

  /** 打印成人类可读的轨迹（相当于 harness 的 transcript） */
  transcript() {
    return this.#events.map(e => {
      const head = `#${e.seq} ${e.type}`
      if (e.type === 'tool/call') return `${head} → ${e.name}(${JSON.stringify(e.args)})`
      if (e.type === 'tool/result') return `${head} ← ${JSON.stringify(e.output).slice(0, 120)}`
      if (e.text) return `${head}: ${e.text}`
      return head
    }).join('\n')
  }
}
