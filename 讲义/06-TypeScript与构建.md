# 第 6 节 · TypeScript 与工程化

## 本节目标
- 能看懂 `interface` / 泛型 / 判别联合 / `satisfies` / `as const`
- 知道 Harness 为什么用 TS 而不是 JS：**它的所有架构约束都是类型约束**
- 会跑类型检查、知道构建大致在干什么

对应代码：`代码/stage-6-typescript/tool.ts`

```bash
cd 代码/stage-6-typescript
node tool.ts              # Node 22.18+ 直接运行 .ts（内部做"类型剥离"）
npx tsc --noEmit tool.ts  # 真正的类型检查（需先 npm i -D typescript）
```

---

## 1. 类型系统到底帮你做什么

```ts
function exec(name: string, options?: { timeoutMs?: number }) { … }
exec('bash', { timeoutMs: 1000 })   // ✅
exec(1, 'x')                        // ❌ 编译期就报错，不用等运行
```

在 Harness 这种规模里，类型的价值不是"防手滑"，而是**表达契约**：一个 `ToolDefinition` 类型就规定了"所有工具必须长什么样"。

## 2. 四个必须会的语法

### ① interface：描述对象形状

```ts
export interface ToolContext {
  readonly cwd: string
  signal: AbortSignal        // 必填
  timeoutMs?: number         // ? = 可选
}
```

`readonly` 在 Harness 里用得极多（`readonly name: string`），它表达"这个字段是不可变的"，配合不可变数据流。

### ② 泛型：让类型跟着参数走

```ts
export interface ToolDefinition<Args = unknown, Result = unknown> {
  readonly name: string
  execute(args: Args, ctx: ToolContext): Promise<Result>
}

// 用的时候把 Args/Result 填进去，编译器就知道 execute 的参数和返回值
const bashTool: ToolDefinition<BashArgs, BashResult> = { … }
```

### ③ 判别联合：状态机与事件的标准表示

```ts
type Phase =
  | { kind: 'idle' }
  | { kind: 'running'; turn: number; step: number }
  | { kind: 'failed'; error: string }

function describe(phase: Phase) {
  switch (phase.kind) {
    case 'idle': return '空闲'
    case 'running': return `turn=${phase.turn}`      // 这里有 turn 字段，TS 自动收窄
    case 'failed': return phase.error
  }
}
```

`agent.ts` 顶部的 `type Phase` 就是完全一样的写法（idle / maintenance / running）。**看到 `kind:` 字段就知道这是状态机。**

### ④ `satisfies`：检查类型但不丢字面量

```ts
const defaults = { timeoutMs: 30_000, shell: 'bash' } satisfies Record<string, string | number>
// 既校验了"值都是 string|number"，又保住了 defaults.shell 的类型是 'bash' 而不是 string
```

Harness 里 `… satisfies never` 是"穷尽检查"的惯用法：`switch` 漏了分支就编译失败。

## 3. 模块与类型导入

```ts
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'   // 只导类型，打包时消失
import { defineTool } from '@deepseek-ai/dsh-tools'            // 导值
import type {} from '@deepseek-ai/dsh-session'                 // 只为触发类型声明合并（Harness 常用）
```

第三种写法看着奇怪，作用却关键：**Cordis 的服务是靠"声明合并"扩展 `Context` 类型的**，所以插件里经常写一行空的 `import type {}` 来让 `ctx.tools` 有类型。

## 4. 工程化：一个 TS 项目要跑起来的四件事

| 环节 | 工具 | Harness 里的位置 |
|---|---|---|
| 类型检查 | `tsc --noEmit`（project references） | `tsconfig.base.json` + 每个包的 `tsconfig.json` |
| 构建（转译/打包） | `tsdown`（基于 rolldown） | `tsdown.config.ts`、`packages/tsdown.worker.ts` |
| 开发期直接跑 TS | `tsx` | `"build": "tsx scripts/build.ts …"` |
| 测试 | `vitest`（含 e2e / snapshot / web 多套配置） | `vitest*.config.ts` |

### 严苛程度：Harness 的 `tsconfig.base.json`

```jsonc
{
  "compilerOptions": {
    "target": "es2024",
    "module": "esnext",
    "moduleResolution": "bundler",
    "strict": true,                       // 严格模式
    "noUncheckedIndexedAccess": true,     // arr[0] 的类型是 T | undefined（逼你处理越界）
    "exactOptionalPropertyTypes": true,   // 可选字段不能显式赋 undefined
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true
  }
}
```

**这四条"额外严格"的开关，直接塑造了源码的写法**：
- `noUncheckedIndexedAccess` → 到处是 `?? 0`、`if (!x) return`
- `exactOptionalPropertyTypes` → 大量"字段存在但为 undefined"的判断
- `noUnusedLocals/Parameters` → 不用 `_` 前缀就没法忽略参数（你会看到 `_args`、`_meta`）

## 5. 为什么"构建"这么复杂

因为要同时产出：Node 端可执行（CLI）、浏览器端 bundle（Web UI）、类型声明（给插件作者）、单文件可执行（desktop）。所以根 `package.json` 里有 `build:lib`、`build:web`、`build:desktop`、`build:official` 一堆目标。

**学习阶段先跳过构建**，只需要会 `node xxx.ts` 和 `tsc --noEmit` 就够读源码了。

---

## 对照 Harness 源码：类型即文档

`packages/core/tools/src/schema.ts` 的 `DefineToolOptions`（节选）：

```ts
export interface DefineToolOptions<S extends ParameterSchemaSpec, O extends ValueSchemaSpec> {
  readonly name: string
  readonly description: string          // 直接发给模型看的文本
  readonly parameters: S                // 参数 schema（会被编译成 JSON Schema）
  readonly output: {
    readonly schema: O                 // 输出必须声明
    render(args: InferArgs<S>, value: InferValue<NoInfer<O>>): ContentBlock[]
  }
  readonly timeoutMs?: number
  isConcurrencySafe?(args: InferArgs<S>): boolean   // 能不能并行执行
  execute(args: InferArgs<S>, exec: ToolRunContext): Promise<InferValue<NoInfer<O>>>
  presentCall?(args: InferArgs<S>): ToolCallView | undefined
  presentResult?(args: InferArgs<S>, result: ToolResult): ToolResultView | undefined
}
```

**光读这个接口，你就知道一个工具需要提供什么**：名字、给模型看的描述、参数 schema、输出 schema、执行体，以及可选的并发判定与 UI 呈现。这就是"类型即文档"。

## 练习
1. 给 `tool.ts` 的 `Phase` 加一个 `{ kind: 'waiting'; reason: string }` 分支，先不改 `describe`，看 `tsc --noEmit` 报什么错——体会穷尽检查。
2. 把 `BashResult` 改成带 `truncated?: boolean`，然后用 `exactOptionalPropertyTypes` 的习惯写法处理它。
3. 写一个泛型函数 `first<T>(list: T[]): T | undefined`，体会 `noUncheckedIndexedAccess` 下 `list[0]` 的类型。
4. 打开 `参考源码/deepseek-harness/packages/core/tools/src/contracts.ts`，只读 `ToolDefinition` 接口，写下"一个工具必须实现几个方法"。

## 自检
- [ ] 能说清 `interface` 与泛型各自解决什么问题
- [ ] 看到 `kind:` 就知道这是可穷尽检查的联合类型
- [ ] 知道 `import type` 与普通 import 的差别
- [ ] 能解释 `strict: true` + `noUncheckedIndexedAccess` 对代码风格的影响
