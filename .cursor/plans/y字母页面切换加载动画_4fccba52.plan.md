---
name: Y字母页面切换加载动画
overview: 新增一个全局页面切换加载态，使用 SVG 绘制大写 Y，并通过填充脉冲实现简洁动效。实现保持项目现有 Tailwind + components/ui 视觉风格，不引入额外动画库。
todos:
  - id: add-y-loader-component
    content: 新增 Y 字母 SVG 脉冲加载组件 components/ui/y-loader.tsx
    status: completed
  - id: add-app-loading-entry
    content: 新增 app/loading.tsx 并接入 Y 加载组件作为全局页面切换加载态
    status: completed
  - id: verify-theme-and-a11y
    content: 检查暗色模式、无障碍属性和页面切换触发效果
    status: completed
isProject: false
---

# Y 字母页面切换加载动画实施计划

## 目标

在 Next.js App Router 的页面切换过程中显示统一加载动画：以 SVG 大写 `Y` 为主体，采用填充脉冲（pulse fill）动效，并兼容明暗主题。

## 实施步骤

- 在 `app` 路由层新增全局加载入口 `[app/loading.tsx](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/app/loading.tsx)`，用于页面切换时自动展示加载态。
- 新增可复用组件 `[components/ui/y-loader.tsx](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/components/ui/y-loader.tsx)`：
  - 使用 `svg` + `path` 绘制大写 `Y`；
  - 通过 `animate`（如 `animate-opacity`/`animate-pulse` 组合）实现填充明暗脉冲；
  - 预留可选尺寸与文案参数（如 `size`、`label`）以便后续复用。
- 在 `app/loading.tsx` 中用简洁容器（居中布局、轻量提示文案）承载 `Y` 动画，风格与现有 `zinc` 色系一致。
- 增加无障碍与体验细节：
  - 容器添加 `role="status"` 与 `aria-live="polite"`；
  - 提供屏幕阅读器可读文案（例如“页面加载中”）；
  - 动画节奏控制在不突兀范围（默认约 1.2s~1.6s 循环）。
- 自检与验证：
  - 运行静态检查并确认无新增 lints；
  - 手动在 `/`、`/settings`、`/analytics` 间跳转验证加载态触发、主题一致性与视觉稳定性。

## 影响文件

- 新增：`[app/loading.tsx](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/app/loading.tsx)`
- 新增：`[components/ui/y-loader.tsx](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/components/ui/y-loader.tsx)`
- （可选）若需统一动画变量，可能小幅补充 `[app/globals.css](C:/Users/yyc20/Desktop/code-work/大学的课程作业/大三-下-2026/智能应用系统开发/work/frontend-engineering-partner/app/globals.css)`

