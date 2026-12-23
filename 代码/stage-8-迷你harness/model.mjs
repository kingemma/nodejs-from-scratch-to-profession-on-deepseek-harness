// 第 8 关 · 模型适配器：把"不同厂商的 API"抹平成同一个 generate() 接口
// 对应 Harness 的 packages/llm/llm-deepseek（llm 服务 + 适配器 seam）

// ---------- 1. 假模型：不需要 API Key，用来离线跑通整个循环 ----------
export function createFakeModel() {
  let turn = 0
  return {
    name: 'fake',
    async generate({ messages }) {
      turn++
      const last = messages.at(-1)
      // 第一次：模型决定"先调工具"
      if (turn === 1) {
        return {
          text: '我先看看工作目录，然后写文件。',
          toolCalls: [
            { id: 'call_1', name: 'list_dir', args: { path: '.' } },
            { id: 'call_2', name: 'write_file', args: { path: 'hello.txt', content: 'Hello from mini harness!\n' } },
          ],
        }
      }
      // 之后：拿到工具结果，给最终答复
      return { text: `完成。最后一条工具结果是：${String(last?.content).slice(0, 80)}` }
    },
  }
}

// ---------- 2. 真模型：DeepSeek 的 OpenAI 兼容接口（有 Key 时用） ----------
export function createDeepSeekModel({ apiKey, baseUrl = 'https://api.deepseek.com', model = 'deepseek-chat' }) {
  return {
    name: 'deepseek',
    async generate({ messages, tools, signal }) {
      const body = {
        model,
        messages: [{ role: 'system', content: '你是一个会使用工具的编程助手。' }, ...messages],
        tools,
        stream: false,
      }
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
        signal,
      })
      if (!res.ok) throw new Error(`模型请求失败 ${res.status}: ${await res.text()}`)
      const data = await res.json()
      const choice = data.choices[0].message
      return {
        text: choice.content ?? '',
        toolCalls: (choice.tool_calls ?? []).map(tc => ({
          id: tc.id,
          name: tc.function.name,
          args: safeParse(tc.function.arguments),
        })),
        usage: data.usage,
      }
    },
  }
}

function safeParse(text) {
  try { return JSON.parse(text || '{}') } catch { throw new Error(`工具参数不是合法 JSON: ${text}`) }
}
