# 前端工程搭档（Frontend Engineering Partner）

一个基于 Next.js 15 的中文对话式前端工程助手。  
支持流式聊天、按设备隔离的本地设置与消息持久化、基础记忆模式以及可选的 RAG 上下文注入。

## 功能特性

- 对话式前端开发辅助，支持流式回复
- 本地设备 ID 识别，不同设备独立保存历史与配置
- 可选：配置 `STORE_ENCRYPTION_KEY` 后，对 `data/store.json` 内的 `apiKey` 做 AES-256-GCM 静态加密
- 设置页可配置 `Base URL`、`Model`、`API Key`
- 支持三种记忆模式：`off`、`merge`、`strict`
- 启动时自动加载历史消息；无历史时可生成开场消息
- 预留 RAG 检索上下文接入能力（可后续扩展）
- QuickIntent 快速分流：命中短句场景时可 0 LLM 短路回复（协议兼容 `useChat`）

## 技术栈

- Next.js 15（App Router）
- React 19 + TypeScript
- Tailwind CSS 4
- AI SDK（`ai`、`@ai-sdk/react`、`@ai-sdk/openai`）
- Zod

## 快速开始

### 1) 安装依赖

```bash
npm install
```

### 2) 配置环境变量（可选）

复制示例配置：

```bash
cp .env.example .env.local
```

`.env.example` 中可配置默认模型参数（也可在页面设置中覆盖）：

- `OPENAI_API_KEY`
- `OPENAI_BASE_URL`（默认 `https://api.openai.com/v1`）
- `OPENAI_MODEL`（默认 `gpt-4o-mini`）
- `RAG_ENABLED`（默认 `1`，设为 `0` 可关闭检索上下文注入）
- `QUICK_INTENT_RANDOM_ENABLED`（默认 `1`，控制 quick-intent 是否随机组合模板）
- `QUICK_INTENT_RECENT_WINDOW`（默认 `5`，避免近期重复模板）
- `STORE_ENCRYPTION_KEY`（可选：启用后 `store.json` 中的 `apiKey` 加密存储）

### 3) 启动开发环境

```bash
npm run dev
```

启动后访问：`http://localhost:3000`

## 页面与接口说明

### 页面

- `/`：聊天主界面
- `/settings`：模型参数、API Key、记忆模式设置与连通性测试

### 主要 API

- `POST /api/chat`：聊天流式回复
- `GET/POST /api/settings`：读取/保存设备级设置
- `GET /api/messages`：读取历史消息
- `POST /api/greeting`：生成开场消息
- `POST /api/health`：测试模型服务连通
- `POST /api/memory/merge`：记忆合并相关能力

## 目录结构（核心）

```text
app/
  (chat)/page.tsx            # 聊天页面入口
  settings/page.tsx          # 设置页面
  api/
    chat/route.ts            # 聊天接口
    settings/route.ts        # 设置接口
    messages/route.ts        # 历史消息接口
    greeting/route.ts        # 开场消息接口
    health/route.ts          # 健康检查接口
    memory/merge/route.ts    # 记忆合并接口

components/chat/
  chat-room.tsx              # 聊天室主组件
  markdown-body.tsx          # Markdown 渲染组件

data/
  store.json                 # 本地数据存储（运行后生成/更新）
```

## 常用命令

```bash
npm run dev     # 启动开发环境（Turbopack）
npm run build   # 生产构建
npm run start   # 启动生产服务
npm run lint    # 代码检查
```

## 说明

- 项目将设备相关设置和部分数据保存在本地服务端 `data` 目录中。
- `API Key` 会以本地项目数据形式保存，请勿将敏感信息提交到公开仓库。
- 若设置 `STORE_ENCRYPTION_KEY`，落盘的 `apiKey` 为密文（`enc:v1:` 前缀）；运行时读入后解密再调用模型。更换或丢失该环境变量将无法解密已有密文。
- 启用加密后，若 `store.json` 里仍是明文 Key，**下一次读库时会自动重写为密文**（无需再点一次保存）。
- `POST /api/chat` 中 quick-intent 命中（`smalltalk/help/settings/risk_guard`）会直接短路，不调用 LLM；日志会记录 `templateId` 与 `segmentIndexes` 便于排查。
