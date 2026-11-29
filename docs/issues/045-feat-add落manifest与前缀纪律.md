---
id: 045
type: feat
title: add 落 manifest（前缀 / 版本 / 组件清单）+ 前缀一致性校验 + 前缀唯一性纪律
status: done
priority: P2
labels: [分发, 消费端, 护栏]
created: 2026-11-29
updated: 2026-11-29
assignee: lin
related: [044, 003]
---

# 045 · feat · add 落 manifest + 前缀一致性校验 + 前缀唯一性纪律

## 背景（2026-11-29 消费面盘点暴露的三个缺口）

前缀是 `add` 那一刻的参数，事后只以「痕迹」形式存在（产物文件头注记 + 类名表值），
**没有任何元数据登记**。由此三个缺口：

1. **前缀无记录**：插件里没有 manifest 记录「前缀 = 什么、装了哪些件、用什么版本装的」；
   dsh-ui-cell 也不认识消费端（复制模型无登记）。后续 add / --force 必须人肉记得传
   同一个前缀，忘了传就回落默认 `duc-`。
2. **前缀不一致无校验**：`--force` 传错前缀会覆盖同名产物，类名表整体换名——组件
   内部自洽，但插件里硬编码过旧前缀类名的地方（querySelector、页面级覆盖、测试
   选择器）全部失配；不加 force 则两套前缀并存漂移。add 无法检测（它不记得上次）。
3. **前缀唯一性无纪律**：`duc-` 是默认值且全部示例在用，护栏在 add 时无法知道生态里
   其它插件用了什么前缀——两个插件同用 `duc-` 时，隔离完全依赖「两边样式文本相同」：
   同版本无害（044 去重还会白赚合并），**版本漂移或一家改过副本即跨插件互染**
   （同特异性后注者胜；keyframes 同名同理）。这条目前没有文档明说。

现役消费端盘点（四家）已实证版本漂移在野：dsh-notify 的 select 停在 041 之前的
原生实现，其配置面板未吃到 040 / 041 两轮修复。

## 先例

shadcn 的消费端 manifest `components.json`：记录 tailwind 前缀、css 文件位置、别名，
后续每次 `add` 自动读取——前缀不会忘、路径不会错。本 issue 即把这套形态对齐到
dsh-ui-cell（差异点：shadcn 一应用一文档，不存在多插件共页，故无去重与规范面问题，
那两块由 044 覆盖）。

## 方案

### 一、add 落 manifest

- 文件：`<to>/src/client/ui/.dsh-ui-cell.json`（隐藏点文件：不进组件命名空间，
  不会被误 import / 误打包）
- 字段：

  ```json
  {
    "dshUiCellVersion": "0.7.0",
    "prefix": "dnt-",
    "components": { "button": "0.7.0", "select": "0.6.1" },
    "updatedAt": "2026-11-29"
  }
  ```

  `components` 为「条目 → 安装时的包版本」映射，跨轮 add 累积合并（允许混版本共存，
  这正是漂移提示的依据）；基础层（foundation / style-injector）随包版本，不单列。

- 行为：
  - 无 manifest → 创建（以本轮参数为准）
  - 有 manifest 且 **prefix 不一致 → 硬错误拒绝**，信息含已登记前缀与改前缀的正确
    姿势（改前缀 = 全量重 add 的显式大动作，v1 不提供开关）
  - 有 manifest 且存量组件记录版本 **< 当前包版本 → note 提示漂移清单**（哪些件建议
    `--force` 更新）；`--force` 更新后该件版本记为当前包版本
  - 每轮 add 后合并 `components`、刷新 `dshUiCellVersion` 与 `updatedAt`

### 二、前缀唯一性纪律（文档）

- AGENTS.md 红线二追加一句：`duc-` 保留给示例与文档站；真实插件前缀必须插件唯一
  （如 `notify-`），同前缀 + 版本漂移 / 副本修改 = 跨插件互染（同特异性后注者胜）
- 新手教程、skill 提示块同步
- add 的 note：`--prefix` 未传或传 `duc-` 时出一条提醒（默认前缀仅供示例）

### 三、边界说明

- 存量消费端首轮迁移不受 manifest 保护（首次生成以当轮参数为准）——四家现役插件
  重 add 时必须传各自已有前缀（`dnt-` 等），纪律文档兜底；之后 manifest 开始护航
- 组件 tsx 与 css 表同轮同写，组件内部自洽；manifest 防的是跨轮漂移与跨插件撞名

## 验收标准

- [x] add 落 manifest，字段完整、跨轮累积正确
- [x] 二次 add 前缀不一致 → 硬错误，错误信息含已登记前缀
- [x] 存量组件版本 < 当前包版本 → note 给出应 `--force` 的清单
- [x] 默认前缀 `duc-` 时 note 出唯一性提醒
- [x] 前缀唯一性纪律落 AGENTS 红线二 / 新手教程 / skill
- [x] `pnpm test` / `pnpm typecheck` 绿

## 进度日志

- 2026-11-29  lin  建档：消费面盘点（四家注入器漂移、前缀无记录、版本漂移在野）
  → 对照 shadcn components.json 先例定方案，待开工
- 2026-11-29  lin  实现落地：cli/add.ts 落 manifest（读 / 合并 / 写回，前缀不一致
  硬报错、漂移 note 点名 `--force`、默认前缀提醒、基础层不单列）；6 条契约测试
  （tests/add-manifest.spec.ts）钉住首装字段 / 跨轮累积 / 硬报错 / 漂移刷新 /
  唯一性提醒 / 同前缀重 add。纪律落档三处：AGENTS 红线二「前缀唯一性与登记」段、
  新手教程第 1 步（mp- 示例 + manifest 说明）、skill 第 1 步命令块 + 高频坑表
  新增同前缀互染一行。全量 `pnpm test` + `pnpm typecheck` 绿
- 2026-11-29  lin  踩坑记录：cli/add.ts 里 `import.meta.url` 过 fileURLToPath 在
  vitest 的部分 spec 入口下抛 "The URL must be of scheme file"（值本身是合法
  file:// URL，机制未完全查明）；改用 `import.meta.dirname`（Node 20.11+）后稳，
  已留注释。spec 侧同理不直接 import package.json，走 fs 读（与 add.ts 的
  cellVersion 同一来源）
