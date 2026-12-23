// 第 7 关 · 三个插件：一个提供服务，一个定义工具，一个只观察事件
// 注意每个插件都是 { name, inject?, apply(ctx) } —— 和 Harness 里完全相同

// ---- 插件 A：tools 服务（相当于 packages/core/tools） ----
export const toolsPlugin = {
  name: 'tools',
  apply(ctx) {
    const registry = new Map()
    ctx.provide('tools', {
      register(definition) {
        if (registry.has(definition.name)) throw new Error(`工具重名: ${definition.name}`)
        registry.set(definition.name, definition)
        ctx.emit('tools/registered', definition)
        return ctx.effect(() => {
          registry.delete(definition.name)
          ctx.emit('tools/unregistered', definition.name)
        })
      },
      list() { return [...registry.keys()] },
      get(name) { return registry.get(name) },
      async execute(name, args) {
        const tool = registry.get(name)
        if (!tool) throw new Error(`没有这个工具: ${name}`)
        // 执行前策略：这里先用一个事件做"权限检查"，短路就拒绝
        const decision = await ctx.waterfall('tools/pre-execute', { name, args, allowed: true })
        if (!decision.allowed) throw new Error(`被策略拒绝: ${decision.reason}`)
        const result = await tool.execute(args)
        ctx.emit('tools/post-execute', { name, args, result })
        return result
      },
    })
  },
}

// ---- 插件 B：bash 工具（相当于 packages/shell/tool-bash） ----
export const bashToolPlugin = {
  name: 'tool-bash',
  inject: ['tools'],                 // 声明依赖：等 tools 就绪
  apply(ctx) {
    const tools = ctx.get('tools')
    tools.register({
      name: 'bash',
      description: '执行一条命令',
      parameters: { command: 'string' },
      async execute({ command }) {
        return { stdout: `(假装执行) ${command}` }
      },
    })
  },
}

// ---- 插件 C：审计日志（只观察，不改行为） ----
export const auditPlugin = {
  name: 'audit',
  inject: ['tools'],
  apply(ctx) {
    ctx.on('tools/registered', d => console.log(`  [audit] 注册工具 ${d.name}`))
    ctx.on('tools/post-execute', e => console.log(`  [audit] 执行完成 ${e.name}`))
    // 策略插件：包装 pre-execute，禁掉 rm -rf
    ctx.on('tools/pre-execute', async (payload, next) => {
      if (payload.name === 'bash' && String(payload.args.command).includes('rm -rf')) {
        return { ...payload, allowed: false, reason: '危险命令' }   // 短路，不调 next()
      }
      return next()                                                   // 委托给下游
    })
  },
}
