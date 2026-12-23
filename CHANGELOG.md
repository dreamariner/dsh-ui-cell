# 变更记录

本文件记**发出去的版本**。开发中的变更看 `docs/issues/`（每条一个 issue，收尾即归档）。

## [Unreleased]

## 0.9.0 — 2026-12-13

### Changed（DSH 0.2.2-rc.5 → 0.3.0-rc.1）

- **组件源基线整体升到 rc.1**（`dshVersion` / `dshCommit`：bb6cdc3826），上游
  ui-primitives 全部挪进 `src/client/`，全部 upstream 路径随迁。React 19 类型面：
  `useRef` 无参初始化改 `undefined`、`inert` 用双版本惯用法（`INERT` 对象常量）、
  `use-menu-submenu` 的 ref 类型 `| null`。
- **新收录两件**（rc.1 上游新增）：`search-field`（菜单内搜索输入，依赖 icon）、
  `use-ongoing-loader-clock`（state-dot 的相位时钟对，ongoing-loader-clock +
  use-ongoing-loader-clock）。`menu` / `context-menu` / `state-dot` 的依赖闭包随之更新。
- **46 个保真件按 rc.1 重导**（menu 家族 / shortcut-keys / button / tooltip / switch /
  pill / state-dot / checkbox / connection-indicator / segmented-tabs / hover-card /
  image-lightbox / zoom-controls / quote-preview / json-tree / clipboard / input.css 等），
  偏离件的可跟部分也已跟：disclosure-row 的 `leading` 判定收紧（`open && expandable`）、
  icons 的 check-circle-outline 官方重绘（circle 元素画法）、read-block / code-block 的
  onWrap 提升为 useCallback、code-block 内联 banner 提为具名 CodeBanner、modal /
  risk-confirmation / terminal-block / diff-block 的 rc.1 细节。
- **宿主下限抬到 rc.1**（`minHostDsh: 0.3.0-rc.1`）：引用的 token 在 rc.2 清单里其实已齐，
  抬下限的依据是整批组件面在 rc.1 的 React 19 类型与新形态上验证过，rc.2 宿主没有这套验证。
  rc.1 token 快照留档 `tokens/official-tokens@0.3.0-rc.1.json`（净增 3 个 token，零删除）。
- **消费端需要重新 `add --force` 的件**：本表全部 44 个改动条目（含新件 search-field）。

## 0.8.1 — 2026-12-10

### Fixed（消费端需重新 `add --force` 才能吃到）

- **popover root 在纵向 flex 父容器里被拉伸，导致「点弹层外部不关闭」**：
  `.root` 是 `display: inline-flex` 的 span，作为 column flex 的 flex item 时默认
  `align-self: stretch` 被横向拉满整行。实测（消费仓账期面板）：字段行宽 477px，
  root 477px，触发器只有 95px。外点关闭判据是「pointerdown 是否落在 root 内」，
  于是触发器右侧那片**视觉上是空白**的区域点上去仍被判成「内部」，弹层不关；
  只有再点触发器才关（触发器有自己的 onClick，不走外点判定）。
  修法：`.root { align-self: flex-start }`，root 只包住自身内容。
  **要重新 add 的条目**：popover（以及依赖它的 date-picker）。
  ⚠ 同一份 popover root 在横向 flex 行里没有这个问题（父级是 `flex: none`、
  span 只占内容宽），所以是「面板里坏、页面上好」这种看起来矛盾的现象。

## 0.8.0 — 2026-12-07

### Added（消费端重新 `add --force` 才能吃到）

- **select 支持级联子菜单（经典级联菜单）**：`options[].children` 挂上子弹后，一级项
  变成「可展开的父项」—— **鼠标悬停该项，子弹菜单贴着它的右侧展开**（顶边对齐那一行），
  换一级项子弹跟着换，移出有 200ms 指针宽限（Menu 家族同款）。**右边放不下时整块翻到
  一级列表的左侧**（右边缘贴列表左边缘，留 4px 缝；两边都放不下才留在右边由锚定钩子
  夹回视口内）。选子弹时 `onChange` 报 `level: 2` 并带 `parentValue`；触发器显示的仍是
  一级项的名字（值落在子弹上时回溯到它所属的一级项）。键盘也能走：方向键在一级列表里
  换人时子弹跟着换，右方向键进子弹，Esc / 左方向键退回一级。没挂 children 的用法行为
  一字不变。**要重新 add 的条目**：select（连带新增依赖 pointer-grace）。
- **select 的级联模式改用层级路径值（破坏性变更，彻底消除值歧义）**：级联下拉
  （任一选项挂了 children）的 `value` / `defaultValue` **必须是路径数组**
  `['一级值']` / `['一级值','子项值']`，**传单值直接抛错**。层级由消费端声明，
  组件零猜测：`['3']` 只认一级项 3（哪怕某个子项也叫 3），`['1','3']` 只认 1 下面的
  子项 3。`onChange` 给出 `path`（完整层级路径），状态存 `path`、原样回传 `value`
  即无歧义往返。平铺下拉（没有 children）不受影响，照旧传单值。
  ⚠ **迁移**：级联消费端原来传 `value={childId}` 这类单值的，改成
  `value={[String(parentId), String(childId)]}`（只选一级项时 `[String(parentId)]`）。
  导出了 `SelectValue` / `SelectValuePath` / `SelectChangeEvent` 三个类型。
  **要重新 add 的条目**：select。
- **select 支持 `valueLabel`**：触发器显示的文本由消费端说了算（给了就用它）。
  级联场景要显示「一级/二级」这种组合文本时用它接管（默认值落在子弹上时只显示
  一级项的名字）。
- **select 级联：子弹与一级项 id 撞号时以子弹为准**（历史条目）：这条是路径值之前的
  启发式取舍，已被上面的「级联模式改用层级路径值」取代 —— 现在级联传单值直接抛错，
  不存在「猜哪一边」的问题了。
- **select 移除受控展开与保持展开**（`open` / `onOpenChange` / `closeOnChange` 三个 prop
  删除，2026-12-03 定）：开合统一由组件自管（点触发器 / 选一项 / 外点 / Escape），
  选中后一律收起。这三个 prop 是为「两个下拉联动」引入的，而级联子菜单（issue 047）
  已经用悬停展开子弹的原生方式解决了那个需求，受控开合失去用途；删掉后 Select 的
  状态面回到单一真源，少一套可能不同步的外部状态。**要重新 add 的条目**：select。

### Fixed（消费端重新 `add --force` 才能吃到）

- **select 级联：子弹落位按实时几何现算（否则会被误判成「右边放不下」）**：侧滑面板
  入场有动画，悬停那一刻一级列表可能还在动，量到的行坐标是偏的，子弹会被判成
  「右边放不下」而翻到列表左侧。现在锚点回调每次定位都重新判（锚定钩子每帧跟随
  锚点，几何一变就重判），位置跟着列表走，不会停在错的一侧。**要重新 add 的条目**：select。
- **select 级联：面板宽度也受视口约束**：`.list` 此前只约束了高度，视口极窄时子弹面板
  的宽度会飞出视口被切掉一截；现在补 `max-width: var(--dsh-anchored-max-width)`。
  **要重新 add 的条目**：select。
- **select 级联：真实鼠标点不中子弹（2026-12-03 审计发现）**：两个弹层各自 portal 到
  body，外点关闭只看一级面板，点子弹的 `pointerdown` 被判成外点，整个下拉在 `click`
  落下来之前就收了。此前测试只派发 `click`，把这条漏了。现在两个面板装进同一个
  `display: contents` 容器作为外点判定的内部边界，`pointerdown → click` 的真实序列
  能正常选中子弹；悬停过子弹后移开再点无子项的一级项也不会误判（边界随面板一起在，
  不会因子弹收起变 null）。**要重新 add 的条目**：select。
- **select 级联：一级列表收起时子弹面板残留（审计发现）**：外点 / 点触发器两条路径把
  `open` 置 false 时没清 `child`，悬停展开过的子弹会作为孤立浮层留在页面上。现在
  `open` 转 false 时一并清理（Escape 仍逐层关闭：先收子弹、再按收整个下拉，与上游
  Menu 的 `returnToParent` 同语义）。**要重新 add 的条目**：select。
- **select 的 value / options[].value / defaultValue 放宽为接受 number**（与原生 select
  一致）：0.7.0 自绘化时钉死 string，消费端传数字 id（如 `value={id}`、
  `options={[{ value: row.id, … }]}`）直接类型报错（某消费端迁移实证）。内部按 DOM
  语义归一：`String(value)` 后比对，`event.target.value` 恒为 string（原生语义，
  消费端要数字自己 `Number()`）。**要重新 add 的条目**：select / config-field
  （config-field 组合 select，闭包自动带上）。

## 0.7.0 — 2026-11-29

### Added与改进（消费端重新 `add --force` 才能吃到）

- **select 自绘化（issue 041，shadcn 同构）**：放弃原生 `<select>`，弹层 portal 到 body
  （combobox 同款锚定与外点关闭），Windows / Linux 上「展开列表是页面外系统控件、页面
  CSS 只有 select 自身 background / option color / color-scheme 三个口子」的平台天花板
  从根上消失（039 / 040 两轮白底问题的终点）。浏览器白送的行为按 WAI-ARIA listbox 模式
  手工补齐并进红线保真清单：键盘走查（Arrow/Home/End 环绕、跳过 disabled）、
  Enter / Space 选中、typeahead（挂 IME composition 守卫）、Escape 关闭且焦点归还触发器
  （preventDefault 让 modal-layer 让路，弹层在 Modal 内只关自己）、外点关闭；
  options 新增 disabled 字段。**onChange 保持原生事件形状（event.target.value），
  消费端 drop-in 无需改写**；ref 指向触发按钮（focus() 可用）。
- **config-field 的选择框分支改组合新 Select**（040 的漏网之鱼：它内部也渲染裸
  `<select>`，Windows 深色弹层配色未封口），包裹层与 chevron 一并由 Select 承担，
  控件外观走 Select 规格（与 Input 同款）；偏离登记已更新（red line 4）。
- **护栏口径升级**：仓内任何组件再渲染原生 `<select>` 直接红（此前只要求
  `appearance: none` 收箭头）；select.css 的 28px 组合值例外随自绘化删除
  （chevron 收进 flex 流，几何不变）。
  文档站实测验收补回一处：触发器 `width: 100%` 铺满包裹层（消费端撑宽包裹层时
  跟着铺满，对齐旧 native select 行为；shrink-to-fit 场景二者同宽，无视觉变化）。
  **要重新 add 的条目**：select / config-field。
- **Tag 支持自定义 accent 配色（issue 043）**：新增可选 `color` prop，传任意 CSS
  颜色值即覆盖 tone 配色，走状态色调同款 tint 公式（文字 = accent 本色、底色 = 10%
  同色薄染），无需第二色、亮暗主题共用；现役 8 个 tone 零破坏。选亮度中等的色，
  暗色下避免过暗色值。这是「保真件 + 本仓侧能力叠加」的第一个样板，已登记偏离，
  后续 DSH 升级的跟进说明见 `docs/wiki/05-DSH升级SOP.md`「四之一」。
  **要重新 add 的条目**：tag。
- **分块去重注入：规范面跨插件只落地一份（issue 044）**：新增基础层条目
  `style-injector`（`injectCellStyles`，零依赖，随任何 add 自动带上）——样式文本按
  块做「内容哈希 + 全文比对」去重，同一 document 里相同文本只落地一份。多插件同页
  时，foundation / katex / shiki 这类**统一规范面**（各插件手里的文本逐字节相同）
  不再重复注入，组件前缀块文本天然不同、不受影响。**引用计数持有**：inject 返回
  配对的 dispose（React effect 清理函数天然成对），卸载时计数归零才真正移除，
  共享块只要还有一个使用方就活着——**插件的加载与卸载互不影响**；注册表经
  `Symbol.for` 挂在 document 上（跨模块副本共享、按 frame 分桶），缺省向 head 落
  独立的 `<style data-dsh-ui-cell>`，panel-css 模式传 `mount` 回调拼进自己的
  注入器（可返回 remover，归零时被调用）。**配套纪律：foundation 与 rawStyles 是
  统一规范面，消费端不得修改副本**（改副本 = 辐射其它插件），要调整在自己插件
  子树内覆盖同名变量（portal 弹层取规范值）。
  **要重新 add 的条目**：任意（基础层新增 style-injector，重 add 后闭包自动带上）；
  注入示例见 `docs/wiki/01-新手教程.md` 第 2 步。
- **add 落 manifest + 前缀一致性校验 + 前缀唯一性纪律（issue 045）**：`add` 在
  `<ui 目录>` 落一份 `.dsh-ui-cell.json`（前缀 / dsh-ui-cell 版本 / 组件安装版本映射，
  跨轮累积合并，基础层不单列）——前缀从此有登记，不再靠人肉记参数。后续 add 自动
  校验：前缀不一致**硬报错**（产物类名已按旧前缀烘焙，换前缀必须显式全量重 add）；
  存量组件版本落后于当前包 → note 点名漂移清单与 `--force` 命令；`--prefix` 未传或
  传 `duc-` → note 出唯一性提醒。配套纪律落档：`duc-` 保留给示例与文档站，真实插件
  前缀必须插件唯一（同前缀 + 版本漂移 / 副本修改 = 跨插件互染），见 AGENTS 红线二、
  新手教程第 1 步与 skill 高频坑表。**注意**：存量消费端首轮重 add 时必须显式传
  各自已有前缀（首次生成 manifest 以当轮参数为准），之后 manifest 开始护航。

### Fixed（消费端重新 `add --force` 才能吃到）

- **趋势图的柱组与刻度标签没对齐（issue 042）**：柱有 16px 宽度上限、不满槽宽，
  而 `.barStack` 没写 `justify-content`，整组柱按 flex-start 贴槽左沿；刻度标签居槽心、
  折线点位也在槽心，于是柱组与标签差半个柱组（实测偏左 21.9px）。
  现在 `.barStack` 加 `justify-content: center`，柱组中心 = 槽心 = 标签中心 = 折线点位 x。
  **要重新 add 的条目**：chart。

- **select 弹层在 Windows 深色主题下仍白底（issue 040，修正 039 的根因判断）**：
  039 认为弹层只认 `color-scheme`，实测不成立。Windows / Linux 上展开列表是页面外的
  系统控件，底色取自 select 元素自身的 `background`，条目文字取自 `option` 的 `color`；
  select 此前是 `background: transparent`（底色画在 `.wrap` 上），弹层就回落到白。
  现在 `.select` 给不透明 `--dsw-alias-bg-layer-1`、`.select option` 显式给
  background / color，`.wrap` 加 `overflow: hidden` 裁圆角；`color-scheme` 声明保留，
  UA 控件与滚动条仍需要。**要重新 add 的条目**：select。

## 0.6.1 — 2026-11-20

### Fixed（消费端重新 `add --force` 才能吃到）

- **发射的 styles 文本剥掉 `:global(...)` 外壳**（issue 038）：复制件的 styles 是
  运行期 `<style>` 注入的**纯 CSS 文本**，没有任何构建管线再处理它；浏览器不认
  `:global`（未知伪类 = 整条选择器无效 = 该规则被**静默丢弃**，零报错）。此前
  tooltip / menu / menu-group / hover-card / markdown 家族 / code-block / read-block /
  web-block / quote-preview / detail-document 共 26 处存在（如 tooltip 的 macOS
  no-drag、menu 的键盘输入模态判定、markdown 的 katex 与表格宽屏钩子）。
  发射前 `:global(X)` → `X`，内层第三方契约类名不改名（katex / shiki / 宿主钩子照旧）。
  文档站的聚合样式同步剥壳。源 css 不动（上游保真不受影响）。
  **要重新 add 的条目**：tooltip / menu / hover-card / markdown-text / read-block /
  web-block / quote-preview / detail-document / code-block。

## 0.6.0 — 2026-11-19

**组件源基线抬到 DSH 0.2.2-rc.5**（此前是 rc.1）：上游 35 个文件变更（+1436/-515）逐件重 diff，
53 个有上游出处的条目逐条比对过 —— 内容与上游一致，或偏离已写进 `registry.json` 的 `upstream` 字段。

### 消费端要注意的

- **宿主下限 DSH ≥ 0.2.2-rc.2**（新增 `registry.json` 的 `minHostDsh`）：低于它，
  json-tree / hover-card / toast / tooltip / combobox / popover 等件的配色会**静默失效**
  （token 解析失败 = 整条声明被丢弃，零报错）。`add` 的 note 会提示这条。
- **14 个条目变了，要吃到新能力需 `add --force` 重新复制**：
  `menu`（含新拆出的 `menu-row` / `submenu-panel` / `use-menu-submenu` / `menu-submenu-position`）、
  `code-block`（新增 diff 围栏逐行渲染）、`icon`、`json-tree`（配色改用 alias token）、
  `modal`（新增 `tone="warning"`）、`checkbox`（新增 `modalAutofocus`）、
  `risk-confirmation`、`quote-preview`（新增 `summary` 形态）、`animated-rows`、
  `context-menu`、`anchored-position`、`tooltip`、`toast`、`button`。
  不重新复制也不坏，只是吃不到新能力（旧件仍在插件里）。
- **新增条目**：`menu-row` / `submenu-panel` / `use-menu-submenu` / `menu-submenu-position`
  （上游 rc.5 拆出来的菜单族），以及 `sidebar-nav`（本仓自有侧栏导航）。

### Added与改进

- **组件用法速查**（`skills/dsh-ui-cell/references/components.md`，随包分发）：77 个组件的
  一句话说明 + 最小可用片段 + 可接的 props 字段名 + 依赖，从文档站 demo 生成，不会漂移。
- **组件源文件头带「用法块」**：复制进插件的文件里就有 import + 示例 + props 字段名。
- **新增组件**：`sidebar-nav`（侧栏导航，分组 / 图标 / 徽标 / 选中态，收起态自动读 Sidebar 的 Context）。
- **Sidebar 收起态经 Context 下发**：`SidebarNav` 不用再传两遍 `collapsed`；
  槽内内容用 `useSidebarCollapsed()` 感知。
- **Sheet 支持自定义圆角**：`radius` 属性（缺省 `radius-panel` 28px）。
- **NavigationMenu 双模式下划线**：非受控传 `defaultCurrentId` 自迁移；声明 `current: true` 进受控。
- **基础层**：`foundation.css` 定义间距刻度 `--dsh-space-*`（`add` 自动带上并排在注入第一位）。
- **动效统一官方三档**：`--ds-transition-duration{,-fast,-slow}` + `--ds-ease-in-out`，
  自有件禁字面时长与字面曲线，带动画的组件有 `prefers-reduced-motion` 降级。

### Fixed

- Resizable 拖动跟手（百分比按条中心反解）+ 松手三路收尾（不再误触）
- Collapsible / DisclosureRow 展开收起有动画（grid 过渡 / 相位状态机）
- InputOtp 边框闭合（0.5px 横边被设备像素整段吞掉）+ 输入过滤正则（`/D/` → `/\D/`）
- Avatar 文字回退不再被圆裁掉
- Card 圆角归到 `lg` 档（28px 在小卡片上显突兀）
- HoverCard 恢复上游保真
- Calendar 点击日期的「闪一下」（悬停底色盖住选中态）
- TextShimmer 扫光在浅底上可见
- ConfigField 控件字号归主题档位、select 换 DSH chevron（浏览器自绘箭头不随字号缩放）
- Tooltip / Toast / JsonTree 的配色改用 alias token（不再用 static 层与字面色）

### 文档与流程

- 文档站补齐 rc.5 的新能力演示（Modal warning / Menu 子菜单 / QuotePreview summary / CodeBlock diff 围栏）
- 文档站 body 模拟宿主内容字号（14px），修插槽文本比真应用大两号的偏差
- **DSH 升级 SOP**（`docs/wiki/05-DSH升级SOP.md`）：八步流程 + 十个教训 + 常见上游变化对照
- **CI**（`.github/workflows/ci.yml`）：护栏测试、构建与发布面清单、上游保真核对

## 0.5.0 — 2026-11-12

- Chart 趋势扩能（TrendChart：多序列分组柱 + 柱线叠加 + 当前项高亮）

## 0.4.0 — 2026-11-11

- Calendar / DatePicker 月份模式（`mode='month'` 年格 + YYYY-MM 值）+ 两处存量修复

## 0.3.1 — 2026-11-10

- 样式注入顺序成为隐性依赖（`add` 的 note 给出依赖序）

## 0.3.0 — 2026-11-06

- 依赖分层与 markdown 家族落地（registry 87 → 94 条目，内容块档与 npm 依赖交接）

## 0.2.1 — 2026-11-05

- 命名空间修复：类名加组件名段（input 与 select 的 `.wrap` 互覆实证）、依赖闭包解析
