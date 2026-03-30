import { assertValidDeviceId } from "@/lib/db/store";
import { runMemoryExtract } from "@/lib/memory/run-extract";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      deviceId?: string;
      lastUserMessage?: string;
      assistantReply?: string;
    };
    if (
      !body.deviceId ||
      typeof body.lastUserMessage !== "string" ||
      typeof body.assistantReply !== "string"
    ) {
      return new Response(
        JSON.stringify({ error: "缺少 deviceId、lastUserMessage 或 assistantReply" }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }
    const deviceId = assertValidDeviceId(body.deviceId);
    const result = await runMemoryExtract(
      deviceId,
      body.lastUserMessage,
      body.assistantReply,
    );
    return Response.json(result);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return new Response(JSON.stringify({ error: msg }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
}
