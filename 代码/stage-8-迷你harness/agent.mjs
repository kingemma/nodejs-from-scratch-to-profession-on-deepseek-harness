// 第 8 关 · Agent 循环：整个 Harness 的心脏
// 对应 packages/core/agent-loop/src/agent.ts 里的 ReactLoopAgent（700 行 → 这里 60 行）
//
// 一个"轮次(turn)"由若干"步骤(step)"组成；一个步骤 = 一次模型请求 + 它要求的工具调用。
// 循环的终止条件：模型不再要求调用工具。

export async function runAgent({ session, model, tools, userText, maxSteps = 8, signal }) {
  await session.append({ type: 'turn/start' })
  await session.append({ type: 'user/message', text: userText })

  for (let step = 0; step < maxSteps; step++) {
    // 1) 组装上下文：每步都从日志重新推导，而不是维护一个可变数组
    const messages = session.deriveMessages()
    await session.append({ type: 'step/start', step })

    // 2) 请求模型
    const response = await model.generate({ messages, tools: tools.schemas(), signal })

    // 3) 没有工具调用 → 收工
    if (!response.toolCalls?.length) {
      await session.append({ type: 'assistant/message', text: response.text })
      await session.append({ type: 'step/end', step, reason: 'completed' })
      await session.append({ type: 'turn/end', reason: 'completed' })
      return response.text
    }

    // 4) 有工具调用 → 记录 assistant 消息，然后逐个执行
    await session.append({ type: 'assistant/message', text: response.text, toolCalls: response.toolCalls })

    for (const call of response.toolCalls) {
      await session.append({ type: 'tool/call', toolCallId: call.id, name: call.name, args: call.args })
      const output = await tools.execute(call.name, call.args)      // 工具失败也返回结果，不抛
      await session.append({ type: 'tool/result', toolCallId: call.id, output })
    }

    await session.append({ type: 'step/end', step, reason: 'tools-completed' })
    // 5) 回到循环开头：带着工具结果再问一次模型
  }

  await session.append({ type: 'turn/end', reason: 'max-steps' })
  throw new Error(`超过最大步数 ${maxSteps}，可能是模型陷入了工具循环`)
}
