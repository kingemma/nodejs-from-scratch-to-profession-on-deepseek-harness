// 第 5 关 · 03：Node 常用内置模块速查（全部可直接 import，无需安装）
// 运行：node 03-内置模块速查.mjs

import { readFile, writeFile, readdir, rm, mkdtemp } from 'node:fs/promises'
import { join, extname, basename, dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import readline from 'node:readline/promises'

const execFileAsync = promisify(execFile)

// ---- path：跨平台处理路径（永远别用字符串拼路径） ----
console.log('join:', join('a', 'b', 'c.txt'))
console.log('extname:', extname('a/b.tar.gz'), 'basename:', basename('/x/y/z.ts'))
console.log('resolve:', resolve('./相对路径'))

// ---- 临时目录：做实验、跑 sandbox 的标准姿势 ----
const dir = await mkdtemp(join(tmpdir(), 'dsh-'))
await writeFile(join(dir, 'a.txt'), 'hi', 'utf8')
console.log('临时目录内容:', await readdir(dir))

// ---- child_process：调用系统命令（Harness 的 bash 工具最终落到这里） ----
const { stdout } = await execFileAsync('node', ['-e', 'console.log(1+1)'])
console.log('子进程输出:', stdout.trim())

// ---- crypto：哈希 / UUID（会话 id、内容校验都靠它） ----
console.log('uuid:', randomUUID())
console.log('sha256:', createHash('sha256').update('hello').digest('hex').slice(0, 16))

// ---- zlib：压缩（Harness 会话日志可选 zstd/gzip 压缩存储） ----
console.log('gzip 后字节数:', gzipSync(Buffer.from('a'.repeat(1000))).length)

// ---- readline：交互式命令行输入 ----
if (process.stdin.isTTY) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  const answer = await rl.question('你叫什么？（回车跳过）')
  console.log(answer ? `你好，${answer}` : '没关系，跳过')
  rl.close()
} else {
  console.log('（非交互式环境，跳过 readline 示例）')
}

// ---- 导入路径小技巧 ----
console.log('当前文件:', fileURLToPath(import.meta.url))
console.log('它的目录:', dirname(fileURLToPath(import.meta.url)))

await rm(dir, { recursive: true, force: true })   // 清理
console.log('清理完成')
