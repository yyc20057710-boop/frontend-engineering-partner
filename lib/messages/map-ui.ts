import { isTextUIPart, type UIMessage } from "ai";
import type { StoredMessage } from "@/lib/db/types";

export function textFromUiMessage(m: UIMessage): string {
  return m.parts
    .filter(isTextUIPart)
    .map((p) => p.text)
    .join("");
}

export function uiMessagesToStored(messages: UIMessage[]): StoredMessage[] {
  const out: StoredMessage[] = [];
  for (const m of messages) {
    if (m.role !== "user" && m.role !== "assistant") continue;
    const content = textFromUiMessage(m).trim();
    if (!content) continue;
    out.push({
      id: m.id,
      role: m.role,
      content,
      createdAt: new Date().toISOString(),
    });
  }
  return out;
}
