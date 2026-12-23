import { readFile } from 'node:fs/promises'

export const readTool = {
  name: 'read_file',
  description: '读取一个文本文件的内容',
  parameters: {
    type: 'object',
    properties: { path: { type: 'string' } },
    required: ['path'],
  },
  async execute({ path }) {
    return { content: await readFile(path, 'utf8') }
  },
}
