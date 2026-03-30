/**
 * 可选 RAG 注入点（计划第 10 周）：当前返回空上下文，便于在 api/chat 中统一接入。
 */
export async function retrieveRagContext(query: string): Promise<string> {
  void query;
  return "";
}
