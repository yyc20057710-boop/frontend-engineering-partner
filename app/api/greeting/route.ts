import { generateText } from "ai";
import {
  appendMessages,
  assertValidDeviceId,
  getMessages,
  getProfile,
  getSettings,
} from "@/lib/db/store";
import { createLlmModel, assertLlmConfigured } from "@/lib/llm/client";
import type { StoredMessage } from "@/lib/db/types";
import { greetingUserPrompt } from "@/lib/prompts/greeting";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { deviceId?: string; force?: boolean };
    if (!body.deviceId) {
      return new Response(JSON.stringify({ error: "缺少 deviceId" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    const deviceId = assertValidDeviceId(body.deviceId);
    const existing = getMessages(deviceId);
    if (existing.length > 0 && !body.force) {
      return Response.json({ skipped: true as const });
    }

    const settings = getSettings(deviceId);
    const profile = getProfile(deviceId);

    let content: string;
    try {
      assertLlmConfigured(settings);
      const model = createLlmModel(settings);
      const { text } = await generateText({
        model,
        system:
          "你是「前端工程搭档」。只输出助手要说的正文，不要标题或角色前缀。",
        prompt: greetingUserPrompt(profile),
        temperature: 0.7,
        maxOutputTokens: 512,
      });
      content = text.trim();
    } catch {
      content =
        "你好，我是前端工程搭档，可以帮你梳理 ESLint/Prettier、Vite 与最小 CI 等工程问题。我还不知道你的技术栈——请到右上角「设置」配置模型 API（Base URL / Key / 模型名），然后告诉我你们用的框架和当前目标。";
    }

    const msg: StoredMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content,
      createdAt: new Date().toISOString(),
    };
    appendMessages(deviceId, [msg]);
    return Response.json({ skipped: false as const, message: msg });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return new Response(JSON.stringify({ error: msg }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
}
