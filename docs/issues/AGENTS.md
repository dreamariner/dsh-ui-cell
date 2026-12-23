---
type: agent-context
scope: dsh-ui-cell/docs/issues
version: 1.0
last-updated: 2026-12-23
---

# AGENTS.md · docs/issues

> 你是 Agent，进入这里处理本项目的 issue 跟踪任务。本文档是本目录入口与唯一索引（状态真相源）。

## 文档定位

issues 记录过程：背景、方案、决策、进度、验收结论。任务结束后冻结。系统现状看 `docs/wiki/index.md`，版本变更看根 `CHANGELOG.md`。

## 目录速览

| 文件 | 用途 |
|---|---|
| `_template.md` | 新建 issue 时复制的模板 |
| `0XX-<type>-<title>.md` | 具体 issue，编号自增（三位） |
| `AGENTS.md`（本文件） | 规范、索引、工作流 |

## 命名规范

`<3位编号>-<type>-<中文短句>.md`；type：feat / fix / chore / refactor / docs / perf / test。

## frontmatter 必填字段

`id / type / title / status / priority / created / updated / assignee / related`

## status / priority 取值

status：todo / in-progress / review / done / blocked / cancelled / deprecated / superseded。
priority：P0 / P1 / P2 / P3。

## 工作流

### 新建 issue

1. 读 `_template.md`
2. 新编号 = 已有最大编号 + 1（三位）
3. 复制模板为 `0XX-<type>-<标题>.md`
4. 填写 frontmatter（status: todo）与正文
5. 在本文件索引表追加一行
6. 提交：`docs(issues): 新增 0XX <type> <标题>`

### 更新 issue

1. 改 frontmatter（status / updated）
2. 进度日志末尾追加一行
3. 同步本文件索引表状态列
4. 提交：`docs(issues): 更新 0XX <简述>`

## 活跃 Issue

| # | type | 标题 | status | priority |
|---|---|---|---|---|
| [041](041-feat-select自绘化.md) | feat | select 自绘化（对齐 shadcn：portal 弹层替代原生 select 弹层）+ config-field 同款跟进 | todo | P2 |

## 已完成 Issue

| # | type | 标题 | 完成日 |
|---|---|---|---|
| [001](001-feat-立项-dsh插件专用UI组件框架.md) | feat | 立项：DSH 插件专用的 shadcn 式 UI 组件框架 | 2026-11-04 |
| [002](002-fix-复审修复-类名组件段与依赖闭包.md) | fix | 全面复审修复：类名组件段 + keyframes 前缀 + 依赖闭包 + vendor 锚派生 | 2026-11-05 |
| [003](003-chore-改名-dsh-ui-cell.md) | chore | 改名 dsh-ui-kit → dsh-ui-cell（同域同名运行时库在先） | 2026-11-06 |
| [004](004-feat-上游跟进与组件全面补齐.md) | feat | 上游跟进 0.2.2-rc.1 + 官方组件补齐 + shadcn base 对齐 + 内容块落地 | 2026-11-06 |
| [005](005-feat-依赖分层与内容块落地.md) | feat | 依赖分层（原子零依赖 + 内容块带依赖）与 markdown 家族落地 | 2026-11-06 |
| [006](006-fix-审计修复-依赖交接提示与registry卫生.md) | fix | 审计修复：依赖交接提示、registry 卫生与文档勘误 | 2026-11-07 |
| [007](007-chore-命名统一-旧名kit说法与用法清零.md) | chore | 命名统一：旧名 dsh-ui-kit 的说法与用法清零（默认前缀 duk- → duc-） | 2026-11-07 |
| [008](008-feat-sheet-开合动画相位机.md) | feat | sheet 补开合动画（相位状态机）+ 复制件前缀统一到 duc- | 2026-11-09 |
| [009](009-fix-样式注入顺序.md) | fix | 样式注入顺序成为隐性依赖（add note 给出依赖序） | 2026-11-10 |
| [010](010-feat-calendar与date-picker月份模式.md) | feat | calendar / date-picker 月份模式（mode='month'：年格 + YYYY-MM 值）+ fromIso 正则修复 | 2026-11-12 |
| [011](011-feat-chart趋势扩能.md) | feat | chart 趋势扩能：TrendChart（多序列分组柱 + 柱线组合 + 当前项高亮） | 2026-11-12 |
| [012](012-feat-间距与动效规范.md) | feat | 补间距与动效规范（官方底座上扩展，本仓自有件收敛，官方件保真） | 2026-11-18 |
| [013](013-fix-公开面本机路径与私有信息清理.md) | fix | 公开面清理本机路径与个人私有信息，并加护栏防复发 | 2026-11-18 |
| [014](014-fix-config-field-控件字号与行距.md) | fix | ConfigField 控件字号归主题档位、按钮不再撑高头行、下拉箭头换 DSH chevron | 2026-11-18 |
| [015](015-feat-disclosure-row-展开收起动画.md) | feat | DisclosureRow 展开收起改相位状态机，内容区有动画 | 2026-11-18 |
| [016](016-fix-resizable-拖动跟手与松手收尾.md) | fix | Resizable 拖动跟手（百分比与渲染宽度对齐）、松手后不再跟着鼠标动 | 2026-11-18 |
| [017](017-fix-text-shimmer-演示看不出扫描带.md) | fix | TextShimmer 演示看不出扫描带（微光层是文字色的半透明副本，深色底上等于同色叠加） | 2026-11-18 |
| [018](018-fix-avatar-回退文字被圆裁掉.md) | fix | Avatar 回退文字按字数缩字号（不再被圆裁掉）、图片圆角写在 img 自己身上 | 2026-11-18 |
| [019](019-fix-card-圆角档位过重.md) | fix | Card 圆角从 radius-panel(28px) 降到 radius-lg(16px)，并写下圆角档位口径 | 2026-11-18 |
| [020](020-fix-collapsible-展开收起动画.md) | fix | Collapsible 补上展开收起动画（对齐 Accordion 的 grid 过渡），收起态加 inert | 2026-11-19 |
| [021](021-feat-sidebar-nav-侧栏导航.md) | feat | 新增 sidebar-nav（侧栏导航）：分组/图标/徽标/选中态/收起态，补上 Sidebar 缺的条目层 | 2026-11-19 |
| [022](022-fix-input-otp-边框闭合与过滤正则.md) | fix | InputOtp 格子边框 0.5px→1px（0.5px 横边在小数布局 Y 上被整段吞掉，线框不闭合）+ 修 /D/ 过滤正则 | 2026-11-19 |
| [023](023-fix-hover-card-恢复保真与演示配色.md) | fix | HoverCard 恢复上游保真（字面深底 → hovercard alias token 族），演示补正确配色用法 | 2026-11-19 |
| [024](024-fix-calendar-悬停与选中特异性.md) | fix | Calendar 悬停底色排除选中格（点击后样式打架把选中态「洗白」，看似闪烁） | 2026-11-19 |
| [025](025-feat-navigation-menu-下划线迁移.md) | feat | NavigationMenu 当前指示补非受控模式（defaultCurrentId，点击自迁移下划线） | 2026-11-19 |
| [026](026-feat-sheet-radius-自定义.md) | feat | Sheet 增加 radius 自定义（缺省 radius-panel，只覆盖内容侧两角） | 2026-11-19 |
| [027](027-fix-sidebar-nav-收起态圆点.md) | fix | sidebar-nav 收起态徽标圆点叠图标右上角（不再占布局位挤偏图标），点色改 brand 实心 | 2026-11-19 |
| [028](028-feat-sidebar-收起态context下发.md) | feat | Sidebar 收起态经 Context 下发（SidebarNav 自动读取 + useSidebarCollapsed 槽内感知） | 2026-11-19 |
| [029](029-chore-上游跟进-rc5部分重导入.md) | chore | 上游跟进 DSH v0.2.2-rc.5（五个保真件重导入 + token 快照重生成；锚点与全量重 diff 留待办） | 2026-11-19 |
| [030](030-chore-上游rc5重diff与审计.md) | chore | 上游 rc.5 重 diff 与审计（53 个有上游出处的条目逐条比对；落 2 处真实缺口；锚点改到 rc.5） | 2026-11-19 |
| [031](031-docs-升级SOP与经验沉淀.md) | docs | 沉淀 DSH 升级经验：八步 SOP（docs/wiki/05）+ 十个教训 + 版本注记一致性护栏 | 2026-11-19 |
| [032](032-feat-ci与偏离登记制.md) | feat | 加 CI（护栏 + 构建发布面 + 上游保真核对）与偏离登记制（upstream:check） | 2026-11-19 |
| [033](033-docs-rc5演示同步.md) | docs | 文档站演示补齐 rc.5 的新能力（Modal warning / Menu 子菜单 / QuotePreview summary / CodeBlock diff 围栏） | 2026-11-19 |
| [034](034-docs-skill同步rc5.md) | docs | skill 同步 rc.5（宿主 DSH 版本下限 + 新旧件差异清单 + 子菜单交互契约）+ 1.6.0 | 2026-11-19 |
| [035](035-feat-组件用法速查.md) | feat | 组件用法速查（从 demo 生成，随包分发）—— 消费端「这个组件怎么用」有答案了 | 2026-11-19 |
| [036](036-feat-用法块与宿主版本下限.md) | feat | 组件源文件头加「用法块」（生成物）+ 宿主版本下限落到 add 的 note（并纠正为 rc.2）+ 版本号定 0.6.0 | 2026-11-19 |
| [037](037-docs-发版清单与registry判据.md) | docs | 把「判据看 registry 不看 npm 退出码」写进发版清单（wiki 05 新增「一之四 · 发布到 npm」+ AGENTS.md 新红线） | 2026-11-19 |
| [038](038-fix-发射样式剥global壳.md) | fix | 发射的 styles 文本剥掉 :global(...) 外壳（浏览器不认，规则被静默丢弃） | 2026-11-20 |
| [039](039-fix-select弹层深色主题白底.md) | fix | select 弹出选项列表在深色主题下白底（Chromium 自绘弹层只认 color-scheme） | 2026-11-28 |
| [040](040-fix-select弹层仍白底.md) | fix | select 弹层仍白底（真因：弹层底色取自 select 自身背景，不是 color-scheme） | 2026-11-29 |
| [042](042-fix-chart-柱组与刻度标签未居中对齐.md) | fix | chart 趋势图柱组与刻度标签未居中对齐（柱组贴槽左沿，标签居槽心） | 2026-11-29 |
| [043](043-feat-tag自定义配色.md) | feat | Tag 支持自定义 accent 配色（color prop：inline 变量 + 状态色调同款 tint 公式） | 2026-11-29 |
| [044](044-feat-注入去重与规范面纪律.md) | feat | 分块去重注入（style-injector）+ 统一规范面纪律：foundation / rawStyles 跨插件只落地一份 | 2026-11-29 |
| [045](045-feat-add落manifest与前缀纪律.md) | feat | add 落 manifest（前缀 / 版本 / 组件清单）+ 前缀一致性校验 + 前缀唯一性纪律 | 2026-11-29 |
| [046](046-feat-select受控展开与级联双栏.md) | feat | Select 支持受控展开（open / onOpenChange / closeOnChange）（superseded） | 2026-12-03 |
| [047](047-feat-select级联子菜单.md) | feat | Select 支持级联子菜单（一级项挂 children，悬停贴右侧展开子弹） | 2026-12-03 |
| [048](048-chore-上游跟进-rc1整批升级.md) | chore | 上游跟进 DSH v0.3.0-rc.1（整批升级 + React 19 类型面 + 目录随迁） | 2026-12-13 |
