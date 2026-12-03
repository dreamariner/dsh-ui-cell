// dsh-ui-cell :: injectCellStyles 的去重与生命周期契约（issue 044）
//
// 多插件共存的注入面治理，两条铁律都要钉住：
//   去重：相同文本块跨插件只落地一份；异文照常落地；注册表按 document 分桶
//   生命周期：插件加载 / 卸载自包含——dispose 是配对的引用计数，计数归零才移除，
//   共享块只要还有一个使用方就活着，谁的卸载都不动别人还在用的块

import { afterEach, describe, expect, it } from 'vitest'
import { injectCellStyles } from '../src/inject-cell-styles.ts'

interface RegistryHolder { [key: symbol]: Map<string, { count: number; text: string }> | undefined }

function injectedStyles(doc: Document): string[] {
  return [...doc.querySelectorAll('style[data-dsh-ui-cell]')].map(s => s.textContent ?? '')
}

function entryCount(doc: Document, text: string): number | undefined {
  const REGISTRY = Symbol.for('dsh-ui-cell.style-registry')
  const map = (doc as unknown as RegistryHolder)[REGISTRY]
  if (map === undefined) return undefined
  for (const entry of map.values()) if (entry.text === text) return entry.count
  return undefined
}

describe('injectCellStyles 分块去重与引用计数（issue 044）', () => {
  const docs: Document[] = []

  function freshDoc(): Document {
    const doc = new DOMParser().parseFromString('<html><head></head><body></body></html>', 'text/html')
    docs.push(doc)
    return doc
  }

  afterEach(() => { docs.length = 0 })

  it('同文两次只落地一份（去重主路径），计数随 inject 递增', () => {
    const doc = freshDoc()
    const foundation = ':root { --dsh-space-8: 8px; }'
    const disposeA = injectCellStyles(doc, [foundation])
    const disposeB = injectCellStyles(doc, [foundation])
    expect(injectedStyles(doc)).toEqual([foundation])
    expect(entryCount(doc, foundation)).toBe(2)
    disposeA()
    disposeB()
    expect(injectedStyles(doc)).toEqual([]) // 计数归零才真正移除
  })

  it('共享块只 dispose 一次时活着（一个插件卸载不影响另一个还在用的）', () => {
    const doc = freshDoc()
    const foundation = ':root { --dsh-space-4: 4px; }'
    const disposeA = injectCellStyles(doc, [foundation]) // 插件 A 加载
    injectCellStyles(doc, [foundation]) // 插件 B 加载
    disposeA() // 插件 A 卸载
    expect(injectedStyles(doc)).toEqual([foundation]) // B 还在用，块活着
    expect(entryCount(doc, foundation)).toBe(1)
  })

  it('异文（前缀化组件块）各自计数互不干扰，卸载清干净自己的', () => {
    const doc = freshDoc()
    const foundation = ':root { --dsh-space-2: 2px; }'
    const pluginB = '.plugin-b-select-trigger { color: red }'
    const disposeFoundation = injectCellStyles(doc, [foundation])
    const disposePluginB = injectCellStyles(doc, [pluginB])
    disposePluginB() // 插件 B 卸载：自己的块没了
    expect(injectedStyles(doc)).toEqual([foundation]) // foundation 与插件 B 无关
    disposeFoundation() // foundation 最后一个使用方卸载
    expect(injectedStyles(doc)).toEqual([])
  })

  it('双重 dispose 容错（计数钳在零，不抛错）', () => {
    const doc = freshDoc()
    const dispose = injectCellStyles(doc, ['.x { color: red }'])
    dispose()
    expect(() => dispose()).not.toThrow()
    expect(injectedStyles(doc)).toEqual([])
  })

  it('空白块跳过不计（返回的是配对 dispose，不是计数）', () => {
    const doc = freshDoc()
    const dispose = injectCellStyles(doc, ['', '   ', '.real { color: red }'])
    expect(injectedStyles(doc).length).toBe(1) // 只落地非空块
    dispose()
    expect(injectedStyles(doc)).toEqual([])
  })

  it('mount 模式：去重共享计数；mount 返回的 remover 在计数归零时被调用', () => {
    const doc = freshDoc()
    const foundation = ':root { --dsh-space-6: 6px; }'
    const aggregated: string[] = []
    const removers: string[] = []
    const mount = (text: string): (() => void) => {
      aggregated.push(text)
      const at = text
      return () => { removers.push(at) }
    }
    const disposeA = injectCellStyles(doc, [foundation], { mount })
    const disposeB = injectCellStyles(doc, [foundation], { mount })
    expect(aggregated).toEqual([foundation]) // 去重：只 mount 一次
    disposeA() // 还有 B 在用，不撤
    expect(removers).toEqual([])
    disposeB() // 计数归零：mount 的 remover 被调用，块出册
    expect(removers).toEqual([foundation])
    expect(entryCount(doc, foundation)).toBeUndefined()
  })

  it('多 document 分桶：互不去重、互不串（多 frame 场景）', () => {
    const docA = freshDoc()
    const docB = freshDoc()
    const text = ':root { --dsh-space-16: 16px; }'
    const disposeA = injectCellStyles(docA, [text])
    const disposeB = injectCellStyles(docB, [text])
    expect(injectedStyles(docA)).toEqual([text])
    expect(injectedStyles(docB)).toEqual([text])
    disposeA()
    disposeB()
    expect(injectedStyles(docA)).toEqual([])
    expect(injectedStyles(docB)).toEqual([])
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
    const dispose = injectCellStyles(doc, [text])
    const node = doc.querySelector('style[data-dsh-ui-cell]')
    expect(node?.getAttribute('data-dsh-ui-cell')).toHaveLength(8)
    expect(node?.textContent).toBe(text)
    dispose()
    expect(doc.querySelector('style[data-dsh-ui-cell]')).toBeNull()
  })
})
