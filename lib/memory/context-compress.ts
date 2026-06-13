import { generateText, type UIMessage } from "ai";
import { textFromUiMessage } from "@/lib/messages/map-ui";

const COMPRESS_MAX_OUTPUT_TOKENS = 1200;

function toTranscript(messages: UIMessage[]): string {
  return messages
    .map((message, index) => {
      const text = textFromUiMessage(message).trim();
      return `#${index + 1} [${message.role}]\n${text || "(empty)"}`;
    })
    .join("\n\n");
}

function chunkMessages(messages: UIMessage[], chunkSize: number): UIMessage[][] {
  const out: UIMessage[][] = [];
  for (let i = 0; i < messages.length; i += chunkSize) {
    out.push(messages.slice(i, i + chunkSize));
  }
  return out;
}

function compressSystemPrompt() {
  return [
    "你是对话压缩器。目标：将历史对话压缩为可被后续模型继续使用的上下文。",
    "输出必须是简体中文纯文本，不要 markdown，不要代码块。",
    "必须保留：用户目标、硬性约束、关键决策、已尝试方案、失败原因、待解决问题、关键事实。",
    "禁止编造信息；不确定项请标记“未知”。",
  ].join("\n");
}

function compressUserPrompt(transcript: string) {
  return [
    "请压缩以下历史对话：",
    "",
    transcript,
    "",
    "请按以下结构输出：",
    "1) 当前目标",
    "2) 硬性约束",
    "3) 已确认结论",
    "4) 已尝试与结果",
    "5) 待解决问题",
  ].join("\n");
}

async function summarizeTranscript(options: {
  model: ReturnType<typeof import("@/lib/llm/client").createLlmModel>;
  transcript: string;
  maxOutputTokens?: number;
}): Promise<string> {
  const { text } = await generateText({
    model: options.model,
    system: compressSystemPrompt(),
    prompt: compressUserPrompt(options.transcript),
    temperature: 0.1,
    maxOutputTokens: options.maxOutputTokens ?? COMPRESS_MAX_OUTPUT_TOKENS,
  });
  return text.trim();
}

export async function compressChatHistory(options: {
  model: ReturnType<typeof import("@/lib/llm/client").createLlmModel>;
  history: UIMessage[];
  chunkSize?: number;
}): Promise<{
  summary: string;
  strategy: "single_pass" | "chunk_merge";
  chunks: number;
}> {
  const history = options.history.filter((m) => m.role === "user" || m.role === "assistant");
  if (history.length === 0) {
    return { summary: "", strategy: "single_pass", chunks: 0 };
  }

  try {
    const summary = await summarizeTranscript({
      model: options.model,
      transcript: toTranscript(history),
    });
    if (summary) {
      return { summary, strategy: "single_pass", chunks: 1 };
    }
  } catch {
    // fallback to chunk strategy
  }

  const chunkSize = Math.max(4, options.chunkSize ?? 10);
  const chunks = chunkMessages(history, chunkSize);
  const partials: string[] = [];
  for (const chunk of chunks) {
    const partial = await summarizeTranscript({
      model: options.model,
      transcript: toTranscript(chunk),
      maxOutputTokens: 700,
    });
    if (partial) partials.push(partial);
  }
  const mergedInput = partials
    .map((text, idx) => `分段摘要 ${idx + 1}:\n${text}`)
    .join("\n\n");
  const merged = await summarizeTranscript({
    model: options.model,
    transcript: mergedInput,
    maxOutputTokens: COMPRESS_MAX_OUTPUT_TOKENS,
  });
  return {
    summary: merged.trim(),
    strategy: "chunk_merge",
    chunks: chunks.length,
  };
}

export function buildCompressedMessages(options: {
  originalMessages: UIMessage[];
  summary: string;
  keepTailMessages?: number;
}): UIMessage[] {
  const keepTailMessages = Math.max(2, options.keepTailMessages ?? 4);
  const compressedSummaryMessage: UIMessage = {
    id: crypto.randomUUID(),
    role: "system",
    parts: [
      {
        type: "text",
        text: `历史对话压缩摘要（供续写上下文使用）：\n${options.summary || "无"}`,
      },
    ],
  };
  const tail = options.originalMessages.slice(-keepTailMessages);
  return [compressedSummaryMessage, ...tail];
}
