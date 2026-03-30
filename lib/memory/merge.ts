import type { MemoryMode, ProfileDoc } from "@/lib/db/types";
import {
  parseProfileDeltaStrict,
  type ProfileDelta,
} from "@/lib/llm/schemas";

function shallowMerge(
  base: ProfileDoc,
  delta: ProfileDelta,
): ProfileDoc {
  const next: ProfileDoc = { ...base };
  const keys = [
    "stack",
    "packageManager",
    "buildTool",
    "lint",
    "ci",
    "goals",
    "notes",
  ] as const;
  for (const k of keys) {
    const v = delta[k];
    if (v !== undefined && String(v).trim() !== "") {
      next[k] = v;
    }
  }
  if (delta.pendingTopics?.length) {
    const prev = base.pendingTopics ?? [];
    next.pendingTopics = [...new Set([...prev, ...delta.pendingTopics])].slice(
      -12,
    );
  }
  return next;
}

export function mergeProfileJson(
  current: ProfileDoc,
  rawDelta: unknown,
  mode: MemoryMode,
): { profile: ProfileDoc; warning?: string } {
  if (mode === "off") {
    return { profile: current };
  }

  if (rawDelta === null || rawDelta === undefined) {
    return { profile: current, warning: "模型未返回有效 JSON" };
  }

  let delta: ProfileDelta;
  if (mode === "strict") {
    const parsed = parseProfileDeltaStrict(rawDelta);
    if (!parsed.ok) {
      return {
        profile: current,
        warning: `strict 校验未通过，已跳过写入：${parsed.error}`,
      };
    }
    delta = parsed.data;
  } else {
    const parsed = parseProfileDeltaStrict(rawDelta);
    if (!parsed.ok) {
      return {
        profile: current,
        warning: `JSON 解析失败，已跳过：${parsed.error}`,
      };
    }
    delta = parsed.data;
  }

  if (Object.keys(delta).length === 0) {
    return { profile: current };
  }

  return { profile: shallowMerge(current, delta) };
}
