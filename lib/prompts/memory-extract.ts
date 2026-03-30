export function memoryExtractSystemPrompt(): string {
  return `你只输出一个 JSON 对象（不要 markdown 围栏），表示从对话中**更新用户工程画像**的字段增量。仅包含能从对话合理推断的键；无法推断的键不要出现。
允许键：stack, packageManager, buildTool, lint, ci, goals, pendingTopics（字符串数组）, notes（字符串）。
不要编造具体版本号。若无任何可更新项，输出 {}。`;
}

export function memoryExtractUserPrompt(input: {
  previousProfileJson: string;
  lastUserMessage: string;
  assistantReply: string;
}): string {
  return `上一轮用户消息：
${input.lastUserMessage}

上一轮助手回复（节选，可能截断）：
${input.assistantReply.slice(0, 6000)}

当前已保存的 profile JSON：
${input.previousProfileJson}

请输出合并用的增量 JSON 对象。`;
}
