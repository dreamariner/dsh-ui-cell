// dsh-ui-cell :: injectCellStyles 的去重契约（issue 044）
//
// 多插件共存的注入面治理：相同文本块跨插件只落地一份，异文照常落地，
// 注册表按 document 分桶（Symbol.for 跨模块副本共享）。这条契约钉住：
//   同文跳过 / 异文落地 / 空白块跳过 / 自定义落点（panel-css 模式）/ 多 document 互不串

import { afterEach, describe, expect, it } from 'vitest'
import { injectCellStyles } from '../src/inject-cell-styles.ts'

interface RegistryHolder { [key: symbol]: Map<string, string> | undefined }

function injectedStyles(doc: Document): string[] {
  return [...doc.querySelectorAll('style[data-dsh-ui-cell]')].map(s => s.textContent ?? '')
}

function registrySize(doc: Document): number {
  const REGISTRY = Symbol.for('dsh-ui-cell.style-registry')
  return (doc as unknown as RegistryHolder)[REGISTRY]?.size ?? 0
}

describe('injectCellStyles 分块去重（issue 044）', () => {
  const docs: Document[] = []

  function freshDoc(): Document {
    const doc = new DOMParser().parseFromString('<html><head></head><body></body></html>', 'text/html')
    docs.push(doc)
    return doc
  }

  afterEach(() => { docs.length = 0 })

  it('同文两次只落地一份（跨插件去重的主路径）', () => {
    const doc = freshDoc()
    const foundation = ':root { --dsh-space-8: 8px; }'
    const first = injectCellStyles(doc, [foundation])
    const second = injectCellStyles(doc, [foundation])
    expect(first).toBe(1)
    expect(second).toBe(0)
    expect(injectedStyles(doc)).toEqual([foundation])
    expect(registrySize(doc)).toBe(1)
  })

  it('异文各自落地（前缀化的组件块文本天然不同，不会被误去重）', () => {
    const doc = freshDoc()
    const count = injectCellStyles(doc, ['.notify-select-trigger { color: red }', '.pilot-select-trigger { color: red }'])
    expect(count).toBe(2)
    expect(injectedStyles(doc).length).toBe(2)
    expect(registrySize(doc)).toBe(2)
  })

  it('空白块跳过，不进注册表', () => {
    const doc = freshDoc()
    const count = injectCellStyles(doc, ['', '   ', '.real { color: red }'])
    expect(count).toBe(1)
    expect(registrySize(doc)).toBe(1)
  })

  it('自定义落点（panel-css 模式）：去重后的块交给 mount 拼装', () => {
    const doc = freshDoc()
    const mounted: string[] = []
    const foundation = ':root { --dsh-space-4: 4px; }'
    injectCellStyles(doc, [foundation], { mount: (text) => { mounted.push(text) } })
    const second = injectCellStyles(doc, [foundation], { mount: (text) => { mounted.push(text) } })
    expect(mounted).toEqual([foundation])
    expect(second).toBe(0)
    expect(doc.querySelectorAll('style[data-dsh-ui-cell]').length).toBe(0) // 缺省落点未启用
  })

  it('多 document 分桶：互不去重、互不串（多 frame 场景）', () => {
    const docA = freshDoc()
    const docB = freshDoc()
    const text = ':root { --dsh-space-2: 2px; }'
    expect(injectCellStyles(docA, [text])).toBe(1)
    expect(injectCellStyles(docB, [text])).toBe(1)
    expect(injectedStyles(docA)).toEqual([text])
    expect(injectedStyles(docB)).toEqual([text])
  })

  it('注册表经 Symbol.for 共享（跨模块副本的共享锚点真在 document 上）', () => {
    const doc = freshDoc()
    injectCellStyles(doc, ['.a { color: red }'])
    const REGISTRY = Symbol.for('dsh-ui-cell.style-registry')
    const holder = doc as unknown as RegistryHolder
    expect(holder[REGISTRY] instanceof Map).toBe(true)
  })

  it('缺省落点：data-dsh-ui-cell 带哈希前 8 位，样式文本完整', () => {
    const doc = freshDoc()
    const text = '.b { color: blue }'
    injectCellStyles(doc, [text])
    const node = doc.querySelector('style[data-dsh-ui-cell]')
    expect(node?.getAttribute('data-dsh-ui-cell')).toHaveLength(8)
    expect(node?.textContent).toBe(text)
  })
})
