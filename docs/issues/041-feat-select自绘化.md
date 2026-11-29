---
id: 041
type: feat
title: select 自绘化（对齐 shadcn：portal 弹层替代原生 select 弹层）+ config-field 同款跟进
status: open
priority: P2
labels: [组件, 行为, a11y, 消费端]
created: 2026-11-29
updated: 2026-11-29
assignee: lin
related: [039, 040, 014]
---

# 041 · feat · select 自绘化 + config-field 同款跟进

## 背景与动机

039 / 040 两轮修原生弹层白底，真因是 Windows / Linux 上展开列表是页面外的系统控件，
页面 CSS 只有三个口子（select 自身 background、option 的 color、color-scheme）。
040 修复后这这条路的天花板就到了：弹层圆角、条目 hover、分组、多选、开合动画永远做不了，
且每换一个平台就要重新踩一遍「哪些口子漏进来」的坑。

复审 040 时发现**修复没有覆盖全部原生 select**：

- `config-field.tsx:57`（官方 ConfigField.tsx 复制件，014 已有本仓侧改动）也渲染裸 `<select>`。
  `.field select` 给了不透明 `bg-layer-3`，但没有 option 配色与 color-scheme，
  Windows 深色下弹层配色未封口，是 040 同款问题未修。

同时本仓已经长出了完整的自绘基础设施（registry 97 条目中 30+ 为「本仓自有，对齐 shadcn」）：
combobox（portal + 锚定 + listbox 语义 + 键盘走查）、popover、use-anchored-position、
use-dismiss-on-outside-pointer。select 是下拉类组件里唯一还留原生弹层的。

场景复核：消费端是 DSH Desktop 桌面 webview 的配置面板，原生 picker 的移动端收益约等于零；
a11y 与键盘改手工后由 combobox 已验证的模式承接。自绘化的两个前提（有基建、场景允许）都已成立。

## 审计结论（2026-11-29，全部 97 条目扫原生元素）

- 有「UA 弹层够不到」问题：**select**（040 已修样式天花板仍在）、**config-field**（未修，本 issue 一并处理）
- 同族低危，不改动自绘：checkbox（accent-color + 宿主 color-scheme，合法通道）；
  radio-group（实现时复核纠正了建档时的误判：它的圆点本来就是全自绘，原生 input 视觉隐藏
  在 1px 上，无需补 accent-color）；input / textarea（仅剩 Chrome autofill 经典小坑，不处理）
- 其余组件或纯自绘 DOM（button / tag / markdown 家族 / 内容块层），
  或已是自绘弹层（popover / combobox / date-picker / menu 家族 / sheet / navigation-menu 等），无此问题

## 方案

### 一、select.tsx 重写（预计 150 到 250 行，骨架照 combobox）

- 触发器：`<button type="button" role="combobox" aria-haspopup="listbox" aria-expanded>`；
  外观沿用现有 `.wrap` + DSH chevron，收拢态视觉不变
- 弹层：`createPortal` 到 body（同 combobox），天然逃出宿主面板的 overflow 裁剪与 z-index 层叠上下文
- 定位：复用 `use-anchored-position.ts`（side / align / gap / margin / minWidthFromAnchor 全套现成）
- 关闭：复用 `use-dismiss-on-outside-pointer.ts`
- 列表：`role="listbox"` / `role="option"` + `aria-selected`；键盘走查对齐 SegmentedControl 的既有标准
  （Arrow / Home / End 环绕、跳过 disabled），Enter / Space 选中，Escape 关闭且焦点归还触发器
- API 不变：`options / value / onChange`（forwardRef 保留），消费端 drop-in
- 动画：开合动画走官方三档 duration token + `prefers-reduced-motion` 降级（红线 6）
- 弹层内滚动条是 DOM 滚动条，直接样式化；原 color-scheme 声明在自绘后仅剩 UA 残余面，
  去留实现时定

### 二、config-field 跟进

- select 分支改组合新 Select；官方保真件按红线 4 走偏离登记
  （`docs/upstream-deviations.json`，014 先例），登记理由写「原生弹层无样式通道」
- （radio 补 accent-color 一项取消：实现时复核发现 radio-group 的圆点本就是全自绘，
  原生 input 视觉隐藏在 1px 上，无 UA 渲染面）

### 三、registry 与护栏逐条

- `registry.json`：select 的 dependencies 加 `anchored-position`、`dismiss-on-outside-pointer`；
  config-field 同理；依赖闭包由 add 自动解析
- 行为保真清单（红线 3）新增 Select 条目：键盘走查、Escape、焦点归还
- 类名 `duc-select-*` 跨组件唯一、keyframes 改名同步、token 只用 `--dsw-alias-*`：护栏自动校验

### 四、测试与发布

- tests/ 新增：listbox 键盘走查、外点关闭、弹层在 Modal 内时 Escape 先关弹层不动 Modal
  （与 modal-layer 的层级栈共存）
- wiki demo 更新后跑 `pnpm skill:usage` 重生成用法块；CHANGELOG
- 发版按 `docs/wiki/05-DSH升级SOP.md` 一之四（bump → 重建文档站 → publish → npm view 判据）
- 消费端动作：`add --force select config-field`（只有这两个件的源码变了）；
  dsh-notify 重新复制后 Windows 深色真机回归

## 取舍

- 丢：移动端原生 picker（桌面 webview 场景损失约等于零）；浏览器白送的 a11y / 键盘（改手工，
  combobox 已趟过）；原生表单语义（配置面板无 form 提交；真要兜底可学 Radix 塞隐藏原生 select）
- 得：弹层完全可控，040 这类平台差异问题从根上消失；分组 / 多选 / 自定义条目渲染解锁
- checkbox / radio 不改自绘：无弹层问题，accent-color 是合法通道，自绘收益为零

## 验收标准

- [ ] select 与 config-field 的下拉在 Windows 深色 / 亮色下弹层配色与面板同源（真机；
  弹层已是页面 DOM，040 那类平台差异面已消失，此项随 dsh-notify 消费端回归一并覆盖）
- [x] 键盘走查全绿：Arrow / Home / End 环绕、跳过 disabled、Enter / Space 选中、Escape 关闭且焦点归还（tests/select.spec.tsx 十例钉住；文档站真浏览器复测通过）
- [x] 弹层在 Modal 内、在窄面板内均不裁剪不溢出（portal 到 body，锚定取视口约束；Modal 共存有测试；文档站真浏览器确认弹层盖出章节滚动容器）
- [x] prefers-reduced-motion 下无开合动画（CSS media query 降级，chevron 旋转同步降级）
- [x] `pnpm test` / `pnpm typecheck` 绿；`upstream:check` 的偏离集合与登记一致（172 通过 / 1 跳过，偏离 10 = 10）
- [ ] 消费端（dsh-notify）`add --force select config-field` 重新复制后，Windows 深色真机回归通过

## 进度日志

- 2026-11-29  lin  建档：97 条目审计完成，方案与验收标准就绪，待开工
- 2026-11-29  lin  实现：select 重写为 portal 自绘弹层（API 兼容：onChange 原生事件形状，
  options 增 disabled）；config-field 选择框分支组合新 Select，偏离登记更新；行为保真清单
  补 Select 条目；「原生 select 必须 appearance:none」护栏升级为「全仓清场、出现即红」；
  select.css 的 28px 组合值例外随自绘化删除（chevron 收进 flex 流，几何不变）；
  行为测试十例（走查 / 环绕 / disabled / typeahead / 外点 / Escape 与 Modal 共存 / 焦点归还）。
  用法块与组件速查重生成、文档站重建。本机护栏与类型绿后勾验收；真机回归与消费端复制待办
- 2026-11-29  lin  文档站真浏览器验收（macOS Chromium，本机 4175 端口起 docs/wiki）：
  全站 sweep 81 个章节全部健康渲染、零 JS 报错、整站零原生 `<select>`；Select demo 实测
  portal 到 body、亮色白底（layer-2）与深色 rgb(44,44,46) 深底浅字（与面板 token 同源）、
  键盘走查环绕与 Home / End、Enter 提交与焦点归还、Escape 与外点关闭、chevron 开合翻转、
  弹层盖出章节代码块（portal 逃逸站点滚动容器）；ConfigField demo 实测选 30 / 选继承触发
  onReset、重开弹层激活项落在选中项、label htmlFor 关联触发按钮。**验收抓到一个真 bug**：
  触发器缺 `width: 100%`，config-field 撑宽包裹层（.selectStretch 340px）时触发器只有
  37px 不铺满（旧 native select 有这条）；已修复并复验（340px 铺满、shrink-to-fit 场景
  93px 无回归），jsdom 无布局测不出这类问题，护栏也拦不住布局缺口，记入 CHANGELOG。
  Windows 真机与 dsh-notify 消费端复制回归仍待办
- 2026-11-29  lin  行为裁定：打开时滚轮滚动**不收起**，弹层由锚定钩子实时跟随（文档站实测
  逐像素跟随、触发器临出视口时钳在视口内）。这是有意决策不是疏漏：外点关闭只认 pointerdown，
  非模态 + 跟随重锚与 combobox / popover 家族同一派（同一枚 useAnchoredPosition）；
  Radix 的模态滚锁派对桌面小面板场景过度。已加测试钉住（tests/select.spec.tsx）
