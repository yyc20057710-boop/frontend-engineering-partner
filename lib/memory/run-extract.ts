import { generateText } from "ai";
import { getProfile, getSettings, saveProfile } from "@/lib/db/store";
import { createLlmModel, assertLlmConfigured } from "@/lib/llm/client";
import { mergeProfileJson } from "@/lib/memory/merge";
import {
  memoryExtractSystemPrompt,
  memoryExtractUserPrompt,
} from "@/lib/prompts/memory-extract";

function parseJsonFromModel(raw: string): unknown {
  let t = raw.trim();
  if (t.startsWith("```")) {
    t = t
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```\s*$/i, "")
      .trim();
  }
  return JSON.parse(t) as unknown;
}

export async function runMemoryExtract(
  deviceId: string,
  lastUserMessage: string,
  assistantReply: string,
): Promise<{
  ok: boolean;
  warning?: string;
  modeApplied?: "off" | "merge" | "strict";
  mergedKeys?: string[];
  rejectedKeys?: string[];
}> {
  const settings = getSettings(deviceId);
  if (settings.memoryMode === "off") {
    return { ok: true, modeApplied: "off", mergedKeys: [], rejectedKeys: [] };
  }
  try {
    assertLlmConfigured(settings);
  } catch {
    return { ok: false, warning: "跳过记忆：未配置 API Key" };
  }

  const profile = getProfile(deviceId);
  const model = createLlmModel(settings);

  const { text } = await generateText({
    model,
    system: memoryExtractSystemPrompt(),
    prompt: memoryExtractUserPrompt({
      previousProfileJson: JSON.stringify(profile),
      lastUserMessage,
      assistantReply,
    }),
    temperature: 0.2,
    maxOutputTokens: 1024,
  });

  let parsed: unknown;
  try {
    parsed = parseJsonFromModel(text);
  } catch {
    return { ok: false, warning: "记忆 JSON 解析失败" };
  }

  const { profile: next, warning, modeApplied, mergedKeys, rejectedKeys } = mergeProfileJson(
    profile,
    parsed,
    settings.memoryMode,
  );
  saveProfile(deviceId, next);
  return {
    ok: true,
    warning,
    modeApplied,
    mergedKeys,
    rejectedKeys,
  };
}
