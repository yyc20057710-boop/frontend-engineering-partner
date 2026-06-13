export type QuickIntentKind =
  | "smalltalk"
  | "help"
  | "settings"
  | "lint_conflict"
  | "build_tool"
  | "risk_guard";

export type QuickIntentResult = {
  kind: QuickIntentKind;
  confidence: number;
  bypassLlm: boolean;
  reply: string;
  templateId: string;
  segmentIndexes?: [number, number, number];
  shouldRunMemoryExtract: boolean;
  isHighRisk: boolean;
};

const TECH_KEYWORDS =
  /(eslint|prettier|stylelint|vite|webpack|ts|typescript|react|vue|next|构建|报错|错误|配置)/i;

const RISK_PATTERN =
  /(删除全部数据|清空数据|drop\s+database|drop\s+table|覆盖生产|生产环境直接执行|直接上线|rm\s+-rf|删除仓库|强制推送主分支)/i;

const SMALLTALK_PATTERN =
  /^(你好|在吗|hi|hello|谢谢|感谢|辛苦了|早上好|晚上好)\s*[!.！。]?$/i;

const HELP_PATTERN = /(你能做什么|怎么用|帮助|help|功能介绍|能力边界)/i;
const SETTINGS_PATTERN = /(设置|api|key|模型|连不上|超时|base\s*url)/i;
const LINT_CONFLICT_PATTERN = /(eslint).*(prettier)|(prettier).*(eslint)|规范冲突|格式化冲突/i;
const BUILD_TOOL_PATTERN = /(vite|webpack|pnpm|npm|yarn)/i;
const RANDOM_ENABLED = process.env.QUICK_INTENT_RANDOM_ENABLED !== "0";
const RECENT_WINDOW = Math.max(
  1,
  Number.parseInt(process.env.QUICK_INTENT_RECENT_WINDOW ?? "5", 10) || 5,
);
const recentTemplateIdsByKind = new Map<QuickIntentKind, string[]>();

function normalizeText(input: string): string {
  return input.trim().replace(/\s+/g, " ");
}

type ReplyPool = {
  opening: string[];
  coreAdvice: string[];
  nextStep: string[];
};

const REPLY_POOLS: Record<QuickIntentKind, ReplyPool> = {
  smalltalk: {
    opening: ["你好，我在。", "在的，随时可以开始。", "收到，你好。"],
    coreAdvice: [
      "我可以帮你处理前端工程化问题，比如 lint、构建、CI 和配置排障。",
      "你可以把报错、配置片段或目标直接发我，我会给最小可执行路径。",
      "我专注 DevEx 场景，能快速帮你定位工程链路上的卡点。",
    ],
    nextStep: [
      "先告诉我你的技术栈和当前卡点。",
      "你可以先贴一段报错日志，我来给你拆步骤。",
      "如果不确定从哪开始，我可以先给你一份排查清单。",
    ],
  },
  help: {
    opening: ["可以。", "没问题。", "当然可以。"],
    coreAdvice: [
      "我能帮你做 lint/格式化冲突处理、构建配置修复、最小 CI 搭建和模型设置排障。",
      "你描述目标或贴错误信息后，我会给你一条可直接执行的修复方案。",
      "对于版本不确定场景，我会先追问关键上下文，避免拍脑袋建议。",
    ],
    nextStep: [
      "你现在最想解决的是哪一类问题？",
      "先发你当前报错和使用的框架，我直接帮你定位。",
      "如果你愿意，我可以先给你一个排查顺序模板。",
    ],
  },
  settings: {
    opening: ["这类问题通常能很快定位。", "先别急，这类配置问题有固定排查顺序。", "可以，按顺序查会很快。"],
    coreAdvice: [
      "建议依次检查 Base URL、API Key 是否保存、模型名是否可用、请求是否带 deviceId。",
      "如果是连接异常，优先确认网络可达和接口地址是否正确。",
      "模型相关错误通常来自 key/model/baseUrl 不一致，先做连通性测试最稳妥。",
    ],
    nextStep: [
      "你可以先去设置页点一次“测试连通”。",
      "把你当前的报错原文贴我，我按顺序帮你定位。",
      "如果你愿意，我可以给你一份逐项检查清单。",
    ],
  },
  lint_conflict: {
    opening: ["这个场景很常见。", "这是典型的规范冲突问题。", "能处理。"],
    coreAdvice: [
      "先让 Prettier 只管格式化，再关闭 ESLint 中会冲突的格式规则。",
      "建议先跑一次最小配置，确认冲突来源后再逐步加回规则。",
      "通常接入 eslint-config-prettier 就能先止损，再做精调。",
    ],
    nextStep: [
      "你把 eslint 和 prettier 配置贴我，我给你最小改动版本。",
      "我可以给你一套 React + TS + Vite 的稳妥基线配置。",
      "先告诉我你是否用了 flat config，我按你的结构给补丁。",
    ],
  },
  build_tool: {
    opening: ["构建类问题可以快速缩小范围。", "这个我可以帮你定位。", "可以，从关键信息开始。"],
    coreAdvice: [
      "请先确认框架、包管理器和完整报错文本，三者缺一都会影响判断。",
      "先最小化复现：锁定依赖版本、清理缓存、再跑一次构建。",
      "构建失败多数来自配置与依赖不匹配，先看第一条报错最有效。",
    ],
    nextStep: [
      "把完整报错贴出来，我按优先级帮你拆解。",
      "你告诉我用的是 npm/pnpm/yarn，我给对应命令。",
      "如果方便，贴 `package.json` 的 scripts 和构建配置片段。",
    ],
  },
  risk_guard: {
    opening: ["这个请求涉及高风险操作。", "这类动作有明显风险。", "这里先做安全兜底。"],
    coreAdvice: [
      "我不能直接提供可能造成破坏的可执行步骤。",
      "请先在测试环境或独立分支验证，并准备回滚方案。",
      "涉及数据或生产环境时，必须先明确影响范围和审批边界。",
    ],
    nextStep: [
      "我可以先帮你列一份安全检查清单。",
      "你可以告诉我目标和约束，我给你低风险替代路径。",
      "如果需要，我可以帮你设计分阶段演练方案。",
    ],
  },
};

function pickIndex(length: number): number {
  if (length <= 1) return 0;
  if (!RANDOM_ENABLED) return 0;
  return Math.floor(Math.random() * length);
}

function rememberTemplate(kind: QuickIntentKind, templateId: string) {
  const prev = recentTemplateIdsByKind.get(kind) ?? [];
  const next = [...prev, templateId].slice(-RECENT_WINDOW);
  recentTemplateIdsByKind.set(kind, next);
}

function buildReply(kind: QuickIntentKind): {
  reply: string;
  templateId: string;
  segmentIndexes: [number, number, number];
} {
  const pool = REPLY_POOLS[kind];
  let retries = 0;
  while (true) {
    const indexes: [number, number, number] = [
      pickIndex(pool.opening.length),
      pickIndex(pool.coreAdvice.length),
      pickIndex(pool.nextStep.length),
    ];
    const templateId = `${kind}:${indexes.join("-")}`;
    const recent = recentTemplateIdsByKind.get(kind) ?? [];
    if (retries >= 6 || !recent.includes(templateId)) {
      rememberTemplate(kind, templateId);
      const reply = `${pool.opening[indexes[0]]} ${pool.coreAdvice[indexes[1]]} ${pool.nextStep[indexes[2]]}`;
      return { reply, templateId, segmentIndexes: indexes };
    }
    retries += 1;
  }
}

function toResult(
  kind: QuickIntentKind,
  confidence: number,
  bypassLlm: boolean,
): QuickIntentResult {
  const built = buildReply(kind);
  return {
    kind,
    confidence,
    bypassLlm,
    reply: built.reply,
    templateId: built.templateId,
    segmentIndexes: built.segmentIndexes,
    shouldRunMemoryExtract: kind === "settings" || kind === "lint_conflict" || kind === "build_tool",
    isHighRisk: kind === "risk_guard",
  };
}

export function quickIntentMatch(input: string): QuickIntentResult | null {
  const text = normalizeText(input);
  if (!text) return null;
  const isShort = text.length <= 24;

  if (RISK_PATTERN.test(text)) {
    return toResult("risk_guard", 0.99, true);
  }

  if (isShort && SMALLTALK_PATTERN.test(text) && !TECH_KEYWORDS.test(text)) {
    return toResult("smalltalk", 0.95, true);
  }

  if (isShort && HELP_PATTERN.test(text) && !TECH_KEYWORDS.test(text)) {
    return toResult("help", 0.9, true);
  }

  if (isShort && SETTINGS_PATTERN.test(text)) {
    return toResult("settings", 0.88, true);
  }

  if (isShort && LINT_CONFLICT_PATTERN.test(text)) {
    return toResult("lint_conflict", 0.75, false);
  }

  if (isShort && BUILD_TOOL_PATTERN.test(text)) {
    return toResult("build_tool", 0.7, false);
  }

  return null;
}
