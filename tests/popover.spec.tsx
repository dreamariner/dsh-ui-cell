// dsh-ui-cell :: popover 布局与外点关闭的行为契约（2026-12-10 实测缺陷回归）
//
// 缺陷（消费端实测）：popover 的 root 是 `display: inline-flex` 的 span。放进
// `display: flex; flex-direction: column` 的父容器时，作为 flex item 默认
// `align-self: stretch` 被**横向拉满整行**：
//
//   行宽 477px，root 477px，触发器只有 95px
//
// 外点关闭判据是「pointerdown 是否落在 root 内」（root.contains(target)）。
// 于是触发器右侧那片**视觉上是空白**的区域点上去仍被判成「内部」，弹层不关；
// 只有再点触发器才关（触发器有自己的 onClick，不走外点判定）。
//
// 修法：`.root { align-self: flex-start }` —— root 只包住自身内容，不产生
// 可点击的假空白区。
//
// ⚠ 测试环境的两个限制（实测确认）：
//   ① 样式走 CSS Modules（`import css from './popover.css'`），vitest 下模块返回
//      空对象，DOM 上 className 为空 —— 不能按类名定位；
//   ② jsdom 不加载外部样式表，getComputedStyle 读不到 .css 里的声明，
//      也做不了布局（getBoundingClientRect 恒为 0）。
//   所以：几何/样式契约靠**静态读源文件**断言；交互契约靠**结构定位**。
//   真实的像素级回归靠消费端实机走查（消费仓 issue 028）。

import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Popover } from '../src/popover.tsx'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// jsdom 没有 PointerEvent（实测），用 MouseEvent 冒充：hook 只读 target，够用。
const pointerdown = (target: EventTarget): void => {
  target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
}

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
  // portal 出去的面板挂在 body 上，卸载不会自己清（jsdom 下 React 也不一定同步移除），
  // 不清会串到下一个用例（实测：「点 root 之内不关」因为读到上个用例的残留而误判）。
  document.body.innerHTML = ''
  root = undefined
  container = undefined
})

function render(children: ReturnType<typeof createElement>): HTMLDivElement {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() => root!.render(children))
  return container
}

/** root = Popover 渲染出的最外层 span；trigger = 它里面的第一个 span（onClick 挂点）。 */
function parts(host: HTMLElement): { root: HTMLElement; trigger: HTMLElement } {
  const rootEl = host.firstElementChild as HTMLElement
  const trigger = rootEl.firstElementChild as HTMLElement
  return { root: rootEl, trigger }
}

describe('popover root 在纵向 flex 父容器里不被拉伸', () => {
  it('popover.css 里 .root 带 align-self: flex-start（防被父级 flex 撑满整行）', () => {
    // 缺陷的直接修复点：缺了这一行，root 会在 column flex 父级里被拉到整行宽，
    // 触发器右侧的空白区会被外点判定误认为「内部」（2026-12-10 实测）。
    // ⚠ 注释里也可能有 `}`，所以先剥注释再匹配规则体。
    const source = readFileSync(join(import.meta.dirname, '..', 'src', 'popover.css'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
    const rule = source.match(/\.root\s*\{[^}]*\}/)
    expect(rule, 'popover.css 里应有 .root 规则').not.toBeNull()
    expect(rule![0]).toContain('display: inline-flex')
    expect(rule![0]).toContain('align-self: flex-start')
  })

  it('root 直接挂在 column flex 父级下（结构契约：父级能直接拿到它做 flex 布局）', () => {
    const host = render(
      createElement('div', { id: 'col', style: { display: 'flex', flexDirection: 'column' } },
        createElement(Popover, {
          trigger: createElement('button', { type: 'button' }, '触发'),
          content: createElement('div', null, '弹层'),
        }),
      ),
    )
    const col = host.querySelector('#col') as HTMLElement
    const { root: rootEl, trigger } = parts(col)
    // root 必须是 column 父级的直接子元素：这样 align-self 才能作用于它。
    // 若哪天改成再包一层，align-self 的修复就会失效，这里会先红。
    expect(rootEl.parentElement).toBe(col)
    expect(trigger.tagName).toBe('SPAN')
    // 触发器里的 button 存在（消费端真正点的是它）
    expect(trigger.querySelector('button')).not.toBeNull()
  })

  it('外点关闭：点 root 之外关闭，点 root 之内不关', () => {
    const host = render(
      createElement('div', null,
        createElement(Popover, {
          trigger: createElement('button', { type: 'button' }, '触发'),
          content: createElement('div', { id: 'pop-body' }, '弹层'),
        }),
        createElement('span', { id: 'outside' }, '外面'),
      ),
    )
    const { root: rootEl, trigger } = parts(host)

    // 打开（onClick 挂在 trigger span 上；点里面真实的 button 会冒泡到它）
    const btn = trigger.querySelector('button') as HTMLButtonElement
    act(() => { btn.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    expect(document.querySelector('#pop-body'), 'click 后弹层应出现').not.toBeNull()

    // 点 root 内部（触发器）不关闭：由 root.contains(target) 判定
    act(() => { pointerdown(btn) })
    expect(document.querySelector('#pop-body'), '点 root 之内不该关').not.toBeNull()

    // 点 root 外部 → 关闭
    act(() => { pointerdown(host.querySelector('#outside') as HTMLElement) })
    expect(document.querySelector('#pop-body'), '点 root 之外该关').toBeNull()
  })

  it('外点关闭：点弹层内容本身不关闭（portal 出去的面板也算「内部」）', () => {
    const host = render(
      createElement(Popover, {
        trigger: createElement('button', { type: 'button' }, '触发'),
        content: createElement('div', { id: 'pop-body' }, '弹层'),
      }),
    )
    const { trigger } = parts(host)
    act(() => { trigger.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    const body = document.querySelector('#pop-body') as HTMLElement
    expect(body).not.toBeNull()

    act(() => { pointerdown(body) })
    expect(document.querySelector('#pop-body')).not.toBeNull()
  })
})
