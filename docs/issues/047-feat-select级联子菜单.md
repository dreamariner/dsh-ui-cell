---
id: 047
type: feat
title: Select 支持级联子菜单（一级项挂 children，悬停贴右侧展开子弹）
status: done
priority: P2
labels: [组件, 消费端]
created: 2026-12-03
updated: 2026-12-03
assignee: lin
related: [041, 046]
---

# 047 · feat · Select 级联子菜单

## 背景与动机

dsh-ledger 的「记一笔」要做类目 → 科目的两级选择（023）。第一版做成了**双栏**：
类目列表展开着，右边同时列出该类目下的科目，两个下拉并排。实机走查被否 ——
「从来没有见过这种奇怪的交互」。

要的是**经典级联菜单**：一级列表展开后，**鼠标移到某个一级项上**，子弹菜单贴着
它的**右侧**展开（顶边对齐那一行），移开就换组 / 收起。

kit 里现成的两套浮层机制都不合适：

- `Menu` 家族有悬停子菜单（`useMenuSubmenu` + CSS anchor 定位），但那是 **menu 语义**
  （role=menuitem、菜单项模型），触发器与条目样式都不是 Select 那一套；套到 Select 上
  等于换一种控件
- `Select` 自己没有子弹的概念，041 之后开合与激活项全是组件内部状态

结论：**把子弹做进 Select 自身** —— 一级项挂 `children`，悬停即在右侧展开子弹。

## 方案

- `SelectOption.children?: readonly SelectChildOption[]`：挂上子弹后，一级项变成
  「可展开的父项」（条目右侧出箭头，键盘可聚焦）
- 子弹菜单：第二个 portal 面板，`useAnchoredPosition` 的 `side: 'right'` + `getAnchorRect`
  取被悬停那一行的屏幕矩形 → **贴着它的右侧、顶边对齐那一行**（经典级联的落位）
- 悬停换一级项 → 子弹跟着换；移到没有子弹的一级项 → 子弹收掉（**200ms 指针宽限**，
  复用 Menu 家族的 `usePointerGrace`：指针从一级项跨到子弹要跨一道缝）
- 选中子弹：`onChange` 报 `level: 2` 并带 `parentValue`（所属一级项的值）；一级项
  本身选中仍报 `level: 1`
- 触发器显示的仍是一级项的名字（值落在子弹上时回溯到它所属的一级项）
- 键盘：方向键在一级列表里换人时子弹跟着换；右方向键进子弹（焦点送进子弹第一项）；
  子弹里上下走位、Enter 选中、Esc / 左方向键退回一级

## 约束与代价

- Select 是本仓自有件（`upstream: null`），加能力不涉及偏离登记
- 新增依赖 `pointer-grace`（行为模块，registry 登记为独立条目）
- 消费端要吃到必须重新 `add --force`
- 没挂 `children` 的用法行为一字不变（`onChange` 多出的 `level` / `parentValue` 是
  可选位，旧消费端不读）

## 验收标准

- [x] 悬停可展开的一级项 → 子弹菜单在右侧弹出，列的是它的子弹
- [x] 悬停换一级项 → 子弹换成那组；悬停无子弹的一级项 → 子弹收掉
- [x] 点子弹 → `level: 2` + `parentValue`，两级一起收；点一级项 → `level: 1`
- [x] 值落在子弹上时，触发器显示一级项的名字，一级行呈选中态
- [x] 键盘：ArrowRight 进子弹、Enter 选中子弹
- [x] `pnpm test` / `pnpm typecheck` 绿
- [x] demo / 用法块 / 组件速查同步（`pnpm skill:usage`）

## 进度日志

- 2026-12-03  lin  建档并实现：`children` 语义 + 子弹面板（side=right + getAnchorRect
  贴行落位）+ 悬停换组 + 指针宽限 + 子弹键盘走查 + 触发器显示回溯；select 行为测试
  六例；CSS 补可展开项（箭头）与子弹面板；registry 补 pointer-grace 依赖；
  文档站 demo 改「Select（级联子菜单）」并重生成用法块与组件速查
