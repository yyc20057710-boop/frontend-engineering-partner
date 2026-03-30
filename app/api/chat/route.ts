import {
  convertToModelMessages,
  streamText,
  type UIMessage,
} from "ai";
import { assertValidDeviceId, getProfile, getSettings, replaceMessages } from "@/lib/db/store";
import { createLlmModel, assertLlmConfigured } from "@/lib/llm/client";
import { runMemoryExtract } from "@/lib/memory/run-extract";
import { textFromUiMessage, uiMessagesToStored } from "@/lib/messages/map-ui";
import { buildSystemPrompt } from "@/lib/prompts/system";
import { retrieveRagContext } from "@/lib/rag/retrieve";

export const maxDuration = 60;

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
    assertLlmConfigured(settings);

    const profile = getProfile(deviceId);
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    const lastUserText = lastUser ? textFromUiMessage(lastUser) : "";
    const rag = await retrieveRagContext(lastUserText);
    const system =
      buildSystemPrompt(profile) +
      (rag ? `\n\n## 可选参考资料（RAG 占位，可后续接入）\n${rag}` : "");

    const model = createLlmModel(settings);
    const coreMessages = await convertToModelMessages(
      messages.map((m) => {
        const { id, ...rest } = m;
        void id;
        return rest;
      }),
    );

    const result = streamText({
      model,
      system,
      messages: coreMessages,
    });

    return result.toUIMessageStreamResponse({
      originalMessages: messages,
      onFinish: async ({ messages: finalMessages, responseMessage }) => {
        try {
          const assistantText = textFromUiMessage(responseMessage);
          const stored = uiMessagesToStored(finalMessages);
          if (stored.length > 0) {
            replaceMessages(deviceId, stored);
          }
          await runMemoryExtract(deviceId, lastUserText, assistantText);
        } catch (err) {
          console.error("chat onFinish persist/memory:", err);
        }
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return new Response(JSON.stringify({ error: msg }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
}
