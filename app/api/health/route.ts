import { generateText } from "ai";
import { assertValidDeviceId, getSettings } from "@/lib/db/store";
import { createLlmModel, assertLlmConfigured } from "@/lib/llm/client";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      deviceId?: string;
      baseUrl?: string;
      model?: string;
      apiKey?: string;
    };
    if (!body.deviceId) {
      return new Response(JSON.stringify({ error: "缺少 deviceId" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    const deviceId = assertValidDeviceId(body.deviceId);
    const stored = getSettings(deviceId);
    const settings = {
      ...stored,
      baseUrl: body.baseUrl?.trim() || stored.baseUrl,
      model: body.model?.trim() || stored.model,
      apiKey:
        body.apiKey !== undefined && body.apiKey !== ""
          ? body.apiKey
          : stored.apiKey,
    };
    assertLlmConfigured(settings);
    const model = createLlmModel(settings);
    await generateText({
      model,
      prompt: "Reply with exactly: ok",
      maxOutputTokens: 8,
      temperature: 0,
    });
    return Response.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return Response.json(
      { ok: false, error: msg },
      { status: 200 },
    );
  }
}
