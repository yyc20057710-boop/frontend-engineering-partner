import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  convertToModelMessages,
  generateId,
  streamText,
  type UIMessage,
} from "ai";
import { assertValidDeviceId, getProfile, getSettings, replaceMessages } from "@/lib/db/store";
import { appendUsageEvent } from "@/lib/db/usage-store";
import type { MemoryMode, ModelPricing, TokenSource } from "@/lib/db/types";
import { analyzeIntent, buildIntentPromptSection } from "@/lib/intent/analyze";
import { quickIntentMatch } from "@/lib/intent/quick-intent";
import { createLlmModel, assertLlmConfigured } from "@/lib/llm/client";
import {
  estimatePromptTokensFromChat,
  estimateTokensFromChat,
} from "@/lib/llm/token-estimate";
import { runMemoryExtract } from "@/lib/memory/run-extract";
import {
  buildCompressedMessages,
  compressChatHistory,
} from "@/lib/memory/context-compress";
import { textFromUiMessage, uiMessagesToStored } from "@/lib/messages/map-ui";
import { buildSystemPrompt } from "@/lib/prompts/system";
import { retrieveRagContext } from "@/lib/rag/retrieve";

export const maxDuration = 60;

type MemoryExtractResult = {
  ok: boolean;
  warning?: string;
  modeApplied?: MemoryMode;
  mergedKeys?: string[];
  rejectedKeys?: string[];
};

type CompressionMeta = {
  preflightPromptTokens: number | null;
  preflightTokenizer: string | null;
  promptTokenBudget: number | null;
  completionTokenReserve: number | null;
  activated: boolean;
  strategy?: "single_pass" | "chunk_merge";
  retryCount: number;
  chunkCount: number;
};

const DEFAULT_CONTEXT_WINDOW = 128_000;
const DEFAULT_COMPLETION_RESERVE = 2_048;

function resolveContextWindow(modelName: string): number {
  const name = modelName.toLowerCase();
  if (name.includes("gpt-4.1") || name.includes("o3") || name.includes("o4")) {
    return 200_000;
  }
  if (name.includes("gpt-4o")) {
    return 128_000;
  }
  if (name.includes("gpt-3.5")) {
    return 16_000;
  }
  return DEFAULT_CONTEXT_WINDOW;
}

function isContextLengthError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  const t = msg.toLowerCase();
  return (
    t.includes("context_length_exceeded") ||
    t.includes("maximum context length") ||
    t.includes("too many tokens") ||
    t.includes("token limit")
  );
}

async function maybeCompressMessages(options: {
  model: ReturnType<typeof createLlmModel>;
  messages: UIMessage[];
  preflightOverBudget: boolean;
  compressionMeta: CompressionMeta;
}): Promise<UIMessage[]> {
  if (!options.preflightOverBudget && options.compressionMeta.activated) {
    return options.messages;
  }
  const history = options.messages.slice(0, -1);
  const compressed = await compressChatHistory({
    model: options.model,
    history,
  });
  options.compressionMeta.activated = true;
  options.compressionMeta.strategy = compressed.strategy;
  options.compressionMeta.chunkCount = compressed.chunks;
  options.compressionMeta.retryCount += 1;
  return buildCompressedMessages({
    originalMessages: options.messages,
    summary: compressed.summary,
    keepTailMessages: 4,
  });
}

function usageFromFinishEvent(event: unknown): {
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
} {
  const usage = (event as { usage?: Record<string, unknown> })?.usage ?? {};
  const promptTokens = numberOrNull(
    usage.inputTokens ?? usage.promptTokens ?? usage.prompt_tokens,
  );
  const completionTokens = numberOrNull(
    usage.outputTokens ?? usage.completionTokens ?? usage.completion_tokens,
  );
  const totalTokens = numberOrNull(usage.totalTokens ?? usage.total_tokens);
  return {
    promptTokens,
    completionTokens,
    totalTokens:
      totalTokens ??
      (promptTokens !== null && completionTokens !== null
        ? promptTokens + completionTokens
        : null),
  };
}

function isFirstOutputChunk(event: unknown): boolean {
  const chunkType = (event as { chunk?: { type?: string } })?.chunk?.type;
  if (!chunkType) return false;
  return chunkType !== "start" && chunkType !== "finish";
}

function numberOrNull(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toFixedOrNull(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  return Number(value.toFixed(2));
}

function computeEstimatedCost(
  pricing: ModelPricing | null | undefined,
  promptTokens: number | null,
  completionTokens: number | null,
): { estimatedCost: number | null; currency: string | null } {
  if (!pricing || promptTokens === null || completionTokens === null) {
    return { estimatedCost: null, currency: null };
  }
  const cost =
    (promptTokens / 1_000_000) * pricing.promptPer1M +
    (completionTokens / 1_000_000) * pricing.completionPer1M;
  return {
    estimatedCost: toFixedOrNull(cost),
    currency: pricing.currency || "USD",
  };
}

function resolveTokenUsage(options: {
  finishEvent: unknown;
  system: string;
  messages: UIMessage[];
  assistantText: string;
}): {
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  tokenSource: TokenSource;
  tokenizer: string | null;
} {
  const providerUsage = usageFromFinishEvent(options.finishEvent);
  if (
    providerUsage.promptTokens !== null &&
    providerUsage.completionTokens !== null &&
    providerUsage.totalTokens !== null
  ) {
    return {
      ...providerUsage,
      tokenSource: "provider_actual",
      tokenizer: null,
    };
  }
  const estimated = estimateTokensFromChat({
    system: options.system,
    messages: options.messages,
    assistantText: options.assistantText,
  });
  return {
    promptTokens: estimated.promptTokens,
    completionTokens: estimated.completionTokens,
    totalTokens: estimated.totalTokens,
    tokenSource: "local_estimate",
    tokenizer: estimated.tokenizer,
  };
}

function shortCircuitResponse(options: {
  deviceId: string;
  turnId: string;
  startedAt: number;
  settingsModel: string;
  userMessage: string;
  messages: UIMessage[];
  reply: string;
  onFinish: (
    finalMessages: UIMessage[],
    assistantText: string,
  ) => Promise<MemoryExtractResult | null>;
  compressionMeta?: CompressionMeta;
}) {
  const assistantPartId = generateId();
  const stream = createUIMessageStream({
    originalMessages: options.messages,
    execute: ({ writer }) => {
      writer.write({ type: "start" });
      writer.write({ type: "text-start", id: assistantPartId });
      writer.write({ type: "text-delta", id: assistantPartId, delta: options.reply });
      writer.write({ type: "text-end", id: assistantPartId });
      writer.write({ type: "finish", finishReason: "stop" });
    },
    onFinish: async ({ messages: finalMessages, responseMessage }) => {
      const assistantText = textFromUiMessage(responseMessage);
      const memoryResult = await options.onFinish(finalMessages, assistantText);
      const latencyMs = Date.now() - options.startedAt;
      appendUsageEvent({
        eventId: crypto.randomUUID(),
        turnId: options.turnId,
        deviceId: options.deviceId,
        model: options.settingsModel,
        requestMode: "non_streaming",
        isStreaming: false,
        path: "chat_quick_intent",
        timestamp: new Date().toISOString(),
        latencyMs,
        ttftMs: latencyMs,
        tpotMs: null,
        promptTokens: null,
        completionTokens: null,
        totalTokens: null,
        tokenSource: "not_available",
        tokenizer: null,
        estimatedCost: null,
        currency: null,
        userMessage: options.userMessage,
        assistantMessage: assistantText,
        profileUpdate: {
          executed: Boolean(memoryResult),
          ok: memoryResult?.ok ?? true,
          modeApplied: memoryResult?.modeApplied,
          mergedKeys: memoryResult?.mergedKeys ?? [],
          rejectedKeys: memoryResult?.rejectedKeys ?? [],
          warning: memoryResult?.warning,
        },
        contextCompression: options.compressionMeta,
      });
    },
  });

  return createUIMessageStreamResponse({ stream });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      messages?: UIMessage[];
      deviceId?: string;
    };
    const deviceId = body.deviceId;
    const messages = body.messages;
    if (!deviceId || !Array.isArray(messages)) {
      return new Response(JSON.stringify({ error: "缺少 deviceId 或 messages" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    assertValidDeviceId(deviceId);

    const settings = getSettings(deviceId);
    const turnId = crypto.randomUUID();
    const startedAt = Date.now();

    const profile = getProfile(deviceId);
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    const lastUserText = lastUser ? textFromUiMessage(lastUser) : "";
    const quickIntent = quickIntentMatch(lastUserText);
    if (quickIntent?.bypassLlm) {
      try {
        return shortCircuitResponse({
          deviceId,
          turnId,
          startedAt,
          settingsModel: settings.model,
          userMessage: lastUserText,
          messages,
          reply: quickIntent.reply,
          onFinish: async (finalMessages, assistantText) => {
            const stored = uiMessagesToStored(finalMessages);
            if (stored.length > 0) {
              replaceMessages(deviceId, stored);
            }
            let memoryResult: MemoryExtractResult | null = null;
            if (quickIntent.shouldRunMemoryExtract) {
              memoryResult = await runMemoryExtract(
                deviceId,
                lastUserText,
                assistantText,
              );
            }
            console.info("chat quick-intent short-circuit", {
              deviceId,
              kind: quickIntent.kind,
              confidence: quickIntent.confidence,
              templateId: quickIntent.templateId,
              segmentIndexes: quickIntent.segmentIndexes,
              isHighRisk: quickIntent.isHighRisk,
              bypassLlm: true,
            });
            return memoryResult;
          },
        });
      } catch (err) {
        console.error("chat quick-intent short-circuit failed, fallback to llm", err);
      }
    }

    const intent = analyzeIntent(lastUserText);
    assertLlmConfigured(settings);
    const rag = await retrieveRagContext(lastUserText);
    const system =
      buildSystemPrompt(profile) +
      `\n\n${buildIntentPromptSection(intent)}` +
      (rag ? `\n\n## 可选参考资料（RAG 检索结果）\n${rag}` : "");

    const model = createLlmModel(settings);
    const completionTokenReserve = DEFAULT_COMPLETION_RESERVE;
    const promptTokenBudget = resolveContextWindow(settings.model) - completionTokenReserve;
    const preflightEstimate = estimatePromptTokensFromChat({
      system,
      messages,
    });
    const compressionMeta: CompressionMeta = {
      preflightPromptTokens: preflightEstimate.promptTokens,
      preflightTokenizer: preflightEstimate.tokenizer,
      promptTokenBudget,
      completionTokenReserve,
      activated: false,
      retryCount: 0,
      chunkCount: 0,
    };
    let requestMessages = messages;
    if (preflightEstimate.promptTokens > promptTokenBudget) {
      requestMessages = await maybeCompressMessages({
        model,
        messages: requestMessages,
        preflightOverBudget: true,
        compressionMeta,
      });
    }

    const toCoreMessages = async (input: UIMessage[]) =>
      convertToModelMessages(
        input.map((m) => {
          const { id, ...rest } = m;
          void id;
          return rest;
        }),
      );

    let coreMessages: Awaited<ReturnType<typeof convertToModelMessages>>;
    try {
      coreMessages = await toCoreMessages(requestMessages);
    } catch (error) {
      if (!isContextLengthError(error)) throw error;
      requestMessages = await maybeCompressMessages({
        model,
        messages: requestMessages,
        preflightOverBudget: false,
        compressionMeta,
      });
      coreMessages = await toCoreMessages(requestMessages);
    }

    let firstDeltaAt: number | null = null;
    let result;
    try {
      result = streamText({
        model,
        system,
        messages: coreMessages,
        onChunk: async (event) => {
          if (firstDeltaAt === null && isFirstOutputChunk(event)) {
            firstDeltaAt = Date.now();
          }
        },
      });
    } catch (error) {
      if (!isContextLengthError(error)) throw error;
      requestMessages = await maybeCompressMessages({
        model,
        messages: requestMessages,
        preflightOverBudget: false,
        compressionMeta,
      });
      coreMessages = await toCoreMessages(requestMessages);
      result = streamText({
        model,
        system,
        messages: coreMessages,
        onChunk: async (event) => {
          if (firstDeltaAt === null && isFirstOutputChunk(event)) {
            firstDeltaAt = Date.now();
          }
        },
      });
    }

    const streamResponseOptions = {
      originalMessages: messages,
      onFinish: async (event: unknown) => {
        try {
          const finishEvent = event as {
            messages: UIMessage[];
            responseMessage: UIMessage;
          };
          const finalMessages = finishEvent.messages;
          const responseMessage = finishEvent.responseMessage;
          const assistantText = textFromUiMessage(responseMessage);
          const stored = uiMessagesToStored(finalMessages);
          if (stored.length > 0) {
            replaceMessages(deviceId, stored);
          }
          const memoryResult = await runMemoryExtract(
            deviceId,
            lastUserText,
            assistantText,
          );
          const latencyMs = Date.now() - startedAt;
          const ttftMs = firstDeltaAt === null ? null : firstDeltaAt - startedAt;
          const {
            promptTokens,
            completionTokens,
            totalTokens,
            tokenSource,
            tokenizer,
          } = resolveTokenUsage({
            finishEvent: finishEvent,
            system,
            messages: requestMessages,
            assistantText,
          });
          const tpotMs =
            completionTokens && completionTokens > 0 && ttftMs !== null
              ? toFixedOrNull((latencyMs - ttftMs) / completionTokens)
              : null;
          const { estimatedCost, currency } = computeEstimatedCost(
            settings.modelPricing,
            promptTokens,
            completionTokens,
          );
          appendUsageEvent({
            eventId: crypto.randomUUID(),
            turnId,
            deviceId,
            model: settings.model,
            requestMode: "streaming",
            isStreaming: true,
            path: "chat_llm",
            timestamp: new Date().toISOString(),
            latencyMs,
            ttftMs,
            tpotMs,
            promptTokens,
            completionTokens,
            totalTokens,
            tokenSource,
            tokenizer,
            estimatedCost,
            currency,
            userMessage: lastUserText,
            assistantMessage: assistantText,
            profileUpdate: {
              executed: true,
              ok: memoryResult.ok,
              modeApplied: memoryResult.modeApplied,
              mergedKeys: memoryResult.mergedKeys ?? [],
              rejectedKeys: memoryResult.rejectedKeys ?? [],
              warning: memoryResult.warning,
            },
            contextCompression: compressionMeta,
          });
          console.info("chat intent-meta", {
            deviceId,
            intentLabel: intent.intentLabel,
            intentConfidence: intent.intentConfidence,
            slots: intent.slots,
            path: "llm_stream",
          });
        } catch (err) {
          console.error("chat onFinish persist/memory:", err);
        }
      },
    } as never;
    return result.toUIMessageStreamResponse(streamResponseOptions);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (isContextLengthError(e)) {
      return new Response(
        JSON.stringify({
          error:
            "上下文长度仍超过模型限制，已尝试自动压缩。请精简输入或切换更大上下文模型。",
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        },
      );
    }
    return new Response(JSON.stringify({ error: msg }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
}
