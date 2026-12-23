// 第 7 关 · mini-cordis：40 行讲清"插件 + 依赖注入 + 可逆注册"
// 这是 DeepSeek Harness 内核 Cordis 的教学版，只保留读懂源码必需的四个能力：
//   1) Service    ：服务放在 ctx 上，按 key 取，而不是互相 import
//   2) inject     ：声明依赖，等依赖就绪再启动
//   3) on/emit    ：事件通信（emit / waterfall 两种分发）
//   4) effect     ：注册即副作用，卸载时按逆序撤销
// 运行：node main.mjs

export class Context {
  #services = new Map()      // key -> 实现
  #ready = new Map()         // key -> Promise 的 resolve（依赖等待用）
  #listeners = new Map()     // event -> 监听器数组
  #disposers = []            // 所有可逆副作用

  constructor(label = 'root') {
    this.label = label
  }

  // ---------- 1. 服务 ----------
  provide(key, impl) {
    if (this.#services.has(key)) throw new Error(`服务 ${key} 被重复注册`)
    this.#services.set(key, impl)
    this.#ready.get(key)?.()                 // 唤醒等待者
    this.effect(() => this.#services.delete(key))   // 服务本身也是一个可撤销副作用
    return impl
  }

  get(key) {
    return this.#services.get(key)            // 拿不到就 undefined（Harness 里用 ctx.get('jobs') === undefined 判可选依赖）
  }

  require(key) {
    if (this.#services.has(key)) return Promise.resolve(this.#services.get(key))
    return new Promise(resolve => {
      const prev = this.#ready.get(key)
      this.#ready.set(key, () => { prev?.(); resolve(this.#services.get(key)) })
    })
  }

  // ---------- 2. 事件 ----------
  on(event, listener, { prepend = false } = {}) {
    const list = this.#listeners.get(event) ?? []
    prepend ? list.unshift(listener) : list.push(listener)
    this.#listeners.set(event, list)
    return this.effect(() => {
      const i = list.indexOf(listener)
      if (i >= 0) list.splice(i, 1)
    })
  }

  /** 广播：监听器只观察，不能改变结果 */
  emit(event, ...args) {
    for (const l of [...(this.#listeners.get(event) ?? [])]) l(...args)
  }

  /** 瀑布式：监听器收到 (payload, next)，可以包装、短路、委托 —— 中间件模型 */
  async waterfall(event, payload) {
    const list = [...(this.#listeners.get(event) ?? [])]
    const run = async index => {
      const listener = list[index]
      if (!listener) return payload
      return listener(payload, () => run(index + 1))
    }
    return run(0)
  }

  // ---------- 3. 可逆副作用 ----------
  effect(fn) {
    this.#disposers.push(fn)
    return fn
  }

  // ---------- 4. 挂载插件 ----------
  async mount(plugin) {
    const { name, inject = [], apply } = plugin
    if (typeof apply !== 'function') throw new Error(`插件 ${name} 缺少 apply(ctx)`)
    await Promise.all(inject.map(key => this.require(key)))   // 等依赖就绪
    this.emit('plugin/loading', name)
    await apply(this)
    this.emit('plugin/loaded', name)
    return plugin
  }

  /** 卸载：逆序撤销，保证依赖方先于被依赖方清理 */
  async dispose() {
    while (this.#disposers.length) {
      const fn = this.#disposers.pop()
      await fn()
    }
    this.#listeners.clear()
  }
}
