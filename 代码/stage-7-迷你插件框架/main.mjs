// 第 7 关 · 组装并运行
// 运行：node main.mjs

import { Context } from './mini-cordis.mjs'
import { toolsPlugin, bashToolPlugin, auditPlugin } from './plugins.mjs'

const ctx = new Context('app')

// 1) 先挂一个"依赖没就绪"的插件：它会挂起等待，而不是报错
console.log('① 先挂 bash 工具（它 inject 了 tools，此时 tools 还不存在）')
const pending = ctx.mount(bashToolPlugin)
let started = false
pending.then(() => { started = true })
await new Promise(r => setTimeout(r, 20))
console.log('   bash 插件是否已启动？', started, '（false：在等 tools）')

// 2) 再挂 tools 服务，等待中的插件立刻被唤醒
console.log('② 挂载 tools 服务')
await ctx.mount(toolsPlugin)
await pending
console.log('   现在 bash 插件已启动，工具表:', ctx.get('tools').list())

// 3) 最后挂审计插件（这样它能收到后续事件）
console.log('③ 挂载 audit 插件')
await ctx.mount(auditPlugin)

// 4) 正常调用
console.log('④ 执行 ls')
console.log('   结果:', await ctx.get('tools').execute('bash', { command: 'ls' }))

// 5) 被策略插件拦下
console.log('⑤ 执行危险命令')
try {
  await ctx.get('tools').execute('bash', { command: 'rm -rf /' })
} catch (error) {
  console.log('   拦截结果:', error.message)
}

// 6) 卸载：所有注册的副作用按逆序撤销
console.log('⑥ 卸载全部插件')
await ctx.dispose()
console.log('   卸载后工具表:', ctx.get('tools')?.list() ?? '(服务也一起撤销了)')
