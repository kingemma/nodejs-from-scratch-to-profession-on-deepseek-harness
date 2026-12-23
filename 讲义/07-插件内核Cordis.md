# 第 7 节 · 插件内核 Cordis：Harness 的心脏

> 如果这一节你真的懂了，第 8–10 节的源码阅读会突然变简单：
> **Harness 的每一个能力（模型、工具、会话、沙箱、UI）都只是一个插件。**

## 本节目标
- 说清 Cordis 的五个核心概念：Service / Context / inject / 事件 / 可逆副作用
- 区分五种事件分发模式（emit / waterfall / parallel / serial / bail）
- 手写一个 40 行的插件容器，并看清它和真 Cordis 的差距在哪

对应代码：`代码/stage-7-迷你插件框架/`

```bash
cd 代码/stage-7-迷你插件框架
node main.mjs
```

输出（实跑）：

```
① 先挂 bash 工具（它 inject 了 tools，此时 tools 还不存在）
   bash 插件是否已启动？ false （false：在等 tools）
② 挂载 tools 服务
   现在 bash 插件已启动，工具表: [ 'bash' ]
③ 挂载 audit 插件
④ 执行 ls
  [audit] 执行完成 bash
⑤ 执行危险命令
   拦截结果: 被策略拒绝: 危险命令
⑥ 卸载全部插件
   卸载后工具表: (服务也一起撤销了)
```

---

## 1. 为什么需要插件框架

一个 agent 产品要做的事太多：模型适配、工具、沙箱、会话存储、UI、调度、权限… 如果用 `import` 硬连，会得到一坨无法替换、无法测试、无法按需加载的巨石。

Cordis 的答案：**所有能力都注册到同一个容器里，靠"名字"找到对方，而不是靠 `import` 找到实现。**

```
          ┌───────────── Context（容器） ─────────────┐
          │  ctx.llm     = 模型服务                    │
          │  ctx.tools   = 工具注册表                  │
          │  ctx.agents  = agent 注册表                │
          │  ctx.sessions= 会话存储                    │
          └───────────────────────────────────────────┘
              ▲ 注册                │ 使用（按 key 取）
   [插件: llm-deepseek]      [插件: tool-bash]
```

## 2. 五个核心概念（官方 `docs/cordis-primer.zh.md` 的表述）

| 概念 | 含义 | 我们的 mini 版 |
|---|---|---|
| **插件** | 实现 Service 的对象；可以是带 `apply(ctx)` 的函数，也可以是 `Service` 子类 | `{ name, inject, apply }` |
| **上下文** | 服务的容器；一个服务占一个稳定 key（`ctx.tools`） | `Context` 类 + `provide/get` |
| **inject** | 声明依赖，等依赖就绪才启动；**加载顺序由依赖表达，不靠手动编排** | `await Promise.all(inject.map(require))` |
| **类型化事件** | `emit`/`waterfall`/`parallel`/`serial`/`bail` 五种分发 | 实现了 `emit` + `waterfall` |
| **可逆副作用** | 注册（工具、提示词、监听器）都能被撤销，reload/teardown 时自动回滚 | `effect(fn)` + 逆序 `dispose()` |

## 3. 五种事件分发模式

| 模式 | await？ | 顺序 | 有返回值？ | 典型用途 |
|---|---|---|---|---|
| `emit` | 否 | 按注册顺序 | 否 | 广播通知（`tools/registered`） |
| `waterfall` | 否 | 按注册顺序，可包装/短路 | 是 | **中间件**（`tools/pre-execute`） |
| `parallel` | 是 | 全部并行 | 否 | 并行副作用（遥测） |
| `serial` | 是 | 按注册顺序 | 是 | 顺序决策（`agent/turn-stopping`） |
| `bail` | 否 | 遇到首个 bail 值就停 | 是 | 抢先回答（缓存命中） |

### waterfall 的写法（最重要）

```js
ctx.on('tools/pre-execute', async (payload, next) => {
  if (dangerous(payload)) return { ...payload, allowed: false }  // 短路：不调 next()
  return next()                                                  // 委托给下游
})
```

`main.mjs` 里 audit 插件就是这样拦下 `rm -rf /` 的。**权限、审批、脱敏、限流，全都是这个形状。**

## 4. 可逆副作用：`effect` 是纪律

```js
ctx.effect(() => {
  registry.set(name, tool)
  return () => registry.delete(name)   // 撤销
})
```

Cordis 源码里 `Service` 的构造函数直接调用 `ctx.reflect.provide(...)`，因此**服务本身也是可逆的**：fiber 卸载 → 服务自动注销 → 依赖它的插件先被卸载。

`docs/cordis-primer.zh.md` 的原话：*"每个注册都应有对应的 disposer；如果 teardown 顺序有要求，请将相关工作放在同一个 effect 中。"*

---

## 对照真源码：Cordis 到底比我们多了什么

打开 `参考源码/deepseek-harness/vendor/cordis/src/`（约 2,900 行 TS）：

| 文件 | 内容 | 我们的对应 |
|---|---|---|
| `context.ts` | `Context` 类，**用 Proxy 实现**：`ctx.xxx` 的读取被拦截并路由到服务解析器 | `get(key)` |
| `service.ts` | `abstract class Service<T>`：子类构造时 `super(ctx, name)` 即完成注册 | `provide()` |
| `fiber.ts` | Fiber（执行单元）：每个插件有自己的生命周期状态（ACTIVE / UNLOADING / DISPOSED / FAILED） | `dispose()` |
| `registry.ts` | 插件注册表，`ctx.plugin()` / `ctx.inject()` | `mount()` |
| `events.ts` | 五种分发模式的实现 | `emit` / `waterfall` |

真实的 `Context` 长这样（节选）：

```ts
export class Context {
  constructor() {
    const self = new Proxy<this>(this, ReflectService.handler)   // ← 代理，属性读取即服务解析
    this[symbols.root] = self
    this.fiber = new Fiber(self, {}, Object.create(null), null, () => [])
    this.reflect = new ReflectService(self)
  }
}
```

三个"多出来的能力"，读源码时你会反复遇到：

1. **Proxy + `ctx.xxx`**：所以 `ctx.tools` 不是普通字段，而是"按需解析服务"。副作用是——**任何 `ctx.xxx` 都可能是另一个插件提供的**，读代码时必须回头看谁 `provide` 了它。
2. **`extend()` / `isolate()` / `intercept()`**：可以创建子上下文，让不同 agent、不同会话看到不同的服务实例（比如每个 session 一个工作目录、每个 agent 一份工具集）。这就是 Harness 能"一个进程跑多个会话互不干扰"的原因。
3. **`FiberState`**：`tool-bash` 里那句 `if (ctx.fiber.state === FiberState.ACTIVE)` 就是在判断"我这个插件现在是不是活着"——热插拔（HMR）和安全卸载的基础。

## 5. 一个插件的最小真实样本

`packages/boot/plugin-manager/src/tools.ts`（Harness 里管理插件的那个工具）：

```ts
export const inject = ['tools', 'pluginManager', 'sandboxPolicy']

export function apply(ctx: Context): void {
  ctx.tools.register(defineTool({
    name: 'plugin_manager',
    description: '…',
    parameters: { action: { type: 'string', required: true, enum: [...] } },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) { … },
  }))
}
```

**你已经能完全读懂它了**：一个插件导出 `inject` + `apply`，在 `apply` 里往 `ctx.tools` 注册一个工具。和你的 `stage-7` 一模一样。

## 练习
1. 给 mini-cordis 加 `serial` 分发（顺序 await，返回值可被替换）。
2. 加一个"作用域"：`ctx.child()` 创建子容器，子容器的服务覆盖父容器（模拟 `isolate`）。
3. 写一个插件，注册后 3 秒自动卸载自己，验证工具表恢复原状。
4. 打开 `vendor/cordis/src/events.ts`，找到 `waterfall` 的实现，对照你的 15 行版本，说出它多处理了什么。

## 自检
- [ ] 能解释"为什么插件用 `inject` 声明依赖，而不是直接 import 实现"
- [ ] 能写出一个 waterfall 监听器，并说清什么时候不该调 `next()`
- [ ] 知道 `ctx.effect` 返回的 disposer 什么时候执行
- [ ] 知道 `FiberState` 为什么存在
