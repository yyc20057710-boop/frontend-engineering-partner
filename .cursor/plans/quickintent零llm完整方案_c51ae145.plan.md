---
name: QuickIntent零LLM完整方案
overview: 为聊天接口设计一套完整的 quick-intent 短路机制：命中后不走 LLM 但仍兼容前端流式协议，并覆盖持久化、记忆策略、观测、回退与测试。
todos:
  - id: short-circuit-protocol
    content: 实现 quickIntent 命中后的协议兼容短路返回（不走 LLM）
    status: completed
  - id: short-circuit-side-effects
    content: 补齐短路分支的落库、记忆策略和结构化日志
    status: completed
  - id: fallback-and-safety
    content: 增加短路失败回退与风险意图固定拒绝保障
    status: completed
  - id: scenario-validation
    content: 按意图类别完成最小验收矩阵验证
    status: completed
  - id: docs-update-quickintent
    content: 更新 README 的 quickIntent 短路行为说明
    status: completed
  - id: constrained-random-reply
    content: 实现受控候选池随机组合回复（可变但可限制）
    status: completed
isProject: false
---

# QuickIntent 零 LLM 全面实施计划

## 目标与成功标准

- 将 `quickIntentMatch` 命中后的处理从“提示词强约束 + 仍调用 LLM”改为“服务端直接短路返回”，彻底实现 0 token 消耗。
- 对前端保持协议兼容：`useChat` 收到的仍是可展示的流式/消息格式，不出现“命中但无回复”。
- 数据一致性不退化：命中场景下消息历史、日志、记忆策略行为可预测且可观测。

## 现状与问题定位

- 当前 `chat` 路由在命中后只构造 `forcedReply`，但依然无条件执行 `streamText`，因此仍走 LLM。见 [app/api/chat/route.ts](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/app/api/chat/route.ts)。
- 早期改为 `Response.json({ messages })` 会破坏 AI SDK 的消费协议，导致前端可能不显示。前端依赖 `useChat + DefaultChatTransport`，见 [components/chat/chat-room.tsx](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/components/chat/chat-room.tsx)。

## 设计范围（覆盖“每个方面”）

- 意图分类层面：所有 `bypassLlm=true` 类型统一短路，不仅是“你好”。
- 协议层面：短路分支返回 AI SDK 可消费的 UIMessage 流/等价结构，不再返回普通 JSON。
- 数据层面：短路分支与常规分支在消息持久化策略上保持一致（`replaceMessages`）。
- 记忆层面：定义命中场景是否触发 `runMemoryExtract`（建议默认跳过 smalltalk/help/risk，保留可配置开关）。
- 安全层面：风险意图回复固定模板，禁止泄露可执行破坏步骤。
- 观测层面：补齐结构化日志字段，区分 `quick_intent_short_circuit` 与 `llm_stream`。
- 回退层面：短路构造失败时自动降级常规 LLM 链路，不影响可用性。
- 文案层面：回复从“固定字符串”升级为“受控候选池随机组合”，保证风格一致且不僵化。

## 实施步骤

1. 在 [app/api/chat/route.ts](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/app/api/chat/route.ts) 引入“短路返回函数”（如 `respondWithQuickIntent(...)`），专门处理 `bypassLlm`。
2. 使用 AI SDK 协议化返回（而非 `Response.json`）：构造 assistant 消息并以前端可消费方式输出，确保 `useChat` 能即时展示。
3. 抽离“命中后副作用”逻辑：
  - 历史消息：沿用 `uiMessagesToStored` + `replaceMessages`。
  - 记忆提取：按 `quickIntent.kind` 决定跳过/执行，避免无意义写入。
  - 日志：统一输出 `deviceId`、`kind`、`confidence`、`path=short_circuit`。
4. 将常规 LLM 路径保留为独立分支，确保 `quickIntent` 未命中时行为不变（意图分析、RAG、streamText、onFinish）。
5. 在 [lib/intent/quick-intent.ts](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/lib/intent/quick-intent.ts) 明确每个 `kind` 的处理策略元数据（是否短路、是否记忆、是否高风险）。
6. 在 [README.md](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/README.md) 增补“QuickIntent 短路机制说明”，包括命中类型、是否消耗 token、日志标识。
7. 在 [lib/intent/quick-intent.ts](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/lib/intent/quick-intent.ts) 引入“受控随机回复构造器”（如 `buildQuickIntentReply(kind, context)`），从受限数组中按规则随机组合句段。

## 受控随机回复设计（新增）

- 候选池结构
  - 按 `kind` 维护多段数组：`opening[]`、`coreAdvice[]`、`nextStep[]`。
  - 每段只允许来自白名单候选，不允许拼接自由文本或模型生成文本。
  - `risk_guard` 使用单独受限池，禁止出现可执行破坏步骤。
- 组合规则
  - 目标格式：`opening + coreAdvice + nextStep`，每段各取 1 条（可配置 2+1+1）。
  - 可加“去重约束”：同一轮会话内避免连续两次命中输出同一组合。
  - 可加“多样性阈值”：最近 N 次命中中同一模板组合不超过 1 次。
- 随机与可复现
  - 默认使用 `Math.random`；若开启调试模式，可基于 `deviceId + kind + day` 生成稳定伪随机种子，便于复现问题。
  - 日志记录 `templateId` 或 `segmentIndexes`，便于定位某次命中用了哪组模板。
- 安全与边界
  - 所有候选文案在代码中静态维护，不从用户输入中拼装指令。
  - 对高风险 `kind` 启用“固定拒绝语 + 可选安全建议”两段式，不参与普通池混排。
  - 设置最大长度和敏感词守卫，防止候选文案回归时引入违规语句。
- 配置建议
  - 新增可选配置项：`QUICK_INTENT_RANDOM_ENABLED=1`、`QUICK_INTENT_RECENT_WINDOW=5`（可后续加入 `.env.example`）。
  - 默认开启随机组合；若关闭则回退到每类第一条模板（便于问题隔离）。

## 验收矩阵（最小必须覆盖）

- `smalltalk`：输入“你好” -> 不调用 LLM -> 前端可见回复 -> 历史可见。
- `help/settings`：输入短句帮助或配置问题 -> 不调用 LLM -> 回复模板正确。
- `help/settings`：连续触发 3 次 -> 不调用 LLM -> 回复文案有变化但均来自受限候选池。
- `risk_guard`：输入危险指令 -> 固定安全回复 -> 不进入下游推理。
- `lint_conflict/build_tool`（若配置为不短路）：仍走 LLM，且输出不回归。
- 未命中场景：保持现有流式行为与记忆提取链路。
- 失败回退：短路构造异常时仍能走常规链路并返回可读错误/回复。
- 可控性验证：关闭随机开关后回复稳定；开启后组合有变化且日志可追踪模板来源。

## 建议代码组织

- [app/api/chat/route.ts](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/app/api/chat/route.ts)：入口分流、短路协议返回、统一落库与日志。
- [lib/intent/quick-intent.ts](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/lib/intent/quick-intent.ts)：规则与策略元数据。
- [lib/intent/quick-intent.ts](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/lib/intent/quick-intent.ts)：规则、策略元数据、受控随机模板池与组合器。
- [lib/messages/map-ui.ts](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/lib/messages/map-ui.ts)：复用消息转换，保证存储一致性。
- [README.md](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/README.md)：机制文档与调试说明。

## 风险与规避

- 风险：短路返回格式不符合 AI SDK 协议导致前端空白。
  - 规避：优先使用与 `toUIMessageStreamResponse` 同族的协议化返回方式，避免手写 JSON。
- 风险：短路场景重复写入或与常规 `onFinish` 重复落库。
  - 规避：短路分支单独落库并提前 return，常规分支保持原逻辑。
- 风险：高风险拦截误判。
  - 规避：先保持保守词表 + 记录命中日志，后续基于样本迭代。
- 风险：随机组合导致语义不连贯或口径漂移。
  - 规避：分段候选按语义位维护（开场/建议/下一步），并在 PR 前做人工抽样验读。
- 风险：随机性导致缺陷难复现。
  - 规避：调试模式支持稳定种子，日志记录模板索引。

## 执行顺序

1. 先修协议兼容短路（阻断“命中无回复”核心问题）。
2. 再补齐副作用策略（记忆/日志/回退）。
3. 实现受控随机组合与可追踪日志。
4. 最后做全场景验收并更新文档。

