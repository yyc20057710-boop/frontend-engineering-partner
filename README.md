# 前端工程搭档（Frontend Engineering Partner）

一个基于 Next.js 15 的中文对话式前端工程助手。  
支持流式聊天、按设备隔离的本地设置与消息持久化、基础记忆模式以及可选的 RAG 上下文注入。

## 功能特性

- 对话式前端开发辅助，支持流式回复
- 本地设备 ID 识别，不同设备独立保存历史与配置
- 设置页可配置 `Base URL`、`Model`、`API Key`
- 支持三种记忆模式：`off`、`merge`、`strict`
- 启动时自动加载历史消息；无历史时可生成开场消息
- 预留 RAG 检索上下文接入能力（可后续扩展）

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
