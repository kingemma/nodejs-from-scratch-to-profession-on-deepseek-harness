// 第 1 关：你的第一个 Node 程序
// 运行方式：node hello.js      或     node hello.js 小明

// 1. 打印到终端（对应浏览器里的 console.log）
console.log('你好，Node！')

// 2. process 是 Node 在全局提供的一个对象，代表"当前这个进程"
console.log('Node 版本:', process.version)
console.log('当前工作目录:', process.cwd())

// 3. process.argv 是命令行参数数组：
//    [ node 可执行文件路径, 脚本路径, 用户传入的第一个参数, ... ]
console.log('原始参数:', process.argv)

const name = process.argv[2] ?? '陌生人'
console.log(`你好，${name}！`)

// 4. 退出码：0 表示成功，非 0 表示失败（shell / CI 靠它判断成败）
if (name === '陌生人') {
  console.log('提示：试试 `node hello.js 你的名字`')
  process.exitCode = 1
}
