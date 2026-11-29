---
id: 044
type: feat
title: 分块去重注入（style-injector）+ 统一规范面纪律：foundation / rawStyles 跨插件只落地一份
status: done
priority: P2
labels: [分发, 消费端, 护栏]
created: 2026-11-29
updated: 2026-11-29
assignee: lin
related: [012, 003]
---

# 044 · feat · 注入去重与规范面纪律

## 背景

多插件同页都用 dsh-ui-cell 时，每个插件都往宿主 document 注入自己的组件样式文本。
两个问题，2026-11-29 逐一定性：

1. **重复注入**（结构性）：组件样式块带插件前缀，文本天然不同，按内容去重天然不可行
   ——这是隔离的定价（dsh-notify 实测 44KB / 插件，全仓理论上限 175KB）。但重复的
   **大头是规范面**：foundation.css（0.5KB）与 rawStyles（katex 28KB / shiki 4KB）
   在所有插件手里逐字节相同，逐份注入纯属重复，反而可以去重。
2. **互相影响**（真窟窿只有两条通道）：带前缀的组件类与 keyframes 已完全隔离
   （2026-11-05 复审后跨组件唯一）；真辐射通道是 foundation 的 `:root` 变量与
   未前缀的 rawStyles——插件改自己的副本 = 改全页。普查四家现役消费端（姊妹插件
   仓与内部插件仓），注入器全部各自手写且已漂移出三种形态、两种卸载语义、
   一种缺幂等。

## 裁定（lin，2026-11-29）

- foundation.css 与 rawStyles 的内容是 dsh-ui-cell 的**统一规范**，不该被插件改：
  消费端**不得修改副本**；要调整在自己插件子树内覆盖同名变量（如根元素上设
  `--dsh-space-8`；portal 到 body 的弹层不在子树内，取规范值）
- **不采用**「变量随插件前缀改名」方案：:root 载体必须保留（portal 弹层靠它继承），
  私有化改名反而把规范面拆碎；规范面就该人人同一份文本
- 重复用**内容哈希去重**消掉：同文只落地一份，机制对 foundation / rawStyles /
  任何相同文本块一视同仁
- **插件的加载与卸载必须自包含互不影响**（修订裁定）：去重不能牺牲生命周期，
  引用计数持有，计数归零才移除（见进度日志第二条）

## 方案

- 新增基础层条目 `style-injector`（`src/inject-cell-styles.ts`，零依赖）：
  `injectCellStyles(doc, chunks, { mount })` 返回**配对的 dispose**——分块哈希
  （cyrb53）+ **同文全文比对**去重（理论碰撞另开槽位，宁重勿缺）；引用计数持有，
  dispose 把所用块计数减一，归零才真正移除（缺省落点删 `<style data-dsh-ui-cell>`，
  mount 返回的 remover 被调用）并出册；共享块只要还有一个使用方就活着。
  注册表经 `Symbol.for('dsh-ui-cell.style-registry')` 挂在 document 上（跨模块副本
  共享、按 frame 分桶、随 document 回收）；混版本共存时两块都落地、源序后者胜
  （与不去重时行为一致）
- 配套纪律落档：AGENTS.md 红线六「统一规范面纪律」段、foundation.css 头注、
  新手教程第 2 步注入示例重写（helper 为推荐路径，dispose 当 effect 清理函数，
  panel-css 模式传 mount 兼容）
- add 的 note 增补 injectCellStyles 用法、dispose 配对与规范面提醒

## 明确不做

- 组件前缀块的去重（文本不同，去重 = 放弃隔离，违背 2026-11-05 复审决议）
- add 管线 css minify：要给发布 CLI 引 esbuild 运行时依赖，收益（20~30%）撑不起成本，
  留观
- rawStyles 作用域包裹（@scope / 根类限定）：katex 的 @font-face / @keyframes 处理
  复杂，重复已被去重消掉，暂无必要

## 验收标准

- [x] 同文块跨插件只落地一份；异文（前缀化组件块）不受影响（tests/inject-cell-styles.spec.ts 九例钉住）
- [x] 加载/卸载自包含：共享块最后一个使用方卸载才移除，谁的 dispose 都不动别人还在用的块（引用计数测试钉住）
- [x] 基础层双条目（foundation + style-injector）add 必带、闭包排最前（基础层测试改造后绿）
- [x] `pnpm test` / `pnpm typecheck` 绿
- [x] 纪律落档：AGENTS.md 红线六、foundation.css 头注、新手教程第 2 步、add note、CHANGELOG
- [ ] 消费端真实多插件同页验证（等 ≥2 个插件接入后实测注册表共享与去重命中）

## 进度日志

- 2026-11-29  lin  定性（重复结构性、干扰两通道）→ 方案讨论三轮（前缀改名被规范面
  裁定否掉 → 内容哈希去重 + 统一规范面纪律胜出）→ 实现 style-injector + 纪律落档 +
  基础层测试改造 + 教程注入示例重写；护栏全绿；多插件同页实测待后续插件接入
- 2026-11-29  lin  **修订：卸载语义从「不提供移除」改为引用计数**。lin 裁定「插件的
  加载和卸载不应该影响其它插件」，初版纯靠惰性残留的方案被推翻：其一，卸载不清扫
  违反自包含原则（版本迭代会积惰性垃圾）；其二，现役消费端已有 remover 派
  （dsh-image-design / media-platforms-center 的注入器返回 remover，dsh-notify 是
  永不删派），去重落地后 remover 删共享节点会连坐其它插件。改为引用计数：inject
  返回配对 dispose，计数归零才移除（mount 可返回 remover 协同清理），共享块最后
  一个使用方离场才撤，插件加载/卸载自包含互不影响。单测重写为九例（共享块存活、
  归零移除、双重 dispose 容错、mount remover 协同），文档与教程同步
