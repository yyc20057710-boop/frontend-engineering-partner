import type { UIMessage } from "ai";
import type { StoredMessage } from "@/lib/db/types";

export function storedToUiMessage(m: StoredMessage): UIMessage {
  return {
    id: m.id,
    role: m.role,
    parts: [{ type: "text", text: m.content, state: "done" }],
  };
}
