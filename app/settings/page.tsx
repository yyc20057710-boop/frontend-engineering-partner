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
import type { MemoryMode } from "@/lib/db/types";

export default function SettingsPage() {
  const [deviceId, setDeviceId] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  /** 仅用于输入新密钥；留空表示「不修改已保存的密钥」 */
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [memoryMode, setMemoryMode] = useState<MemoryMode>("merge");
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
        setApiKeyDraft("");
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

  return (
    <div className="mx-auto max-w-lg space-y-6 p-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">设置</h1>
        <Button variant="outline" size="sm" asChild>
          <Link href="/">返回对话</Link>
        </Button>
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
                <Input
                  id="model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="gpt-4o-mini"
                  autoComplete="off"
                />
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
                  <option value="merge">简单合并（JSON 白名单字段）</option>
                  <option value="strict">严格 Schema</option>
                </select>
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
