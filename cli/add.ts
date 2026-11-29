// dsh-ui-cell add：把组件源码复制进插件，并按插件前缀 + 组件名段重命名类名。
//
// 为什么需要这一步（shadcn 的核心模型）：第三方 DSH 插件**不得** load 官方 client 包
// （DSH practices.md 明文）， sanctioned 路径是把官方 primitive 的 markup / CSS / 行为
// 复制进插件源码。复制之后源码归插件所有：改坏了只影响自己，官方升级也不会突然变样。
//
// 复制时做三件事：
//   1. **类名前缀化（带组件名段）**：官方 CSS module 的类名是 .button / .primary 这类裸名，
//      隔离靠 per-file 哈希；复制进插件后样式会拼进**同一个 <style>**，哈希隔离不复存在，
//      只加一个插件前缀不够（input 与 select 都有 .wrap，button 与 input 都有 .icon，
//      2026-11-05 复审实证二者跨组件互覆）。故最终类名 = `prefix + 组件名段 + 类名`
//      （与组件同名的根类免组件段：.button → duc-button；.wrap → duc-input-wrap /
//      duc-select-wrap），跨组件绝不重名。
//   2. **@keyframes 改名**：动画名是**文档级**命名空间（官方 CSS Modules 同样对 keyframes
//      做哈希）。定义与 animation / animation-name 引用同步改名，漏一边 = 动画静默失效。
//   3. **CSS → TS 字符串**：第三方插件的 client 构建**没有 CSS 管线**（DSH 官方 client
//      预设的 lightningcss 通道对外插件不可用），样式只能走运行时 <style> 注入。
//      故把 .css 转成 `<name>-css.ts`（导出样式字符串 + 类名表），组件改引它。
//
// 另外解析**依赖闭包**：registry 条目声明 dependencies，请求 risk-confirmation 会自动
// 带上 button / modal / icon（曾实证：不解析闭包时单加产出悬空导入的坏产物，CLI 还报成功）。
//
// 幂等：同名文件已存在时默认报错，需 --force 覆盖（避免半途覆盖掉插件的本地改动）。

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface RegistryItem {
  name: string
  type: string
  status: 'ready' | 'planned'
  description: string
  files: string[]
  /** 组件间依赖（add 时自动解析闭包，deps 先于本体复制）。 */
  dependencies?: string[]
  /**
   * 依赖档位（2026-11-06 起，issue 005）：
   *   `atom`   —— 零重依赖（默认）。按钮 / 输入 / 弹层这类原子件，只用 react + clsx。
   *   `content`—— 带 npm 重依赖（markdown 家族 / diff / anser / shiki）。装了就占 bundle。
   * 缺省视为 `atom`。
   */
  tier?: 'atom' | 'content'
  /**
   * 该条目引入的 npm 运行时依赖（包名 → 版本范围）。
   * add 时与消费端 package.json 对比，缺失的报给使用者（`--with-deps` 才写文件）。
   */
  npmDependencies?: Record<string, string>
  /**
   * 走「原样注入」通道的样式文件（**不加类名前缀**）。
   *
   * 用于第三方契约的样式：katex 的 .katex / .katex-display 是 katex 自己吐的类名，
   * 改名就与它吐出的 HTML 对不上。普通组件样式不在此列（照常加前缀 + 组件名段）。
   */
  rawStyles?: string[]
  /**
   * 条目角色（2026-11-18 起，issue 012）：
   *   `base` —— 基础层。本仓实现层的全局变量（当前是间距刻度 `--dsh-space-*`）。
   *   它**不是**组件的依赖（组件不 import 它，只是引用它定义的 CSS 变量），
   *   所以不能进 `dependencies`（那条要等于实际相对导入，护栏会拦）。
   *   但每次 add 都要带上它，且样式注入顺序排在**第一位**（被复用者先注入的规则，
   *   基础层是最底层）。漏注入 = 组件里 var(--dsh-space-*) 解析失败 = 静默掉样式。
   * 缺省是普通组件。
   */
  role?: 'base'
  /**
   * 该条目单独的宿主版本下限（比 registry 顶层更高时才写）：
   * 引用了更新的 token 的件。add 会为它单独提示。
   */
  minHostDsh?: string
  upstream: string | null
}

export interface Registry {
  name: string
  dshVersion: string
  dshCommit: string
  /**
   * 宿主 DSH 版本下限（2026-11-19 起）：本包组件**引用的 token** 里，最早出现的那一档。
   * 低于它的宿主上，那些 token 解析失败 = 整条声明被静默丢弃 = 相关件没有配色，零报错。
   *
   * 与 dshVersion（组件源基线）是两件事：
   *   - dshVersion = 组件源码抄自哪个上游版本（行为与结构的真相源）
   *   - minHostDsh = 消费端的宿主至少要有多新（token 层面的下限）
   * 组件源基线可以很新而宿主下限很旧（本仓当前：源基线 rc.5，宿主下限 rc.2）。
   */
  minHostDsh?: string
  items: RegistryItem[]
}

export interface AddOptions {
  /** 目标插件目录（其下会创建 src/client/ui/）。 */
  to: string
  /** 类名前缀，默认 'duc-'。 */
  prefix?: string
  /** 覆盖已存在的文件。 */
  force?: boolean
  /**
   * 把缺失的 npm 依赖写进消费端 package.json 的 dependencies。
   * 默认**不写**（改消费端仓库是有副作用的动作，必须显式）。
   */
  withDeps?: boolean
}

export interface AddResult {
  added: string[]
  skipped: string[]
  /** 目标目录下的最终文件清单。 */
  files: string[]
  /** 需要人工接线的地方（提示信息）。 */
  notes: string[]
  /**
   * 本次闭包引入、消费端缺失的 npm 依赖（包名 → 版本范围）。
   * 消费端必须自己装上，否则产物编译不过（源码里的裸 import 找不到包）。
   */
  missingDeps: Record<string, string>
}

/**
 * 本仓根目录（cli/ 的上一级）。用 import.meta.dirname 而不是 fileURLToPath(new URL(.., import.meta.url))：
 * 后者在 vitest+jsdom 的部分入口组合下会抛「URL must be of scheme file」（import.meta.url 明明正确，
 * issue 045 实测，疑似 vitest 模块转换层的 realm 问题）；dirname 在 vitest 与 Node 20.11+ 都原生可用，
 * 更老的 Node 走 URL 回退（真实 node 环境下那条路没有这个坑）。
 */
export const cellRoot = resolve(import.meta.dirname ?? fileURLToPath(new URL('..', import.meta.url)), '..')

/**
 * 本包版本（消费端 manifest 登记用）。走 fs 读而不是静态 json import：
 * 后者在部分 vitest 导入顺序下会破坏本模块的加载（import.meta 解析错乱，045 实测）。
 * 读不到时回落 0.0.0，仅影响漂移提示的准确性，不影响落盘。
 */
function cellVersion(): string {
  try {
    return (JSON.parse(readFileSync(join(cellRoot, 'package.json'), 'utf8')) as { version: string }).version
  } catch {
    return '0.0.0'
  }
}

export function loadRegistry(root = cellRoot): Registry {
  return JSON.parse(readFileSync(join(root, 'registry.json'), 'utf8')) as Registry
}

/** 组件源码目录。 */
export function srcDir(root = cellRoot): string {
  return join(root, 'src')
}

/**
 * 最终类名：与组件同名的根类免组件段（.button → duc-button），
 * 其余加组件名段（input 的 .wrap → duc-input-wrap）。
 * 类名表与 CSS 改写必须共用本函数，两边才永远一致。
 */
export function finalClassName(componentName: string, name: string, prefix: string): string {
  return name === componentName ? `${prefix}${name}` : `${prefix}${componentName}-${name}`
}

// ── 消费端 manifest（issue 045）：add 的登记文件，后续 add 据此校验前缀一致性、报告版本漂移 ──

/** manifest 文件名（ui 目录下的隐藏点文件：不进组件命名空间，不会被误 import / 误打包）。 */
const MANIFEST_NAME = '.dsh-ui-cell.json'

interface CellManifest {
  /** 本包当前版本（最后一次 add 时的 dsh-ui-cell 版本）。 */
  dshUiCellVersion: string
  /** 消费端登记的类名前缀（同一插件必须永远同一个）。 */
  prefix: string
  /** 条目 → 安装时的包版本（跨轮 add 累积合并；基础层随包版本，不单列）。 */
  components: Record<string, string>
  /** 最近一次 add 的本地日期。 */
  updatedAt: string
}

function readManifest(path: string): CellManifest | null {
  if (!existsSync(path)) return null
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<CellManifest>
  if (typeof parsed.prefix !== 'string' || typeof parsed.components !== 'object' || parsed.components === null) {
    throw new Error(`manifest 损坏（${path}）：缺少 prefix / components 字段。删除该文件可重建登记，但旧前缀要靠你自己记得（产物类名已按它烘焙）。`)
  }
  return parsed as CellManifest
}

/** 版本比较（-rc.x 视为对应正式版的先行版）：a < b 返回 true。 */
function versionLess(a: string, b: string): boolean {
  const seg = (v: string): number[] => v.replace('-rc.', '.0.').split('.').map(n => Number.parseInt(n, 10) || 0)
  const sa = seg(a)
  const sb = seg(b)
  const length = Math.max(sa.length, sb.length)
  for (let i = 0; i < length; i += 1) {
    const x = sa[i] ?? 0
    const y = sb[i] ?? 0
    if (x !== y) return x < y
  }
  return false
}

/**
 * CSS 里的 `:global(...)`：官方 CSS Modules 用来声明**不参与哈希**的全局类名
 * （markdown 家族有 11 处，如 `:global(.katex)` / `:global(.md-code-block)` /
 * `:global(.line)`）。这些是第三方契约（katex 自己的 CSS、shiki 主题、宿主钩子），
 * **改名就失配**。故：`:global(...)` 内的类名既不进类名表也不改名；
 * 发射层（buildStyleModule）再把外壳剥掉（见 unwrapGlobals）。
 */

/**
 * 找出文本里全部 `:global(...)` 的跨度（平衡括号扫描）。
 *
 * 为什么不用 `[^)]*` 正则：嵌套括号会把边界截在第一个 `)` 上，
 * tooltip 的 `:global(:where(html[data-platform='darwin']))` 与 menu 的
 * `:global(html:not([data-input-modality='keyboard']))` 都是嵌套形态，
 * 括号必须配对数出来。括号不配对（CSS 病理状态）时保守不认。
 */
function globalSpans(text: string): Array<{ start: number; end: number }> {
  const spans: Array<{ start: number; end: number }> = []
  const re = /:global\(/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    let depth = 1
    let i = m.index + m[0].length
    for (; i < text.length; i++) {
      const ch = text[i]
      if (ch === '(') depth++
      else if (ch === ')') { depth--; if (depth === 0) break }
    }
    if (depth !== 0) break
    spans.push({ start: m.index, end: i })
  }
  return spans
}

/**
 * 把 `:global(...)` 段整体保护起来（占位 → 还原）。
 *
 * 占位符必须**不含单词字符**：类名扫描的正则是 `\.([_a-zA-Z][\w-]*)`，
 * 占位符若含字母数字就会跟相邻类名粘连（`.tableScroll:global(.x)` 被扫成
 * `tableScroll__GLOBAL_0__`）。用私用区字符占位：既不参与类名扫描，
 * 又**保持相邻关系**（不能换成带空格的占位——`.a :global(.b)` 与 `.a:global(.b)`
 * 是不同选择器语义：前者是后代，后者是复合）。
 */
const GLOBAL_SLOT = (i: number) => `\uE000${i}\uE001`

function protectGlobals(css: string): { text: string; restore: (s: string) => string } {
  const saved: string[] = []
  let text = ''
  let cursor = 0
  for (const { start, end } of globalSpans(css)) {
    if (start < cursor) continue // 嵌套 :global 已被外层整体保护
    text += css.slice(cursor, start)
    saved.push(css.slice(start, end + 1))
    text += GLOBAL_SLOT(saved.length - 1)
    cursor = end + 1
  }
  text += css.slice(cursor)
  return { text, restore: (s) => s.replace(/\uE000(\d+)\uE001/g, (_all, i) => saved[Number(i)] ?? '') }
}

/**
 * 发射前剥壳：`:global(X)` → `X`（buildStyleModule 的 styles 文本出口用）。
 *
 * 为什么必须剥：官方源里的 `:global(...)` 由官方 client 预设的 lightningcss 在构建期处理；
 * 复制出去的 styles 是**运行期 <style> 注入的纯 CSS 文本**，没有任何构建管线再碰它，
 * 浏览器不认识 `:global` 这个伪类（未知伪类 = 整条选择器无效 = 该规则被**静默丢弃**，
 * 零报错）。外壳只是「内层不参与哈希」的构建期声明，内层本来就是全局契约
 * （katex / shiki / 宿主 html 属性钩子），剥掉后直接写就是合法纯 CSS，语义不变。
 */
export function unwrapGlobals(css: string): string {
  let out = ''
  let cursor = 0
  for (const { start, end } of globalSpans(css)) {
    if (start < cursor) continue
    out += css.slice(cursor, start)
    out += css.slice(start + ':global('.length, end)
    cursor = end + 1
  }
  out += css.slice(cursor)
  return out
}

/**
 * 从 CSS 文本里抽出所有类选择器名（`.foo`），按出现顺序去重。
 * 与 prefixCss 同一套「选择器位置」判定：认前面是开头 / 空白 / 组合器 / 逗号 / 括号的
 * `.foo`，也认链式类 `.a.b` 的每一段（lookbehind 分支；官方 menu / toast 在用，
 * 护栏断言链式类逐段改名且进表）。
 * 只扫选择器位置，不看注释与属性值（官方 CSS 里没有这种情况，保守处理）。
 * `:global(...)` 内的类名不进表（第三方契约，不归本组件所有）。
 */
export function cssClassNames(css: string): string[] {
  const names: string[] = []
  const seen = new Set<string>()
  // 去掉注释后再扫，避免注释里的类名被当真
  const stripped = protectGlobals(css.replace(/\/\*[\s\S]*?\*\//g, '')).text
  const re = /(^|[\s>+~,(]|(?<=[\w-]))(\.(-?[_a-zA-Z][\w-]*))/g
  let m: RegExpExecArray | null
  while ((m = re.exec(stripped)) !== null) {
    const name = m[3]!
    if (seen.has(name)) continue
    seen.add(name)
    names.push(name)
  }
  return names
}

/**
 * CSS 改写：类选择器加前缀 + 组件名段；@keyframes 定义与 animation 引用同步改名。
 * 只替换类选择器位置（前面不是标识符字符），避免误伤 `0.5px` 之类。
 * `:global(...)` 内的类名原样保留（第三方契约，改名即失配）。
 */
export function prefixCss(css: string, prefix: string, componentName: string): string {
  const rename = (name: string) => finalClassName(componentName, name, prefix)
  // 注释保护：注释里的 .foo 不是选择器（先暂存，最后还原）
  let out = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/\.(-?[_a-zA-Z][\w-]*)/g, '__KEEP__$1'))
  // :global 保护：第三方契约类名不改名（katex / shiki / 宿主钩子）
  const globals = protectGlobals(out)
  out = globals.text
  // keyframes：名字是文档级命名空间，定义与引用必须同步改名
  const keyframes = new Set<string>()
  for (const m of out.matchAll(/@keyframes\s+([_a-zA-Z][\w-]*)/g)) keyframes.add(m[1]!)
  for (const name of keyframes) {
    const next = rename(name)
    out = out.replace(new RegExp(`@keyframes\\s+${name}\\b`), `@keyframes ${next}`)
    out = out.replace(/(?:animation|animation-name)\s*:[^;}]*;/g, (decl) => decl.replace(new RegExp(`\\b${name}\\b`), next))
  }
  // 类选择器前缀化（与 cssClassNames 同一套位置判定，两边永远一致）
  out = out.replace(/(^|[\s>+~,(]|(?<=[\w-]))(\.(-?[_a-zA-Z][\w-]*))/g, (_all, lead: string, _whole: string, name: string) => {
    return `${lead}.${rename(name)}`
  })
  out = out.replace(/__KEEP__/g, '.')
  return globals.restore(out)
}

/**
 * 类名表机制（关键设计）：生成的 `css` 对象**以原类名为键、最终类名为值**。
 * 于是 tsx 里的两种访问都天然正确，且**不需要改写 tsx 的类名访问**：
 *   - 静态：`css.button` → 表['button'] = 'duc-button'
 *   - 动态：`css[variant]`（官方 Button 的 variant ∈ primary|ghost|outline|toolbar、
 *     size ∈ md|sm）→ 表['primary'] = 'duc-button-primary'
 * 若把表的键也改名，动态索引就断了（variant 的值是原名），这正是没有
 * 「tsx 改写」步骤的原因（历史接口 prefixTsxCssAccess 已删，006）。
 */
export function buildStyleModule(cssText: string, prefix: string, componentName: string, raw = false): string {
  // 原样注入通道：不加前缀、不出类名表（第三方契约的类名不能动）
  if (raw) {
    return `// ${componentName} 样式（由 dsh-ui-cell add 生成，勿手改）。
// 源：dsh-ui-cell/src/${componentName}.css @ **原样注入**（第三方契约的类名不能加前缀）。

/** 样式文本（注入 <style> 用）。 */
export const styles = ${JSON.stringify(unwrapGlobals(cssText))}

/** 原样注入的文件没有类名表（空表，避免误用）。 */
export const css: Record<string, string> = {}

`
  }
  const names = cssClassNames(cssText)
  const table = names.map(name => `  '${name}': '${finalClassName(componentName, name, prefix)}',`).join('\n')
  const body = unwrapGlobals(prefixCss(cssText, prefix, componentName))
  return `// ${componentName} 样式（由 dsh-ui-cell add 生成，勿手改）。
// 源：dsh-ui-cell/src/${componentName}.css @ ${prefix} 前缀 + 组件名段（keyframes 同规则改名）。
// 第三方插件的 client 构建无 CSS 管线，样式走运行时 <style> 注入（见插件的 panel-css 约定）。
// 源里的 :global(...) 外壳已剥掉（运行期注入的纯 CSS 不认这个伪类，内层契约类名原样保留）。

/** 类名表：键是原类名，值是加前缀与组件名段后的最终类名。 */
export const css: Record<string, string> = {
${table}
}

/** 样式文本（注入 <style> 用）。 */
export const styles = ${JSON.stringify(body)}
`
}

/**
 * 把 tsx 里的 css 导入改成生成模块的导入。
 *
 * 为什么要泛化（2026-11-06 修）：官方 CSS Modules 的用法不止一种形态——
 *   `import css from './x.css'`（本组件自己的样式）
 *   `import cardCss from './code-card.css'`（**另一个条目**的样式，diff-block 就这么用）
 * 而生成的模块导出的是 `css`（类名表）。原来只认 `import css from` + 只查本条目的 css，
 * 结果 code-toolbar / diff-block 复制出去就是**悬空导入**（消费端只有 code-card-css.ts，
 * 源码却 import './code-card.css'）。
 *
 * 现在按「被复制的 css 文件集合」判定：只要 `./<base>.css` 在集合里就改写。
 * 标识符保持不变（`import { css as cardCss } from './code-card-css.ts'`），
 * 于是 `cardCss.foo` 这类用法零改动。
 */
export function rewriteCssImports(tsx: string, cssBases: ReadonlySet<string>): string {
  return tsx.replace(
    /import\s+([A-Za-z_$][\w$]*)\s+from\s+['"]\.\/([\w-]+)\.css['"]/g,
    (all, ident: string, base: string) => {
      if (!cssBases.has(base)) return all
      const spec = ident === 'css' ? 'css' : `css as ${ident}`
      return `import { ${spec} } from './${base}-css.ts'`
    },
  )
}

/**
 * 依赖闭包解析：请求的组件 → 按 registry 的 dependencies 展开成 deps 先于本体的有序清单。
 * 环检测显式报错；未知组件报错时带上下文（直接请求还是某组件的依赖）。
 *
 * 基础层（role=base）先进清单：它不是组件的依赖（组件不 import 它），但所有组件样式
 * 都引用它定义的变量，且样式注入顺序必须第一位（被复用者先注入，基础层最底层）。
 */
export function resolveDependencies(names: string[], registry: Registry): string[] {
  const byName = new Map(registry.items.map(item => [item.name, item]))
  const ordered: string[] = []
  const seen = new Set<string>()
  const visiting = new Set<string>()
  const visit = (name: string, via: string | null) => {
    if (seen.has(name)) return
    if (visiting.has(name)) throw new Error(`组件依赖成环：${name}（经 ${via}）`)
    const item = byName.get(name)
    if (!item) {
      throw new Error(`未知组件：${name}（${via ? `${via} 的依赖` : '直接请求'}；可用：${[...byName.keys()].join(', ')}）`)
    }
    visiting.add(name)
    for (const dep of item.dependencies ?? []) visit(dep, name)
    visiting.delete(name)
    seen.add(name)
    ordered.push(name)
  }
  for (const item of registry.items) {
    if (item.role === 'base' && item.status === 'ready') visit(item.name, null)
  }
  for (const name of names) visit(name, null)
  return ordered
}

/**
 * 收集闭包内所有条目声明的 npm 依赖（包名 → 版本范围）。
 * 同名包被声明了不同版本范围时直接报错：那要么是 registry 维护事故
 * （护栏「npmDependencies 同包跨条目范围一致」也会拦），要么就要把装不上的
 * 范围交给消费端（`a | b` 不是合法 semver），两者都该在最前面爆出来。
 */
export function collectNpmDependencies(names: string[], registry: Registry): Record<string, string> {
  const out: Record<string, string> = {}
  for (const name of names) {
    const item = registry.items.find(i => i.name === name)
    if (!item) continue
    for (const [pkg, range] of Object.entries(item.npmDependencies ?? {})) {
      const prev = out[pkg]
      if (prev === undefined) { out[pkg] = range; continue }
      if (prev !== range) {
        throw new Error(`registry 冲突：包 ${pkg} 被声明了两个版本范围（${prev} 与 ${range}，后者经 ${name}）。请统一 registry 里该包的范围`)
      }
    }
  }
  return out
}

/** 消费端 package.json 里已声明的依赖（dependencies + devDependencies + peerDependencies）。 */
function consumerDeclaredDeps(pluginRoot: string): Record<string, string> {
  const pkgPath = join(resolve(pluginRoot), 'package.json')
  if (!existsSync(pkgPath)) return {}
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
      peerDependencies?: Record<string, string>
    }
    return { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies }
  } catch {
    return {}
  }
}

/**
 * 依赖交接（2026-11-06 起，issue 005）：add 复制过去的是**源码**，
 * 源码里的裸 npm import（`import { structuredPatch } from 'diff'`）在消费端
 * 必须能解析到包。所以 add 要告诉消费端「少了这些包」。
 *
 * 默认只提示不写文件（改消费端仓库是有副作用的动作）；`--with-deps` 才写进
 * 消费端 package.json 的 dependencies。
 */
function handoffNpmDependencies(
  pluginRoot: string,
  wanted: Record<string, string>,
  write: boolean,
): { missing: Record<string, string>; wrote: boolean } {
  const declared = consumerDeclaredDeps(pluginRoot)
  const missing: Record<string, string> = {}
  for (const [pkg, range] of Object.entries(wanted)) {
    if (declared[pkg] === undefined) missing[pkg] = range
  }
  if (!write || Object.keys(missing).length === 0) return { missing, wrote: false }

  const pkgPath = join(resolve(pluginRoot), 'package.json')
  if (!existsSync(pkgPath)) return { missing, wrote: false }
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as Record<string, unknown>
  const deps = { ...((pkg.dependencies as Record<string, string>) ?? {}) }
  for (const [name, range] of Object.entries(missing)) deps[name] = range
  pkg.dependencies = deps
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
  return { missing, wrote: true }
}

/**
 * 缺失依赖的安装命令（note 里给人照抄的那条）。
 * 必须由「包名 → 范围」表直接拼：对 `pkg@range` 串做 `split('@')[0]` 反解包名
 * 会把 scoped 包（@shikijs/langs、@types/mdast）截成空串（2026-11-06 审计实证）。
 */
export function installCommand(missing: Record<string, string>): string {
  return `pnpm add ${Object.entries(missing).map(([pkg, range]) => `${pkg}@${range}`).join(' ')}`
}

/** 执行 add：复制组件文件（含依赖闭包）到目标插件目录。 */
export function addComponents(
  names: string[],
  options: AddOptions,
  root = cellRoot,
): AddResult {
  const registry = loadRegistry(root)
  const prefix = options.prefix ?? 'duc-'
  const targetUi = join(resolve(options.to), 'src', 'client', 'ui')
  const currentVersion = cellVersion()
  // manifest 前缀校验必须发生在任何文件写入之前（fail fast，见 readManifest / 045）
  const manifestPath = join(targetUi, MANIFEST_NAME)
  const existing = readManifest(manifestPath)
  if (existing !== null && existing.prefix !== prefix) {
    throw new Error(`前缀不一致：该插件已登记的前缀是「${existing.prefix}」，本轮传入「${prefix}」（manifest：${manifestPath}）。同一插件必须始终用同一前缀——产物类名已按旧前缀烘焙，插件里硬编码的引用也按它写；确要换前缀，删除 ui 目录全部产物后全量重 add。`)
  }
  const added: string[] = []
  const skipped: string[] = []
  const notes: string[] = []
  // 原样注入的样式模块（第三方契约类名）：它们没有组件 tsx 引用，
  // 消费端要自己 import styles 拼进注入器，漏了就丢样式（公式不排版 / 高亮没颜色）。
  const rawStyleModules: string[] = []
  // 本轮已写过的目标文件（同源文件同内容，重复命中静默去重，
  // 别把「本轮重复」误报成「消费端已有文件」）
  const written = new Set<string>()

  const expanded = resolveDependencies(names, registry)
  const baseItems = expanded.filter(name => registry.items.find(i => i.name === name)?.role === 'base')
  const auto = expanded.filter(name => !names.includes(name) && !baseItems.includes(name))
  if (auto.length > 0) {
    notes.push(`依赖闭包自动带上：${auto.join(', ')}（被请求组件的导入需要它们）`)
  }
  if (baseItems.length > 0) {
    notes.push(`基础层自动带上：${baseItems.join(', ')}（foundation = 间距刻度 --dsh-space-*，组件样式里的 var(--dsh-space-*) 靠它解析，漏注入会静默掉样式；style-injector = 分块去重注入助手。样式注入时基础层排最前，add 给的顺序里它们就在最前）`)
    notes.push(`注入推荐走 injectCellStyles（044）：injectCellStyles(document, [foundationCss.styles, buttonCss.styles, …])，相同文本块（基础层 / rawStyles）跨插件只落地一份；返回值是配对的 dispose，插件卸载时调用（引用计数，计数归零才移除，插件加载/卸载互不影响）。panel-css 模式传 mount 回调拼进自己的注入器。foundation 与 rawStyles 是统一规范面，副本不许改，要调整在自己插件子树内覆盖同名变量。`)
  }
  if (existing !== null) {
    // 版本漂移提示：存量组件是用旧版包装的，与当前包有差就点名，让消费端决定要不要 --force
    const drifted = Object.entries(existing.components)
      .filter(([name, version]) => !baseItems.includes(name) && versionLess(version, currentVersion))
    if (drifted.length > 0) {
      const detail = drifted.map(([name, version]) => `${name}（${version} → ${currentVersion}）`).join('、')
      notes.push(`版本漂移：${detail}。这些件是用旧版包装的，建议 --force 重 add 吃新修复：dsh-ui-cell add --force ${drifted.map(([name]) => name).join(' ')} --to <目录> --prefix ${prefix}`)
    }
  }
  if (prefix === 'duc-') {
    notes.push(`前缀提醒：duc- 保留给示例与文档站。真实插件请用插件唯一短名（--prefix notify- 这类）——两个插件同前缀时，版本漂移或一方改过副本即跨插件互染（同特异性规则按注入顺序后者胜）。`)
  }
  // 宿主版本下限：装得上不等于显示得对 —— 宿主太老时 token 解析失败 = 声明被静默丢弃
  const minHost = registry.minHostDsh
  if (minHost !== undefined) {
    notes.push(`宿主要求：DSH ≥ ${minHost}（本包组件引用了 hovercard / json-tree / toast / tooltip / shadow-lv2-3 / specific-* 这批 ${minHost} 才有的 token。宿主低于此版本时这些件的配色会**静默失效** —— var() 解析失败 = 整条声明被丢弃，零报错。组件源基线是 DSH ${registry.dshVersion}，与宿主下限是两件事）`)
  }
  // 个别件的宿主下限高于整体时单独点名
  const highItems = expanded
    .map(name => registry.items.find(i => i.name === name))
    .filter((i): i is RegistryItem => i !== undefined && i.minHostDsh !== undefined)
  for (const item of highItems) {
    notes.push(`${item.name} 单独要求宿主 DSH ≥ ${item.minHostDsh}（引用了更新的 token；宿主低于此版本时该件静默失效）`)
  }

  // 全闭包的 css 文件集合（跨条目）：css 导入改写按它判定，
  // 否则 diff-block 引用 code-toolbar 的 code-card.css 会变悬空导入。
  const cssBases = new Set<string>()
  for (const name of expanded) {
    const item = registry.items.find(i => i.name === name)!
    for (const file of item.files) if (file.endsWith('.css')) cssBases.add(file.replace(/\.css$/, ''))
  }

  mkdirSync(targetUi, { recursive: true })
  for (const name of expanded) {
    const item = registry.items.find(i => i.name === name)!
    if (item.status !== 'ready') throw new Error(`组件 ${name} 尚未就绪（status=${item.status}）`)

    for (const file of item.files) {
      const source = join(srcDir(root), file)
      if (!existsSync(source)) throw new Error(`组件 ${name} 的源文件缺失：${file}（仓损坏？）`)
      const isCss = file.endsWith('.css')
      // 样式文件：button.css → button-css.ts（去掉 .css 后缀再加 -css）
      const base = isCss ? file.replace(/\.css$/, '') : file.replace(/\.tsx?$/, '')
      // 非样式文件保持原扩展名：组件是 .tsx，辅助模块（focus.ts 等）是 .ts
      const targetName = isCss ? `${base}-css.ts` : file
      const target = join(targetUi, targetName)
      if (written.has(target)) continue
      if (existsSync(target) && !options.force) {
        skipped.push(`${name}/${targetName}`)
        continue
      }
      if (isCss) {
        const cssText = readFileSync(source, 'utf8')
        // 原样注入通道（registry 的 rawStyles）：第三方契约的类名不能加前缀
        const raw = (item.rawStyles ?? []).includes(file)
        writeFileSync(target, buildStyleModule(cssText, prefix, base, raw))
        if (raw) rawStyleModules.push(targetName)
      } else {
        let text = readFileSync(source, 'utf8')
        // css import 改指生成的 -css.ts（跨条目也认）；tsx 的 css.xxx 访问无需改写
        // （类名表以原类名为键，见 buildStyleModule 的注释）
        text = rewriteCssImports(text, cssBases)
        // 相对导入的模块名保持上游名（靠目录隔离，不加前缀）
        writeFileSync(target, text)
      }
      written.add(target)
      added.push(`${name}/${targetName}`)
    }
  }
  if (skipped.length > 0 && !options.force) {
    notes.push(`已存在未覆盖（要覆盖加 --force）：${skipped.join(', ')}`)
  }
  // 注入顺序是隐性依赖（2026-11-10 实证：某消费插件把 pill 排在 segmented-tabs 之后，
  // tab 的扁平样式被 Pill 的按钮外观整个盖掉，筛选行「药丸套方框」）。上游 CSS Modules
  // 靠哈希类名隔离，复制改名后类名共存于同一个 <style>，同特异性规则按注入顺序后者胜，
  // 所以复用别件样式的组件必须排在被复用件之后。expanded 恰好是后序闭包（deps 先于本体），
  // 直接作为注入顺序交给消费端。
  notes.push(`样式注入：把各组件的 styles 拼进已有的 <style> 注入器（聚合模块模式见 README）。注入顺序按依赖序，被复用者先注入：${expanded.join(' → ')}。复制件的类名共存于同一个 <style>（上游 CSS Modules 的哈希隔离不复存在），同特异性规则按注入顺序后者胜：复用别件样式的组件（如 segmented-tabs 复用 pill）必须排在被复用件之后，排反了会被底件外观覆盖（实证：某消费插件筛选行药丸化，2026-11-10）；多次 add 时按同规则把新组件插进已有聚合模块。`)
  if (rawStyleModules.length > 0) {
    notes.push(`原样注入的样式模块（第三方契约类名，不加前缀）：${rawStyleModules.join(', ')} —— 它们没有组件引用，要自己 import { styles } 一起拼进注入器，漏了会丢样式（公式不排版 / 代码高亮没颜色）。`)
  }
  notes.push(`类名前缀：${prefix} + 组件名段（官方规范要求复制后重命名类名以免与插件自身样式相撞；keyframes 同规则改名）。`)
  notes.push(`Agent 接线手册随包分发：把本包 skills/dsh-ui-cell/（npm 包内同路径）拷进插件的 .agents/skills/，后续 Agent 按手册操作（选型、样式注入、依赖交接、坑位清单都在里面）。`)

  // 依赖交接：内容块层组件带 npm 重依赖，消费端得自己装上（否则源码里的裸 import 编译不过）
  const wanted = collectNpmDependencies(expanded, registry)
  const handoff = handoffNpmDependencies(options.to, wanted, options.withDeps === true)
  if (Object.keys(handoff.missing).length > 0) {
    const list = Object.entries(handoff.missing).map(([pkg, range]) => `${pkg}@${range}`).join(' ')
    notes.push(handoff.wrote
      ? `已写入消费端 package.json 的 dependencies：${list}（记得跑一次安装）`
      : `消费端缺这些 npm 依赖（复制过去的是源码，裸 import 要能解析到包）：${list}；装：${installCommand(handoff.missing)}；或 add 时加 --with-deps 直接写进 package.json`)
  }
  // manifest 落盘：本轮交付的条目（含依赖闭包，不含基础层）记为当前包版本，跨轮累积合并
  const manifest: CellManifest = existing ?? { dshUiCellVersion: currentVersion, prefix, components: {}, updatedAt: '' }
  for (const name of expanded) {
    if (!baseItems.includes(name)) manifest.components[name] = currentVersion
  }
  manifest.dshUiCellVersion = currentVersion
  manifest.prefix = prefix
  const today = new Date()
  manifest.updatedAt = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
  if (existing === null) {
    notes.push(`已创建 manifest ${MANIFEST_NAME}（前缀 / dsh-ui-cell 版本 / 组件清单）：后续 add 自动校验前缀一致性（不一致硬报错）、报告版本漂移（哪些件建议 --force）。`)
  }
  return { added, skipped, files: readdirSync(targetUi).sort(), notes, missingDeps: handoff.missing }
}

/** CLI 入口。 */
export function runCli(argv: string[]): number {
  const names: string[] = []
  let to = ''
  let prefix = 'duc-'
  let force = false
  let withDeps = false
  // 允许省略子命令词（`dsh-ui-cell add button` 与 `dsh-ui-cell button` 等价）
  const args = argv[0] === 'add' ? argv.slice(1) : argv
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]!
    if (arg === '--to') { to = args[++i] ?? ''; continue }
    if (arg === '--prefix') { prefix = args[++i] ?? prefix; continue }
    if (arg === '--force') { force = true; continue }
    if (arg === '--with-deps') { withDeps = true; continue }
    if (arg === '--help' || arg === '-h') {
      console.log('用法：dsh-ui-cell add <component...> --to <pluginDir> [--prefix duc-] [--force] [--with-deps]')
      console.log('示例：dsh-ui-cell add button input --to packages/my-plugin（组件依赖自动带上）')
      console.log('  --with-deps  把缺失的 npm 依赖直接写进消费端 package.json 的 dependencies（默认只提示）')
      return 0
    }
    names.push(arg)
  }
  if (names.length === 0) {
    console.error('用法：dsh-ui-cell add <component...> --to <pluginDir> [--prefix duc-] [--force] [--with-deps]')
    return 1
  }
  if (to === '') {
    console.error('缺少 --to <pluginDir>（目标插件目录）')
    return 1
  }
  try {
    const result = addComponents(names, { to, prefix, force, withDeps })
    console.log(`[dsh-ui-cell] 已复制 ${result.added.length} 个文件到 ${join(resolve(to), 'src/client/ui')}`)
    for (const note of result.notes) console.log(`  · ${note}`)
    if (result.skipped.length > 0) {
      console.log(`[dsh-ui-cell] 跳过（已存在）：${result.skipped.join(', ')}`)
    }
    return 0
  } catch (error) {
    console.error(`[dsh-ui-cell] ${(error as Error).message}`)
    return 1
  }
}
