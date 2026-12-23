# 第 10 节 · 源码拆解③：Agent 循环与会话日志

## 本节目标
- 读懂 `agent.ts` 的 turn / step 双层循环（727 行，核心不超过 150 行）
- 理解"会话日志是唯一真相，messages 每次推导"这条铁律
- 知道 inbox（轮次中途插话）、取消、重试分别在哪一层实现

## 阅读路径

```
packages/core/agent-loop/src/
├── index.ts        623 行  ← 插件本体：createAgent/resume/fork、生命周期
├── agent.ts        727 行  ← ReactLoopAgent：循环主体 ★重点
├── inbox.ts        318 行  ← 队列输入（用户中途插话）
├── assistant-stream.ts 141 行 ← 模型流式输出的组装
└── runtime-context.ts  93 行  ← 每步刷新的运行时事实

packages/session/            ← 会话日志与持久化（format / persistence / projection / migration）
docs/architecture.zh.md      ← 「轮次流程」一节，务必先读
```

---

## 1. 两个循环：turn 与 step

```
turn（轮次）= 用户在界面上看到的一次"提问 → 回答"
  └── step（步骤）= 一次模型请求 + 它要求的工具调用
        └── 模型说"我要调用 bash" → 执行 → 结果进上下文 → 再问一次模型（这是下一步）
```

源码里就是两层 `while`：

```ts
// agent.ts —— 外层
private async kick(): Promise<void> {
  try {
    while (await this.turn()) {}      // ← 只要还有待处理的输入，就继续开新轮次
  } catch (_error) { … }
}

// agent.ts —— 内层
private async turn(): Promise<boolean> {
  this.session.append('turn/start', { turn })       // ① 开轮次
  while (true) {
    signal.throwIfAborted()                          // ② 每步先检查取消
    const step = phase.step + 1
    const decision = await this.preStep(target, { turn, step })   // ③ 领取输入 + 组装 prompt
    if (decision.kind === 'reject') { turnEnds = { kind: 'blocked' }; return false }
    …
    // ④ 请求模型（流式）→ ⑤ 执行工具批次 → ⑥ 记 step/end
    // ⑦ 如果工具"还欠一次请求"，继续循环；否则跳出
  }
  this.session.append('turn/end', { turn, reason: turnEnds })
}
```

## 2. 一个步骤的完整时序（官方文档版）

```
agent/pre-step            ← waterfall：可以接纳/改写/拒绝这一步的输入
  ↓
agent/request             ← 旧钩子：改控制参数（不改模型/provider）
  ↓ prepareCall() 绑定适配器、冻结请求
system/message 写入        ← 系统提示变更
user/message 写入          ← 本条用户消息
request/header + request/context 记录
  ↓
llm/stream                ← waterfall：包住整个流式请求
  └── assistant/attempt 的 start / chunk* / end（进程内事件）
  ↓
assistant/message 提交     ← 把完整流落成一条持久消息
  ↓
tool/call* → tools/pre-execute → tools/execute → tools/post-execute → tool/result*
  ↓
step/end
```

最终 `agent/turn-stopping`（serial 事件）→ `turn/end`。

## 3. 铁律：会话日志是唯一真相

```ts
// 每一步都重新从日志推导，而不是维护一个可变的 messages 数组
const messages = session.deriveMessages()
```

（真实源码里对应 `session.deriveMessages()`，在 `packages/core/agent-loop/src/agent.ts:710` 附近被调用。）

为什么这么设计（`docs/architecture.zh.md` 原话精神）：

| 好处 | 说明 |
|---|---|
| **模型可见即已记录** | 任何模型看到的内容都必须能从日志重建；否则恢复/fork 后行为会漂移 |
| **可 fork** | 复制日志前缀 = 得到一条独立分支 |
| **可恢复** | 进程崩溃后从最后一条 `turn/start` 之前的完整状态继续 |
| **可审计** | 每个 `assistant/message` 都内嵌产生它的流式 attempt |

日志格式（`packages/session/`）：

- 只追加的 **JSONL**，一行一个事件；可选 zstd 压缩
- 版本化：`v0 → v1 → v2 → v3 → v4`，每个相邻迁移是**单独一个包**（`session-format-v0-to-v1` …），一次只负责一步升级
- 已提交的 generation 文件**永不重命名/替换/删除**（写新版本时以新文件名排他发布）

## 4. 三个容易忽略但很重要的机制

### ① inbox：用户可以在轮次中途插话

```ts
// inbox.ts —— 队列 + 领取（claim）
private inbox: ReactLoopInbox
```

模型跑到第 3 步时用户又发了一条消息，这条消息不会丢失，也不会打乱当前步骤，而是进入 inbox，在下一个步骤边界被领取（`claim`）。这就是"边跑边补充要求"的实现。

### ② 取消贯穿全流程

```ts
const { signal } = phase.abort
signal.throwIfAborted()
```

`AbortController` 从 `turn` 传到 `step`，再传到每个工具的 `exec.signal`。**取消在任何一个阶段发生，都不提交系统/用户消息候选**（文档明确写了这一点）。

### ③ 失败不丢上下文

失败的 attempt 会以 `assistant/attempt` 事件保留在日志里（不进模型历史）；工具失败也一定写一条 `tool/result`（内容是错误），否则下一步模型会看到"缺一条工具结果"而报错。

---

## 5. 你的迷你版 ↔ 真实版，逐行对照

| 你的 `stage-8/agent.mjs` | 真实 `agent.ts` | 差在哪 |
|---|---|---|
| `session.append({type:'turn/start'})` | `this.session.append('turn/start', { turn })` | 几乎一样 |
| `for (let step = 0; step < maxSteps; step++)` | `while (true) { … }` + 步数上限在别处 | 真实版由"是否还欠请求"决定，不是固定 for |
| `model.generate({messages, tools, signal})` | `prepareCall()` + `llm/stream` 事件 | 真实版可被插件拦截/替换 |
| `for (const call of toolCalls) await tools.execute(…)` | `executeToolBatch()`（最多 10 并发） | 真实版并行执行 + 三段钩子 |
| `deriveMessages()` | `deriveMessages()` + projection / 压缩 / 重试 | 同一思想，真实版支持压缩（compaction） |
| `throw new Error('超过最大步数')` | `turn/end reason: max-steps` 等**结构化原因** | 真实版用状态机表达结束原因 |

**结论**：你已经掌握了它的骨架；剩下的 700 行是"异常、取消、并发、压缩、投影、恢复"这些工程细节。

## 练习
1. 读 `agent.ts` 的 `preStep()`，回答：`PreparedStep` 的三种 `kind` 分别是什么？
2. 在 `stage-8/agent.mjs` 里加"最多 10 个工具调用并发"（`Promise.all` + 分批）。
3. 给 `stage-8/session.mjs` 加一个 `fork(n)`：复制前 n 条事件到新会话文件，验证 `deriveMessages()` 结果一致。
4. 读 `packages/session/session-format/README.zh.md`，说出 v3→v4 迁移做了什么。

## 自检
- [ ] 能画出一个 step 里的事件顺序（pre-step → request → stream → tool → step/end）
- [ ] 能解释"为什么每步都从日志重推 messages"
- [ ] 知道 inbox 解决什么问题
- [ ] 知道工具失败为什么也必须写 `tool/result`
