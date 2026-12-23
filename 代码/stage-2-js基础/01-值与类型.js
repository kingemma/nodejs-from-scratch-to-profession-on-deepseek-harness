// 第 2 关 · 01：值与类型
// 运行：node 01-值与类型.js

// ---- 三种声明变量的方式 ----
var oldStyle = '别用了，作用域会穿透'   // 历史遗留，只在读老代码时认识它
let count = 0                          // 可以重新赋值
const PI = 3.14159                     // 不能再指向别的值（首选）

// ---- 基本类型 ----
const aString = '文本'                  // string
const aNumber = 42                      // number（JS 只有一种数字类型，整数小数都算）
const aBoolean = true                    // boolean
const nothing = null                     // 空值，必须显式赋值
const notDefined = undefined             // 未定义
const bigNumber = 123n                   // bigint，处理超大整数时才用

console.log(typeof aString, typeof aNumber, typeof aBoolean)
console.log(typeof null) // 'object' —— JS 著名的历史 bug，知道就好

// ---- 模板字符串：反引号 + ${} ----
const user = { name: '阿豆', age: 3 }
console.log(`${user.name} 今年 ${user.age} 岁`)

// ---- 真假值（很重要，写 if 时天天用） ----
// 假值只有 8 个：false, 0, -0, 0n, '' , null, undefined, NaN
const falsyValues = [false, 0, -0, 0n, '', null, undefined, NaN]
for (const [i, v] of falsyValues.entries()) {
  console.log(`${i + 1}. ${String(v).padEnd(9)} (${typeof v}) 在 if 里是 ${v ? '真' : '假'}`)
}

// ---- ?? 与 || 的区别（Node 代码里出现频率极高） ----
const input = 0
console.log('input || 10  =>', input || 10)  // 10，因为 0 是假值
console.log('input ?? 10  =>', input ?? 10)  // 0，?? 只在 null/undefined 时才兜底

// ---- 可选链 ?. ----
const config = { model: { name: 'deepseek-chat' } }
console.log(config.model?.name)          // deepseek-chat
console.log(config.tools?.length)        // undefined，而不是报错

// ---- 小练习 ----
// 1) 把 PI 改成 3.14，看看 node 报什么错，理解 const
// 2) 打印 '5' + 3 和 '5' - 3 的结果，想想为什么不一样
console.log('5' + 3, '5' - 3)
