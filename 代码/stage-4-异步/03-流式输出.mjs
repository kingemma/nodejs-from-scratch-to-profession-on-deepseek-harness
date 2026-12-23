// 第 4 关 · 03：异步生成器 —— SSE 流式输出的最小模型
// Harness 里"模型边生成边显示"就是靠类似这里的东西
// 运行：node 03-流式输出.mjs

// ---- 1. async function* ：可以 await，也可以 yield 多次 ----
async function* streamModel(prompt) {
  const pieces = ['思考', '中', '……', '答案是', '42']
  for (const piece of pieces) {
    await new Promise(r => setTimeout(r, 150))   // 模拟网络包陆续到达
    yield piece
  }
}

// for await...of 逐个消费
let text = ''
for await (const chunk of streamModel('终极问题')) {
  text += chunk
  process.stdout.write(`[收到] ${chunk}\n`)
}
console.log('拼完:', text)

// ---- 2. 每个 chunk 都是一个事件对象（Harness 的 stream chunk 也是这样） ----
async function* streamEvents() {
  yield { type: 'start' }
  yield { type: 'delta', text: '你好' }
  yield { type: 'delta', text: '，世界' }
  yield { type: 'tool_call', name: 'write_file', args: { path: 'a.txt' } }
  yield { type: 'end', reason: 'completed' }
}

for await (const event of streamEvents()) {
  switch (event.type) {
    case 'delta': process.stdout.write(event.text); break
    case 'tool_call': console.log(`\n→ 模型要求调用工具 ${event.name}`); break
    case 'end': console.log('\n结束原因:', event.reason); break
  }
}

// ---- 3. 可中止的流：consumer 提前 break，生成器会被 return ----
async function* infinite() {
  try {
    for (let i = 0; ; i++) {
      await new Promise(r => setTimeout(r, 50))
      yield i
    }
  } finally {
    console.log('生成器被清理（对应 Harness 里的 disposer / finally）')
  }
}

for await (const n of infinite()) {
  if (n >= 3) break
  console.log('n =', n)
}
