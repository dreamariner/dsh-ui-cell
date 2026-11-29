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
   未前缀的 rawStyles——插件改自己的副本 = 改全页。

## 裁定（lin，2026-11-29）

- foundation.css 与 rawStyles 的内容是 dsh-ui-cell 的**统一规范**，不该被插件改：
  消费端**不得修改副本**；要调整在自己插件子树内覆盖同名变量（如根元素上设
  `--dsh-space-8`；portal 到 body 的弹层不在子树内，取规范值）
- **不采用**「变量随插件前缀改名」方案：:root 载体必须保留（portal 弹层靠它继承），
  私有化改名反而把规范面拆碎；规范面就该人人同一份文本
- 重复用**内容哈希去重**消掉：同文只落地一份，机制对 foundation / rawStyles /
  任何相同文本块一视同仁

## 方案

- 新增基础层条目 `style-injector`（`src/inject-cell-styles.ts`，零依赖）：
  `injectCellStyles(doc, chunks, { mount })`——分块哈希（cyrb53）+ **同文全文比对**
  跳过（理论碰撞宁重勿缺）；注册表经 `Symbol.for('dsh-ui-cell.style-registry')` 挂在
  document 上（跨模块副本共享、按 frame 分桶、随 document 回收）；缺省落点是
  `doc.head` 的独立 `<style data-dsh-ui-cell="hash前8位">`，panel-css 模式传 `mount`
  回调拼进自己的注入器；**不提供移除**（规范面文本全页等价，残留惰性无害，换零卸载
  协调）；混版本共存时两块都落地、源序后者胜（与不去重时行为一致）
- 配套纪律落档：AGENTS.md 红线六「统一规范面纪律」段、foundation.css 头注、
  新手教程第 2 步注入示例重写（helper 为推荐路径，panel-css 模式传 mount 兼容）
- add 的 note 增补 injectCellStyles 用法与规范面提醒

## 明确不做

- 组件前缀块的去重（文本不同，去重 = 放弃隔离，违背 2026-11-05 复审决议）
- add 管线 css minify：要给发布 CLI 引 esbuild 运行时依赖，收益（20~30%）撑不起成本，
  留观
- rawStyles 作用域包裹（@scope / 根类限定）：katex 的 @font-face / @keyframes 处理
  复杂，重复已被去重消掉，暂无必要

## 验收标准

- [x] 同文块跨插件只落地一份；异文（前缀化组件块）不受影响（tests/inject-cell-styles.spec.ts 七例钉住）
- [x] 基础层双条目（foundation + style-injector）add 必带、闭包排最前（基础层测试改造后绿）
- [x] `pnpm test` / `pnpm typecheck` 绿（184 通过 / 1 跳过）
- [x] 纪律落档：AGENTS.md 红线六、foundation.css 头注、新手教程第 2 步、add note、CHANGELOG
- [ ] 消费端真实多插件同页验证（等 ≥2 个插件接入后实测注册表共享与去重命中）

## 进度日志

- 2026-11-29  lin  定性（重复结构性、干扰两通道）→ 方案讨论三轮（前缀改名被规范面
  裁定否掉 → 内容哈希去重 + 统一规范面纪律胜出）→ 实现 style-injector + 纪律落档 +
  基础层测试改造 + 教程注入示例重写；护栏全绿；多插件同页实测待后续插件接入
