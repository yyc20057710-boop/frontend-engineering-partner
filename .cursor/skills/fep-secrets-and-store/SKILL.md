---
name: fep-secrets-and-store
description: 说明设备 store、API Key 静态加密与类型同步。在用户修改 lib/db、.env.example、设置页 apiKey、或讨论密钥落盘时使用。
---

# 密钥与 Store

## 文件与类型

- 持久化文件：`data/store.json`（由 `lib/db/store.ts` 管理）。
- 结构变更必须更新 `lib/db/types.ts`（`UserSettings`、`DeviceRecord`、`StoredMessage` 等），并保证读写、迁移逻辑一致。

## 静态加密（可选）

- 环境变量 `STORE_ENCRYPTION_KEY` 存在时，按 `lib/db/api-key-at-rest.ts` 对 settings 中的 `apiKey` 做加解密；不要另写一套算法或密钥派生方式。
- 文档与示例只出现在 `.env.example` / README；不要在代码或测试里提交真实密钥。

## 设置页与 API

- `GET /api/settings` 仅返回 `hasApiKey` 布尔值，不回传密钥明文。
- `POST /api/settings` 接收 `apiKey` 时写入 store，并走与 store 相同的加密路径。

## 自检

- 改动加密逻辑后：无密钥、有密钥、轮换密钥（若支持）三种路径至少手动想定一遍数据形态。
