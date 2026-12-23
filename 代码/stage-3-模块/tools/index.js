// 第 3 关 · 一个"工具包"模块：目录 + 统一出口（index.js）
// Harness 里每个 package 都是这个结构：src/index.ts 作为出口

export { bashTool } from './bash.js'
export { readTool } from './read.js'
