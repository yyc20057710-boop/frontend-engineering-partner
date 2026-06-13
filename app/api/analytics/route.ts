import { assertValidDeviceId } from "@/lib/db/store";
import { getUsageEvents } from "@/lib/db/usage-store";
import type { RequestMode, UsageEvent } from "@/lib/db/types";

function toMillis(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function average(values: Array<number | null>): number | null {
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (nums.length === 0) return null;
  return Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2));
}

function percentile(values: Array<number | null>, p: number): number | null {
  const nums = values
    .filter((v): v is number => v !== null && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const idx = Math.min(nums.length - 1, Math.ceil((p / 100) * nums.length) - 1);
  return Number(nums[idx].toFixed(2));
}

function nonNullNumbers(values: Array<number | null>): number[] {
  return values.filter((v): v is number => v !== null && Number.isFinite(v));
}

function sumOrNull(values: Array<number | null>): number | null {
  const nums = nonNullNumbers(values);
  if (nums.length === 0) return null;
  return nums.reduce((acc, cur) => acc + cur, 0);
}

function inRange(events: UsageEvent[], sinceMs: number): UsageEvent[] {
  if (sinceMs <= 0) return events;
  return events.filter((event) => toMillis(event.timestamp) >= sinceMs);
}

function computeSince(range: string): number {
  const now = Date.now();
  if (range === "7d") return now - 7 * 24 * 60 * 60 * 1000;
  if (range === "30d") return now - 30 * 24 * 60 * 60 * 1000;
  return 0;
}

function summarizeModels(events: UsageEvent[]) {
  const map = new Map<string, UsageEvent[]>();
  for (const event of events) {
    const key = `${event.model}__${event.requestMode}`;
    const list = map.get(key) ?? [];
    list.push(event);
    map.set(key, list);
  }
  return Array.from(map.entries()).map(([key, list]) => {
    const [model, requestMode] = key.split("__");
    const totalTokensRaw = sumOrNull(list.map((item) => item.totalTokens));
    const totalCostRaw = sumOrNull(list.map((item) => item.estimatedCost));
    const totalTokensCount = nonNullNumbers(list.map((item) => item.totalTokens)).length;
    const providerActualCount = list.filter(
      (item) => item.tokenSource === "provider_actual",
    ).length;
    const localEstimateCount = list.filter(
      (item) => item.tokenSource === "local_estimate",
    ).length;
    return {
      model,
      requestMode,
      requestCount: list.length,
      providerActualCount,
      localEstimateCount,
      totalTokens: totalTokensRaw === null ? 0 : Number(totalTokensRaw.toFixed(0)),
      avgTokensPerRequest:
        totalTokensRaw !== null && totalTokensCount > 0
          ? Number((totalTokensRaw / totalTokensCount).toFixed(2))
          : null,
      avgTtftMs: average(list.map((item) => item.ttftMs)),
      p95TtftMs: percentile(list.map((item) => item.ttftMs), 95),
      avgTpotMs: average(list.map((item) => item.tpotMs)),
      p95TpotMs: percentile(list.map((item) => item.tpotMs), 95),
      avgLatencyMs: average(list.map((item) => item.latencyMs)),
      p95LatencyMs: percentile(list.map((item) => item.latencyMs), 95),
      estimatedCost: totalCostRaw === null ? null : Number(totalCostRaw.toFixed(6)),
      currency: list.find((item) => item.currency)?.currency ?? null,
    };
  });
}

function summarizeTurns(events: UsageEvent[]) {
  const sorted = [...events].sort((a, b) => toMillis(b.timestamp) - toMillis(a.timestamp));
  return sorted.map((event) => ({
    turnId: event.turnId,
    timestamp: event.timestamp,
    model: event.model,
    requestMode: event.requestMode,
    latencyMs: event.latencyMs,
    ttftMs: event.ttftMs,
    tpotMs: event.tpotMs,
    promptTokens: event.promptTokens,
    completionTokens: event.completionTokens,
    totalTokens: event.totalTokens,
    tokenSource: event.tokenSource,
    tokenizer: event.tokenizer,
    estimatedCost: event.estimatedCost,
    currency: event.currency,
    userMessage: event.userMessage,
    assistantMessage: event.assistantMessage,
    profileUpdate: event.profileUpdate,
  }));
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const deviceId = searchParams.get("deviceId");
    const range = searchParams.get("range") ?? "7d";
    const mode = (searchParams.get("mode") ?? "all") as "all" | RequestMode;
    if (!deviceId) {
      return new Response(JSON.stringify({ error: "缺少 deviceId" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    assertValidDeviceId(deviceId);
    const allEvents = getUsageEvents(deviceId);
    const ranged = inRange(allEvents, computeSince(range));
    const filtered =
      mode === "all" ? ranged : ranged.filter((event) => event.requestMode === mode);

    return Response.json({
      meta: {
        range,
        mode,
        totalEvents: filtered.length,
      },
      modelSummary: summarizeModels(filtered),
      conversationDetails: summarizeTurns(filtered),
      turnTimeline: summarizeTurns(filtered),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return new Response(JSON.stringify({ error: msg }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
}
