---
id: 048
type: chore
title: 上游跟进 DSH v0.3.0-rc.1（整批升级 + React 19 类型面 + 目录随迁）
status: done
priority: P2
labels: [上游跟进]
created: 2026-12-13
updated: 2026-12-13
assignee: jianan
related: []
---

# 048 · chore · 上游跟进 DSH v0.3.0-rc.1

## 背景

DSH 0.3.0-rc.1（bb6cdc3826）三个大变化：ui-primitives 源码全部从 `src/` 挪进
`src/client/`（样式 `src/styles/` 未动）；宿主转 React 19 类型面；新增 SearchField
与 ongoingLoaderClock 两个件。本仓 48 个有上游出处的条目全部要按新路径与新基线重对。

## 做了什么

1. **React 19 类型面**：`useRef<T>(null)` 的 `RefObject<T | null>` 化
   （use-menu-submenu 的 panelRef / listRef 登记为本仓侧类型偏离）；json-tree 的无参
   `useRef(undefined)`；accordion / collapsapsible / text-shimmer 的 INERT 双版本惯用法。
2. **upstream 路径随迁**：48 条 upstream 字段 + 源文件头注的 `src/` → `src/client/`。
3. **新件收录**：search-field（含 own registry 条目与依赖闭包）、
   use-ongoing-loader-clock（ongoing-loader-clock + hook 两文件一条目）。
4. **46 件保重重导**（diff 工具逐件验证一致）+ 偏离件可跟部分跟随：
   - disclosure-row：rc.1 把 `leading` 收紧为 `open && expandable`（不可展开的打开行保图标），已跟，登记理由收窄为「只剩动画状态机」
   - icons：check-circle-outline 官方重绘为 circle 元素画法，已跟；已带 19 个图标 path 与 rc.1 artwork 逐字节比对一致；FileOutline 为本仓自绘（上游无此 glyph）
   - read-block / code-block：onWrap 提升为 useCallback（CodeToolbar memo 比较不再被内联箭头打穿）；code-block 内联 banner 提为具名 CodeBanner
   - modal / risk-confirmation / terminal-block / diff-block：rc.1 细节（头栏 padding、anywhere 换行、4 个 data 属性、onWrap 提升）
5. **偏离登记复核**：11 条逐条对 rc.1 复核，理由文本更新（icon 的 rc.5 新增图形说法
   改成 rc.1 全表口径；code-highlighting 补「700 行差异全在流式会话裁剪范围」；
   anchored-position 补「rc.1 的 Menu/MenuSurface 全面用 anchor() 落位，方向未变」）。
   upstream:check 断言「实际 11 == 登记 11」全绿。
6. **token 快照重生成**：467 个 token（rc.5 → rc.1 净增 3：appearance-selected 两个、
   bg-presentation-stage；零删除）。rc.1 快照留档 `tokens/official-tokens@0.3.0-rc.1.json`。
7. **锚点（最后改）**：registry dshVersion/dshCommit → rc.1；minHostDsh rc.2 → rc.1
   （依据是组件面验证而非 token：引用 token 在 rc.2 清单里已齐）；偏离登记 baseline → rc.1；
   tests 的 `dshVersion` 正则放行 0.3；README / SKILL / SOP / CI 注释的基线文案同步。
8. **护栏顺手修**：pnpm 11.29 的构建脚本闸拦 esbuild（vitest 链），`pnpm approve-builds esbuild` 非交互放行。

## 门禁

`pnpm test` 222 通过 1 跳过；`pnpm typecheck` 0 错；`pnpm vendor:check` 逐字节一致；
`pnpm upstream:check` 偏离集合与登记一致（11/11）。

## 待办（消费端回流）

六个消费仓的复制件要重新 `add --force`（账期面板仓 10 件、创作工作台 4、内部插件仓 4、
通知插件 2、账本插件 1、进度插件 1）。复制件回流后跑各自门禁与实机回归。

## 版本

0.9.0（rc.1 基线 + 新件两枚 + 46 件重导，minor）。npm 发布待令牌恢复。
