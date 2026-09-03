"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, isTextUIPart, type UIMessage } from "ai";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { getOrCreateDeviceId } from "@/lib/device-id";
import { cn } from "@/lib/utils";
import { MarkdownBody } from "./markdown-body";

const DEMO_PROFILE_STEP_LABEL = "演示步骤1";
const DEMO_CI_STEP_LABEL = "演示步骤2";

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function buildDemoProfilePrompt() {
  const demoBatch = new Date().toLocaleString("zh-CN", { hour12: false });
  return `【${DEMO_PROFILE_STEP_LABEL}：建立工程档案】我们是 3 人课程小组，项目用 React 19 + TypeScript + Next.js，包管理用 npm，目前还没有 CI，目标是结项前统一 ESLint/Prettier 代码规范。本轮演示批次：${demoBatch}。请先把这些信息作为工程档案记住，并把“结项演示前完成 CI 验证（${demoBatch}）”作为待续话题。然后只给出最优先的下一步。`;
}

const DEMO_CI_PROMPT = `【${DEMO_CI_STEP_LABEL}：复用记忆生成 CI】按我们现在的栈，直接给我一份最小 GitHub Actions CI，并说明它如何覆盖 lint、typecheck 和 build。`;

async function waitForDemoProfileAnalytics(deviceId: string) {
  for (let i = 0; i < 8; i += 1) {
    try {
      const res = await fetch(
        `/api/analytics?deviceId=${encodeURIComponent(deviceId)}&range=7d&mode=all`,
      );
      const json = (await res.json()) as {
        turnTimeline?: Array<{ userMessage?: string }>;
      };
      const ready = json.turnTimeline?.some((turn) =>
        turn.userMessage?.includes(DEMO_PROFILE_STEP_LABEL),
      );
      if (ready) return;
    } catch {
      // Keep the demo moving even if this readiness check fails.
    }
    await sleep(350);
  }
}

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

const demoSteps = [
  "建立工程档案",
  "复用记忆生成 CI",
  "打开看板验证写入",
];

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
      className={cn(
        "flex gap-3 rounded-[1.5rem] border p-3 shadow-[0_16px_34px_rgba(24,30,42,0.08)] backdrop-blur-md transition-transform duration-150 md:p-4",
        isUser
          ? "ml-auto max-w-[86%] border-[color:var(--accent)]/20 bg-[color:var(--accent-soft)]"
          : "mr-auto max-w-[90%] border-[color:var(--border-soft)] bg-white/58 dark:bg-white/6",
      )}
    >
      <div
        className={cn(
          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl text-[11px] font-semibold md:h-9 md:w-9",
          isUser
            ? "bg-[color:var(--accent)] text-white"
            : "bg-[color:var(--accent-warm-soft)] text-[color:var(--accent-warm)]",
        )}
      >
        {isUser ? "你" : "AI"}
      </div>
      <div className="min-w-0 flex-1">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[color:var(--muted)]">
          {isUser ? "发起需求" : "工程搭档"}
        </p>
        <MarkdownBody content={content} />
      </div>
    </article>
  );
});

export function ChatRoom() {
  const router = useRouter();
  const [deviceId, setDeviceId] = useState("");
  const [bootError, setBootError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [demoRunning, setDemoRunning] = useState(false);
  const [demoStep, setDemoStep] = useState<string | null>(null);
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
  const hasMessages = messages.length > 0;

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
    if (!t || busy || demoRunning) return;
    clearError();
    setInput("");
    void sendMessage({ text: t });
  };

  const runDemo = useCallback(async () => {
    if (!deviceId || busy || demoRunning) return;
    clearError();
    setInput("");
    setDemoRunning(true);
    try {
      setDemoStep("1/3 正在建立工程档案，并触发结构化记忆写入...");
      await sendMessage({ text: buildDemoProfilePrompt() });
      await sleep(450);

      setDemoStep("2/3 正在复用已记住的技术栈生成最小 CI...");
      await sendMessage({ text: DEMO_CI_PROMPT });
      await sleep(650);

      setDemoStep("3/3 正在打开分析看板，展开本轮记忆写入记录...");
      await waitForDemoProfileAnalytics(deviceId);
      router.push("/analytics?demo=1");
    } catch (e) {
      setDemoStep(
        `演示中断：${e instanceof Error ? e.message : String(e)}`,
      );
    } finally {
      setDemoRunning(false);
    }
  }, [busy, clearError, demoRunning, deviceId, router, sendMessage]);

  return (
    <div className="app-shell mx-auto flex h-[100dvh] max-w-7xl flex-col gap-2.5 overflow-hidden px-3 py-3 md:px-5 md:py-4">
      <header className="panel rounded-[1.35rem] px-4 py-2.5 md:px-5 md:py-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center">
            <div className="min-w-0">
              <div className="flex min-w-0 flex-col gap-1 lg:flex-row lg:items-baseline lg:gap-3">
                <h1 className="font-display text-[1.55rem] font-semibold tracking-tight md:text-[1.9rem]">
                  前端工程搭档
                </h1>
                <span className="status-pill shrink-0">DevEx Workbench</span>
                <p className="max-w-2xl text-xs leading-5 text-[color:var(--muted)] md:text-[13px]">
                  用工程工作台组织对话、演示和验证，减少课堂展示的页面跳脱感。
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href="/analytics">分析看板</Link>
            </Button>
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href="/settings">配置中心</Link>
            </Button>
          </div>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1.8fr)_17rem]">
        <section className="panel flex min-h-0 flex-col rounded-[1.5rem] p-2.5 md:p-3">
          <div className="panel-soft mb-2.5 rounded-[1.15rem] px-3.5 py-2 md:px-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-display text-sm font-semibold md:text-base">
                  对话工作区
                </p>
                <p className="text-xs text-[color:var(--muted)]">
                  设备 ID 已保存在本机浏览器，当前会话可持续复用记忆。
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-[color:var(--muted)]">
                <Sparkles className="size-4 text-[color:var(--accent)]" />
                {busy ? "模型正在生成回复" : "等待输入"}
              </div>
            </div>
          </div>

          {bootError ? (
            <div
              className="mb-2.5 rounded-[1.15rem] border border-[color:var(--accent-warm)]/20 bg-[color:var(--accent-warm-soft)] px-3.5 py-2.5 text-sm text-[color:var(--foreground)]"
              role="alert"
            >
              <p className="font-medium">启动未完成</p>
              <p className="mt-1 text-[color:var(--muted)]">{bootError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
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
            className="min-h-0 flex-1 rounded-[1.15rem] border-none bg-transparent shadow-none"
          >
            <div className="space-y-2.5 px-1 py-1 md:px-2">
              {hasMessages ? (
                messages.map((m, index) => {
                  const key = m.id?.trim() ? m.id : `msg-${index}`;
                  return (
                    <ChatMessageItem
                      key={key}
                      role={m.role}
                      content={textFromParts(m)}
                    />
                  );
                })
              ) : (
                <div className="panel-soft rounded-[1.25rem] px-4 py-4">
                  <p className="font-display text-base font-semibold md:text-lg">
                    从技术栈、规范、CI 或卡点开始。
                  </p>
                  <p className="mt-1.5 max-w-xl text-xs leading-5 text-[color:var(--muted)] md:text-sm md:leading-6">
                    这里更适合像工程工作记录一样提问：说清现状、目标和限制，回复会更稳。
                  </p>
                </div>
              )}
              {busy ? (
                <div
                  className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border-soft)] bg-white/45 px-4 py-2 text-sm text-[color:var(--muted)] dark:bg-white/6"
                  aria-live="polite"
                >
                  <Wand2 className="size-4 animate-pulse text-[color:var(--accent)]" />
                  正在回复…
                </div>
              ) : null}
            </div>
          </ScrollArea>

          {error ? (
            <p
              className="mt-3 rounded-[1.25rem] border border-red-300/50 bg-[color:var(--danger-soft)] px-4 py-3 text-sm text-red-700 dark:text-red-300"
              role="alert"
            >
              {error.message}
            </p>
          ) : null}

          <form
            onSubmit={onSubmit}
            className="panel-soft mt-2.5 flex shrink-0 flex-col gap-2 rounded-[1.25rem] p-3 md:flex-row md:items-center md:p-3.5"
          >
            <label htmlFor="chat-input" className="sr-only">
              输入消息
            </label>
            <Textarea
              id="chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="描述你的技术栈、目标或卡点…（Enter 发送，Shift+Enter 换行）"
              rows={1}
              className="hide-scrollbar h-11 min-h-11 flex-1 resize-none overflow-y-auto"
              disabled={busy || demoRunning || !deviceId}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  onSubmit(e);
                }
              }}
            />
            <Button
              type="submit"
              className="h-11 shrink-0 px-5"
              disabled={busy || demoRunning || !deviceId}
            >
              发送消息
            </Button>
          </form>
        </section>

        <aside className="flex min-h-0 flex-col">
          <section className="panel flex h-full min-h-0 flex-col rounded-[1.5rem] p-3.5 md:p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-base font-semibold md:text-lg">
                  演示控制台
                </p>
                <p className="mt-1 text-xs leading-5 text-[color:var(--muted)] md:text-sm md:leading-6">
                  把演示流程收进侧栏，首页主视线只保留对话。
                </p>
              </div>
              <span className="rounded-full bg-[color:var(--accent-soft)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[color:var(--accent)]">
                Demo
              </span>
            </div>
            <div className="mt-3 space-y-2">
              {demoSteps.map((step, index) => (
                <div
                  key={step}
                  className={cn(
                    "rounded-[1.15rem] border px-3 py-2",
                    demoStep?.includes(`${index + 1}/3`)
                      ? "border-[color:var(--accent)]/30 bg-[color:var(--accent-soft)]"
                      : "border-[color:var(--border-soft)] bg-white/35 dark:bg-white/5",
                  )}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[color:var(--muted)]">
                    Step {index + 1}
                  </p>
                  <p className="mt-1 text-sm font-medium leading-5">{step}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-[1.15rem] border border-[color:var(--border-soft)] bg-white/35 p-3 dark:bg-white/5">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[color:var(--muted)]">
                当前状态
              </p>
              <p className="mt-1.5 text-sm leading-5 text-[color:var(--foreground)]">
                {demoStep ?? "可一键完成工程档案写入、CI 生成和看板验证。"}
              </p>
            </div>
            <Button
              type="button"
              className="mt-auto w-full"
              onClick={() => void runDemo()}
              disabled={busy || demoRunning || !deviceId}
            >
              {demoRunning ? "演示中..." : "开始自动演示"}
            </Button>
          </section>
        </aside>
      </div>
    </div>
  );
}
