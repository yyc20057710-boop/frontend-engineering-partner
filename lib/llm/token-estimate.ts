import { getEncoding } from "js-tiktoken";
import type { UIMessage } from "ai";
import { isTextUIPart } from "ai";

const CL100K = "cl100k_base";

function textFromUiMessage(message: UIMessage): string {
  return message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("");
}

function serializePrompt(system: string, messages: UIMessage[]): string {
  const lines: string[] = [];
  if (system.trim()) {
    lines.push("[system]");
    lines.push(system.trim());
  }
  for (const message of messages) {
    lines.push(`[${message.role}]`);
    lines.push(textFromUiMessage(message));
  }
  return lines.join("\n");
}

export function estimatePromptTokensFromChat(params: {
  system: string;
  messages: UIMessage[];
}): {
  promptTokens: number;
  tokenizer: string;
} {
  const promptText = serializePrompt(params.system, params.messages);
  return {
    promptTokens: countByCl100k(promptText),
    tokenizer: CL100K,
  };
}

function countByCl100k(text: string): number {
  if (!text) return 0;
  const enc = getEncoding(CL100K);
  const tokens = enc.encode(text);
  return tokens.length;
}

export function estimateTokensFromChat(params: {
  system: string;
  messages: UIMessage[];
  assistantText: string;
}): {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  tokenizer: string;
} {
  const { promptTokens } = estimatePromptTokensFromChat({
    system: params.system,
    messages: params.messages,
  });
  const completionTokens = countByCl100k(params.assistantText);
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    tokenizer: CL100K,
  };
}
