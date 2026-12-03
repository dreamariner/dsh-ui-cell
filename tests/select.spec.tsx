// dsh-ui-cell :: select 自绘弹层的行为契约（issue 041）
//
// 041 起放弃原生 <select>，浏览器白送的交互全部由本组件承担，这些行为必须有测试钉住：
//   开合（portal 到 body / 外点关闭 / Escape）+ listbox 键盘走查（环绕、跳过 disabled）
//   + Enter / Space 提交 + typeahead + 焦点归还 + 弹层在 Modal 内时 Escape 只关弹层
//   （preventDefault 让 modal-layer 的 bubble 监听让路，机制同官方 Menu）。
//
// 环境：jsdom（vitest.config.ts 已设）；scrollIntoView 在 jsdom 不存在，组件侧已做存在性守卫。

import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, createElement, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Modal, Select, type SelectOption } from '../src/index.ts'

/** React 18 的 act 需要这个开关，否则告警。 */
;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const OPTIONS: SelectOption[] = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta', disabled: true },
  { value: 'c', label: 'Gamma' },
  { value: 'd', label: 'Delta' },
]

let root: Root | undefined
let container: HTMLDivElement | undefined
let changed: string | null = null

type RenderProps = {
  value?: string | number
  defaultValue?: string | number
  options?: SelectOption[]
  disabled?: boolean
  onChange?: (event: { target: { value: string }; level?: 1 | 2; parentValue?: string }) => void
  open?: boolean
  onOpenChange?: (open: boolean) => void
  closeOnChange?: boolean
  valueLabel?: string
}

function renderWith(props: RenderProps): void {
  act(() => {
    root?.render(createElement(Select, {
      options: OPTIONS,
      onChange: (event: { target: { value: string } }) => { changed = event.target.value },
      ...props,
    }))
  })
}

function renderSelect(props: RenderProps = {}): void {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  renderWith(props)
}

function trigger(): HTMLElement { return document.querySelector('[role="combobox"]')! }
function listbox(): HTMLElement | null { return document.querySelector('[role="listbox"]') }
function options(): NodeListOf<HTMLElement> { return document.querySelectorAll('[role="option"]') }

/** 全部 listbox（一级列表 + 级联二级菜单）。 */
function boxes(): HTMLElement[] { return Array.from(document.querySelectorAll('[role="listbox"]')) }
/** 一级列表里的选项。 */
function levelOptions(): HTMLElement[] {
  const box = boxes()[0]
  return box === undefined ? [] : Array.from(box.querySelectorAll('[role="option"]'))
}
/** 级联二级菜单里的选项。 */
function childOptions(): HTMLElement[] {
  const box = boxes()[1]
  return box === undefined ? [] : Array.from(box.querySelectorAll('[role="option"]'))
}

/** 派发 mouseover（React 的 onMouseEnter 由它派生）。 */
function hover(element: HTMLElement): void {
  act(() => { element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })) })
}

function activeLabel(): string | null {
  const id = trigger().getAttribute('aria-activedescendant')
  return id === null ? null : document.getElementById(id)?.textContent ?? null
}

function open(): void {
  act(() => { trigger().dispatchEvent(new MouseEvent('click', { bubbles: true })) })
}

/** 派发 keydown（可取消，Escape 的 defaultPrevented 断言要用），返回原事件。 */
function key(keyName: string, target: HTMLElement = trigger()): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: keyName, bubbles: true, cancelable: true })
  act(() => { target.dispatchEvent(event) })
  return event
}

afterEach(() => {
  if (root !== undefined) {
    act(() => { root?.unmount() })
    root = undefined
  }
  container?.remove()
  container = undefined
  document.body.innerHTML = ''
  changed = null
})

describe('select 自绘弹层（issue 041）', () => {
  it('弹层 portal 到 body，触发器带 combobox 语义与 aria-expanded', () => {
    renderSelect({ value: 'a' })
    expect(listbox()).toBeNull()
    expect(trigger().getAttribute('aria-expanded')).toBe('false')

    open()

    expect(listbox()).not.toBeNull()
    expect(document.body.contains(listbox()!)).toBe(true)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(options().length).toBe(4)
    // 激活项初始落在选中项上，selected 语义跟值走
    expect(activeLabel()).toBe('Alpha')
    expect(options()[0]!.getAttribute('aria-selected')).toBe('true')
  })

  it('点击选项提交：onChange 是原生事件形状、弹层收起、焦点归还触发器', () => {
    renderSelect({ value: 'a' })
    open()
    act(() => { options()[2]!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

    expect(changed).toBe('c')
    expect(listbox()).toBeNull()
    expect(document.activeElement).toBe(trigger())
  })

  it('受控值更新后触发器文本跟着走（drop-in：消费端只改 state）', () => {
    renderSelect({ value: 'a' })
    open()
    act(() => { options()[2]!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    renderWith({ value: 'c' })

    expect(trigger().textContent).toContain('Gamma')
  })

  it('number 选项与 number 受控值：按字符串语义匹配，event.target.value 恒为 string（原生 DOM 语义）', () => {
    const numericOptions: SelectOption[] = [
      { value: 1, label: '现金' },
      { value: 2, label: '花呗' },
      { value: 3, label: '白条' },
    ]
    let received: string | null = null
    renderSelect({ options: numericOptions, value: 2, onChange: (event) => { received = event.target.value } })
    // number 受控值 2 匹配到选项「花呗」（不因 === 类型不同而失配）
    expect(trigger().textContent).toContain('花呗')

    open()
    expect(options()[1]!.getAttribute('aria-selected')).toBe('true')
    act(() => { options()[2]!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    // onChange 出参恒为 string（消费端 Number(event.target.value) 与原生一致）
    expect(received).toBe('3')
    expect(typeof received).toBe('string')
  })

  it('键盘走查：ArrowDown 跳过 disabled，环绕回卷，Home / End 首尾', () => {
    renderSelect({ defaultValue: 'a' })
    open()
    expect(activeLabel()).toBe('Alpha')

    key('ArrowDown')
    expect(activeLabel()).toBe('Gamma') // Beta 是 disabled，直接跳过
    key('ArrowDown')
    expect(activeLabel()).toBe('Delta')
    key('ArrowDown')
    expect(activeLabel()).toBe('Alpha') // 环绕
    key('ArrowUp')
    expect(activeLabel()).toBe('Delta') // 反向环绕
    key('Home')
    expect(activeLabel()).toBe('Alpha')
    key('End')
    expect(activeLabel()).toBe('Delta')
  })

  it('Enter / Space 提交激活项并收起弹层', () => {
    renderSelect({ defaultValue: 'a' })
    open()
    key('ArrowDown')
    key('Enter')

    expect(changed).toBe('c')
    expect(listbox()).toBeNull()
  })

  it('Escape 关闭且 defaultPrevented（modal-layer 让路的依据）', () => {
    renderSelect({ defaultValue: 'a' })
    open()
    const event = key('Escape')

    expect(event.defaultPrevented).toBe(true)
    expect(listbox()).toBeNull()
  })

  it('typeahead：按键跳到首个以该字符开头的可用项，disabled 不参与匹配', () => {
    renderSelect({ defaultValue: 'a' })
    open()
    key('d')
    expect(activeLabel()).toBe('Delta')

    key('b') // Beta 是 disabled，匹配不到可用项，激活项原地不动
    expect(activeLabel()).toBe('Delta')
  })

  it('外点 pointerdown 关闭；弹层内的 pointer 不算外点', () => {
    renderSelect({ defaultValue: 'a' })
    open()
    act(() => { document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })) })
    expect(listbox()).toBeNull()

    open()
    act(() => { options()[0]!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })) })
    expect(listbox()).not.toBeNull()
  })

  it('打开时页面滚动不收起（决策 2026-11-29：非模态 + 跟随重锚，与 combobox / popover 家族一致）', () => {
    renderSelect({ defaultValue: 'a' })
    open()
    act(() => { window.dispatchEvent(new Event('scroll')) })
    expect(listbox()).not.toBeNull()
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
  })

  it('disabled 选项：点击不提交、弹层不收', () => {
    renderSelect({ defaultValue: 'a' })
    open()
    act(() => { options()[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

    expect(changed).toBeNull()
    expect(listbox()).not.toBeNull()
  })

  it('弹层在 Modal 内：Escape 只关弹层，Modal 原地不动', () => {
    let closed = false
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    act(() => {
      root?.render(createElement(Modal, {
        open: true, title: '设置', closeLabel: '关闭', onClose: () => { closed = true },
      }, createElement(Select, { defaultValue: 'a', options: OPTIONS, onChange: (event: { target: { value: string } }) => { changed = event.target.value } })))
    })
    open()
    expect(listbox()).not.toBeNull()

    key('Escape')

    expect(listbox()).toBeNull()
    expect(closed).toBe(false)
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })
})

// ── 受控展开（2026-12-03）：级联双栏要靠它把两级列表串起来 ─────────────────

/** 级联双栏：上级列表保持展开，选中上级后下级列表同时弹出。 */
function CascadePair(): JSX.Element {
  const [category, setCategory] = useState('a')
  const [subjectOpen, setSubjectOpen] = useState(false)
  return createElement('div', null,
    createElement(Select, {
      options: [{ value: 'a', label: 'Alpha' }, { value: 'c', label: 'Gamma' }],
      value: category,
      closeOnChange: false,
      onChange: (event: { target: { value: string } }) => {
        setCategory(event.target.value)
        setSubjectOpen(true)
      },
    }),
    createElement(Select, {
      options: [{ value: 'x', label: 'Xi' }, { value: 'y', label: 'Yi' }],
      value: 'x',
      open: subjectOpen,
      onOpenChange: setSubjectOpen,
    }),
  )
}

describe('select 受控展开与级联（2026-12-03）', () => {
  it('受控 open：外部给 true 直接展开，初始激活项照常落在选中项上', () => {
    renderSelect({ value: 'a', open: true })
    expect(listbox()).not.toBeNull()
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(activeLabel()).toBe('Alpha')
  })

  it('受控 open：组件点触发器只通知不改外部状态（外部说开就开、说关就关）', () => {
    const notices: boolean[] = []
    renderSelect({ value: 'a', open: true, onOpenChange: (next) => { notices.push(next) } })

    open() // 点触发器：组件请求关闭

    expect(notices).toEqual([false])
    expect(listbox()).not.toBeNull() // 外部没改 open，弹层仍在
  })

  it('受控 open 跟着外部走：外部关掉，弹层收', () => {
    renderSelect({ value: 'a', open: true })
    renderWith({ value: 'a', open: false })
    expect(listbox()).toBeNull()
  })

  it('closeOnChange=false：选中后弹层不收起（上级列表保持展开）', () => {
    renderSelect({ value: 'a', closeOnChange: false })
    open()
    act(() => { options()[2]!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

    expect(changed).toBe('c')
    expect(listbox()).not.toBeNull()
  })

  it('级联：上级选中后列表不收，下级列表同时弹出（两级列表同时在场）', () => {
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    act(() => { root?.render(createElement(CascadePair)) })

    const triggers = document.querySelectorAll('[role="combobox"]')
    act(() => { triggers[0]!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    expect(document.querySelectorAll('[role="listbox"]').length).toBe(1)

    // 点上级的第二项：上级不收，下级被外部状态打开
    act(() => { document.querySelectorAll('[role="option"]')[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

    expect(document.querySelectorAll('[role="listbox"]').length).toBe(2)
  })
})

// ── 级联子菜单（2026-12-03）：悬停一级 → 二级贴着它右侧展开 ─────────────────

const CASCADE_OPTIONS: SelectOption[] = [
  { value: 'life', label: '生活', children: [{ value: 'rent', label: '房租' }, { value: 'water', label: '水电' }] },
  { value: 'study', label: '教育', children: [{ value: 'tuition', label: '学费' }] },
  { value: 'other', label: '其它' },
]

describe('select 级联子菜单（2026-12-03）', () => {
  it('悬停可展开的一级项：二级菜单在右侧弹出，列的是它的子项', () => {
    renderSelect({ options: CASCADE_OPTIONS, defaultValue: 'other' })
    open()
    expect(boxes().length).toBe(1)

    hover(levelOptions()[0]!)

    expect(boxes().length).toBe(2)
    expect(childOptions().map(o => o.textContent)).toEqual(['房租', '水电'])
  })

  it('悬停换一级项：二级菜单换成它的那组', () => {
    renderSelect({ options: CASCADE_OPTIONS, defaultValue: 'other' })
    open()
    hover(levelOptions()[0]!)
    expect(childOptions().length).toBe(2)

    hover(levelOptions()[1]!)

    expect(boxes().length).toBe(2)
    expect(childOptions().map(o => o.textContent)).toEqual(['学费'])
  })

  it('悬停没有子项的一级项：二级菜单收掉（指针宽限 200ms 后）', async () => {
    renderSelect({ options: CASCADE_OPTIONS, defaultValue: 'other' })
    open()
    hover(levelOptions()[0]!)
    expect(boxes().length).toBe(2)

    hover(levelOptions()[2]!)
    await new Promise(resolve => setTimeout(resolve, 260))

    expect(boxes().length).toBe(1)
  })

  it('点子项：onChange 报 level 2 并带上父项的值，两级一起收', () => {
    let event: { target: { value: string }; level?: 1 | 2; parentValue?: string } | null = null
    renderSelect({
      options: CASCADE_OPTIONS,
      defaultValue: 'other',
      onChange: (e) => { event = e },
    })
    open()
    hover(levelOptions()[0]!)
    act(() => { childOptions()[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

    expect(event?.target.value).toBe('water')
    expect(event?.level).toBe(2)
    expect(event?.parentValue).toBe('life')
    expect(boxes().length).toBe(0)
  })

  it('点一级项：onChange 报 level 1', () => {
    let event: { target: { value: string }; level?: 1 | 2 } | null = null
    renderSelect({ options: CASCADE_OPTIONS, defaultValue: 'other', onChange: (e) => { event = e } })
    open()
    act(() => { levelOptions()[0]!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

    expect(event?.target.value).toBe('life')
    expect(event?.level).toBe(1)
  })

  it('值落在子项上时：触发器显示一级项的名字，一级行呈选中态', () => {
    renderSelect({ options: CASCADE_OPTIONS, value: 'rent' })
    expect(trigger().textContent).toContain('生活')

    open()
    expect(levelOptions()[0]!.getAttribute('aria-selected')).toBe('true')
  })

  it('valueLabel：消费端指定触发器文本（级联要显示「一级/二级」时用）', () => {
    renderSelect({ options: CASCADE_OPTIONS, value: 'rent', valueLabel: '生活/房租' })
    expect(trigger().textContent).toContain('生活/房租')
    expect(trigger().textContent).not.toContain('生活房租')
  })

  it('值落在子项上时：展开后高亮的是它所属的一级项', () => {
    renderSelect({ options: CASCADE_OPTIONS, value: 'tuition' })
    open()
    // tuition 是「教育」的子弹 → 激活项落在「教育」那一行
    expect(activeLabel()).toBe('教育')
  })

  it('子弹与一级项 id 撞号时：只认子弹所属的一级项（消费端两套自增序列会撞）', () => {
    const COLLIDE: SelectOption[] = [
      { value: '1', label: '甲', children: [{ value: '9', label: '甲九' }] },
      { value: '9', label: '乙' }, // 一级项的 id 与子弹的 id 同号
    ]
    renderSelect({ options: COLLIDE, value: '9' })
    open()
    // 值 9 命中「甲」的子弹 → 选中「甲」；「乙」自身 id 也等于 9，但不认
    expect(levelOptions()[0]!.getAttribute('aria-selected')).toBe('true')
    expect(levelOptions()[1]!.getAttribute('aria-selected')).toBe('false')
    expect(activeLabel()).toBe('甲')
  })

  it('键盘：ArrowRight 进子弹，Enter 选中子弹', () => {
    let event: { target: { value: string }; level?: 1 | 2 } | null = null
    renderSelect({ options: CASCADE_OPTIONS, defaultValue: 'life', onChange: (e) => { event = e } })
    open()
    expect(boxes().length).toBe(1)

    key('ArrowRight')
    expect(boxes().length).toBe(2)
    // 焦点进了子菜单（子菜单第一项拿焦点）
    expect(document.activeElement?.textContent).toBe('房租')

    key('ArrowDown', childOptions()[0]!)
    key('Enter', childOptions()[1]!)

    expect(event?.target.value).toBe('water')
    expect(event?.level).toBe(2)
    expect(boxes().length).toBe(0)
  })

  /**
   * 把布局量出来：一级列表摆在哪、子弹面板多宽。
   * jsdom 没有布局，rect 与 offsetWidth 全是 0，量不出「右边放不下」这种情形。
   */
  function stubLayout(listLeft: number, listRight: number): () => void {
    const rect = (left: number, top: number, width: number, height: number): DOMRect => ({
      left, right: left + width, top, bottom: top + height, width, height, x: left, y: top,
      toJSON: () => ({}),
    }) as DOMRect
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const role = this.getAttribute('role')
      if (role === 'listbox') return rect(listLeft, 100, listRight - listLeft, 400)
      if (role === 'option') return rect(listLeft, 100, listRight - listLeft, 34)
      return rect(0, 0, 0, 0)
    })
    const widthSpy = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200)
    return () => { rectSpy.mockRestore(); widthSpy.mockRestore() }
  }

  it('右边放得下：子弹菜单贴那一行的右侧', () => {
    const restore = stubLayout(100, 340)
    try {
      renderSelect({ options: CASCADE_OPTIONS, defaultValue: 'other' })
      open()
      hover(levelOptions()[0]!)

      // 340 + 4（缝）+ 200（宽）= 544 ≤ 1024（jsdom 视口）→ 留在右边
      expect((boxes()[1] as HTMLElement).style.left).toBe('344px')
    } finally { restore() }
  })

  it('右边放不下：子弹菜单翻到一级列表的左侧（不再压在列表上）', () => {
    const restore = stubLayout(700, 940)
    try {
      renderSelect({ options: CASCADE_OPTIONS, defaultValue: 'other' })
      open()
      hover(levelOptions()[0]!)

      // 940 + 4 + 200 = 1144 > 1024 → 右边放不下 → 整块翻到列表左侧：
      // 面板右边缘贴列表左边缘（700 − 4），左边缘 = 700 − 4 − 200 = 496
      expect((boxes()[1] as HTMLElement).style.left).toBe('496px')
    } finally { restore() }
  })

  // ── 2026-12-03 审计：真实鼠标序列与关闭路径（此前只派发 click，全漏）──

  /** 真实鼠标序列：pointerdown 先到，再 click。 */
  function realClick(element: HTMLElement): void {
    act(() => { element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })) })
    act(() => { element.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
  }

  it('点子项：pointerdown 不把整个下拉收掉（子弹面板算「内部」，不触发外点关闭）', () => {
    renderSelect({ options: CASCADE_OPTIONS, defaultValue: 'other' })
    open()
    hover(levelOptions()[0]!)

    act(() => { childOptions()[0]!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })) })

    expect(boxes().length).toBe(2)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
  })

  it('真实鼠标序列（pointerdown → click）能选中子项', () => {
    let event: { target: { value: string }; level?: 1 | 2 } | null = null
    renderSelect({
      options: CASCADE_OPTIONS,
      defaultValue: 'other',
      onChange: (e) => { event = e },
    })
    open()
    hover(levelOptions()[0]!)

    realClick(childOptions()[1]!)

    expect(event?.target.value).toBe('water')
    expect(event?.level).toBe(2)
  })

  it('真实鼠标序列点无子项的一级项也能选中（悬停让它收过子弹也不误判外点）', () => {
    let event: { target: { value: string } } | null = null
    renderSelect({
      options: CASCADE_OPTIONS,
      defaultValue: 'life',
      onChange: (e) => { event = e },
    })
    open()
    hover(levelOptions()[0]!) // 先展开子弹
    hover(levelOptions()[2]!) // 移到无子项的「其它」，子弹 200ms 后收

    realClick(levelOptions()[2]!)

    expect(event?.target.value).toBe('other')
  })

  it('closeOnChange=false：点子项后弹层也保持展开（与一级项同语义）', () => {
    renderSelect({ options: CASCADE_OPTIONS, defaultValue: 'other', closeOnChange: false })
    open()
    hover(levelOptions()[0]!)

    act(() => { childOptions()[0]!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

    expect(changed).toBe('rent')
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
  })

  it('点触发器收起：子弹面板不残留（一级列表关，浮层跟着关）', () => {
    renderSelect({ options: CASCADE_OPTIONS, defaultValue: 'other' })
    open()
    hover(levelOptions()[0]!)
    expect(boxes().length).toBe(2)

    open() // 再点一次触发器 = 收起

    expect(boxes().length).toBe(0)
  })

  it('Escape 逐层关闭：先收子弹（一级列表还在），再按才收起整个下拉', () => {
    renderSelect({ options: CASCADE_OPTIONS, defaultValue: 'other' })
    open()
    hover(levelOptions()[0]!)
    expect(boxes().length).toBe(2)

    key('Escape')
    expect(boxes().length).toBe(1) // 子弹收掉，一级列表仍在（与上游 Menu 的 returnToParent 同语义）
    expect(trigger().getAttribute('aria-expanded')).toBe('true')

    key('Escape')
    expect(boxes().length).toBe(0)
  })

  it('外点 pointerdown 仍能关闭（把两个面板收进同一容器后不许破这条）', () => {
    renderSelect({ options: CASCADE_OPTIONS, defaultValue: 'other' })
    open()
    hover(levelOptions()[0]!)

    act(() => { document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })) })

    expect(boxes().length).toBe(0)
  })
})

// ── 层级路径值（2026-12-03）：撞号不再靠猜 ──────────────────────────────────

/** 撞号数据：类目 1 生活（子项 3 房租）、类目 3 教育（子项 5 学费）。类目 3 与子项 3 同号。 */
const COLLIDING_OPTIONS: SelectOption[] = [
  { value: '1', label: '生活', children: [{ value: '3', label: '房租' }] },
  { value: '3', label: '教育', children: [{ value: '5', label: '学费' }] },
]

describe('select 层级路径值（2026-12-03）', () => {
  it('路径 ["3"]：认一级项「教育」，不被同号的子项「房租」抢走', () => {
    renderSelect({ options: COLLIDING_OPTIONS, value: ['3'] })
    expect(trigger().textContent).toContain('教育')

    open()
    expect(levelOptions()[1]!.getAttribute('aria-selected')).toBe('true')
    expect(levelOptions()[0]!.getAttribute('aria-selected')).toBe('false')
  })

  it('路径 ["1","3"]：认「生活」下的「房租」', () => {
    renderSelect({ options: COLLIDING_OPTIONS, value: ['1', '3'] })
    expect(trigger().textContent).toContain('生活')

    open()
    expect(levelOptions()[0]!.getAttribute('aria-selected')).toBe('true')
  })

  it('单值仍走旧语义（子项优先）：撞号时认「生活」', () => {
    renderSelect({ options: COLLIDING_OPTIONS, value: '3' })
    expect(trigger().textContent).toContain('生活')

    open()
    expect(levelOptions()[0]!.getAttribute('aria-selected')).toBe('true')
  })

  it('点子项：onChange 报 path，回传给 value 即无歧义（受控往返）', () => {
    let event: { target: { value: string }; level?: 1 | 2; path?: readonly (string | number)[] } | null = null
    const onChange = (e: { target: { value: string }; level?: 1 | 2; path?: readonly (string | number)[] }): void => { event = e }
    renderSelect({ options: COLLIDING_OPTIONS, value: ['1'], onChange })
    open()
    hover(levelOptions()[0]!) // 展开「生活」的子弹
    act(() => { childOptions()[0]!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

    expect(event!.path).toEqual(['1', '3'])
    expect(event!.level).toBe(2)

    // 把 path 原样回传给 value：触发器仍是「生活」（而不是因为单值 "3" 认成别的组）
    renderWith({ options: COLLIDING_OPTIONS, value: event!.path, onChange })
    expect(trigger().textContent).toContain('生活')
  })

  it('点子项后非受控态存路径：同一份数据下高亮不会跳组', () => {
    renderSelect({ options: COLLIDING_OPTIONS, defaultValue: ['3'] })
    open()
    // 「教育」已选中 → 悬停它展开子弹，点「学费」
    hover(levelOptions()[1]!)
    act(() => { childOptions()[0]!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

    expect(trigger().textContent).toContain('教育')

    open()
    expect(levelOptions()[1]!.getAttribute('aria-selected')).toBe('true')
  })

  it('路径的子项没命中：仍高亮正确的一级项组，不乱跳到别的组', () => {
    renderSelect({ options: COLLIDING_OPTIONS, value: ['3', 'stale'] })
    expect(trigger().textContent).toContain('教育')

    open()
    expect(levelOptions()[1]!.getAttribute('aria-selected')).toBe('true')
  })
})
