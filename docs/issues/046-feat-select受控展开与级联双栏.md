---
id: 046
type: feat
title: Select 支持受控展开（open / onOpenChange / closeOnChange）
status: superseded
priority: P2
labels: [组件, 消费端]
created: 2026-12-03
updated: 2026-12-03
assignee: lin
related: [041, 047]
---

# 046 · feat · Select 受控展开

## 背景与动机

041 把 Select 改成自绘弹层后，开合状态是**组件内部的** `useState`：消费端看不到
「弹层开没开」，也就没法在别处把它推开；`commit()` 也无条件收起。

消费端要「程序化开合」或「两个下拉联动」时，此前有两套土办法：自己再写一个下拉
（重复实现 listbox 键盘走查、typeahead、IME 守卫、外点关闭），或者用 `setTimeout`
抢在组件收起后立刻重新展开（闪烁、丢焦点、行为不可测）。两条都是绕路。

（本 issue 最初是被 dsh-ledger 的「双栏级联」需求带出来的：选一级项时右边同时弹出
二级列表。那条交互实机走查后被否 —— 不是「双栏」，而是**悬停一级项、子弹菜单贴着
它右侧展开**的经典级联，见 issue 047。这三个 prop 本身是通用能力，留下。）

## 方案

三个新 prop，都是**加法**（不传即旧行为，零破坏）：

- `open?: boolean`：给了就受控（外部说开就开、说关就关），不给仍组件自管
- `onOpenChange?: (open: boolean) => void`：开合变化通知；受控时组件只通知，不擅自改
  外部的 `open`
- `closeOnChange?: boolean`：选中后是否收起，默认 true

配套两个实现细节：

1. **受控打开时初始激活项照常算**：原来初始激活项只在 `openPopup()` 里算（点击 / 键盘
   打开）。受控时外部直接把 `open` 置 true，这条路走不到，激活项会停在 -1。改为
   `useLayoutEffect` 挂在 `open` 上统一算：依赖只挂 `open`，`options` / `value` 走 ref
   读最新 —— 否则消费端每次渲染换新数组（`options={list.map(…)}` 是常态）会不停重置
   激活项，键盘走查直接失灵。
2. **`closeOnChange={false}` 时不抢焦点**：原先 `commit()` 收弹层后把焦点归还触发器
   （点击路径焦点会落在条目按钮上，弹层一收焦点就悬空）。不收弹层时焦点交给外部处置
   （下游自己决定把焦点移到哪儿）。

## 约束与代价

- Select 是本仓自有件（`upstream: null`），加 prop 不涉及偏离登记（041 的先例：自绘化
  之后已与上游无对应关系）
- 消费端要吃到新能力必须重新 `add --force`（复制件与本仓解耦后不自动更新）
- `open` 受控时组件**不会**自行改 `open`，这是标准受控语义：外部不改，弹层就按外部
  的状态走（点触发器只会发通知）

## 验收标准

- [x] 受控 `open`：外部给 true 直接展开，初始激活项落在选中项上
- [x] 受控 `open`：点触发器只通知不改外部状态；外部关掉则弹层收
- [x] `closeOnChange={false}`：选中后弹层不收
- [x] `pnpm test` / `pnpm typecheck` 绿
- [x] demo / 用法块 / 组件速查同步（`pnpm skill:usage`）

## 进度日志

- 2026-12-03  lin  建档并实现：三个 prop + 受控展开状态机 + `useLayoutEffect` 初始
  激活项 + `closeOnChange` 焦点归属；select 行为测试四例；文档站 demo 与用法块、
  组件速查已重生成
  （同日补记：原先把「双栏级联」写成这三个 prop 的用途，实机走查后那条交互被否，
  级联改走 issue 047 的悬停子菜单；这三个 prop 留下作为通用能力）
- 2026-12-03  lin  **本 issue 作废（superseded）**：三个 prop 已在 issue 047 的收尾中移除。
  理由：级联子菜单用「悬停展开子弹」解决了原先要靠受控开合实现的「两个下拉联动」，
  受控开合失去用途；保留两套开合状态源只会增加不同步的风险。实现与测试均已删除。
