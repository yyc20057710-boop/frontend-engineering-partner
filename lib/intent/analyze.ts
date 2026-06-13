export type IntentLabel =
  | "consult_lint"
  | "consult_build"
  | "consult_ci"
  | "meta_settings"
  | "profile_update"
  | "smalltalk"
  | "unclear";

export type IntentSlots = Partial<{
  framework: string;
  language: string;
  packageManager: string;
  buildTool: string;
  topicDetail: string;
}>;

export type IntentAnalysis = {
  intentLabel: IntentLabel;
  intentConfidence: number;
  slots: IntentSlots;
};

const FRAMEWORKS = ["react", "vue", "next", "nuxt", "svelte"] as const;
const BUILD_TOOLS = ["vite", "webpack", "rspack", "rollup"] as const;
const PACKAGE_MANAGERS = ["npm", "pnpm", "yarn", "bun"] as const;

function pickKeyword(text: string, candidates: readonly string[]): string | undefined {
  return candidates.find((item) => new RegExp(`\\b${item}\\b`, "i").test(text));
}

export function analyzeIntent(input: string): IntentAnalysis {
  const text = input.trim().toLowerCase();
  const slots: IntentSlots = {};

  const framework = pickKeyword(text, FRAMEWORKS);
  const buildTool = pickKeyword(text, BUILD_TOOLS);
  const packageManager = pickKeyword(text, PACKAGE_MANAGERS);
  const language = /\btypescript\b|\bts\b/.test(text)
    ? "ts"
    : /\bjavascript\b|\bjs\b/.test(text)
      ? "js"
      : undefined;

  if (framework) slots.framework = framework;
  if (buildTool) slots.buildTool = buildTool;
  if (packageManager) slots.packageManager = packageManager;
  if (language) slots.language = language;

  let intentLabel: IntentLabel = "unclear";
  let intentConfidence = 0.45;

  if (/(eslint|prettier|stylelint|lint|格式化)/.test(text)) {
    intentLabel = "consult_lint";
    intentConfidence = 0.8;
  } else if (/(构建|build|打包|编译失败|vite|webpack|模块解析)/.test(text)) {
    intentLabel = "consult_build";
    intentConfidence = 0.78;
  } else if (/(github actions|ci|工作流|pipeline)/.test(text)) {
    intentLabel = "consult_ci";
    intentConfidence = 0.78;
  } else if (/(设置|api key|base url|模型|连通|超时)/.test(text)) {
    intentLabel = "meta_settings";
    intentConfidence = 0.72;
  } else if (/(我用的是|我的项目|技术栈|记住|偏好|习惯)/.test(text)) {
    intentLabel = "profile_update";
    intentConfidence = 0.68;
  } else if (/^(你好|hi|hello|谢谢|感谢)/.test(text)) {
    intentLabel = "smalltalk";
    intentConfidence = 0.9;
  }

  const shortTopic = input.trim().slice(0, 24);
  if (shortTopic) slots.topicDetail = shortTopic;

  return { intentLabel, intentConfidence, slots };
}

export function buildIntentPromptSection(analysis: IntentAnalysis): string {
  const slots = Object.entries(analysis.slots)
    .map(([k, v]) => `${k}=${String(v)}`)
    .join(", ");
  return [
    "## 内部意图识别（执行约束）",
    "先做单标签意图判断，再进行槽位补全，再输出回复。",
    "标签候选：consult_lint | consult_build | consult_ci | meta_settings | profile_update | smalltalk | unclear。",
    "当信息不足时先反问 1~2 个关键信息，不要编造版本号。",
    `当前推断（仅作参考）：intentLabel=${analysis.intentLabel}; intentConfidence=${analysis.intentConfidence.toFixed(2)}; slots={${slots}}`,
  ].join("\n");
}
