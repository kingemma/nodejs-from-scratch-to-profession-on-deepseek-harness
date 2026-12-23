// 第 6 关 · TypeScript：把"约定"变成"编译器检查"
// 运行：node tool.ts             （Node 22.18+ 内置类型剥离，可直接跑！）
// 或者：npx tsc --noEmit tool.ts （真正的类型检查，需要 npm i -D typescript）

// ---- 1. 接口（interface）：描述对象形状 ----
export interface ToolContext {
  readonly cwd: string
  signal: AbortSignal
}

export interface ToolDefinition<Args = unknown, Result = unknown> {
  readonly name: string
  readonly description: string
  execute(args: Args, ctx: ToolContext): Promise<Result>
}

export interface BashArgs {
  command: string
  timeoutMs?: number      // ? 表示可选
}

export interface BashResult {
  stdout: string
  exitCode: number
}

// ---- 2. 泛型 + 字面量类型：让 name 只能是某几个字符串之一 ----
export type ToolName = 'bash' | 'read_file' | 'write_file'

// ---- 3. 用 satisfies 保住字面量推断（Harness 源码里非常常见） ----
const defaults = { timeoutMs: 30_000, shell: 'bash' } satisfies Record<string, string | number>

// ---- 4. 实现一个工具，编译器会检查你有没有漏字段、类型对不对 ----
export const bashTool: ToolDefinition<BashArgs, BashResult> = {
  name: 'bash',
  description: '执行命令',
  async execute(args, ctx) {
    const timeout = args.timeoutMs ?? Number(defaults.timeoutMs)
    if (ctx.signal.aborted) throw new Error('已取消')
    return { stdout: `会在 ${ctx.cwd} 执行: ${args.command} (${timeout}ms)`, exitCode: 0 }
  },
}

// ---- 5. 判别联合（discriminated union）：Harness 的事件/状态机全靠它 ----
type Phase =
  | { kind: 'idle' }
  | { kind: 'running'; turn: number; step: number }
  | { kind: 'failed'; error: string }

function describe(phase: Phase): string {
  switch (phase.kind) {
    case 'idle': return '空闲'
    case 'running': return `运行中 turn=${phase.turn} step=${phase.step}`
    case 'failed': return `失败: ${phase.error}`
    default: {
      const never: never = phase   // 穷尽检查：新增分支没处理，这里会编译报错
      return never
    }
  }
}

// ---- 6. 运行 ----
console.log(await bashTool.execute({ command: 'ls' }, { cwd: process.cwd(), signal: new AbortController().signal }))
console.log(describe({ kind: 'running', turn: 1, step: 2 }))

// 试着把下面这行的注释去掉，看类型检查器会怎么报错：
// console.log(describe({ kind: 'running', turn: '1', step: 2 }))
