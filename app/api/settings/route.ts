import {
  assertValidDeviceId,
  getProfile,
  getSettings,
  saveSettings,
} from "@/lib/db/store";
import type { MemoryMode, ModelPricing } from "@/lib/db/types";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const deviceId = searchParams.get("deviceId");
    if (!deviceId) {
      return new Response(JSON.stringify({ error: "缺少 deviceId" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    assertValidDeviceId(deviceId);
    const settings = getSettings(deviceId);
    const profile = getProfile(deviceId);
    return Response.json({
      settings: {
        baseUrl: settings.baseUrl,
        model: settings.model,
        memoryMode: settings.memoryMode,
        hasApiKey: Boolean(settings.apiKey?.trim()),
        modelPricing: settings.modelPricing ?? null,
      },
      profile,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return new Response(JSON.stringify({ error: msg }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      deviceId?: string;
      baseUrl?: string;
      model?: string;
      apiKey?: string;
      memoryMode?: MemoryMode;
      modelPricing?: ModelPricing | null;
    };
    if (!body.deviceId) {
      return new Response(JSON.stringify({ error: "缺少 deviceId" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    const deviceId = assertValidDeviceId(body.deviceId);
    const modes: MemoryMode[] = ["off", "merge", "strict"];
    const memoryMode =
      body.memoryMode && modes.includes(body.memoryMode)
        ? body.memoryMode
        : undefined;

    saveSettings(deviceId, {
      baseUrl: body.baseUrl,
      model: body.model,
      apiKey: body.apiKey,
      memoryMode,
      modelPricing: body.modelPricing,
    });

    const settings = getSettings(deviceId);
    return Response.json({
      ok: true,
      settings: {
        baseUrl: settings.baseUrl,
        model: settings.model,
        memoryMode: settings.memoryMode,
        hasApiKey: Boolean(settings.apiKey?.trim()),
        modelPricing: settings.modelPricing ?? null,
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
