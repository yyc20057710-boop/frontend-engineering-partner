import { assertValidDeviceId, getMessages } from "@/lib/db/store";
import { storedToUiMessage } from "@/lib/messages/stored-to-ui";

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
    const list = getMessages(deviceId).map(storedToUiMessage);
    return Response.json({ messages: list });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return new Response(JSON.stringify({ error: msg }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
}
