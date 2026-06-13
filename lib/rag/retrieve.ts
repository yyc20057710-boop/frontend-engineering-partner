type RagDoc = {
  id: string;
  title: string;
  content: string;
  keywords: string[];
};

const RAG_DOCS: RagDoc[] = [
  {
    id: "lint-prettier",
    title: "ESLint 与 Prettier 冲突最小处理",
    keywords: ["eslint", "prettier", "冲突", "格式化", "规则"],
    content:
      "优先使用 eslint-config-prettier 关闭冲突规则；让 Prettier 只负责格式化，ESLint 负责代码质量；提交前统一执行 lint 与 format。",
  },
  {
    id: "ci-minimum",
    title: "最小 CI 推荐",
    keywords: ["ci", "github actions", "workflow", "build", "lint"],
    content:
      "最小流水线建议步骤：安装依赖 -> lint -> build。Node 版本和包管理器需与本地一致，避免锁文件与运行环境不一致导致失败。",
  },
  {
    id: "settings-checklist",
    title: "模型连接排障顺序",
    keywords: ["api key", "base url", "model", "超时", "连通"],
    content:
      "排障顺序建议：先确认 Base URL，再确认 API Key 是否保存，随后确认模型名可用，最后检查请求是否带 deviceId 且网络可达。",
  },
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9\u4e00-\u9fa5]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function scoreDoc(queryTokens: string[], doc: RagDoc): number {
  const keywordHits = doc.keywords.reduce((acc, keyword) => {
    return acc + (queryTokens.some((q) => keyword.includes(q) || q.includes(keyword)) ? 1 : 0);
  }, 0);
  const contentTokens = tokenize(doc.content);
  const contentHits = queryTokens.filter((token) => contentTokens.includes(token)).length;
  return keywordHits * 3 + contentHits;
}

export async function retrieveRagContext(query: string): Promise<string> {
  const ragEnabled = process.env.RAG_ENABLED !== "0";
  if (!ragEnabled) return "";
  const normalized = query.trim();
  if (!normalized) return "";

  const queryTokens = tokenize(normalized);
  if (queryTokens.length === 0) return "";

  const ranked = RAG_DOCS.map((doc) => ({
    doc,
    score: scoreDoc(queryTokens, doc),
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);

  if (ranked.length === 0) return "";
  return ranked
    .map(
      (item) =>
        `- [${item.doc.id}] ${item.doc.title}\n  ${item.doc.content}`,
    )
    .join("\n");
}
