// 第 4 关 · 04：事件循环顺序（理解"为什么 Node 单线程也不卡"的关键）
// 运行：node 04-事件循环.mjs
//
// 大原则只有一条：
//   同步代码 → 微任务（Promise / queueMicrotask / nextTick）→ 宏任务（setTimeout / setImmediate / IO）
// 细节（nextTick 与 Promise 谁先、setImmediate 与 setTimeout 谁先）在不同上下文下会变，
// 不必背死，先记住"微任务一定在当前同步代码之后、下一个宏任务之前清空"。

console.log('1 同步开始')

setTimeout(() => console.log('A setTimeout 0ms'), 0)
setImmediate(() => console.log('B setImmediate'))

Promise.resolve().then(() => console.log('C Promise.then（微任务）'))
queueMicrotask(() => console.log('D queueMicrotask（微任务）'))
process.nextTick(() => console.log('E process.nextTick'))

console.log('2 同步结束')

// ---- 关键推论 1：await 后面的代码是微任务，所以它永远在"本轮同步代码之后"执行 ----
async function demo() {
  console.log('3 async 函数体（同步部分）')
  await null
  console.log('5 await 之后（微任务）')
}
demo()
console.log('4 调用 demo 之后的同步代码')

// ---- 关键推论 2：CPU 密集的同步代码会卡住所有人 ----
// 下面这段是同步阻塞，期间上面的定时器都无法触发。
// Harness 因此把 Bash、文件 IO 都放到异步/子进程里，主线程只负责编排。
const start = Date.now()
while (Date.now() - start < 50) { /* busy wait 50ms */ }
console.log('6 忙等结束（这 50ms 内事件循环是停住的）')
