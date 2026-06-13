---
name: 分析页时间与Token悬浮展示
overview: 仅在分析页“模型对比汇总”表格中增强时间与 Token 展示：时间支持悬浮查看秒单位，Token 支持按万/千万/亿分段展示并按就近规则处理万与千万区间。
todos:
  - id: add-time-tooltip-format
    content: 在 analytics 页面增加时间毫秒+秒提示格式化逻辑
    status: completed
  - id: add-token-unit-format
    content: 实现总 Tokens 的万/千万/亿分段与就近阈值规则
    status: completed
  - id: wire-table-cells
    content: 替换模型对比汇总表格时间列与总 Tokens 列渲染
    status: completed
  - id: verify-boundaries
    content: 按关键边界值检查展示并确认无新增 lint 问题
    status: completed
isProject: false
---

# 分析页时间与 Token 展示改造计划

## 目标与范围

- 仅修改 `[app/analytics/page.tsx](app/analytics/page.tsx)` 中“模型对比汇总”表格相关展示。
- 时间列（`Avg TTFT`/`P95 TTFT`/`Avg TPOT`/`P95 TPOT`/`Avg 耗时`）保持当前 `ms` 主展示，鼠标悬浮时显示对应秒值。
- `总 Tokens` 列改为分段单位显示：`万`、`千万`、`亿`；在 `1万~1千万` 区间按“就近万或千万”规则取单位。

## 实现步骤

- 在 `[app/analytics/page.tsx](app/analytics/page.tsx)` 新增两个格式化函数（或在现有函数旁扩展）：
  - `fmtMsWithSecTooltip(value)`：返回用于单元格展示的 `{displayMs, tooltipSec}` 或等价结构。
  - `fmtTokensByChineseUnit(value)`：实现单位分段与就近规则。
- 时间显示策略：
  - 单元格正文继续显示 `xxx ms`（与现有视觉一致）。
  - 使用 `title` 属性（原生 tooltip）显示秒值，例如 `9.000 s`（保留固定小数位，便于对齐认读）。
- Token 分段策略：
  - `< 1万`：原值（千分位）。
  - `>= 1亿`：用 `亿`。
  - `>= 1千万 且 < 1亿`：用 `千万`。
  - `1万 ~ 1千万`：比较该值到 `1万`与`1千万`刻度的“相对接近程度”，按就近输出 `万`或`千万`（你已确认采用就近阈值策略）。
- 将表格中 5 个时间列和 1 个 `总 Tokens` 列替换为上述新格式化输出，其他区域保持不变。

## 验证

- 手动验证“模型对比汇总”表格：
  - 时间列悬浮可看到秒单位信息；正文仍为 `ms`。
  - Token 在边界值（`9999`、`10000`、`5005000`、`10000000`、`100000000`）展示符合分段与就近规则。
- 运行一次 lint 检查 `[app/analytics/page.tsx](app/analytics/page.tsx)` 没有新增告警。

