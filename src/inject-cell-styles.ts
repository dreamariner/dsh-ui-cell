// inject-cell-styles.ts — 分块去重注入助手（本仓实现层，复制进插件后零依赖）。
//
// 为什么需要（2026-11-29 起，issue 044）：
//   多个插件都用 dsh-ui-cell 时，每个插件都往宿主 document 注入自己的组件样式文本。
//   组件样式块带插件前缀，文本天然不同，重复注入是隔离的定价；但基础层（foundation.css）
//   与 rawStyles（katex.css / shiki.css）是**统一规范面**——所有插件手里的文本逐字节
//   相同，逐份注入纯属重复。本助手按「内容哈希 + 同文全文比对」去重：同一 document 里
//   相同文本只落地一份，跨插件共享。
//
// 规范面纪律（与去重配套，见 AGENTS.md 红线六）：
//   foundation.css 与 rawStyles 的副本**不许修改**（它们是统一规范，与官方 --dsw-*
//   token 同级）。插件要调整间距，在自己插件子树内覆盖同名变量（如根元素上设
//   --dsh-space-8）；注意 portal 到 body 的弹层不在子树内，取的是规范值。
//   改副本 = 改全页 = 辐射其它插件，是规范违例。
//
// 注册表为什么挂在 document 上（Symbol.for）：
//   每个插件手里都是自己复制的一份本模块，模块级 WeakMap 各自独立，共享不了；
//   Symbol.for 是跨模块副本的全局符号注册表，把 Map 挂在 document 对象上（按
//   document 分桶），同一页面的多份模块副本读写同一张表，跨插件去重才成立；
//   多 frame 各自的 document 各自分桶，天然隔离，Map 随 document 回收。
//
// 卸载语义：不提供移除。去重后样式节点归属首个注入者，引用计数会让「跳过注入的
//   插件」在首注者卸载时丢样式；而规范面文本全页等价，残留节点惰性无害（值相同），
//   用它换零卸载协调。组件前缀块同理（复制式模型本就不回收）。
//
// 哈希：cyrb53 —— 零依赖 53 位字符串哈希；命中后做**全文比对**，不同文（理论碰撞）
//   照样注入，宁重勿缺。混版本共存时（两个插件 dsh-ui-cell 版本不同，规范面文本有差）
//   两块都会落地、按源序后者胜——与不去重时的行为一致，去重不改变语义。

/** 53 位字符串哈希（cyrb53，零依赖，公有领域实现）。 */
function cyrb53(str: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed
  let h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 0x01010193)
    h2 = Math.imul(h2 ^ ch, 0x01010193)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 0x21f0aaad)
  h1 = Math.imul(h1 ^ (h1 >>> 15), 0x735a2d97)
  h2 = Math.imul(h2 ^ (h2 >>> 15), 0x21f0aaad)
  h2 = Math.imul(h2 ^ (h2 >>> 13), 0x735a2d97)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
}

/** 同一 document 的去重注册表：hash → 首注文本（跨模块副本经 Symbol.for 共享）。 */
const REGISTRY = Symbol.for('dsh-ui-cell.style-registry')

function registryOf(doc: Document): Map<string, string> {
  const holder = doc as unknown as { [REGISTRY]?: Map<string, string> }
  const existing = holder[REGISTRY]
  if (existing !== undefined) return existing
  const created = new Map<string, string>()
  holder[REGISTRY] = created
  return created
}

export interface InjectCellStylesOptions {
  /** 自定义落点（panel-css 模式传它，把去重后的块拼进自己的注入器）；缺省向 doc.head 追加独立的 <style>。 */
  mount?: ((text: string, doc: Document) => void) | undefined
}

/**
 * 把样式块逐块注入 document，相同文本只落地一份（跨插件去重）。
 * @param doc - 样式归属的 document（注册表按 document 分桶）。
 * @param chunks - 样式文本块；建议每个 css 模块的 styles 单独一块，粒度越细，
 *   跨插件共享越多（组件前缀块文本天然不同，不会被误去重）。
 * @param options.mount - 自定义落点；缺省向 doc.head 追加
 *   `<style data-dsh-ui-cell="hash前8位">`。
 * @returns 实际落地的块数（同文跳过的不计）。
 */
export function injectCellStyles(doc: Document, chunks: readonly string[], options?: InjectCellStylesOptions): number {
  const registry = registryOf(doc)
  let landed = 0
  for (const text of chunks) {
    if (text.trim() === '') continue
    const key = cyrb53(text)
    const seen = registry.get(key)
    if (seen !== undefined && seen === text) continue
    if (options?.mount !== undefined) {
      options.mount(text, doc)
    } else {
      const style = doc.createElement('style')
      style.setAttribute('data-dsh-ui-cell', key.slice(0, 8))
      style.textContent = text
      doc.head.append(style)
    }
    registry.set(key, text)
    landed += 1
  }
  return landed
}
