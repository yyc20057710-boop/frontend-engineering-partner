---
name: fep-add-api-route
description: 指导在本仓库中新增或修改 Next.js App Router API（deviceId 校验、store、JSON 响应）。在用户编辑 app/api、添加路由、或讨论设备级 API 时使用。
---

# 新增或修改 API 路由

## 前置阅读

- 对照现有实现：`app/api/settings/route.ts`（GET 查询参数 + POST JSON）、`app/api/messages/route.ts`、`app/api/chat/route.ts`。

## 核对清单

1. **deviceId**：从 `req.json()` 或 `new URL(req.url).searchParams` 读取；缺失时 `400` + `JSON.stringify({ error: "..." })` + `Content-Type: application/json`。
2. **校验**：在调用 `getSettings` / `replaceMessages` 等之前执行 `assertValidDeviceId(deviceId)`；在 `catch` 中返回 `400` 与用户可读 `error` 字符串。
3. **数据访问**：仅通过 `@/lib/db/store` 导出函数读写设备数据，不直接读文件路径。
4. **响应风格**：成功用 `Response.json` 或带 `application/json` 的 `Response`；流式接口单独使用 AI SDK 的 `toUIMessageStreamResponse` 等，不与普通 JSON 混用。
5. **LLM 相关**：需要模型时先 `getSettings(deviceId)`，再 `assertLlmConfigured(settings)`，用 `createLlmModel(settings)`。

## 反例

- 在未校验 `deviceId` 时访问 store（跨设备风险）。
- 返回 HTML 或纯文本而前端按 JSON 解析。
