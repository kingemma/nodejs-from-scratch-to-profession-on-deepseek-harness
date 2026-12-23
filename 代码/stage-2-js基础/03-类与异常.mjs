// 第 2 关 · 03：类、异常与类型思维
// 运行：node 03-类与异常.js

// ---- 1. class：Harness 里到处都是 Service / Error 子类 ----
class HarnessError extends Error {
  constructor(message, code) {
    super(message)          // 必须先调 super
    this.name = 'HarnessError'
    this.code = code
  }
}

class ToolError extends HarnessError {
  constructor(name, reason) {
    super(`工具 ${name} 执行失败：${reason}`, 'TOOL_FAILED')
    this.toolName = name
  }
}

// ---- 2. try / catch / finally：错误要能分类处理 ----
function runTool(name, shouldFail) {
  if (shouldFail) throw new ToolError(name, '权限不足')
  return `${name} ok`
}

try {
  console.log(runTool('bash', false))
  runTool('bash', true)
} catch (error) {
  if (error instanceof ToolError) {
    console.log('捕获到工具错误:', error.code, error.message)
  } else {
    throw error             // 不认识的错误别吞掉，继续往上抛
  }
} finally {
  console.log('finally 一定会执行（用于清理资源）')
}

// ---- 3. async 函数里的错误：throw 会变成 rejected Promise ----
async function loadConfig() {
  throw new HarnessError('配置文件缺失', 'CONFIG_MISSING')
}
await loadConfig().catch(e => console.log('catch 到异步错误:', e.code))

// ---- 4. 用 JSDoc 给 JS 加"类型"（不装 TypeScript 也能获得编辑器提示） ----
/**
 * @param {string} name
 * @param {{ timeoutMs?: number }} [options]
 * @returns {Promise<{ ok: boolean, output: string }>}
 */
async function exec(name, options = {}) {
  const timeoutMs = options.timeoutMs ?? 30000
  return { ok: true, output: `${name} 在 ${timeoutMs}ms 内完成` }
}
console.log(await exec('bash', { timeoutMs: 1000 }))

// ---- 5. 为什么要 TS：把上面这些 { ok, output } 从"注释约定"变成"编译器检查" ----
// 第 6 关会用真正的 .ts 文件重写这段代码。
