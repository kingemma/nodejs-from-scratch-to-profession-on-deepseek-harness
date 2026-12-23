// 第 2 关 · 02：函数、对象、数组
// 运行：node 02-函数与对象.js

// ---- 1. 函数三种写法 ----
function add(a, b) {          // 函数声明，会被提升
  return a + b
}
const sub = function (a, b) { // 函数表达式
  return a - b
}
const mul = (a, b) => a * b   // 箭头函数：一行可省略 return

console.log(add(1, 2), sub(5, 2), mul(3, 4))

// 箭头函数与普通函数的关键区别：this
const obj = {
  name: 'obj',
  normal() { return this.name },   // this 指向调用者 obj
  arrow: () => this?.name,          // this 指向外层（模块作用域，这里是 undefined）
}
console.log(obj.normal(), obj.arrow())

// ---- 2. 默认参数 / 剩余参数 / 解构 ----
function greet(name = '陌生人', ...tags) {
  return `${name} [${tags.join(',')}]`
}
console.log(greet(), greet('阿豆', 'admin', 'vip'))

// 对象解构：从对象里"按名字拿"
const response = { id: 'abc', usage: { input: 12, output: 30 } }
const { id, usage: { output } } = response
console.log(id, output)

// 数组解构
const [first, , third] = [10, 20, 30]
console.log(first, third)

// ---- 3. 对象：增删改查、展开运算符 ----
const tool = { name: 'bash', timeoutMs: 120000 }
tool.description = '执行命令'                     // 增/改
const toolWithDefault = { enabled: true, ...tool } // 展开：浅拷贝 + 合并（后面的覆盖前面的）
delete tool.description                           // 删
console.log(toolWithDefault, Object.keys(tool))

// 注意：... 是浅拷贝，嵌套对象仍然共享引用
const copy = { ...response }
copy.usage.input = 999
console.log(response.usage.input) // 999！因为 usage 还是同一个对象

// Node/TS 代码里大量使用不可变写法，通常配合 structuredClone
const deepCopy = structuredClone(response)
deepCopy.usage.input = 1
console.log(response.usage.input, deepCopy.usage.input)

// ---- 4. 数组常用方法（读源码时最常遇到） ----
const messages = [
  { role: 'user', content: '你好' },
  { role: 'assistant', content: '你好，有什么可以帮你' },
  { role: 'user', content: '写个文件' },
]
console.log(messages.map(m => m.role))                 // 映射
console.log(messages.filter(m => m.role === 'user').length) // 过滤
console.log(messages.find(m => m.content.includes('文件')))  // 找第一个
console.log(messages.some(m => m.role === 'system'))   // 是否存在
console.log(messages.reduce((n, m) => n + m.content.length, 0)) // 归约：总字数
console.log([...messages].reverse().map(m => m.role))  // 反转（不改原数组）

// ---- 5. Map / Set ----
const registry = new Map()
registry.set('bash', { name: 'bash' })
registry.set('read_file', { name: 'read_file' })
console.log(registry.get('bash'), registry.has('nope'), [...registry.keys()])

// ---- 小练习 ----
// 1) 写一个函数 pickTools(tools, names)，返回名字在 names 里的工具
// 2) 用 reduce 把 messages 拼成 "user: 你好\nassistant: ..." 的字符串
