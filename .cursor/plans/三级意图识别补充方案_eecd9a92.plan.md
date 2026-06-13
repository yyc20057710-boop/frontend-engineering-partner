---
name: 三级意图识别补充方案
overview: 基于现有聊天链路与存储安全实现，补充一份可直接执行的三级意图识别方案，覆盖正则词库、AI意图模板和代码安全兜底规则，并给出预期实现效果。
todos:
  - id: audit-current-flow
    content: 梳理 chat/memory/store 现有实现并映射到三层职责
    status: completed
  - id: expand-layer1
    content: 补充第一层正则词库分类、回复模板和命中优先级
    status: completed
  - id: expand-layer2
    content: 补充第二层AI意图识别提示词模板与效果示例
    status: completed
  - id: expand-layer3
    content: 补充第三层安全检查规则与失败回退规范
    status: completed
  - id: polish-doc
    content: 整合流程图与文档结构，形成可执行补充方案
    status: completed
isProject: false
---

# 三级意图识别补充执行计划

## 目标

在现有文档基础上，补全一版“可实施”的项目方案：明确第一层正则命中策略与回复模板、第二层AI意图识别与槽位抽取模板、第三层安全规则与失败回退路径，确保与当前代码实现一致。

## 现有实现对齐点

- 聊天入口已在 `[C:\Users\yyc20\Desktop\code-work\大学的课程作业\大三-下-2026\智能应用系统开发\work\frontend-engineering-partner\app\api\chat\route.ts](C:\Users\yyc20\Desktop\code-work\大学的课程作业\大三-下-2026\智能应用系统开发\work\frontend-engineering-partner\app\api\chat\route.ts)` 完成 `deviceId` 校验、LLM 配置校验、流式响应与 `onFinish` 持久化。
- 系统提示词已在 `[C:\Users\yyc20\Desktop\code-work\大学的课程作业\大三-下-2026\智能应用系统开发\work\frontend-engineering-partner\lib\prompts\system.ts](C:\Users\yyc20\Desktop\code-work\大学的课程作业\大三-下-2026\智能应用系统开发\work\frontend-engineering-partner\lib\prompts\system.ts)` 约束回答结构与防幻觉。
- 记忆抽取与白名单校验已在 `[C:\Users\yyc20\Desktop\code-work\大学的课程作业\大三-下-2026\智能应用系统开发\work\frontend-engineering-partner\lib\memory\run-extract.ts](C:\Users\yyc20\Desktop\code-work\大学的课程作业\大三-下-2026\智能应用系统开发\work\frontend-engineering-partner\lib\memory\run-extract.ts)`、`[C:\Users\yyc20\Desktop\code-work\大学的课程作业\大三-下-2026\智能应用系统开发\work\frontend-engineering-partner\lib\memory\merge.ts](C:\Users\yyc20\Desktop\code-work\大学的课程作业\大三-下-2026\智能应用系统开发\work\frontend-engineering-partner\lib\memory\merge.ts)`、`[C:\Users\yyc20\Desktop\code-work\大学的课程作业\大三-下-2026\智能应用系统开发\work\frontend-engineering-partner\lib\llm\schemas.ts](C:\Users\yyc20\Desktop\code-work\大学的课程作业\大三-下-2026\智能应用系统开发\work\frontend-engineering-partner\lib\llm\schemas.ts)` 实现。

## 执行内容

1. 在 `[C:\Users\yyc20\Desktop\code-work\大学的课程作业\大三-下-2026\智能应用系统开发\work\frontend-engineering-partner\docs\意图识别方案.md](C:\Users\yyc20\Desktop\code-work\大学的课程作业\大三-下-2026\智能应用系统开发\work\frontend-engineering-partner\docs\意图识别方案.md)` 增补“第一层词库执行表”：
  - 分类：寒暄/帮助/设置引导/规范短问/构建工具短问。
  - 每类包含：正则示例、命中条件（长度与关键词）、固定回复模板、是否绕过LLM。
  - 补充优先级与冲突处理规则（先高置信短句，再降级到AI层）。
2. 增补“第二层AI意图模板”：
  - 提供可直接加入 system 的意图标签与槽位定义模板。
  - 明确输出策略：默认自然语言回答，结构化字段仅内部推理；用户要求 JSON 时再切换。
  - 给出 2-3 个贴合本项目的输入/输出效果示例（lint冲突、CI最小化、配置排障）。
3. 增补“第三层安全检查规则落地清单”：
  - 绑定代码位置与规则编号（`assertValidDeviceId`、`assertLlmConfigured`、`profileDeltaSchema`、JSON 解析失败回退、strict 模式跳过写入、API Key 静态加密）。
  - 增加“危险指令保护建议”与“失败可观测性”条目（错误响应与 warning 文案约定）。
4. 补充一张简短流程图，展示三层分流与回退路径，便于课程汇报和后续实现。

```mermaid
flowchart TD
userInput[UserInput] --> layer1[Layer1RegexMatch]
layer1 -->|hitNoAmbiguity| templateReply[TemplateReplyNoLLM]
layer1 -->|missOrAmbiguous| layer2[Layer2AIIntentAndSlots]
layer2 --> safety[Layer3CodeSafetyGuards]
safety -->|pass| streamReply[StreamReplyAndPersist]
safety -->|fail| safeFallback[SafeErrorOrSkipWrite]
```



## 交付结果

- 产出一份可直接纳入课程报告与项目文档的“三级意图识别补充执行方案”。
- 文档内容与当前仓库实现一致，后续可直接据此拆分为 API 与提示词改造任务。

