// dsh-ui-cell :: tag 的 color prop 契约（issue 043）
//
// 自定义 accent 的机制链路：color prop → inline 设 --dsh-tag-accent + 打 data-custom
// → CSS 的 .tag[data-custom] tint 规则生效。JSX 侧的职责就是这两件事，测试钉住：
//   给 color 时两处都要在；不给时两处都不在（回落 tone 配色，与旧版完全一致）。

import { afterEach, describe, expect, it } from 'vitest'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Tag } from '../src/index.ts'

/** React 18 的 act 需要这个开关，否则告警。 */
;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

function renderTag(props: { tone?: string; color?: string }): HTMLElement {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  // React 18 的 render 是异步提交：DOM 要在 act 结束后才存在，不能在回调里读
  act(() => {
    root?.render(createElement(Tag, props, '标签'))
  })
  return container.firstElementChild as HTMLElement
}

afterEach(() => {
  if (root !== undefined) {
    act(() => { root?.unmount() })
    root = undefined
  }
  container?.remove()
  container = undefined
  document.body.innerHTML = ''
})

describe('tag 的 color prop（issue 043）', () => {
  it('给 color：inline 设 --dsh-tag-accent，并打 data-custom 标记', () => {
    const tag = renderTag({ color: '#7c3aed' })
    expect(tag.getAttribute('data-custom')).toBe('')
    expect(tag.style.getPropertyValue('--dsh-tag-accent')).toBe('#7c3aed')
  })

  it('不给 color：无 data-custom、无 inline 变量，tone 原样（旧用法零回归）', () => {
    const tag = renderTag({ tone: 'success' })
    expect(tag.hasAttribute('data-custom')).toBe(false)
    expect(tag.style.getPropertyValue('--dsh-tag-accent')).toBe('')
    expect(tag.getAttribute('data-tone')).toBe('success')
  })

  it('空串视为未提供：不启用自定义路径（避免 inline 空值让声明静默丢弃）', () => {
    const tag = renderTag({ color: '' })
    expect(tag.hasAttribute('data-custom')).toBe(false)
    expect(tag.style.getPropertyValue('--dsh-tag-accent')).toBe('')
  })
})
