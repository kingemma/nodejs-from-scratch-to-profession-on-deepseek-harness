// 第 8 关 · 工具：schema 描述 + execute 实现
// 对应 Harness 的 defineTool / ctx.tools.register / ToolDefinition

import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { dirname, resolve, sep } from 'node:path'

const execFileAsync = promisify(execFile)

export function createRegistry({ root, allowShell = true }) {
  const tools = new Map()

  /** 安全边界：所有路径必须落在工作目录内（Harness 的 sandbox 也是这样做的简化版） */
  function safePath(p) {
    const abs = resolve(root, p)
    if (abs !== root && !abs.startsWith(root + sep)) throw new Error(`路径越界: ${p}`)
    return abs
  }

  function register(tool) {
    tools.set(tool.name, tool)
  }

  register({
    name: 'read_file',
    description: '读取文本文件内容',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string', description: '相对工作目录的路径' } },
      required: ['path'],
    },
    async execute({ path }) {
      return { content: await readFile(safePath(path), 'utf8') }
    },
  })

  register({
    name: 'write_file',
    description: '写入文本文件（覆盖）',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string' }, content: { type: 'string' } },
      required: ['path', 'content'],
    },
    async execute({ path, content }) {
      const abs = safePath(path)
      await mkdir(dirname(abs), { recursive: true })
      await writeFile(abs, content, 'utf8')
      return { ok: true, path, bytes: Buffer.byteLength(content) }
    },
  })

  register({
    name: 'list_dir',
    description: '列出目录内容',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string', default: '.' } },
    },
    async execute({ path = '.' }) {
      const entries = await readdir(safePath(path), { withFileTypes: true })
      return { entries: entries.map(e => (e.isDirectory() ? e.name + '/' : e.name)) }
    },
  })

  if (allowShell) {
    register({
      name: 'bash',
      description: '在工作目录执行 shell 命令',
      parameters: {
        type: 'object',
        properties: { command: { type: 'string' } },
        required: ['command'],
      },
      async execute({ command }) {
        try {
          const { stdout, stderr } = await execFileAsync('bash', ['-lc', command], { cwd: root, timeout: 10_000 })
          return { stdout, stderr, exitCode: 0 }
        } catch (error) {
          return { stdout: error.stdout ?? '', stderr: error.stderr ?? String(error), exitCode: error.code ?? 1 }
        }
      },
    })
  }

  return {
    /** 传给模型的 tools 数组（OpenAI 兼容格式） */
    schemas() {
      return [...tools.values()].map(t => ({
        type: 'function',
        function: { name: t.name, description: t.description, parameters: t.parameters },
      }))
    },
    list() { return [...tools.keys()] },
    /** 执行：参数校验 → 执行 → 错误归一化（工具失败不应让整个 loop 崩掉） */
    async execute(name, args) {
      const tool = tools.get(name)
      if (!tool) return { error: `未知工具 ${name}` }
      const missing = (tool.parameters.required ?? []).filter(k => !(k in args))
      if (missing.length) return { error: `缺少参数: ${missing.join(', ')}` }
      try {
        return await tool.execute(args)
      } catch (error) {
        return { error: error.message }
      }
    },
  }
}
