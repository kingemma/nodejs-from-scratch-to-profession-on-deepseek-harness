// 第 4 关 · 02：async/await + 并发 + 超时取消
// 运行：node 02-async-await.mjs

import { readFile, writeFile } from 'node:fs/promises'

// 假装调用大模型：200ms 后返回
function fakeModelCall(prompt, { delay = 200, fail = false } = {}) {
  return new Promise((resolve, reject) => {
    setTimeout(() => (fail ? reject(new Error('模型请求失败')) : resolve(`对"${prompt}"的回答`)), delay)
  })
}

// ---- 1. await 让异步代码看起来像同步 ----
const answer = await fakeModelCall('你好')
console.log(answer)

// ---- 2. try/catch 捕获异步错误（比 .catch 更直观） ----
try {
  await fakeModelCall('坏的', { fail: true })
} catch (error) {
  console.log('捕获:', error.message)
}

// ---- 3. 串行 vs 并发：这是性能的分水岭 ----
console.time('串行')
await fakeModelCall('a')
await fakeModelCall('b')
await fakeModelCall('c')
console.timeEnd('串行')   // ≈600ms

console.time('并发')
await Promise.all([fakeModelCall('a'), fakeModelCall('b'), fakeModelCall('c')])
console.timeEnd('并发')   // ≈200ms

// Promise.allSettled：不因为一个失败就全丢
const results = await Promise.allSettled([
  fakeModelCall('ok'),
  fakeModelCall('bad', { fail: true }),
])
console.log(results.map(r => r.status))

// ---- 4. 超时与取消：AbortController（Harness 里每个请求都带它） ----
function callWithTimeout(prompt, ms) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new Error('超时')), ms)
  return fakeModelCall(prompt, { delay: 1000 }).finally(() => clearTimeout(timer))
}

try {
  await Promise.race([
    callWithTimeout('慢请求', 100),
    new Promise((_, reject) => setTimeout(() => reject(new Error('请求超过 100ms，取消')), 100)),
  ])
} catch (e) {
  console.log('超时处理:', e.message)
}

// ---- 5. 真实文件读写（fs/promises 全部返回 Promise） ----
await writeFile('demo.txt', 'hello async', 'utf8')
console.log((await readFile('demo.txt', 'utf8')).toUpperCase())

// ---- 6. 常见坑：forEach 里 await 不会等待 ----
const items = [1, 2, 3]
items.forEach(async i => { await fakeModelCall(i) })   // ❌ 主流程不等它
console.log('forEach 之后的代码，其实上面还没跑完')

for (const i of items) {                                // ✅ for...of 会等待
  await fakeModelCall(i, { delay: 10 })
}
console.log('for...of 之后，全部跑完了')
