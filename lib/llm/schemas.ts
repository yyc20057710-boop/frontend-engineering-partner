import { z } from "zod";

/** 白名单字段：记忆合并与 strict 校验共用 */
export const profileDeltaSchema = z.object({
  stack: z.string().optional(),
  packageManager: z.string().optional(),
  buildTool: z.string().optional(),
  lint: z.string().optional(),
  ci: z.string().optional(),
  goals: z.string().optional(),
  pendingTopics: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

export type ProfileDelta = z.infer<typeof profileDeltaSchema>;

export function parseProfileDeltaStrict(
  raw: unknown,
): { ok: true; data: ProfileDelta } | { ok: false; error: string } {
  const r = profileDeltaSchema.safeParse(raw);
  if (!r.success) {
    return { ok: false, error: r.error.message };
  }
  return { ok: true, data: r.data };
}

function safeString(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const t = raw.trim();
  return t ? t : undefined;
}

function safeStringArray(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const items = raw
    .map((item) => safeString(item))
    .filter((item): item is string => Boolean(item));
  return items.length ? items : undefined;
}

/**
 * merge 模式更宽松：非白名单仍忽略，但允许字符串化字段清洗后进入合并阶段。
 */
export function parseProfileDeltaMerge(raw: unknown): {
  ok: true;
  data: ProfileDelta;
  ignoredKeys: string[];
} | {
  ok: false;
  error: string;
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "delta 必须是 JSON 对象" };
  }
  const input = raw as Record<string, unknown>;
  const knownKeys = new Set(Object.keys(profileDeltaSchema.shape));
  const ignoredKeys = Object.keys(input).filter((k) => !knownKeys.has(k));

  const data: ProfileDelta = {};
  data.stack = safeString(input.stack);
  data.packageManager = safeString(input.packageManager);
  data.buildTool = safeString(input.buildTool);
  data.lint = safeString(input.lint);
  data.ci = safeString(input.ci);
  data.goals = safeString(input.goals);
  data.notes = safeString(input.notes);
  data.pendingTopics = safeStringArray(input.pendingTopics);

  return { ok: true, data, ignoredKeys };
}
