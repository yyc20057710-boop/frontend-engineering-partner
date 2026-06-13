---
name: fep-ui-style-consistency
description: 统一本项目的视觉与组件用法（Tailwind 4、components/ui、cn），并通过已配置的 chakra-ui MCP 拉取 Chakra v3 官方 props/示例/安装说明作对照。在用户改样式、布局、components/ui、聊天/设置页或提出「界面一致、设计规范」时使用。
---

# 项目样式与组件一致性

## 本仓库基线（实现必须以代码为准）

- **样式引擎**：Tailwind CSS 4；全局见 `app/globals.css`（`@theme inline`、`--background` / `--foreground`、暗色 `prefers-color-scheme`）。
- **字体**：`app/layout.tsx` 使用 Geist / Geist Mono 变量；`html lang="zh-CN"`，界面文案用简体中文。
- **类名合并**：组合 Tailwind 时用 `@/lib/utils` 的 `cn()`（`clsx` + `tailwind-merge`），避免手写字符串拼接导致覆盖顺序错误。
- **基础组件**：优先使用 `components/ui/*`（Radix + `class-variance-authority`）。现有主色为 **zinc** 阶梯（如 `bg-zinc-900`、`dark:border-zinc-600`），圆角多为 `rounded-md`，焦点环 `focus-visible:ring-2 focus-visible:ring-zinc-400`；新增变体时与 `components/ui/button.tsx` 等文件对齐，不要随意引入第二套主色（除非用户明确要求主题改版）。

## 一致性操作要点

1. **新界面**：先搜是否已有 `Card` / `Button` / `Input` / `ScrollArea` 等可复用；扩展用 `className={cn("...", className)}`，不要把大块样式散落在页面根节点。
2. **间距与层次**：使用 Tailwind 间距刻度（如 `gap-2`、`p-4`）；与 `components/chat/chat-room.tsx`、设置页布局保持同一密度习惯。
3. **暗色模式**：凡在亮下新增背景/边框，需检查 `dark:` 是否与现有 `button` / `card` 一致。
4. **Chakra**：根布局由 `components/chakra-root-provider.tsx` 包裹；系统使用 `createSystem(defaultConfig, { preflight: false })`，避免 Chakra 与 **Tailwind 4** 的 `@layer` 冲突导致工具类失效。新界面可选用 Chakra 或沿用 `components/ui`，同一交互区尽量避免两套按钮/表单混用。

## 使用 Chakra UI MCP（`.cursor/mcp.json` 中的 `chakra-ui`）

在需要**官方组件契约、示例代码或迁移对照**时，主动调用该 MCP（IDE 中工具名常带 `chakra-ui` 前缀）。常见用法：

| 目的 | 建议调用的 MCP 能力 |
|------|---------------------|
| 浏览可用组件名 | `list_components` |
| 查某组件的 props / variant | `get_component_props`（传入组件名，如 `button`、`dialog`） |
| 要可复制示例 | `get_component_example` |
| 讨论在本仓库接入 Chakra 的安装步骤 | `installation`，framework 选 `next-app` |
| 怀疑存在 Chakra v2→v3 API 混用 | `v2_to_v3_code_review`，选择对应 scenario |

**用法原则**：用 MCP 拉取的是 **Chakra v3 文档与 API 真相**；本仓库默认仍用 **Tailwind + `components/ui`** 实现。可将 Chakra 的 variant/size、无障碍与结构建议映射到现有 CVA + Tailwind，而不是直接混两套未安装的库。

## 自检清单

- [ ] 新样式是否走 `cn()` 且未破坏 `tailwind-merge` 预期？
- [ ] 是否与 `globals.css` 的语义色变量一致（背景/前景）？
- [ ] 若查了 Chakra MCP，是否在回复中区分「文档参考」与「本仓库实际采用的栈」？
