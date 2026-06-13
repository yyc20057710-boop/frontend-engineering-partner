import type { MemoryMode, ProfileDoc } from "@/lib/db/types";
import {
  parseProfileDeltaMerge,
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
): {
  profile: ProfileDoc;
  warning?: string;
  modeApplied: MemoryMode;
  mergedKeys: string[];
  rejectedKeys: string[];
} {
  if (mode === "off") {
    return {
      profile: current,
      modeApplied: mode,
      mergedKeys: [],
      rejectedKeys: [],
    };
  }

  if (rawDelta === null || rawDelta === undefined) {
    return {
      profile: current,
      warning: "模型未返回有效 JSON",
      modeApplied: mode,
      mergedKeys: [],
      rejectedKeys: [],
    };
  }

  let delta: ProfileDelta;
  let rejectedKeys: string[] = [];
  if (mode === "strict") {
    const parsed = parseProfileDeltaStrict(rawDelta);
    if (!parsed.ok) {
      return {
        profile: current,
        warning: `strict 校验未通过，已跳过写入：${parsed.error}`,
        modeApplied: mode,
        mergedKeys: [],
        rejectedKeys: ["$schema"],
      };
    }
    delta = parsed.data;
  } else {
    const parsed = parseProfileDeltaMerge(rawDelta);
    if (!parsed.ok) {
      return {
        profile: current,
        warning: `JSON 解析失败，已跳过：${parsed.error}`,
        modeApplied: mode,
        mergedKeys: [],
        rejectedKeys: ["$json"],
      };
    }
    delta = parsed.data;
    rejectedKeys = parsed.ignoredKeys;
  }

  if (Object.keys(delta).length === 0) {
    return {
      profile: current,
      modeApplied: mode,
      mergedKeys: [],
      rejectedKeys,
    };
  }

  const currentKeys = Object.entries(current).reduce(
    (set, [k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== "") set.add(k);
      return set;
    },
    new Set<string>(),
  );
  const merged = shallowMerge(current, delta);
  const mergedKeys = Object.entries(merged)
    .filter(([k, v]) => {
      if (v === undefined || v === null) return false;
      const currentValue = current[k as keyof ProfileDoc];
      return JSON.stringify(currentValue) !== JSON.stringify(v) || !currentKeys.has(k);
    })
    .map(([k]) => k);

  return {
    profile: merged,
    modeApplied: mode,
    mergedKeys,
    rejectedKeys,
  };
}
