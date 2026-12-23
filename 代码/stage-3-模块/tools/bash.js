// 每个工具就是"一个对象 + 一个 execute 函数" —— 和 Harness 里 defineTool 的产物同构
import { exec } from 'node:child_process'
import { promisify } from 'node:util'

const execAsync = promisify(exec)

export const bashTool = {
  name: 'bash',
  description: '在 shell 中执行一条命令并返回输出',
  parameters: {
    type: 'object',
    properties: { command: { type: 'string', description: '要执行的命令' } },
    required: ['command'],
  },
  async execute({ command }) {
    const { stdout } = await execAsync(command)
    return { stdout }
  },
}
