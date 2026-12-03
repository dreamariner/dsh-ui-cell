// Select: 自绘下拉（本仓自有组件，shadcn select 同构）。
//
// 041 起不再渲染原生 <select>：Windows / Linux 上展开的选项列表是页面外的系统控件，
// 页面 CSS 只有 select 自身 background、option 的 color、color-scheme 三个口子
// （039 / 040 两轮实测），弹层圆角、条目 hover、分组、开合动画永远做不了。
// 本实现把弹层搬回页面 DOM（portal 到 body，combobox 同款锚定），样式全可控，
// 平台差异问题从根上消失。原生 select 白送的行为按 WAI-ARIA listbox 模式手工补齐：
// 键盘走查（Arrow/Home/End 环绕、跳过 disabled，对齐 SegmentedControl 标准）、
// typeahead（挂 IME composition 守卫）、Escape 关闭且焦点归还触发器
// （preventDefault 让 modal-layer 的 Escape 让路，弹层在 Modal 内只关自己）。
//
// 兼容性：onChange 保持原生事件形状（event.target.value），消费端 drop-in 无需改写；
// value / options[].value / defaultValue 与原生 select 一致接受 number（内部按
// DOM 语义归一为 string 匹配，event.target.value 恒为 string，2026-11-30 补，
// ledger 迁移实证 number 选项是常态）；options 新增 disabled 字段（原生 option 的
// disabled 同义）。ref 指向触发按钮，focus() 等焦点操作可用；原生 select 的
// .value 读取不再有意义。
//
// 级联子菜单（2026-12-03，issue 047）：options[].children 挂上子弹后，一级项
// 变成「可展开的父项」—— 鼠标悬停该项，子弹菜单贴着它的**右侧**展开（顶边对齐
// 那一行，经典级联菜单的落位），换一级项子弹跟着换，移出有 200ms 指针宽限
// （Menu 家族同款）。选子弹时 onChange 报 level 2 并带 parentValue；触发器显示的
// 仍是一级项的名字（值落在子弹上时回溯到它所属的一级项）。
//
// 锚定 / 外点关闭 / composition / 焦点归还复用本仓的官方行为模块。
// ── 用法（生成物，勿手改：改 docs/wiki/demos/ 后跑 pnpm skill:usage）
//   import { Select } from './select.tsx'
//   <Select value={value} onChange={(event) => setValue(event.target.value)}
//   options={[{ value: 'all', label: '全部' }, …]} />
//   props：options / className / value / defaultValue / onChange / disabled / open / onOpenChange / closeOnChange / valueLabel
// ────────────────────────────────────────────────────────────────────────

import { forwardRef, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import css from './select.css'
import { useAnchoredPosition } from './use-anchored-position.ts'
import { useDismissOnOutsidePointer } from './use-dismiss-on-outside-pointer.ts'
import { usePointerGrace } from './pointer-grace.ts'
import { observeComposition } from './keyboard-composition.ts'
import { focusWithoutRing } from './focus.ts'
import { IconChevronDownOutlineRegular, IconChevronRightOutlineRegular } from './icons.tsx'

/** One option of a {@link Select}. */
export interface SelectOption {
  /** 与原生 option 一致接受 number（DOM 语义：取值时恒为 string，见 {@link SelectChangeEvent}）。 */
  value: string | number
  label: string
  /** 该项拒绝选中（原生 option 的 disabled 同义）：键盘走查跳过、点击无效。 */
  disabled?: boolean
  /**
   * 级联子项（2026-12-03）：给了就是**可展开的父项** —— 鼠标悬停该项时，
   * 二级菜单贴着它的**右侧**展开（经典级联菜单：悬停一级 → 二级在右）。
   * 子项被选中时 onChange 报 level 2，并带上所属一级项的值。
   */
  children?: readonly SelectChildOption[]
}

/** 级联的二级选项：悬停一级项后弹在它右侧的那组。 */
export interface SelectChildOption {
  /** 与原生 option 一致接受 number（DOM 语义：取值时恒为 string）。 */
  value: string | number
  label: string
  /** 该项拒绝选中：点击无效、键盘走查跳过。 */
  disabled?: boolean
}

/** 兼容原生 onChange 的事件形状：消费端读 event.target.value，代码不用改。
 *  target.value 恒为 string（DOM 语义），消费端要数字自己 Number()。
 *  ⚠ level / parentValue 是级联附加位：没给选项挂 children 时 level 恒为 1、
 *    parentValue 恒为 undefined（旧消费端不读这两位，行为一字不变）。 */
export interface SelectChangeEvent {
  target: { value: string }
  /** 选中的层级：1 = 一级项；2 = 级联子项。 */
  level?: 1 | 2
  /** 级联子项所属的一级项的值（level 2 时有值）。 */
  parentValue?: string
}

export type SelectProps = {
  /** 选项列表；空列表时触发器不可展开，value 为空串是合法选项值。 */
  options: readonly SelectOption[]
  className?: string | undefined
  /** 与原生 select 一致接受 number（按字符串语义匹配，String(value) 后比对）。 */
  value?: string | number | undefined
  defaultValue?: string | number | undefined
  onChange?: ((event: SelectChangeEvent) => void) | undefined
  disabled?: boolean | undefined
  /**
   * 受控展开（2026-12-03）：给了就用外部状态管开合，不给则组件自管。
   * 消费端要程序化开合、或两个下拉联动时用。
   */
  open?: boolean | undefined
  /** 展开态变化通知：受控时必给（组件只通知，不擅自改外部的 open）。 */
  onOpenChange?: ((open: boolean) => void) | undefined
  /** 选中后是否收起弹层（默认 true）。传 false 时选中后弹层保持展开。 */
  closeOnChange?: boolean | undefined
  /**
   * 触发器显示的文本（2026-12-03）：给了就用它，不给按选项标签算。
   * 级联场景常用 —— 值落在子弹上时，默认显示的是它所属的一级项的名字，
   * 消费端要显示「一级/二级」这种组合文本时用这个 prop 接管。
   */
  valueLabel?: string | undefined
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'onChange' | 'value' | 'defaultValue' | 'disabled' | 'type'>

/** The keys that walk the open listbox, per the WAI-ARIA listbox pattern. */
type WalkKey = 'ArrowDown' | 'ArrowUp' | 'Home' | 'End'

/** typeahead 连打窗口：超时后缓冲串清空，从当前项重新匹配。 */
const TYPEAHEAD_RESET_MS = 500

/** 子弹菜单与一级项之间的缝（与 Menu 家族 SUBMENU_GAP 同款）。 */
const CHILD_GAP = 4
/** 浮层离视口边缘的留白（与锚定钩子的 margin 同款）。 */
const VIEWPORT_MARGIN = 8

/**
 * 命中当前值的一级项下标：值可能是一级项本身，也可能是它下面的子弹
 * （级联时值落在子弹上，展开后该高亮的是它所属的一级项）。
 *
 * ⚠ 子弹与一级项的 id 可能撞号（消费端两套自增序列各走各的，如类目 id 3 与
 *   科目 id 3 同号），所以**子弹优先**：命中子弹就以它所属的一级项为准，
 *   不再按一级项自身的 id 撞号去认。
 * @param options - 一级选项列表。
 * @param value - 当前值（按字符串语义比对）。
 * @returns 命中的下标；没命中返回 -1。
 */
function selectedTopIndex(options: readonly SelectOption[], value: string): number {
  const viaChild = options.findIndex(option => option.disabled !== true
    && option.children?.some(childOption => String(childOption.value) === value) === true)
  if (viaChild >= 0) return viaChild
  return options.findIndex(option => String(option.value) === value && option.disabled !== true)
}

/**
 * 造一个「子弹面板落在 panelLeft」的锚点矩形。
 * 锚定钩子按 side=right 算 left = 锚点.right + gap，所以锚点.right 要先减去这道缝。
 * @param panelLeft - 子弹面板想要的左边缘（视口坐标）。
 * @param row - 被悬停那一行的矩形（顶边与它对齐，宽度只是拿来凑矩形的其余边）。
 * @returns 交给锚定钩子的锚点矩形。
 */
function anchorForPanelLeft(panelLeft: number, row: DOMRect): DOMRect {
  const right = panelLeft - CHILD_GAP
  return new DOMRect(right - row.width, row.top, row.width, row.height)
}

/**
 * 打开态的键盘走查：箭头跳到最近的可用项并环绕，Home / End 到首尾可用项
 * （对齐 SegmentedControl 的 WAI-ARIA tabs 标准，纵向键位）。
 */
function walkEnabled(options: readonly { disabled?: boolean | undefined }[], from: number, key: WalkKey): number {
  const count = options.length
  if (key === 'Home') {
    for (let i = 0; i < count; i += 1) if (options[i]?.disabled !== true) return i
    return -1
  }
  if (key === 'End') {
    for (let i = count - 1; i >= 0; i -= 1) if (options[i]?.disabled !== true) return i
    return -1
  }
  const step = key === 'ArrowDown' ? 1 : -1
  for (let offset = 1; offset < count; offset += 1) {
    const index = (((from + step * offset) % count) + count) % count
    if (options[index]?.disabled !== true) return index
  }
  return from
}

/**
 * Render a self-drawn dropdown: the trigger is a combobox button, the option
 * list is a body-portaled listbox anchored under it.
 * @param props.options - the options to render, in display order.
 * @param props.value - the selected option's value; controlled when given.
 * @param props.defaultValue - the uncontrolled initial value.
 * @param props.onChange - called with a native-shaped event (`event.target.value`).
 * @param props.disabled - lock the trigger and keep the list closed.
 * @param props.open - controlled expansion; the component keeps its own state when omitted.
 * @param props.onOpenChange - notified whenever the expansion state changes.
 * @param props.closeOnChange - close the list after a selection (default true).
 * @param ref - the trigger button; focus / blur 手工管理时可用.
 * @returns a wrapper span holding the trigger and its portaled option list.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({
  options, className, value: valueProp, defaultValue = '', onChange, disabled = false,
  open: openProp, onOpenChange, closeOnChange = true, valueLabel, ...rest
}, ref) {
  const [uncontrolled, setUncontrolled] = useState(() => String(defaultValue))
  // 受控值统一转 string 再比对（原生 select 的 DOM 语义：value 恒按字符串匹配）
  const value = valueProp === undefined ? uncontrolled : String(valueProp)
  // 展开态：给了 open 就受控（外部说开就开、说关就关），不给则组件自管。
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const controlled = openProp !== undefined
  const open = controlled ? openProp : uncontrolledOpen
  const setOpen = useCallback((next: boolean): void => {
    if (!controlled) setUncontrolledOpen(next)
    onOpenChange?.(next)
  }, [controlled, onOpenChange])
  const [active, setActive] = useState(-1)
  // ── 级联（2026-12-03）─────────────────────────────────────────────────
  // child = 当前展开子菜单的一级项 + 它的屏幕矩形 + 子弹菜单该放哪边
  // （'right' 贴那一行右侧；右边放不下翻成 'left'，贴一级列表的左侧）；
  // childActive = 子菜单里的键盘激活项；childFocus = 是否要把焦点送进子菜单。
  const [child, setChild] = useState<{ option: SelectOption; rect: DOMRect; side: 'right' | 'left' } | null>(null)
  const [childActive, setChildActive] = useState(-1)
  const [childFocus, setChildFocus] = useState(false)
  const rootRef = useRef<HTMLSpanElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const childPanelRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const typeBufferRef = useRef('')
  const typedAtRef = useRef(0)
  const compositionRef = useRef<ReturnType<typeof observeComposition> | null>(null)
  const listId = useId()

  // 开合瞬间定初始激活项：受控展开时外部把 open 置 true 也得算（不能只靠 openPopup）。
  // 依赖只挂 open：options / value 走 ref 读最新，消费端每次渲染换新数组也不会不停重置。
  const optionsRef = useRef(options)
  optionsRef.current = options
  const valueRef = useRef(value)
  valueRef.current = value
  useLayoutEffect(() => {
    if (!open) return
    const list = optionsRef.current
    const selectedIndex = selectedTopIndex(list, valueRef.current)
    setActive(selectedIndex >= 0 ? selectedIndex : list.findIndex(option => option.disabled !== true))
  }, [open])

  // 级联：值落在子弹上时，它所属的一级项才是「选中项」（子弹与一级项的 id
  // 可能撞号，所以先看子弹命中；命中就以它为准）。
  const parentOfSelected = options.find(option => option.children?.some(childOption => String(childOption.value) === value))
  const selected = parentOfSelected !== undefined
    ? parentOfSelected
    : options.find(option => String(option.value) === value)
  // 消费端给了 valueLabel 就用它（级联场景要显示「一级/二级」这种组合文本）。
  const displayLabel = valueLabel ?? selected?.label ?? ''
  const position = useAnchoredPosition({ open, anchorRef: rootRef, panelRef, side: 'bottom', align: 'start', gap: 4, margin: 8, minWidthFromAnchor: true })
  // 外点关闭只认 pointerdown：滚轮滚动不收起，弹层由锚定钩子实时跟随
  // （2026-11-29 决策：非模态 + 跟随重锚，与 combobox / popover 家族一致，见 issue 041）。
  useDismissOnOutsidePointer(rootRef, open, setOpen, panelRef)

  // ── 级联的子菜单 ──────────────────────────────────────────────────────
  const closeChild = useCallback((): void => {
    setChild(null)
    setChildActive(-1)
  }, [])
  // 指针从一级项移到右侧子菜单要跨一道缝：宽限 200ms 让它走得到（Menu 家族同款）。
  const { arm: armChildClose, cancel: cancelChildClose } = usePointerGrace(closeChild)
  // 子弹菜单的锚点：默认是被悬停的那一行（钩子按 side=right 把它放到那一行右边、
  // 顶边对齐那一行）。右边放不下要翻到左边时，整块挪到**一级列表的左侧**
  // （右边缘贴列表左边缘，中间留一道缝）—— 不必改锚定钩子，只要换锚点矩形。
  const childAnchorRect = useCallback((): DOMRect | null => {
    if (child === null) return null
    if (child.side === 'right') return anchorForPanelLeft(child.rect.right + CHILD_GAP, child.rect)
    const list = panelRef.current?.getBoundingClientRect()
    if (list === undefined) return child.rect
    const width = childPanelRef.current?.offsetWidth ?? 0
    return anchorForPanelLeft(list.left - CHILD_GAP - width, child.rect)
  }, [child])
  const childPosition = useAnchoredPosition({
    open: child !== null,
    anchorRef: rootRef,
    panelRef: childPanelRef,
    side: 'right',
    align: 'start',
    gap: CHILD_GAP,
    margin: VIEWPORT_MARGIN,
    getAnchorRect: childAnchorRect,
  })
  // 子菜单的外点关闭：点它自己内部不算，点别处（含一级列表）收掉。
  useDismissOnOutsidePointer(childPanelRef, child !== null, closeChild, childPanelRef)

  // IME composition 守卫：合成期间的 keydown（keyCode 229）不参与走查与 typeahead。
  useEffect(() => {
    if (!open) return
    compositionRef.current = observeComposition(document)
    return () => { compositionRef.current?.dispose(); compositionRef.current = null }
  }, [open])

  // 激活项跟随滚动：走查与 typeahead 跳转后保证可见（jsdom 没有 scrollIntoView，存在才调）。
  useEffect(() => {
    if (!open || active < 0) return
    const node = panelRef.current?.children[active]
    if (node instanceof HTMLElement && typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  // 键盘走进子菜单：把焦点送进子菜单的第一项（鼠标悬停不抢焦点）。
  useEffect(() => {
    if (child === null || !childFocus) return
    const first = childPanelRef.current?.querySelector<HTMLButtonElement>('button:not([aria-disabled="true"])')
    first?.focus()
    setChildFocus(false)
  }, [child, childFocus])

  // 子弹菜单放哪边：右边放不下就翻到一级列表的左侧（经典级联菜单的落位）。
  // 判据用子弹面板的真实宽度（渲染后量），左边界用一级列表的左边缘。
  useLayoutEffect(() => {
    if (child === null) return
    const panel = childPanelRef.current
    const list = panelRef.current
    if (panel === null || list === null) return
    const width = panel.offsetWidth
    const viewport = window.visualViewport?.width ?? window.innerWidth
    const fitsRight = child.rect.right + CHILD_GAP + width + VIEWPORT_MARGIN <= viewport
    if (fitsRight) {
      if (child.side !== 'right') setChild({ ...child, side: 'right' })
      return
    }
    // 右边放不下：左边（一级列表的左边缘）够宽就翻过去；两边都不够就留在右边
    // （锚定钩子会把它夹回视口内，盖在列表上但不飞出视口）。
    const listLeft = list.getBoundingClientRect().left
    const side = listLeft - CHILD_GAP - width - VIEWPORT_MARGIN >= 0 ? 'left' : 'right'
    if (child.side !== side) setChild({ ...child, side })
  }, [child])

  // 视口变了（窗口缩放）：重新判一次子弹菜单该放哪边。
  useEffect(() => {
    if (child === null) return
    const onResize = (): void => setChild(current => current === null ? null : { ...current })
    window.addEventListener('resize', onResize)
    return () => { window.removeEventListener('resize', onResize) }
  }, [child])

  // 转发的 ref 指向触发按钮；类型保持 HTMLSelectElement（消费端既有的 useRef 类型不断）。
  const setTriggerRef = (node: HTMLButtonElement | null): void => {
    triggerRef.current = node
    if (typeof ref === 'function') ref(node as unknown as HTMLSelectElement)
    else if (ref !== null) ref.current = node as unknown as HTMLSelectElement
  }

  const openPopup = (): void => {
    if (disabled || options.length === 0) return
    const selectedIndex = selectedTopIndex(options, value)
    const initial = selectedIndex >= 0 ? selectedIndex : options.findIndex(option => option.disabled !== true)
    setActive(initial)
    closeChild()
    setOpen(true)
  }

  const commit = (option: SelectOption): void => {
    if (option.disabled === true) return
    setUncontrolled(String(option.value))
    // DOM 语义：原生 select 的 event.target.value 恒为 string，数字选项也按字符串出
    onChange?.({ target: { value: String(option.value) }, level: 1 })
    closeChild()
    // closeOnChange=false：弹层保持展开，焦点也留给外部处置（这里不抢回触发器）。
    if (!closeOnChange) return
    setOpen(false)
    // 点击路径焦点会落在条目按钮（Chromium）上，弹层一收焦点就悬空；归还触发器。
    const trigger = triggerRef.current
    if (trigger !== null && document.activeElement !== trigger) focusWithoutRing(trigger, { preventScroll: true })
  }

  // ── 级联的动作 ────────────────────────────────────────────────────────
  /** 展开某个一级项的子菜单：矩形取那一行在屏幕上的位置（子菜单贴它右侧）。 */
  const openChildFor = (option: SelectOption, rect: DOMRect, focus: boolean): void => {
    cancelChildClose()
    setChild({ option, rect, side: 'right' })
    const children = option.children ?? []
    const selectedChild = children.findIndex(childOption => String(childOption.value) === value && childOption.disabled !== true)
    setChildActive(selectedChild >= 0 ? selectedChild : children.findIndex(childOption => childOption.disabled !== true))
    if (focus) setChildFocus(true)
  }

  /** 键盘在一级列表里换了人：子菜单跟着换（该项没有子项就收掉）。 */
  const syncChildToActive = (index: number): void => {
    const option = options[index]
    if (option === undefined) return
    if (option.children === undefined || option.children.length === 0) {
      armChildClose()
      return
    }
    const node = panelRef.current?.children[index]
    if (!(node instanceof HTMLElement)) return
    openChildFor(option, node.getBoundingClientRect(), false)
  }

  /** 选中子项：一二级一起收，焦点归还触发器。 */
  const commitChild = (childOption: SelectChildOption, parent: SelectOption): void => {
    if (childOption.disabled === true) return
    setUncontrolled(String(childOption.value))
    onChange?.({
      target: { value: String(childOption.value) },
      level: 2,
      parentValue: String(parent.value),
    })
    closeChild()
    setOpen(false)
    const trigger = triggerRef.current
    if (trigger !== null && document.activeElement !== trigger) focusWithoutRing(trigger, { preventScroll: true })
  }

  /** 子菜单里的键盘走查：上下走位、Enter 选中、Esc / 左方向键退回一级。 */
  const handleChildKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (child === null) return
    const children = child.option.children ?? []
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      setChildActive(current => walkEnabled(children, current, event.key as WalkKey))
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const picked = children[childActive]
      if (picked !== undefined) commitChild(picked, child.option)
    } else if (event.key === 'Escape' || event.key === 'ArrowLeft') {
      event.preventDefault()
      closeChild()
      const trigger = triggerRef.current
      if (trigger !== null) focusWithoutRing(trigger, { preventScroll: true })
    }
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (disabled) return
    if (compositionRef.current?.guards(event.nativeEvent) === true) return
    if (!open) {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        openPopup()
      }
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const next = walkEnabled(options, active, event.key as WalkKey)
      setActive(next)
      // 子菜单跟着走（经典级联：走查到谁，它的二级就开谁）
      syncChildToActive(next)
    } else if (event.key === 'ArrowRight') {
      // 右方向键：进子菜单（悬停展开的那一级）
      const option = options[active]
      if (option !== undefined && option.children !== undefined && option.children.length > 0) {
        event.preventDefault()
        const node = panelRef.current?.children[active]
        if (node instanceof HTMLElement) openChildFor(option, node.getBoundingClientRect(), true)
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const option = options[active]
      if (option !== undefined) commit(option)
    } else if (event.key === 'Escape') {
      // preventDefault：modal-layer 的 bubble 监听看到 defaultPrevented 就让路，
      // 弹层在 Modal 内时 Escape 只关弹层不关 Modal（官方 Menu 的同款机制）。
      event.preventDefault()
      // 子菜单开着时 Escape 只关子菜单（焦点在子菜单里时走子菜单自己的处理）
      if (child !== null) { closeChild(); return }
      setOpen(false)
    } else if (event.key === 'Tab') {
      setOpen(false) // 让焦点自然离开，弹层跟着收
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // typeahead：窗口内连打的字符拼起来，从当前项向后找首个以它开头的可用项。
      const now = Date.now()
      const buffer = (now - typedAtRef.current <= TYPEAHEAD_RESET_MS ? typeBufferRef.current : '') + event.key.toLowerCase()
      typeBufferRef.current = buffer
      typedAtRef.current = now
      const count = options.length
      for (let offset = 1; offset <= count; offset += 1) {
        const index = (((active + offset) % count) + count) % count
        const candidate = options[index]
        if (candidate !== undefined && candidate.disabled !== true && candidate.label.toLowerCase().startsWith(buffer)) {
          setActive(index)
          break
        }
      }
    }
  }

  return (
    <span ref={rootRef} className={clsx(css.wrap, disabled && css.disabled, className)}>
      <button
        {...rest}
        ref={setTriggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        className={css.trigger}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openPopup())}
        onKeyDown={handleKeyDown}
      >
        <span className={css.value}>{displayLabel}</span>
        <IconChevronDownOutlineRegular size={14} className={clsx(css.chevron, open && css.chevronOpen)} />
      </button>
      {open && createPortal(
        <div ref={panelRef} id={listId} role="listbox" className={css.list}
          style={position ?? undefined} onKeyDown={handleKeyDown}>
          {options.map((option, index) => {
            const hasChildren = option.children !== undefined && option.children.length > 0
            // 选中态：值落在子弹上时，只有它所属的一级项算选中（子弹与一级项的 id
            // 可能撞号，按一级项自身的 id 撞号去认会选错行）；没有子弹命中时
            // 才按一级项自身的值认。
            const optionSelected = parentOfSelected !== undefined
              ? option.children?.some(childOption => String(childOption.value) === value) === true
              : String(option.value) === value
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                id={`${listId}-${index}`}
                aria-selected={optionSelected}
                aria-disabled={option.disabled === true || undefined}
                aria-haspopup={hasChildren ? 'listbox' : undefined}
                data-active={index === active || undefined}
                className={clsx(css.option, hasChildren && css.optionParent)}
                onMouseEnter={(event) => {
                  if (option.disabled === true) return
                  setActive(index)
                  // 悬停可展开的一级项：二级菜单贴着它的右侧开（经典级联）
                  if (hasChildren) openChildFor(option, event.currentTarget.getBoundingClientRect(), false)
                  else armChildClose()
                }}
                onMouseLeave={() => { if (hasChildren) armChildClose() }}
                onClick={() => commit(option)}
              >
                <span className={css.optionLabel}>{option.label}</span>
                {hasChildren && <IconChevronRightOutlineRegular size={12} className={css.optionChevron} />}
              </button>
            )
          })}
        </div>,
        document.body,
      )}
      {/* 级联二级菜单：贴着被悬停/激活的那一行的右侧，顶边对齐那一行 */}
      {child !== null && createPortal(
        <div
          ref={childPanelRef}
          role="listbox"
          aria-label={child.option.label}
          className={clsx(css.list, css.listChild)}
          style={childPosition ?? undefined}
          onMouseEnter={cancelChildClose}
          onMouseLeave={armChildClose}
          onKeyDown={handleChildKeyDown}
        >
          {child.option.children?.map((childOption, index) => (
            <button
              key={childOption.value}
              type="button"
              role="option"
              aria-selected={String(childOption.value) === value}
              aria-disabled={childOption.disabled === true || undefined}
              data-active={index === childActive || undefined}
              className={css.option}
              onMouseEnter={() => { if (childOption.disabled !== true) setChildActive(index) }}
              onClick={() => commitChild(childOption, child.option)}
            >
              {childOption.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </span>
  )
})
