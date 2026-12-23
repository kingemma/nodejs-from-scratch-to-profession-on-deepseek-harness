// 第 3 关 · 主程序：怎么"用"别人写的模块
// 运行：node src/main.js

// 1) 具名导入：名字必须和导出的一致，可以用 as 改名
import { VERSION, add as plus } from './math.js'

// 2) 默认导入：名字自己取
import Calculator from './math.js'

// 3) 从目录的统一出口导入（Node 会自动找 index.js；显式写 /index.js 更稳）
import { bashTool, readTool } from '../tools/index.js'

// 4) 命名空间导入：把整个模块当一个对象
import * as mathNs from './math.js'

console.log('版本:', VERSION, '1+2 =', plus(1, 2))

const calc = new Calculator()
calc.add(2, 3)
console.log('历史:', calc.history, '命名空间:', Object.keys(mathNs))

// 5) 用工具：注意 import 的路径必须是"相对路径 + 带扩展名"
const result = await bashTool.execute({ command: 'echo hello-from-bash' })
console.log('bash 输出:', result.stdout.trim())

// 6) 只在开发时用的动态导入：用到才加载（Harness 的 CLI 就用它做启动提速）
if (process.env.SHOW_README) {
  const { content } = await readTool.execute({ path: new URL('../package.json', import.meta.url) })
  console.log('package.json 前 3 行:', content.split('\n').slice(0, 3).join(' | '))
}

// 7) 这个文件里的元信息
console.log('当前模块 URL:', import.meta.url)
console.log('当前模块目录:', import.meta.dirname)
