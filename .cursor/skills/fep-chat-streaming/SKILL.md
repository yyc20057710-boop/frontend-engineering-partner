---
name: fep-chat-streaming
description: 梳理聊天流式链路与 AI SDK 用法（UIMessage、streamText、持久化）。在用户修改聊天 UI、useChat、POST /api/chat、或消息落库时使用。
---

# 聊天流式与持久化

## 服务端（`app/api/chat/route.ts`）

1. Body：`{ deviceId, messages: UIMessage[] }`；校验后 `assertValidDeviceId`、`getSettings`、`assertLlmConfigured`。
2. **系统提示**：`buildSystemPrompt(getProfile(deviceId))` + 可选 `retrieveRagContext(lastUserText)` 拼接段落。
3. **模型消息**：对 `messages` 去掉 `id` 后传入 `convertToModelMessages`，再 `streamText({ model, system, messages })`。
4. **响应**：`result.toUIMessageStreamResponse({ originalMessages: messages, onFinish: ... })`。
5. **onFinish**：用 `textFromUiMessage(responseMessage)` 取助手文本；`uiMessagesToStored(finalMessages)` 后 `replaceMessages(deviceId, stored)`；再 `runMemoryExtract(deviceId, lastUserText, assistantText)`。持久化失败仅 `console.error`，不抛到客户端。

## 前端

- 请求与 `deviceId`、消息列表形状须与上述 body 一致；改动字段时同步改 `map-ui` / `stored-to-ui` 与组件内组装逻辑。

## 检查

- 修改流式头或 body 后，用浏览器或现有设置页连通性测试验证一轮完整对话与历史 reload。
