"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getOrCreateDeviceId } from "@/lib/device-id";
import type { MemoryMode, ModelPricing } from "@/lib/db/types";

const MODEL_HISTORY_KEY = "fep-model-history";
const MAX_MODEL_HISTORY = 12;
type PriceUnit = "per1k" | "per100k" | "per1m";
const DEFAULT_CURRENCY_OPTIONS = ["USD", "CNY", "EUR", "JPY", "HKD", "GBP"] as const;

const PRICE_UNIT_FACTOR_TO_1M: Record<PriceUnit, number> = {
  per1k: 1000,
  per100k: 10,
  per1m: 1,
};

function readModelHistory(deviceId: string): string[] {
  if (typeof window === "undefined" || !deviceId) return [];
  try {
    const raw = window.localStorage.getItem(`${MODEL_HISTORY_KEY}:${deviceId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item).trim())
      .filter(Boolean)
      .slice(0, MAX_MODEL_HISTORY);
  } catch {
    return [];
  }
}

function writeModelHistory(deviceId: string, models: string[]) {
  if (typeof window === "undefined" || !deviceId) return;
  const cleaned = Array.from(
    new Set(models.map((item) => item.trim()).filter(Boolean)),
  ).slice(0, MAX_MODEL_HISTORY);
  window.localStorage.setItem(
    `${MODEL_HISTORY_KEY}:${deviceId}`,
    JSON.stringify(cleaned),
  );
}

export default function SettingsPage() {
  const [deviceId, setDeviceId] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  /** 仅用于输入新密钥；留空表示「不修改已保存的密钥」 */
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [memoryMode, setMemoryMode] = useState<MemoryMode>("merge");
  const [pricingPrompt, setPricingPrompt] = useState("");
  const [pricingCompletion, setPricingCompletion] = useState("");
  const [pricingCurrency, setPricingCurrency] = useState("USD");
  const [pricingUnit, setPricingUnit] = useState<PriceUnit>("per1m");
  const [modelHistory, setModelHistory] = useState<string[]>([]);
  const [profileJson, setProfileJson] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [healthMsg, setHealthMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const id = getOrCreateDeviceId();
    setDeviceId(id);
    setLoading(true);
    setMsg(null);
    try {
      const r = await fetch(
        `/api/settings?deviceId=${encodeURIComponent(id)}`,
      );
      const j = (await r.json()) as {
        settings?: {
          baseUrl: string;
          model: string;
          memoryMode: MemoryMode;
          hasApiKey: boolean;
          modelPricing: ModelPricing | null;
        };
        profile?: Record<string, unknown>;
        error?: string;
      };
      if (!r.ok) throw new Error(j.error || "加载失败");
      if (j.settings) {
        setBaseUrl(j.settings.baseUrl);
        setModel(j.settings.model);
        setMemoryMode(j.settings.memoryMode);
        setHasSavedKey(Boolean(j.settings.hasApiKey));
        setPricingPrompt(
          j.settings.modelPricing?.promptPer1M
            ? (j.settings.modelPricing.promptPer1M / PRICE_UNIT_FACTOR_TO_1M.per1m).toString()
            : "",
        );
        setPricingCompletion(
          j.settings.modelPricing?.completionPer1M
            ? (j.settings.modelPricing.completionPer1M / PRICE_UNIT_FACTOR_TO_1M.per1m).toString()
            : "",
        );
        setPricingCurrency(j.settings.modelPricing?.currency ?? "USD");
        setPricingUnit("per1m");
        setApiKeyDraft("");
        const history = readModelHistory(id);
        const merged = Array.from(
          new Set([j.settings.model, ...history].map((item) => item.trim()).filter(Boolean)),
        ).slice(0, MAX_MODEL_HISTORY);
        setModelHistory(merged);
        writeModelHistory(id, merged);
      }
      setProfileJson(JSON.stringify(j.profile ?? {}, null, 2));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setMsg(null);
    try {
      const body: Record<string, unknown> = {
        deviceId,
        baseUrl,
        model,
        memoryMode,
      };
      const promptPer1M = pricingPrompt.trim();
      const completionPer1M = pricingCompletion.trim();
      if (promptPer1M || completionPer1M) {
        const factor = PRICE_UNIT_FACTOR_TO_1M[pricingUnit];
        body.modelPricing = {
          promptPer1M: Number(promptPer1M || "0") * factor,
          completionPer1M: Number(completionPer1M || "0") * factor,
          currency: pricingCurrency.trim() || "USD",
        };
      } else {
        body.modelPricing = null;
      }
      const trimmedKey = apiKeyDraft.trim();
      if (trimmedKey) {
        body.apiKey = trimmedKey;
      }
      const r = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = (await r.json()) as { error?: string; ok?: boolean };
      if (!r.ok) throw new Error(j.error || "保存失败");
      setMsg("已保存");
      const nextHistory = Array.from(
        new Set([model.trim(), ...modelHistory].filter(Boolean)),
      ).slice(0, MAX_MODEL_HISTORY);
      setModelHistory(nextHistory);
      writeModelHistory(deviceId, nextHistory);
      setApiKeyDraft("");
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const testHealth = async () => {
    setHealthMsg(null);
    try {
      const r = await fetch("/api/health", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId,
          baseUrl,
          model,
          apiKey: apiKeyDraft.trim() || undefined,
        }),
      });
      const j = (await r.json()) as { ok?: boolean; error?: string };
      if (j.ok) setHealthMsg("连通成功");
      else setHealthMsg(j.error || "连通失败");
    } catch (e) {
      setHealthMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const convertUnit = (nextUnit: PriceUnit) => {
    if (nextUnit === pricingUnit) return;
    const fromFactor = PRICE_UNIT_FACTOR_TO_1M[pricingUnit];
    const toFactor = PRICE_UNIT_FACTOR_TO_1M[nextUnit];
    const convertValue = (raw: string) => {
      const n = Number(raw);
      if (!Number.isFinite(n)) return raw;
      const per1M = n * fromFactor;
      const next = per1M / toFactor;
      return Number(next.toFixed(8)).toString();
    };
    setPricingPrompt(convertValue(pricingPrompt));
    setPricingCompletion(convertValue(pricingCompletion));
    setPricingUnit(nextUnit);
  };

  return (
    <div className="mx-auto max-w-[40rem] space-y-6 p-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">设置</h1>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/">返回对话</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/analytics">分析</Link>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">模型 API</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <p className="text-sm text-zinc-500">加载中…</p>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="baseUrl">Base URL</Label>
                <Input
                  id="baseUrl"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.openai.com/v1"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="model">模型名</Label>
                <p className="text-xs text-zinc-500">
                      输入框可直接选择历史模型
                    </p>
                <Input
                  id="model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="gpt-4o-mini"
                  autoComplete="off"
                  list="model-history-options"
                />
                {modelHistory.length > 0 ? (
                  <>
                    <datalist id="model-history-options">
                      {modelHistory.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                  </>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="apiKey">API Key（仅保存在本机服务端 data 目录）</Label>
                <p className="text-xs text-zinc-500">
                  {hasSavedKey
                    ? "已保存过密钥：输入框请留空即可沿用；若要更换，请粘贴新密钥后点「保存」。"
                    : "尚未保存密钥：请粘贴完整 Key 后点「保存」。测试连通前需已保存或下方输入框中已填写。"}
                </p>
                <Input
                  id="apiKey"
                  type="password"
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  placeholder={
                    hasSavedKey
                      ? "留空不修改；填写新密钥以覆盖"
                      : "sk-…"
                  }
                  autoComplete="new-password"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="memory">记忆模式</Label>
                <select
                  id="memory"
                  className="flex h-9 w-full rounded-md border border-zinc-300 bg-transparent px-3 text-sm dark:border-zinc-600"
                  value={memoryMode}
                  onChange={(e) =>
                    setMemoryMode(e.target.value as MemoryMode)
                  }
                >
                  <option value="off">关闭</option>
                  <option value="merge">合并模式（宽松清洗 + 未知字段忽略）</option>
                  <option value="strict">严格模式（Schema 不通过即整条丢弃）</option>
                </select>
              </div>
              <div className="space-y-2 rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
                <Label className="text-sm font-medium">模型单价（可选）</Label>
                <p className="text-xs text-zinc-500">
                  支持按 1K / 100K / 1M tokens 输入；若留空，分析页仅展示 token，不显示金额。
                </p>
                <div className="space-y-2">
                  <Label htmlFor="pricingUnit" className="text-xs text-zinc-500">
                    计价单位
                  </Label>
                  <select
                    id="pricingUnit"
                    className="flex h-9 w-full rounded-md border border-zinc-300 bg-transparent px-3 text-sm dark:border-zinc-600"
                    value={pricingUnit}
                    onChange={(e) => convertUnit(e.target.value as PriceUnit)}
                  >
                    <option value="per1k">每 1K tokens</option>
                    <option value="per100k">每 100K tokens</option>
                    <option value="per1m">每 1M tokens</option>
                  </select>
                </div>
                <div className="grid gap-2 md:grid-cols-3">
                  <Input
                    value={pricingPrompt}
                    onChange={(e) => setPricingPrompt(e.target.value)}
                    placeholder="输入 Prompt 单价"
                    inputMode="decimal"
                  />
                  <Input
                    value={pricingCompletion}
                    onChange={(e) => setPricingCompletion(e.target.value)}
                    placeholder="输入 Completion 单价"
                    inputMode="decimal"
                  />
                  <Input
                    value={pricingCurrency}
                    onChange={(e) => setPricingCurrency(e.target.value)}
                    placeholder="币种代码，例如 USD/CNY"
                    list="pricing-currency-options"
                  />
                  <datalist id="pricing-currency-options">
                    {DEFAULT_CURRENCY_OPTIONS.map((currency) => (
                      <option key={currency} value={currency} />
                    ))}
                  </datalist>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => void save()}>
                  保存
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void testHealth()}
                >
                  测试连通
                </Button>
              </div>
              {msg ? (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {msg}
                </p>
              ) : null}
              {healthMsg ? (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {healthMsg}
                </p>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">当前记忆（只读）</CardTitle>
        </CardHeader>
        <CardContent>
          <pre className="max-h-64 overflow-auto rounded-lg bg-zinc-100 p-3 text-xs dark:bg-zinc-900">
            {profileJson}
          </pre>
        </CardContent>
      </Card>

      <p className="text-xs text-zinc-500">
        设备 ID（调试）：{deviceId || "—"}
      </p>
    </div>
  );
}
