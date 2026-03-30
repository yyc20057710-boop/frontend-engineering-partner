import { createOpenAI } from "@ai-sdk/openai";
import type { UserSettings } from "@/lib/db/types";

export function createLlmModel(settings: UserSettings) {
  const baseURL = settings.baseUrl.replace(/\/$/, "");
  const openai = createOpenAI({
    baseURL,
    apiKey: settings.apiKey || "missing-key",
  });
  // AI SDK 6：`openai(model)` 走 OpenAI Responses API（/v1/responses）；
  // 硅基流动等仅兼容 Chat Completions，必须用 `.chat()` → /v1/chat/completions。
  return openai.chat(settings.model);
}

export function assertLlmConfigured(settings: UserSettings): void {
  if (!settings.apiKey?.trim()) {
    throw new Error(
      "未配置 API Key：请在设置页填写，或配置环境变量 OPENAI_API_KEY。",
    );
  }
}
