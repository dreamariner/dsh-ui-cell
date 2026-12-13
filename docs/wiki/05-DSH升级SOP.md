# 05 · DSH 版本同步 SOP

> 面向**本仓维护者**。DSH 上游发新版本时按本篇走一遍，走完锚点才算升级完成。
> 消费端（插件侧）不需要做这些：组件源已复制进插件，上游变更不会回头影响它们。

## 零、先记住这四条（都是踩过的坑）

1. **锚点是总结论，不是过程动作**。`dshVersion` / `dshCommit` 只在**全部条目对齐之后**改一次。
   中途改锚点 = 注册表开始对尚未跟上的件说谎。
2. **注记与内容要一起改**。`upstream` 字段写「rc.5」的同时，源文件的头注记与内容也要到 rc.5。
   只改注记 = 注册表在撒谎（2026-11-19 的 rc.5 升级留了 8 个文件的欠账）。
3. **用工具跑，不用眼力跑**。`pnpm upstream:diff` 是唯一可靠的比对手段；
   手搓 `diff` 会被命名差异与拆件淹没，真缺口反而看不见。
4. **发布成功看 registry，不看 npm 退出码**。npm 在 token 失效（PUT 401）后仍可能
   `exit 0`，只看退出码会把「没发出去」误判成「发成功了」。判据只有一个：
   `npm view @dreamariner/dsh-ui-cell versions` 里有没有当前版本。详见「一之四」。

## 一、流程（按序做，每步都有验收）

### 步骤 0 · 准备：把上游 checkout 切到目标 tag

```bash
git -C <dsh-checkout> fetch --tags
git -C <dsh-checkout> checkout dsh-v0.3.0-rc.1
git -C <dsh-checkout> log -1 --format='%h %d %s'   # 记下这个 commit，它就是新锚
```

> 0.3.0 起**上游目录结构变了**：ui-primitives 的源码全部从
> `packages/client/ui-primitives/src/` 挪进 `packages/client/ui-primitives/src/client/`
> （样式 `src/styles/` 未动）。upstream 字段与源文件头注里的路径都要随迁，
> diff 工具按新路径找对岸。

`DSH_CHECKOUT` 必须**显式指定**（本仓不猜本机路径，见 issue 013）。

### 步骤 1 · 先看上游改了什么（不要先动代码）

```bash
DSH_CHECKOUT=<checkout> pnpm upstream:diff --base <上一个基线 commit>
```

输出分三类，逐类处理：

| 输出 | 含义 | 动作 |
|---|---|---|
| `✓ 已跟上` | 本仓内容与上游当前版本一致 | 无需动作 |
| `≠ 本仓滞后` | 上游改了、本仓没跟 | **逐个看 diff**，判断是「该跟」还是「有意不跟」 |
| `◐ 无对应件` | 上游新增/删除的文件 | 新增件：要不要收录；删除件：本仓是否还在用 |

### 步骤 2 · 逐件决定：跟，还是不跟

每个有差异的文件都问三句：

1. **上游改的是行为还是外观？** 行为改动要落到「行为保真清单」（Modal 焦点陷阱 /
   SegmentedControl 键盘走查 / Modal 层级栈）上复核。
2. **改动落在本仓已登记的裁剪范围内吗？** 落在范围内就**不跟**（别把上一轮的决议冲掉）。
   例：markdown 家族 rc.5 的 render.tsx / CodeBlock.tsx 大改，全属已登记的
   「FenceBlocks 拆分 + copy-tex 不跟」。
3. **引用的 token 在目标版本的清单里存在吗？** 查 `tokens/official-tokens.json`
   （步骤 3 会重新生成）。不存在 = 那个声明会被静默丢弃 = 样式失效且零报错。

结论写进该条目的 `upstream` 字段（**格式固定**）：

```
packages/client/ui-primitives/src/client/<File>.tsx @ dsh v0.3.0-rc.1 (<commit>)（<偏离理由>）
```

有偏离的必须写理由；没偏离的也要写版本，好让「跟没跟」一眼可查。

### 步骤 3 · 重生成 token 快照

```bash
DSH_CHECKOUT=<checkout> pnpm vendor
```

`tokens/official-tokens.json` 会更新到新版本（token 增删改名都在里面）。

> ⚠ 顺手检查一遍**例外表**（`tests/registry.spec.ts` 的 `OFFICIAL_EXCEPTIONS`）：
> 上游这轮把字面色 / static 层换成 alias token 的文件（tooltip / toast / json-tree 就是这样），
> 本仓跟完后**必须退出版例外表**。例外表只减不增是常态。

### 步骤 4 · 改源码（本仓 `src/`，不是消费端）

- 保真复制件：按上游内容改，**保留上游注释原文**（保真件不夹带自撰注释）
- 自有件：按上游的样式/行为口径改，但保留本仓自己的偏离
- **同步文件头注记的版本号**（`dsh v0.3.0-rc.1 (commit)`），别留上一轮的版本
- 改完立刻跑一次比对，确认这个件变成 `✓`

### 步骤 5 · 同步 registry 的依赖声明

上游改了这个件的 import 吗？改了就要改 `dependencies`（护栏会抓）：

> 上游 rc.5 把 `RiskConfirmation` 的警告图标上收到了 `Modal` 的 `tone='warning'`、
> 勾选框换成共享 `Checkbox` → 它的直接导入从 `icons` 变成 `checkbox`。
> 声明不改 → 消费端单加这个件就产出悬空导入（编译不过）。

### 步骤 6 · 跑全部护栏

```bash
pnpm test && pnpm typecheck
```

必过的几条（都是踩过坑才加的）：

| 护栏 | 抓什么 |
|---|---|
| 依赖闭包「单加即坏」 | 声明与实际导入脱钩 |
| registry 注记版本 = 文件头版本 | 注记先写、内容后补 |
| 基线锚 = pinned token 快照锚 | 两个锚各走各的 |
| token 存在性 | 引用了目标版本里不存在的 token |
| 例外表瘦身检查 | 上游已修、本仓还兜着 |

### 步骤 7 · 本地构建文档站 + 实机抽查

```bash
DSH_CHECKOUT=<checkout> pnpm docs:build   # 产物 docs/wiki/index.html 已不入库（2026-12-01 起）
```

产物仅用于本地预览与实机抽查，**不需要提交**；线上站点由 `pages.yml` 在 CI 里构建部署。
至少抽查：受影响组件的渲染（亮色 + 暗色两套）、改了 token 的件（配色是否还在）、
改了动画的件（动效是否还在）。**diff 看不出「暗色还对不对」**，只能实机看。

### 步骤 8 · 最后改锚点

全部条目对齐后再改 `registry.json` 的 `dshVersion` / `dshCommit`，与
`tokens/official-tokens.json` 的同名字段一致。然后再跑一次 `pnpm upstream:diff`，
结果应当是「一致 N / 偏离 M（全部已登记）」。

## 一之二、偏离登记制（CI 靠它区分「有意偏离」与「没跟上」）

本仓与上游的**有意偏离**逐条登记在 [`docs/upstream-deviations.json`](../upstream-deviations.json)
（每条带理由，基线字段记着它是基于哪个上游版本写的）：

```bash
DSH_CHECKOUT=<checkout> pnpm upstream:check   # 实际偏离集合 == 登记集合？
```

- **多一条**（实际有偏离但没登记）→ 红：要么跟上上游，要么登记并写理由
- **少一条**（登记了但已不偏离）→ 红：上游或本仓改了，要更新登记文件

**偏离不是永久豁免**：上游改了对应文件，登记就失配 → 每次升级都会逼你把每条偏离
重新审视一遍（还成立吗？理由还准确吗？）。

## 一之三、CI 做了什么（护栏不只在本机跑）

`.github/workflows/ci.yml`，三个 job（2026-11-19 起）：

| job | 做什么 | 抓住什么 |
|---|---|---|
| guardrails | `pnpm typecheck` + `pnpm test` | 157 条护栏的主体 |
| build | tsdown 产物 + `npm pack` 清单 | 「装上不能用」（bin 指向的产物没落盘）、包里漏文件 |
| upstream-fidelity | 克隆公开上游的基线 tag → token 清单逐字节一致 + 逐件保真（偏离须已登记） | 上游保真两条纪律此前只能本机跑 |

上游保真那两条（token 清单逐字节一致、逐件内容一致或已登记偏离）
此前**只能在本机跑**（本机要备一份 DSH checkout）。公开上游仓有我们锚定的那个 tag，
CI 自己克隆即可，零 secrets。文档站从 2026-12-01 起改为 CI 构建（`pages.yml`），
不再有「产物新鲜度」这条检查，构建失败即部署失败。

## 一之四、发布到 npm（发版清单）

DSH 升级的最后一步：把当前状态发成 npm 包。以下是 2026-11-19 发 0.6.0 时实测过的流程。

### 前置检查（逐项过，任何一项红就别发）

| 检查 | 命令 | 期望 |
|---|---|---|
| 工作树干净 | `git status --porcelain` | 无输出 |
| 已推送 | `git status -sb` | `## main...origin/main`（无 ahead） |
| 护栏全绿 | `pnpm test && pnpm typecheck` | 全过 |
| 上游保真 | `DSH_CHECKOUT=<checkout> pnpm upstream:check` | 偏离集合与登记一致 |
| 用法速查没漂移 | `pnpm skill:usage:check` | 一致 |
| token 清单 | `DSH_CHECKOUT=<checkout> pnpm vendor:check` | 逐字节一致 |
| CI 绿 | `gh run list --limit 1` | 三个 job 全 success |
| 版本没发过 | `npm view @dreamariner/dsh-ui-cell versions` | 不含当前版本 |
| 打包清单 | `pnpm publish --dry-run` | 无警告（**也要求工作树干净**，见下） |
| 版本戳顺序 | 先改 `package.json` 版本号，**再**打 tag / 发版 | 站内版本戳（`build-docs.mjs @ <版本>`）取自构建时的 package.json，CI 构建时读仓内版本；本地预览想看到新版本戳就 bump 后重建（产物不入库，不产生 diff） |

### 发布

```bash
pnpm publish            # publishConfig.access=public 已配，不用加 --access public
git tag 0.6.0 && git push origin 0.6.0
```

> tag 命名跟仓库既有约定（本仓是 `0.5.0`，**没有 `v` 前缀**）。

> ⚠ **工作树必须干净**：pnpm 的 publish 默认带 git 检查，工作树脏会直接拒绝
> （`ERR_PNPM_GIT_UNCLEAN Unclean working tree`）；`--dry-run` 也一样被拦。
> 先提交再发，别用 `--no-git-checks` 绕过。

### ⚠ 发布成功的判据：**看 registry，不看 npm 退出码**

2026-11-19 实测踩到：npm 的 token 失效了，publish 时日志里是

```
http fetch PUT 401 https://registry.npmjs.org/@dreamariner%2fdsh-ui-cell
...
npm notice Your package is being processed and may take a few minutes to become available.
http fetch PUT 202 ...      ← 网页登录重新认证后的第二次尝试，成功
verbose exit 0 / info ok
```

**npm 在 401 之后仍然 `exit 0`**，只看退出码会把「没发出去」误判成「发成功了」。
判据只有一个：

```bash
npm view @dreamariner/dsh-ui-cell versions    # 有没有当前版本
npm view @dreamariner/dsh-ui-cell dist-tags   # latest 是否指向它
```

若日志里出现 `PUT 401`：npm 会弹**网页登录**（`verbose web auth opening url pair`），
在浏览器里完成认证后 npm 会自动重试并拿到 `202`。

### 0.7.0 实测补充（2026-11-30）：token 过期伪装成 PUT 404 + 发布动作强制网页认证

- **先验身份再发**：旧 token 失效时 `npm whoami` 报 401，但 `pnpm publish` 的 PUT 报的是
  **404**（npm 把「无权发布」伪装成「资源不存在」，与上面 0.6.0 那次的 401 是两条不同
  故障路径）。发布前先 `npm whoami` 一声，401 就先刷新 token。
- **刷新 token**：`npm login --auth-type=web` 在后台（无 TTY）也能走通：登录 URL 打在
  stdout 里，浏览器完成认证即写入新 token，进程退出码 0。
- **publish 动作本身要网页认证**（npm 的 bypass2FA 收紧新政，登录 notice 里给了预告）：
  `pnpm publish` 打出 auth pair URL 后**直接退出不等待**；无 TTY 的 `npm publish` 同样
  不等待。实测可行的是 `script -q /dev/null npm publish`（pty 伪装终端）：npm 打印认证
  URL 并挂起轮询，浏览器完成认证后自动重试拿到写入（`+ @dreamariner/dsh-ui-cell@<版本>`）。
  认证 URL 有几分钟时效；无 TTY 捕获的输出里它会被脱敏成 `***`，pty 路径不脱敏。
- 传播实测比 0.6.0 那次略慢：`+` 成功行后 **约 4 分钟** registry 的 `dist-tags.latest`
  才翻转，轮询判据不变。

### 0.8.0 实测补充（2026-12-07）：沿用同一套认证路径，传播这次很快

- `npm whoami` 再次报 401（token 到期是常规事件，不是故障），走 `npm login --auth-type=web`
  刷新即恢复；publish 仍要 `script -q /dev/null npm publish` 才能等到第二次网页认证。
- 传播这次明显更快：publish 后立刻 `npm view --prefer-online` 就能看到 0.8.0 且
  `latest` 已翻转，不必等几分钟。判据不变（看 registry，不看退出码），但轮询间隔
  可以从分钟级缩到秒级，别照抄「约 4 分钟」而空等。
- 发版前的打包面审计值得固定成一条：`npm pack --dry-run --json` 用 `sed -n '/^\[/,$p'`
  剥掉 `prepare`（tsdown）的日志再 `JSON.parse`，直接打 stdout 会解析失败。

### 传播要多久

npm 自己的提示是 "may take a few minutes"，实测从 `PUT 202` 到 registry 元数据可见
**约 3 分钟**（分三层）：

| 层 | 典型耗时 |
|---|---|
| registry 元数据（`registry.npmjs.org` 的 package 文档） | 1–5 分钟 |
| CDN 边缘（`npm view` / `npm install` 命中的那层） | 通常跟着一起，有时晚几十秒 |
| **本地 npm 缓存** | 可能更久：`_cacache` 里的元数据有 TTL |

查不到时先分清是哪种：**本地缓存** → `npm cache clean --force` 或
`npm view <pkg> --prefer-online`；**还在传播** → 等 1–2 分钟。

### 发布后必做：从 registry 真实安装一次

本地产物绿 ≠ 发出去的包可用（`.gitignore` 那个坑就是本机一直绿、克隆下来是坏的）：

```bash
rm -rf /tmp/verify && mkdir -p /tmp/verify && cd /tmp/verify
npm init -y && npm i -D @dreamariner/dsh-ui-cell
node -p "require('@dreamariner/dsh-ui-cell/package.json').version"   # 期望的版本
npx dsh-ui-cell --help                                               # CLI 可用
npx dsh-ui-cell add button input modal --to my-plugin               # add 能跑
# 再在 my-plugin 里写个用上这些件的 tsx，tsc --noEmit 编译通过
```

⚠ **装完要扫一遍复制出来的源码**：`grep -c '下游仓名\|业务域词' my-plugin/src/client/ui/*.tsx`。
本仓源在某个时点清理过的问题，不会回追已经发出去的旧版本包；只有扫一遍才能确认
「这次发出去的包」本身干净，而不是「仓里现在干净」。

### 版本发布记录

| 版本 | 日期 | 内容要点 |
|---|---|---|
| 0.8.0 | 2026-12-07 | select 级联子菜单（新能力）；破坏性：级联 value 强制路径数组、移除 open / onOpenChange / closeOnChange；select 接受 number；级联落位实算与宽度约束修复 |
| 0.7.0 | 2026-11-29 | select 自绘化（portal 到 body，平台白底问题终结）；tag 自定义 accent；分块去重注入 injectCellStyles；add 落 manifest |
| 0.6.1 | 2026-11-19 | — |
| 0.6.0 | 2026-11-19 | token 纪律两道闸、内容块分层 |

### 最后两笔

- **父仓的 submodule 指针**：本仓在 `dreamariner/` 下，父仓要推进指针（父仓里若已有其它未推提交，自己决定什么时候一起推）
- **站点**：文档站产物不入库（2026-12-01 起），`pages.yml` 在 CI 里构建并部署（克隆上游基线 tag → `pnpm docs:build` → 公开面检查 → 发布；Pages 分支模式只认 `/` 与 `/docs`，够不着 `docs/wiki`，故走 workflow 部署）。**推送即发布**，改了站点源不需要本地重建提交。

## 二、本轮（rc.1 → rc.5）的十个教训

| # | 教训 | 实证 | 现在的护栏 |
|---|---|---|---|
| 1 | **注记与内容要一起改** | registry 先写 rc.5，8 个文件的内容与头注记还停 rc.1 | 版本注记 = 文件头版本 |
| 2 | **锚点最后动** | token 快照到 rc.5、registry 停 rc.1，两者说的不是一回事 | 基线锚 = token 快照锚 |
| 3 | **依赖声明要跟着 import 走** | risk-confirmation 的 icons → checkbox，声明没改 → 单加即坏 | 依赖闭包「单加即坏」 |
| 4 | **例外表要做减法** | json-tree / tooltip / toast 上游都换成 alias token 了，本仓还挂着字面色例外 | 例外表 + 逐条重 diff |
| 5 | **比对要靠工具** | 手搓 diff 时 22 处「差异」里大半是命名与拆件误报，真缺口被淹没 | `pnpm upstream:diff` |
| 6 | **配对规则要显式** | code-highlighting ← `markdown/highlight.ts`、use-modal-layer ← `useModalLayer.ts` 这类改名件，按名字配必然配错 | 工具里带别名表 + registry 字段优先 |
| 7 | **顺序不同 ≠ 内容不同** | animated-rows 只是类型声明顺序不同，被误判成「滞后」，差点白改一轮 | 工具单列「仅顺序不同」一档 |
| 8 | **裁剪范围内的改动别跟** | markdown 家族 rc.5 的 +53/+92 行全属已登记的 FenceBlocks 拆分与 copy-tex | 裁剪决议写进 `upstream` 字段 |
| 9 | **上游删文件 ≠ 我们也删** | 上游删了 `useAnchoredPosition.ts`，本仓自有 popover/combobox 还在用 | 保留并登记偏离 |
| 10 | **引用新 token 要记宿主下限** | json-tree 改用 rc.5 才有的 alias token，宿主低于 rc.5 就掉色 | registry 写明版本与偏离 |

## 三、升级后要写的东西

一次升级 = 一份 issue（`docs/issues/NNN-chore-上游跟进-<版本>.md`），至少包含：

1. 上游这轮改了哪些文件（`git diff --stat <旧>..<新> -- packages/client/ui-primitives/src`）
2. **逐条目的结论表**：一致 / 滞后（已跟）/ 偏离（已登记，理由）
3. 本仓主动落的改动（源文件、registry、例外表）
4. 新增护栏
5. 待办：消费端要 `add --force` 的清单、宿主版本下限

## 四、常见上游变化的处理对照

| 上游变化 | 典型例子 | 处理 |
|---|---|---|
| 字面色 / static → alias token | rc.5 的 json-tree / tooltip / toast | 跟；本仓退出版例外表；查 token 存在性 |
| 组件拆分成多个文件 | rc.5 的 Menu → MenuRow / SubmenuPanel / useMenuSubmenu | 跟；本仓若已拆分，对齐拆分边界 |
| 新增 prop / 能力 | rc.5 的 `Modal tone='warning'`、`Checkbox modalAutofocus` | 跟；保真件的 API 变化要过一遍行为保真清单 |
| 修 bug（可见性/时序） | rc.5 的 AnimatedRows 视口按窗口裁剪 | 跟；这类修复常伴随 `useSyncExternalStore` 等依赖，注意声明同步 |
| 删除文件 | rc.5 删 `useAnchoredPosition.ts` | 先查本仓有没有在用；没在用就删，在用就保留并登记 |
| 改名 / 移目录 | `highlight.ts` → `code-highlighting.ts` | 更新工具的别名表与 registry 字段 |
| 引入新重依赖 | 内容块层的新 npm 依赖 | 走依赖分层纪律（issue 005），别偷偷进原子层 |

### 四之一、特记：叠加了本仓侧能力的保真件（Tag 的 color prop，043）

`tag` 是官方保真复制件，但叠加了一层本仓侧能力：`color` prop 自定义 accent 色
（inline 设 `--dsh-tag-accent` + `data-custom` 标记，CSS 走状态色调同款 tint 公式），
已登记偏离。这是「保真件 + 本仓侧能力叠加」的第一个样板，后续升级遇到上游
`Tag.tsx` 有 diff 时按下面四步走：

1. **逐块分流**：上游改动是 tone 枚举增删 / tint 比例调整 / 几何字号 → 正常跟
   （补 `data-tone` 规则、同步 `TagTone` 枚举与 demo 说明）；上游改的块与 color 层
   无交集 → 直接跟，本仓层不动
2. **本仓侧差异当补丁层重放**：color prop / `data-custom` 标记 / `--dsh-tag-accent`
   inline 设置 / `.tag[data-custom]` tint 规则这四处，re-diff 后必须原样保留，
   别被上游内容冲掉（「别整包覆盖」红线在这里最容易被踩）
3. **上游若也出了自定义色能力**：偏离登记会失配逼你重新审视——评估跟随上游 API
   （本仓 `color` prop 做适配层或标记废弃过渡），**别让两套自定义机制并存**
4. **护栏自证**：升级重 diff 后两条应当绿，绿了才说明补丁层完好——
   token 存在性（`--dsh-tag-accent` 由 tag.tsx inline 设置即豁免）与
   registry.spec 的「组件自有变量真的被设置」专检（segment 与 tag 各一条）

以后再有保真件叠加本仓侧能力，照这个样板登记 + 在本节追加一段。

## 五、别做的事

- ❌ 整包覆盖 `src/`（会冲掉本仓已登记的偏离）
- ❌ 只改 registry 注记不改源码（注册表开始说谎）
- ❌ 升级中途就改锚点（锚点是总结论）
- ❌ 以为「护栏没报 = 没问题」：护栏只查**能形式化**的东西，
  「这段上游变化是否落在我们的裁剪范围内」只能人读 diff 判断
- ❌ 忘了消费端：源文件改了不等于消费端更新了，要给出 `add --force` 清单
- ❌ 拿 npm 的退出码当发布成功的证据（401 之后它照样 `exit 0`），看 registry
- ❌ 本机绿就当发出去的包是好的：从 registry 真装一次才算数（`.gitignore` 那个坑）
