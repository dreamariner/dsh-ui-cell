---
id: 040
type: fix
title: select 弹层仍白底（真因：弹层底色取自 select 自身背景，不是 color-scheme）
status: done
priority: P1
labels: [css, 消费端, 主题]
created: 2026-11-29
updated: 2026-11-29
assignee: lin
related: [039]
---

# 040 · fix · select 弹层仍白底（真因）

## 背景

issue 039 判定「Chromium 自绘弹层只认 select 的 used `color-scheme`」，在 `src/select.css`
声明 `color-scheme: light` / `body[data-ds-dark-theme] color-scheme: dark` 后按 done 收档
（2026-11-28）。消费端（dsh-notify 配置面板）重新 `add --force select` 后，Windows 深色
主题下**展开列表仍是白底**，说明 039 的根因判断不成立。

## 真因（2026-11-29 复核）

Windows / Linux 上，原生 `<select>` 展开后的列表是**页面外的系统控件**，不在页面 DOM 里，
CSS 够不到容器。它的配色来自两处，都跟 `color-scheme` 无关：

1. **面板底色取自 select 元素自身的 `background`**，取不到不透明色就回落到白
2. 条目文字取自 `<option>` 的 `color`，没写就跟随浏览器默认

本仓 select 的视觉底色一直画在包裹层 `.wrap` 上，`.select` 自己是
`background: transparent`，于是弹层拿到的背景是透明的，回落到白。`color-scheme` 只作用于
滚动条、原生控件这类 UA 部分，管不到弹层容器。

旁证：

- 宿主已经把 `html { color-scheme }` 设成 dark（ui-layout 的 theme-presenter），
  select 不声明时继承的就是 dark，弹层依旧白，说明 color-scheme 不是决定项
- 本机 Windows 本身就是深色（`AppsUseLightTheme = 0`），弹层依旧白，说明也不是
  跟随系统外观
- 同类组件库的 native select 封装踩的是同一个坑：透明背景 + 无 option 颜色导致弹层白底，
  改成不透明背景 + option 颜色后修复；结论原话是「color-scheme alone didn't help,
  an opaque background did」

## 修法

`src/select.css`：

- `.select` 的 `background: transparent` 改为 `var(--dsw-alias-bg-layer-1)`（深色实色
  `rgb(35, 35, 36)`，与面板同源；包裹层底色同值，收拢态外观不变）
- 新增 `.select option { background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); }`，管住条目配色
- `.wrap` 加 `overflow: hidden`：select 现在不透明，四角要跟包裹层圆角裁剪
- 保留 039 的 `color-scheme` 声明（UA 控件与滚动条仍需要，与弹层配色互补）

## 消费端动作

`add --force select`（只有 css 变了）。

## 验收标准

- [x] Windows 深色主题：展开列表深底浅字，与面板同源（2026-11-29 真机确认）
- [x] 收拢态外观与修改前一致（圆角处无直角溢出）
- 亮色主题：弹层底色与条目配色走同一组 token，未单独真机复验（风险低，下次切亮色顺手看一眼）

## 进度日志

- 2026-11-29 17:20  lin  复核真因（弹层取 select 自身背景，color-scheme 不是决定项）；
  改 select.css 并同步到消费端；宿主侧构建与测试通过。真机待验
- 2026-11-29 17:24  lin  真机验收通过（Windows 深色）：展开列表深底浅字，缺陷修复；
  消费端 dsh-notify 重新复制并提交
