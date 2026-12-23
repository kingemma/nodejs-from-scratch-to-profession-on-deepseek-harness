// 第 4 关 · 01：从回调到 Promise（为什么要 Promise）
// 运行：node 01-回调地狱.mjs

// ---- 1. 回调风格：Node 早期 API 全是这种 (err, result) => {}
import { readFile } from 'node:fs'

readFile('../stage-3-模块/package.json', 'utf8', (err, data) => {
  if (err) {
    console.error('出错了', err)
    return
  }
  console.log('回调读到', data.length, '个字符')
})

// ---- 2. 回调的痛点：多层嵌套 + 错误要一层层手动传 ----
function step1(cb) { setTimeout(() => cb(null, 1), 10) }
function step2(v, cb) { setTimeout(() => cb(null, v + 1), 10) }
function step3(v, cb) { setTimeout(() => cb(null, v + 1), 10) }

step1((e1, a) => {
  if (e1) return console.error(e1)
  step2(a, (e2, b) => {
    if (e2) return console.error(e2)
    step3(b, (e3, c) => {
      if (e3) return console.error(e3)
      console.log('回调嵌套结果', c)   // 这就是"回调地狱"
    })
  })
})

// ---- 3. Promise 把"未来才会有的值"变成对象 ----
const step1p = () => new Promise(resolve => setTimeout(() => resolve(1), 10))
const step2p = v => new Promise(resolve => setTimeout(() => resolve(v + 1), 10))
const step3p = v => new Promise(resolve => setTimeout(() => resolve(v + 1), 10))

step1p()
  .then(step2p)
  .then(step3p)
  .then(v => console.log('Promise 链结果', v))
  .catch(e => console.error('任何一步出错都到这里', e))
  .finally(() => console.log('链结束'))

// ---- 4. Promise 的三个状态：pending -> fulfilled / rejected ----
const p = new Promise((resolve, reject) => {
  const ok = true
  ok ? resolve('成功值') : reject(new Error('失败原因'))
})
p.then(v => console.log('fulfilled:', v))
