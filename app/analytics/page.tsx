"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ModelComparisonChart } from "@/components/analytics/model-comparison-chart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getOrCreateDeviceId } from "@/lib/device-id";

type RequestMode = "streaming" | "non_streaming";
type RangeKey = "7d" | "30d" | "all";

type ModelSummary = {
  model: string;
  requestMode: RequestMode;
  requestCount: number;
  providerActualCount: number;
  localEstimateCount: number;
  totalTokens: number;
  avgTokensPerRequest: number;
  avgTtftMs: number | null;
  p95TtftMs: number | null;
  avgTpotMs: number | null;
  p95TpotMs: number | null;
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
  estimatedCost: number | null;
  currency: string | null;
};

type ProfileUpdate = {
  executed: boolean;
  ok: boolean;
  modeApplied?: string;
  mergedKeys: string[];
  rejectedKeys: string[];
  warning?: string;
};

type TurnDetail = {
  turnId: string;
  timestamp: string;
  model: string;
  requestMode: RequestMode;
  latencyMs: number | null;
  ttftMs: number | null;
  tpotMs: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  tokenSource: "provider_actual" | "local_estimate" | "not_available";
  tokenizer: string | null;
  estimatedCost: number | null;
  currency: string | null;
  userMessage: string;
  assistantMessage: string;
  profileUpdate: ProfileUpdate;
};

function fmtMs(value: number | null) {
  if (value === null) return "-";
  return `${Math.round(value)} ms`;
}

function fmtSecFromMs(value: number | null) {
  if (value === null) return "-";
  return `${(value / 1000).toFixed(3)} s`;
}

function fmtNum(value: number | null) {
  if (value === null) return "-";
  return value.toLocaleString("zh-CN");
}

function fmtUnitValue(value: number, unitBase: number, unitLabel: string) {
  const scaled = value / unitBase;
  const text = Number(scaled.toFixed(2)).toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${text} ${unitLabel}`;
}

function fmtTokensByChineseUnit(value: number | null) {
  if (value === null) return "-";
  const tenThousand = 10_000;
  const tenMillion = 10_000_000;
  const hundredMillion = 100_000_000;
  if (value < tenThousand) return fmtNum(value);
  if (value >= hundredMillion) return fmtUnitValue(value, hundredMillion, "亿");
  if (value >= tenMillion) return fmtUnitValue(value, tenMillion, "千万");

  const midpoint = (tenThousand + tenMillion) / 2;
  if (value < midpoint) return fmtUnitValue(value, tenThousand, "万");
  return fmtUnitValue(value, tenMillion, "千万");
}

function fmtCost(cost: number | null, currency: string | null) {
  if (cost === null || !currency) return "-";
  return `${cost.toFixed(6)} ${currency}`;
}

function fmtTokenSource(source: TurnDetail["tokenSource"]) {
  if (source === "provider_actual") return "实测";
  if (source === "local_estimate") return "估算";
  return "不可用";
}

export default function AnalyticsPage() {
  const [range, setRange] = useState<RangeKey>("7d");
  const [mode, setMode] = useState<"all" | RequestMode>("all");
  const [deviceId, setDeviceId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modelSummary, setModelSummary] = useState<ModelSummary[]>([]);
  const [turnTimeline, setTurnTimeline] = useState<TurnDetail[]>([]);
  const [expandedTurnId, setExpandedTurnId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const id = getOrCreateDeviceId();
    setDeviceId(id);
    setLoading(true);
    setError(null);
    try {
      const url = `/api/analytics?deviceId=${encodeURIComponent(id)}&range=${range}&mode=${mode}`;
      const res = await fetch(url);
      const json = (await res.json()) as {
        modelSummary?: ModelSummary[];
        turnTimeline?: TurnDetail[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "加载分析数据失败");
      setModelSummary(json.modelSummary ?? []);
      setTurnTimeline(json.turnTimeline ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [mode, range]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const totalRequests = useMemo(
    () => modelSummary.reduce((acc, cur) => acc + cur.requestCount, 0),
    [modelSummary],
  );
  const totalTokens = useMemo(
    () => modelSummary.reduce((acc, cur) => acc + cur.totalTokens, 0),
    [modelSummary],
  );
  const hasCost = useMemo(
    () => modelSummary.some((item) => item.estimatedCost !== null),
    [modelSummary],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <div>
          <h1 className="text-xl font-semibold">分析看板</h1>
          <p className="text-xs text-zinc-500">设备 ID：{deviceId || "-"}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/">返回对话</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/settings">设置</Link>
          </Button>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">筛选</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <label className="text-sm">
            时间范围：
            <select
              className="ml-2 rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-600"
              value={range}
              onChange={(e) => setRange(e.target.value as RangeKey)}
            >
              <option value="7d">最近 7 天</option>
              <option value="30d">最近 30 天</option>
              <option value="all">全部时间</option>
            </select>
          </label>
          <label className="text-sm">
            请求类型：
            <select
              className="ml-2 rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-600"
              value={mode}
              onChange={(e) => setMode(e.target.value as "all" | RequestMode)}
            >
              <option value="all">全部</option>
              <option value="streaming">流式</option>
              <option value="non_streaming">非流式</option>
            </select>
          </label>
          <Button type="button" onClick={() => void loadData()} disabled={loading}>
            刷新
          </Button>
          {loading ? <span className="text-sm text-zinc-500">加载中...</span> : null}
        </CardContent>
      </Card>

      {error ? (
        <p className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      ) : null}

      <div className="grid gap-3 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">请求总数</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{fmtNum(totalRequests)}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">总 Tokens</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{fmtNum(totalTokens)}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">已统计模型数</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {fmtNum(modelSummary.length)}
          </CardContent>
        </Card>
      </div>

      {/* 异常事件演示卡片（L2 演示用硬编码数据） */}
      <Card className="border-amber-300 dark:border-amber-800">
        <CardHeader>
          <CardTitle className="text-base">异常事件</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[
            {
              title: "⚠️ 模型 gpt-4o-mini 响应显著变慢",
              severity: "critical",
              detail:
                "最近 5 次请求平均 TTFT 为 4850ms，较 7 日均值 320ms 上升 1416%。最近 3 次 TTFT：5200ms, 4300ms, 5050ms。",
              suggestion:
                "建议：1) 检查 API 提供商服务状态；2) 在设置页切换备选模型（如 DeepSeek-V3）；3) 检查代理服务器延迟。",
              time: "2026-05-30 14:35:22",
              rule: "ttft_degradation",
            },
            {
              title: "⚠️ Token 用量异常：单次请求消耗 16,200 tokens",
              severity: "warning",
              detail:
                "本次请求：prompt 12,400 + completion 3,800 = 16,200 tokens。历史 P95：1,350 tokens（本次为 P95 的 12.0x）。promptTokens 超过 8000 阈值，可能 RAG 注入内容过长。本次预估费用：$0.0128 USD。",
              suggestion:
                "建议：1) 检查 RAG 检索是否返回过多文档；2) 手动压缩对话历史；3) 精简问题描述。",
              time: "2026-05-30 14:40:05",
              rule: "token_burst",
            },
            {
              title: "🚨 API 连续超时：最近 3 次请求延迟均超过 10s",
              severity: "critical",
              detail:
                "模型 gpt-4o-mini 最近 3 次请求延迟分别为 28.5s, 15.2s, 12.8s。可能是 API 提供商故障或网络问题。",
              suggestion:
                "建议：1) 验证 API Key 是否有效；2) 切换 Base URL 到备选提供商；3) 检查网络连通性。",
              time: "2026-05-30 14:45:18",
              rule: "consecutive_failure",
            },
          ].map((event, i) => (
            <div
              key={i}
              className={`rounded-md border p-3 text-sm ${
                event.severity === "critical"
                  ? "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950"
                  : "border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{event.title}</p>
                <span className="shrink-0 text-xs text-zinc-500">{event.time}</span>
              </div>
              <p className="mt-1 text-zinc-600 dark:text-zinc-400">{event.detail}</p>
              <p className="mt-1 text-zinc-700 dark:text-zinc-300">{event.suggestion}</p>
              <p className="mt-1 text-xs text-zinc-400">规则：{event.rule}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">模型速度对比（TTFT/TPOT/总耗时）</CardTitle>
        </CardHeader>
        <CardContent>
          <ModelComparisonChart data={modelSummary} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">模型对比汇总</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800">
                <th className="p-2">模型</th>
                <th className="p-2">类型</th>
                <th className="p-2">请求数</th>
                <th className="p-2">来源（实测/估算）</th>
                <th className="p-2">Avg TTFT</th>
                <th className="p-2">P95 TTFT</th>
                <th className="p-2">Avg TPOT</th>
                <th className="p-2">P95 TPOT</th>
                <th className="p-2">Avg 耗时</th>
                <th className="p-2">总 Tokens</th>
                {hasCost ? <th className="p-2">估算费用</th> : null}
              </tr>
            </thead>
            <tbody>
              {modelSummary.map((item) => (
                <tr key={`${item.model}-${item.requestMode}`} className="border-b border-zinc-100 dark:border-zinc-900">
                  <td className="p-2">{item.model}</td>
                  <td className="p-2">
                    {item.requestMode === "streaming" ? "流式" : "非流式"}
                  </td>
                  <td className="p-2">{fmtNum(item.requestCount)}</td>
                  <td className="p-2">
                    {item.providerActualCount}/{item.localEstimateCount}
                  </td>
                  <td className="p-2" title={fmtSecFromMs(item.avgTtftMs)}>
                    {fmtMs(item.avgTtftMs)}
                  </td>
                  <td className="p-2" title={fmtSecFromMs(item.p95TtftMs)}>
                    {fmtMs(item.p95TtftMs)}
                  </td>
                  <td className="p-2" title={fmtSecFromMs(item.avgTpotMs)}>
                    {fmtMs(item.avgTpotMs)}
                  </td>
                  <td className="p-2" title={fmtSecFromMs(item.p95TpotMs)}>
                    {fmtMs(item.p95TpotMs)}
                  </td>
                  <td className="p-2" title={fmtSecFromMs(item.avgLatencyMs)}>
                    {fmtMs(item.avgLatencyMs)}
                  </td>
                  <td className="p-2" title={fmtNum(item.totalTokens)}>
                    {fmtTokensByChineseUnit(item.totalTokens)}
                  </td>
                  {hasCost ? (
                    <td className="p-2">
                      {fmtCost(item.estimatedCost, item.currency)}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">对话回合时间线（可展开）</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {turnTimeline.length === 0 ? (
            <p className="text-sm text-zinc-500">暂无埋点数据，请先进行对话。</p>
          ) : (
            turnTimeline.map((turn) => {
              const expanded = expandedTurnId === turn.turnId;
              return (
                <div
                  key={turn.turnId}
                  className="rounded-md border border-zinc-200 p-3 dark:border-zinc-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm">
                      <p className="font-medium">
                        {new Date(turn.timestamp).toLocaleString("zh-CN")} · {turn.model} ·{" "}
                        {turn.requestMode === "streaming" ? "流式" : "非流式"}
                      </p>
                      <p className="text-xs text-zinc-500">
                        TTFT {fmtMs(turn.ttftMs)} | TPOT {fmtMs(turn.tpotMs)} | 总耗时{" "}
                        {fmtMs(turn.latencyMs)} | Tokens {fmtNum(turn.totalTokens)} | 来源{" "}
                        {fmtTokenSource(turn.tokenSource)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setExpandedTurnId(expanded ? null : turn.turnId)
                      }
                    >
                      {expanded ? "收起" : "展开"}
                    </Button>
                  </div>
                  {expanded ? (
                    <div className="mt-3 space-y-2 text-sm">
                      <div className="rounded-md bg-zinc-100 p-2 dark:bg-zinc-900">
                        <p className="mb-1 text-xs text-zinc-500">用户消息</p>
                        <p className="whitespace-pre-wrap">{turn.userMessage || "-"}</p>
                      </div>
                      <div className="rounded-md bg-zinc-100 p-2 dark:bg-zinc-900">
                        <p className="mb-1 text-xs text-zinc-500">LLM 回复</p>
                        <p className="whitespace-pre-wrap">{turn.assistantMessage || "-"}</p>
                      </div>
                      <div className="rounded-md bg-zinc-100 p-2 dark:bg-zinc-900">
                        <p className="mb-1 text-xs text-zinc-500">用户画像更新</p>
                        <p>
                          执行：{turn.profileUpdate.executed ? "是" : "否"}，结果：
                          {turn.profileUpdate.ok ? "成功" : "失败"}
                        </p>
                        <p>模式：{turn.profileUpdate.modeApplied ?? "-"}</p>
                        <p>
                          更新字段：{turn.profileUpdate.mergedKeys.join(", ") || "-"}
                        </p>
                        <p>
                          拒绝字段：{turn.profileUpdate.rejectedKeys.join(", ") || "-"}
                        </p>
                        {turn.profileUpdate.warning ? (
                          <p className="text-amber-600 dark:text-amber-400">
                            提示：{turn.profileUpdate.warning}
                          </p>
                        ) : null}
                      </div>
                      <div className="rounded-md bg-zinc-100 p-2 text-xs dark:bg-zinc-900">
                        Prompt Tokens: {fmtNum(turn.promptTokens)} | Completion Tokens:{" "}
                        {fmtNum(turn.completionTokens)} | 口径：{fmtTokenSource(turn.tokenSource)}
                        {turn.tokenizer ? ` (${turn.tokenizer})` : ""} | 金额：{" "}
                        {fmtCost(turn.estimatedCost, turn.currency)}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
