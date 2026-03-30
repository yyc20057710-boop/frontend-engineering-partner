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
