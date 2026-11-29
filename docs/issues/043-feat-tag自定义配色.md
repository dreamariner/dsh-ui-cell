---
id: 043
type: feat
title: Tag 支持自定义 accent 配色（color prop：inline 变量 + 状态色调同款 tint 公式）
status: done
priority: P3
labels: [组件, 消费端, 上游跟进]
created: 2026-11-29
updated: 2026-11-29
assignee: lin
related: [014]
---

# 043 · feat · Tag 自定义配色（color prop）

## 背景与动机

Tag 现役 8 个 tone 全是官方给定的语义面（outline / solid / neutral / quiet + 四个状态色），
插件作者想要语义外的标识色（比如环境标签 dev / staging / prod 各一色）时没有干净路径：
`className` 透传自己写 CSS 压不过 tone 选择器的特异性（`.tag[data-tone=…]` 是 0,2,0）。

可行性两层铺垫都现成：

1. **红线 1 的白名单例外**明确包含「组件自有变量（组件自己 inline 设置）」，
   SegmentedControl 的 `--dsh-segment-count/index` 是先例；token 存在性护栏已通用支持
   「条目自身脚本里 inline 设置的变量自动豁免」。
2. **状态色调已经在用 tint 公式**（`color-mix(in srgb, <色> 10%, transparent)` 底 +
   本色文字），公式里的色换成任意值都成立：文字就是 accent 本色、底色只薄染 10%，
   不需要为自定义色再配「文字黑还是白」的第二色，亮暗主题共用。

## 方案

- 新增可选 `color?: string` prop：存在（非空串）时 inline 设 `--dsh-tag-accent` 并打
  `data-custom` 标记；CSS 走 `.tag[data-custom]` tint 规则（放在 tone 规则之后，同特异性
  按源序覆盖任何 tone 的配色），外观对齐状态色调（去边框）；几何不变
- 现役 8 个 tone 原样保留，零破坏；`tone` 与 `color` 并存时 color 覆盖配色
- 选色责任在消费端（选亮度中等的色，暗色主题下避免过暗色值），文档写明

## 约束与代价

- tag 是官方保真复制件，加 prop = 本仓侧改动 → 走偏离登记（014 / 041 先例）；
  后续 DSH 升级的跟进说明写入升级 SOP（「四之一」，本仓侧差异当补丁层重放）
- 护栏：`--dsh-tag-accent` 的存在性由「inline 设置即豁免」的通用规则自然覆盖，
  另照 segment 先例加专检；新增 tag 行为测试

## 验收标准

- [x] `<Tag color="…">` 渲染为 tint 外观（文字本色 + 10% 薄染、无边框），亮暗主题都可读
- [x] 未给 color 时行为与旧版完全一致（8 个 tone 逐一无回归）
- [x] `pnpm test` / `pnpm typecheck` / `upstream:check` 绿（偏离集合 11 条，全部已登记）
- [x] demo / 用法块 / 组件速查 / 文档站同步

## 进度日志

- 2026-11-29  lin  建档并实现：color prop + `--dsh-tag-accent` inline + data-custom 标记 +
  tint 规则；偏离登记与 registry upstream 注记更新；AGENTS.md 自有变量例外措辞同步；
  升级 SOP 增「四之一」处理说明；demo 补三组自定义色示例；tag 行为测试两例 + 自有变量专检；
  用法块 / 组件速查 / 文档站重生成；护栏与类型全绿
