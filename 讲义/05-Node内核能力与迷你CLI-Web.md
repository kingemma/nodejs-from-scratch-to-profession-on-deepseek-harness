# 第 5 节 · Node 内核能力：亲手写一个 CLI 和一个 Web 服务

## 本节目标
- 会用 `fs/promises`、`path`、`child_process`、`crypto`、`http` 这几个"吃饭家伙"
- 写出结构清晰的 CLI（参数解析 → 命令分发 → 错误处理 → 退出码）
- 写出带 SSE 流式接口的 HTTP 服务（模型流式输出的标准做法）
- 建立**路径安全**的直觉（所有 agent 产品都绕不开）

对应代码：`代码/stage-5-node内核/`

```bash
node mini-cli.mjs --help
node mini-cli.mjs session log "第一条消息"
node mini-cli.mjs session read
node mini-server.mjs           # 另开终端：curl http://127.0.0.1:3080/api/info
node 03-内置模块速查.mjs
```

---

## 1. 内置模块：不用装，`node:` 前缀导入

| 模块 | 用途 | Harness 里对应的包 |
|---|---|---|
| `node:fs/promises` | 读写文件/目录 | `packages/fs/fs-local` |
| `node:path` | 拼路径、取扩展名、判断越界 | 几乎所有包 |
| `node:os` | `homedir()`、`tmpdir()` | `dsh-home-paths` |
| `node:child_process` | 起子进程跑命令 | `packages/shell/bash-local` |
| `node:crypto` | UUID、哈希 | `session` 的 id 生成 |
| `node:http` | 起 HTTP 服务 | `packages/web/web` |
| `node:zlib` | gzip/zstd 压缩 | 会话日志压缩存储 |
| `node:readline/promises` | 交互式输入 | `apps/cli` 的确认提示 |

> 记住这个惯例：**永远用 `node:xxx` 前缀导入内置模块**，一眼区分内置与三方。

## 2. 路径：别用字符串拼

```js
join('a', 'b', 'c.txt')        // a/b/c.txt（自动处理分隔符）
extname('a/b.tar.gz')          // .gz
basename('/x/y/z.ts')          // z.ts
resolve('./相对路径')          // 绝对路径
new URL('../package.json', import.meta.url)  // 相对当前文件的 URL
```

**路径越界检查**（我们的 `mini-cli`/`stage-8` 都用了这一招）：

```js
function safePath(root, p) {
  const abs = resolve(root, p)
  if (abs !== root && !abs.startsWith(root + sep)) throw new Error(`路径越界: ${p}`)
  return abs
}
```

不做这一步，模型只要传 `../../etc/passwd` 就能读到你整台机器。Harness 把这套逻辑做成了 `packages/fs/fs-sandbox` + `sandbox-policy`。

## 3. CLI 的五段式结构

`mini-cli.mjs` 完整实现了这五段，读源码时你会不断看到同样的形状：

```js
① parseArgs(process.argv.slice(2))        // 参数 → 结构化
② 解析数据目录（$MINI_HOME 或 ~/.mini-dsh）  // 配置：约定优于配置
③ commands = new Map([['session log', handler], …])   // 命令表
④ 分发 + 统一 catch + process.exitCode                  // 错误出口唯一
⑤ --help 永远可用
```

对照 `apps/cli/src/args.ts`（221 行）就是这么解析 `dsh web`、`dsh plugin add …` 的；`bin.ts` 里的 `switch (invocation.mode)` 就是第 ④ 步。

## 4. HTTP 服务：请求是流，响应也是流

```js
const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`)
  if (url.pathname === '/api/info') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true }))
  }
})
server.listen(3080, '127.0.0.1')
```

三个要点：
1. **只监听 `127.0.0.1`**：本地工具不该暴露到局域网。Harness 的 Web UI 默认就是 `127.0.0.1:3080`。
2. **请求体要自己拼**：`for await (const chunk of req) raw += chunk`。
3. **路由就是 if/switch**：框架只是把这件事包得好看。

## 5. SSE：让服务端"持续推送"

```
HTTP/1.1 200 OK
content-type: text/event-stream

data: {"type":"delta","text":"你"}

data: {"type":"delta","text":"好"}

data: {"type":"end"}
```

`mini-server.mjs` 的 `/api/stream` 就是这段（已实测）。**这是所有 agent 产品"打字机效果"的底层协议**：模型每吐一个 token，服务端就 `res.write` 一个 `data:` 帧。

## 6. 子进程：`execFile` 比 `exec` 安全

```js
import { execFile } from 'node:child_process'
const { stdout } = await execFileAsync('bash', ['-lc', command], { cwd, timeout: 10_000 })
```

- `exec(cmd)`：走 shell 字符串拼接，容易被注入
- `execFile(bin, argsArray)`：参数作为数组传递，不经过二次解析 ✅
- 一定要设 `timeout`，否则一条 `sleep 3600` 能把你的 agent 挂死

## 7. 优雅退出

```js
process.on('SIGINT', () => {
  server.close(() => process.exit(0))    // 先停止接受新请求，再退出
})
```

Harness 有 `apps/cli/src/process-shutdown.ts` 专门管这件事（还要处理"退出前把会话日志冲刷完"）。

---

## 对照 Harness 源码

| 你写的 | 对应的真实实现 |
|---|---|
| `mini-cli.mjs` | `apps/cli/src/bin.ts` + `args.ts` + `profile-boot.ts` |
| `mini-server.mjs` | `packages/web/web`（服务端）+ `apps/web`（前端 Vite 应用）+ `packages/boot/app-boot`（端口 3080 默认值） |
| `safePath()` | `packages/fs/fs-sandbox`、`packages/sandbox/sandbox-policy` |
| `execFile` 封装 | `packages/shell/bash-local` + `packages/subprocess/*` |
| JSONL 追加写 | `packages/session/session-persistence-jsonl` |

一个具体证据：`packages/boot/app-boot/tests/config-schema.spec.ts` 里可以读到

```ts
const port = Schema.number().default(3080).description('Listening port')
```

—— 你在浏览器打开的 `127.0.0.1:3080`，默认值就来自这里。

## 练习
1. 给 `mini-cli.mjs` 加一个 `session clear` 命令（删除日志文件），并处理"文件不存在"的情况。
2. 给 `mini-server.mjs` 加一个 `POST /api/chat`：接收 `{text}`，用 SSE 逐字回显。
3. 把 `mini-server.mjs` 的监听地址改成 `0.0.0.0`，思考为什么这是个坏主意。
4. 在 `03-内置模块速查.mjs` 里加一段：用 `crypto` 对文件内容算 sha256，用来做"内容未变则跳过"。

## 自检
- [ ] 能解释 `path.resolve` 与 `join` 的差别
- [ ] 能写出一个带命令表、退出码、`--help` 的 CLI
- [ ] 知道 SSE 的三条协议要点（`text/event-stream`、`data:` 前缀、`\n\n` 分隔）
- [ ] 能说清"为什么必须做路径越界检查"
