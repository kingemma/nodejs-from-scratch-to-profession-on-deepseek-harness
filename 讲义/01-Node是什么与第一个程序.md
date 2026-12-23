# 第 1 节 · Node.js 是什么，以及你的第一个程序

## 本节目标
- 说清 Node.js 和浏览器 JS 的关系
- 会运行 `.js` / `.mjs` 文件，会读 `process.argv`
- 知道后面所有代码在哪、怎么跑

---

## 1. 一句话定义

**Node.js = 把 Chrome 的 JS 引擎（V8）搬到命令行，并补上"能读文件、能发网络请求、能开服务器"的能力。**

| | 浏览器里的 JS | Node.js 里的 JS |
|---|---|---|
| 语言本身 | ECMAScript | 完全相同 |
| 全局对象 | `window`、`document` | `process`、`Buffer`、`globalThis` |
| 能读本地文件吗 | 不能（沙箱限制） | 能（`node:fs`） |
| 能监听端口吗 | 不能 | 能（`node:http`） |
| 标准输入输出 | `console` / DOM | `console` / `process.stdout` |

所以：**JS 语法知识 100% 通用**，差异只在"有哪些 API 可用"。

## 2. 环境检查

```bash
node -v        # v22.x 或更高
npm -v
```

本材料在 Node v22.24.0 上全部跑通。DeepSeek Harness 本体要求 `^24.22.3 || >=26.13.1`（见仓库根 `package.json` 的 `engines`）。

## 3. 跑第一个程序

打开 `代码/stage-1-hello/hello.js`，它做了四件事：

```js
console.log('你好，Node！')                       // 1. 输出
console.log('Node 版本:', process.version)         // 2. 读进程信息
const name = process.argv[2] ?? '陌生人'           // 3. 读命令行参数
process.exitCode = name === '陌生人' ? 1 : 0       // 4. 设置退出码
```

运行：

```bash
cd 代码/stage-1-hello
node hello.js            # 输出"你好，陌生人"，退出码 1
node hello.js 小明        # 输出"你好，小明！"，退出码 0
echo $?                  # 查看上一个命令的退出码
```

### `process.argv` 长什么样

```
[ '/opt/…/bin/node',                       ← argv[0]：解释器路径
  '/…/stage-1-hello/hello.js',             ← argv[1]：脚本路径
  '小明' ]                                  ← argv[2] 起：用户参数
```

**这是所有 CLI 的起点。** DeepSeek Harness 的 `apps/cli/src/bin.ts` 第一件事就是：

```ts
const invocation = parseDshArgs(process.argv.slice(2), version, manageDesktopProfile)
```

注意那个 `slice(2)` —— 和你在 `hello.js` 里做的是同一件事。

## 4. `.js`、`.mjs`、`.cjs` 有什么区别

| 扩展名 | 模块系统 | 能否用 `import` | 能否用 `require` |
|---|---|---|---|
| `.mjs` | ESM | ✅ | ❌ |
| `.cjs` | CommonJS | ❌ | ✅ |
| `.js` | 看最近的 `package.json` 的 `"type"` 字段 | 是 `"module"` → ESM | 否 → CJS |

本材料里：**含 `await` 的顶层代码一律用 `.mjs`**，避免"`await` 只能在 async 函数里"的报错。

## 5. 三种运行方式（都要会）

```bash
node hello.js                      # 直接跑文件
node -e "console.log(1+1)"         # 跑一段内联代码
node                               # 进 REPL，逐行试验（Ctrl+D 退出）
```

## 6. REPL 是你的草稿纸

进入 `node` 后可以立刻试任何表达式：

```
> [1,2,3].map(x => x * 2)
[ 2, 4, 6 ]
> process.version
'v22.24.0'
```

读源码时遇到不确定的 API，直接在 REPL 里试，比查文档快。

---

## 对照 Harness 源码（先看一眼，不用懂）

`参考源码/deepseek-harness/apps/cli/src/bin.ts` 只有 81 行，是整个产品的入口。它的骨架你已经认识了：

```ts
export async function runCli(options: RunCliOptions = {}): Promise<void> {
  const version = getDshRuntimeVersion()
  const invocation = parseDshArgs(process.argv.slice(2), version, manageDesktopProfile)  // ← 你刚学的

  switch (invocation.mode) {
    case 'exit':  process.exitCode = invocation.exitCode; return      // ← 退出码
    case 'profile': { const { runProfile } = await import('./profile-boot.ts'); … }  // ← 动态 import
    case 'plugin':  …
    default: throw new Error(`dsh: unhandled invocation mode …`)
  }
}

if (import.meta.main) { await runCli() }     // ← 顶层 await（必须是 ESM）
```

三个你已经能看懂的细节：
1. `import.meta.main` —— "只有被当作主程序执行时才启动"，被别的模块 import 时不启动（模块化的基本素养）。
2. `await import('./profile-boot.ts')` —— **按需加载**：只跑 `dsh --help` 时不必把整个运行时加载进内存。
3. `switch` + `satisfies never` 兜底 —— 新增 mode 忘了处理，编译器会报错。

## 练习
1. 改 `hello.js`，让它接收两个参数并输出它们的和（注意命令行参数是字符串）。
2. 让脚本在缺少参数时打印用法并以退出码 `2` 结束，然后用 `echo $?` 验证。
3. 在 REPL 里执行 `process.argv`、`process.env.PATH`、`import.meta.url`，观察分别是什么。

## 自检
- [ ] 能解释 `node x.js a b` 里 `process.argv` 的每一项
- [ ] 知道 `.mjs` 和 `.cjs` 的区别，知道为什么要关心
- [ ] 能用退出码表达成功/失败
