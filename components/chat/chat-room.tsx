"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, isTextUIPart, type UIMessage } from "ai";
import Link from "next/link";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { getOrCreateDeviceId } from "@/lib/device-id";
import { MarkdownBody } from "./markdown-body";

function textFromParts(m: UIMessage): string {
  return m.parts
    .filter(isTextUIPart)
    .map((p) => p.text)
    .join("");
}

type StoredMessageDto = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
};

function storedDtoToUi(m: StoredMessageDto): UIMessage {
  return {
    id: m.id,
    role: m.role === "system" ? "assistant" : m.role,
    parts: [{ type: "text", text: m.content, state: "done" }],
  };
}

const ChatMessageItem = memo(function ChatMessageItem({
  role,
  content,
}: {
  role: UIMessage["role"];
  content: string;
}) {
  const isUser = role === "user";
  return (
    <article
      className={
        isUser
          ? "ml-8 rounded-lg bg-zinc-100 p-3 dark:bg-zinc-900"
          : "mr-4 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"
      }
    >
      <p className="mb-1 text-xs font-medium text-zinc-500">
        {isUser ? "你" : "助手"}
      </p>
      <MarkdownBody content={content} />
    </article>
  );
});

export function ChatRoom() {
  const [deviceId, setDeviceId] = useState("");
  const [bootError, setBootError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const booted = useRef(false);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        body: () => ({ deviceId: getOrCreateDeviceId() }),
      }),
    [],
  );

  const { messages, sendMessage, status, setMessages, error, clearError } =
    useChat({
      transport,
    });

  const busy = status === "streaming" || status === "submitted";

  const scrollViewportRef = useRef<HTMLDivElement | null>(null);
  const scrollToBottomRafRef = useRef(0);
  /** 本轮从提交到生成结束：用户若在 busy 时滚轮，则本段不再自动跟底 */
  const skipAutoScrollThisGeneration = useRef(false);
  const prevBusyForScroll = useRef(false);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  /** 须在「滚到底」的 layout effect 之前执行：新一轮生成开始时恢复跟滚 */
  useLayoutEffect(() => {
    if (busy && !prevBusyForScroll.current) {
      skipAutoScrollThisGeneration.current = false;
    }
    prevBusyForScroll.current = busy;
  }, [busy]);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    const tryAttach = () => {
      const el = scrollViewportRef.current;
      if (cancelled) return;
      if (!el) {
        requestAnimationFrame(tryAttach);
        return;
      }
      const onWheel = () => {
        if (busyRef.current) {
          skipAutoScrollThisGeneration.current = true;
        }
      };
      el.addEventListener("wheel", onWheel, { passive: true });
      cleanup = () => el.removeEventListener("wheel", onWheel);
    };

    tryAttach();
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  useLayoutEffect(() => {
    const el = scrollViewportRef.current;
    if (!el || skipAutoScrollThisGeneration.current) return;

    const run = () => {
      el.scrollTop = el.scrollHeight;
    };
    run();
    cancelAnimationFrame(scrollToBottomRafRef.current);
    scrollToBottomRafRef.current = requestAnimationFrame(() => {
      scrollToBottomRafRef.current = 0;
      run();
    });

    return () => {
      cancelAnimationFrame(scrollToBottomRafRef.current);
    };
  }, [messages, busy]);

  const bootstrap = useCallback(async () => {
    const id = getOrCreateDeviceId();
    setDeviceId(id);
    setBootError(null);
    try {
      const r = await fetch(`/api/messages?deviceId=${encodeURIComponent(id)}`);
      const j = (await r.json()) as {
        messages?: UIMessage[];
        error?: string;
      };
      if (!r.ok) throw new Error(j.error || "加载消息失败");
      const loaded = j.messages ?? [];
      if (loaded.length > 0) {
        setMessages(loaded);
      } else {
        const gr = await fetch("/api/greeting", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId: id }),
        });
        const gj = (await gr.json()) as {
          skipped?: boolean;
          message?: StoredMessageDto;
          error?: string;
        };
        if (!gr.ok) throw new Error(gj.error || "开场请求失败");
        if (!gj.skipped && gj.message) {
          setMessages([storedDtoToUi(gj.message)]);
        }
      }
    } catch (e) {
      setBootError(e instanceof Error ? e.message : String(e));
    }
  }, [setMessages]);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void bootstrap();
  }, [bootstrap]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = input.trim();
    if (!t || busy) return;
    clearError();
    setInput("");
    void sendMessage({ text: t });
  };

  return (
    <div className="mx-auto flex h-[100dvh] max-w-3xl flex-col gap-3 p-4">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <div>
          <h1 className="text-lg font-semibold">前端工程搭档</h1>
          <p className="text-xs text-zinc-500">
            DevEx 对话助手 · 设备 ID 已保存在本机浏览器
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/analytics">分析</Link>
          </Button>
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/settings">设置</Link>
          </Button>
        </div>
      </header>

      {bootError ? (
        <div
          className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
          role="alert"
        >
          <p className="font-medium">启动未完成</p>
          <p className="mt-1">{bootError}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => {
              booted.current = false;
              void bootstrap();
            }}
          >
            重试
          </Button>
        </div>
      ) : null}

      <ScrollArea
        viewportRef={scrollViewportRef}
        className="min-h-0 flex-1 rounded-xl border border-zinc-200 dark:border-zinc-800 block"
      >
        <div className="space-y-4 p-4">
          {messages.map((m, index) => {
            const key = m.id?.trim() ? m.id : `msg-${index}`;
            return (
              <ChatMessageItem
                key={key}
                role={m.role}
                content={textFromParts(m)}
              />
            );
          })}
          {busy ? (
            <p className="text-sm text-zinc-500" aria-live="polite">
              正在回复…
            </p>
          ) : null}
        </div>
      </ScrollArea>

      {error ? (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {error.message}
        </p>
      ) : null}

      <form
        onSubmit={onSubmit}
        className="flex shrink-0 flex-col gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800"
      >
        <label htmlFor="chat-input" className="sr-only">
          输入消息
        </label>
        <Textarea
          id="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="描述你的技术栈、目标或卡点…（Enter 发送，Shift+Enter 换行）"
          rows={3}
          disabled={busy || !deviceId}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSubmit(e);
            }
          }}
        />
        <Button type="submit" disabled={busy || !deviceId}>
          发送
        </Button>
      </form>
    </div>
  );
}
