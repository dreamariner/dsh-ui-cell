// inputs：输入进阶演示
import { useState, type CSSProperties } from 'react'
import { Demo, type DemoSection } from './demo-cell.tsx'
import {
  Select, Combobox, Slider, RadioGroup, InputOtp, Calendar, DatePicker, Form, Field, Input, Button,
  type SelectValuePath,
} from '../../../src/index.ts'

function SelectSection() {
  const [value, setValue] = useState('all')
  return (
    <Demo id="select" title="Select" code={`import { Select } from '../ui/select.tsx'

<Select value={value} onChange={(event) => setValue(event.target.value)}
  options={[{ value: 'all', label: '全部' }, …]} />`}>
      <div style={{ width: 200 }}>
        <Select
          value={value}
          onChange={(event) => setValue(event.target.value)}
          options={[
            { value: 'all', label: '全部记忆' },
            { value: 'confirmed', label: '已确认' },
            { value: 'pending', label: '待确认' },
          ]}
        />
      </div>
    </Demo>
  )
}

/** 级联下拉的演示数据：一级项 → 该项下的子弹。 */
const CASCADE_OPTIONS = [
  { value: 'life', label: '生活', children: [{ value: 'rent', label: '房租' }, { value: 'utility', label: '水电' }] },
  { value: 'study', label: '教育', children: [{ value: 'tuition', label: '学费' }, { value: 'book', label: '书本费' }] },
  { value: 'other', label: '其它' },
]

/**
 * 撞号演示数据（2026-12-03）：类目 id 与科目 id 各是自增序列，会撞。
 * 这里类目 3「教育」与科目 3「房租」同号 —— 单值 "3" 无法分辨是哪一层，
 * 路径 ["3"] 与 ["1","3"] 则写明层级，零歧义。
 */
const COLLIDING_OPTIONS = [
  { value: '1', label: '生活', children: [{ value: '3', label: '房租' }] },
  { value: '3', label: '教育', children: [{ value: '5', label: '学费' }] },
]

/** 把路径值翻成「一级/二级」标签，供触发器显示。 */
function cascadeLabel(path: SelectValuePath, options: typeof CASCADE_OPTIONS): string {
  const parent = options.find(o => o.value === path[0])
  const child = parent?.children?.find(c => c.value === path[1])
  if (parent === undefined) return ''
  return child === undefined ? parent.label : `${parent.label}/${child.label}`
}

function SelectCascadeSection() {
  // 状态存**路径数组**：层级写在值里，撞号也不会认错组。
  const [path, setPath] = useState<SelectValuePath>(['life', 'rent'])
  const [picked, setPicked] = useState('生活 / 房租（level 2）')
  const [collide, setCollide] = useState<SelectValuePath>(['3'])
  const label = cascadeLabel(path, CASCADE_OPTIONS)

  return (
    <Demo id="select-cascade" title="Select（级联子菜单）" code={`import { Select } from '../ui/select.tsx'

// 一级项挂 children：鼠标悬停该项，子弹菜单贴着它的**右侧**展开（经典级联菜单）。
// value 用**路径数组**：['life'] = 选了一级项，['life','rent'] = 选了它下面的子项。
// 层级写在值里，一级项与子项 id 撞号也不会认错组（单值形态只能猜）。
<Select
  value={path}                                  // ['life','rent']
  valueLabel={label}                            // 触发器文本交给消费端
  onChange={(event) => setPath(event.path!)}    // 状态存 path，事件里的 target.value 只是本级
  options={[
    { value: 'life', label: '生活', children: [{ value: 'rent', label: '房租' }, …] },
    { value: 'study', label: '教育', children: [{ value: 'tuition', label: '学费' }, …] },
    { value: 'other', label: '其它' },
  ]} />`}>
      <div style={{ width: 220, display: 'flex', flexDirection: 'column', gap: 'var(--dsh-space-8)', alignItems: 'flex-start' }}>
        <Select
          value={path}
          valueLabel={label}
          onChange={(event) => {
            const next = event.path ?? [event.target.value]
            setPath(next)
            setPicked(next.length === 2
              ? `${cascadeLabel(next, CASCADE_OPTIONS)}（level 2）`
              : `${cascadeLabel(next, CASCADE_OPTIONS)}（level 1）`)
          }}
          options={CASCADE_OPTIONS}
        />
        <div style={{ fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }}>当前选中：{picked}</div>
        <div style={{ fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }}>
          悬停「生活」「教育」看子弹展开；把窗口压窄看子弹翻到左侧
        </div>
        <div style={{ fontSize: 12, color: 'var(--dsw-alias-label-secondary)', marginTop: 'var(--dsh-space-4)' }}>
          撞号演示：类目 3「教育」与科目 3「房租」同号
        </div>
        <Select
          value={collide}
          valueLabel={cascadeLabel(collide, COLLIDING_OPTIONS)}
          onChange={(event) => setCollide(event.path ?? [event.target.value])}
          options={COLLIDING_OPTIONS}
        />
        <div style={{ fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }}>
          值 = {JSON.stringify(collide)} → 显示「{cascadeLabel(collide, COLLIDING_OPTIONS)}」
          （改成 ['1','3'] 会切到「生活/房租」）
        </div>
        <Button size="sm" variant="outline" onClick={() => setCollide(['1', '3'])}>切到 ['1','3']</Button>
      </div>
    </Demo>
  )
}

function SelectControlledSection() {
  const [category, setCategory] = useState('life')
  const [open, setOpen] = useState(false)
  const [keepOpen, setKeepOpen] = useState('life')
  return (
    <Demo id="select-controlled" title="Select（受控展开 / 保持展开）" code={`import { Select } from '../ui/select.tsx'

// open + onOpenChange：把开合交给外部状态（程序化开合、两个下拉联动都用它）
<Select value={v} open={open} onOpenChange={setOpen} onChange={…} options={…} />
<Button onClick={() => setOpen(true)}>程序化展开</Button>

// closeOnChange={false}：选中后弹层不收起（多选式连选、双栏联动）
<Select value={v} closeOnChange={false} onChange={…} options={…} />`}>
      <div style={{ width: 240, display: 'flex', flexDirection: 'column', gap: 'var(--dsh-space-8)', alignItems: 'flex-start' }}>
        <Select
          value={category}
          open={open}
          onOpenChange={setOpen}
          onChange={(event) => setCategory(event.target.value)}
          options={CASCADE_OPTIONS.map(({ value, label }) => ({ value, label }))}
        />
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>程序化展开</Button>
        <div style={{ fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }}>
          open={String(open)}（点触发器只会通知 onOpenChange，由外部状态决定开合）
        </div>
        <Select
          value={keepOpen}
          closeOnChange={false}
          onChange={(event) => setKeepOpen(event.target.value)}
          options={CASCADE_OPTIONS.map(({ value, label }) => ({ value, label }))}
        />
        <div style={{ fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }}>
          closeOnChange=false：选中后弹层保持展开（选中项 {keepOpen}）
        </div>
      </div>
    </Demo>
  )
}

function ComboboxSection() {

  const [value, setValue] = useState('')
  return (
    <Demo id="combobox" title="Combobox" code={`import { Combobox } from '../ui/combobox.tsx'

<Combobox value={value} onValueChange={setValue} options={…}
  placeholder="输入以筛选…" />`}>
      <div style={{ width: 220 }}>
        <Combobox
          value={value}
          onValueChange={setValue}
          placeholder="搜索记忆标签…"
          options={[
            { value: 'dark', label: '深色主题偏好' },
            { value: 'chinese', label: '简体中文回复' },
            { value: 'pilot', label: 'pilot 项目管理' },
            { value: 'demo', label: '演示项目' },
          ]}
        />
      </div>
    </Demo>
  )
}

function SliderSection() {
  const [value, setValue] = useState(60)
  return (
    <Demo id="slider" title="Slider" code={`import { Slider } from '../ui/slider.tsx'

<Slider value={value} onValueChange={setValue} min={0} max={100} />`}>
      <div style={{ width: 220 }}>
        <Slider value={value} onValueChange={setValue} min={0} max={100} />
        <div style={{ fontSize: 12, color: 'var(--dsw-alias-label-tertiary)', marginTop: 'var(--dsh-space-6)' }}>当前值：{value}</div>
      </div>
    </Demo>
  )
}

function RadioGroupSection() {
  const [value, setValue] = useState('daily')
  return (
    <Demo id="radio-group" title="RadioGroup" code={`import { RadioGroup } from '../ui/radio-group.tsx'

<RadioGroup value={value} onValueChange={setValue} name="digest"
  options={[{ value: 'daily', label: '每天' }, …]} />`}>
      <RadioGroup
        value={value}
        onValueChange={setValue}
        name="digest"
        options={[
          { value: 'daily', label: '每天摘要' },
          { value: 'weekly', label: '每周摘要' },
          { value: 'off', label: '关闭摘要' },
        ]}
      />
    </Demo>
  )
}

function InputOtpSection() {
  const [value, setValue] = useState('')
  return (
    <Demo id="input-otp" title="InputOtp" code={`import { InputOtp } from '../ui/input-otp.tsx'

<InputOtp length={6} value={value} onChange={setValue}
  onComplete={(code) => console.log(code)} />`}>
      <div>
        <InputOtp length={6} value={value} onChange={setValue} />
        <div style={{ fontSize: 12, color: 'var(--dsw-alias-label-tertiary)', marginTop: 'var(--dsh-space-8)' }}>
          {value.length === 6 ? '已填满：' + value : '直接敲数字（点格子或按退格）'}
        </div>
      </div>
    </Demo>
  )
}

function CalendarSection() {
  const [selected, setSelected] = useState<Date | undefined>(new Date())
  const [month, setMonth] = useState<Date | undefined>(new Date())
  const cap = { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', textAlign: 'center' } as CSSProperties
  return (
    <Demo id="calendar" title="Calendar" wide code={`import { Calendar } from '../ui/calendar.tsx'

<Calendar selected={selected} onSelect={setSelected} />
<Calendar mode="month" selected={month} onSelect={setMonth} />`}>
      <div style={{ display: 'flex', gap: 'var(--dsh-space-24)', flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--dsh-space-4)' }}>
          <Calendar selected={selected} onSelect={setSelected} />
          <span style={cap}>day 日历（缺省）</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--dsh-space-4)' }}>
          <Calendar mode="month" selected={month} onSelect={setMonth} />
          <span style={cap}>month 年格：十二月，‹ › 按年翻，选中只看年月</span>
        </div>
      </div>
    </Demo>
  )
}

function DatePickerSection() {
  const [value, setValue] = useState('')
  const [monthValue, setMonthValue] = useState('')
  const cap = { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } as CSSProperties
  return (
    <Demo id="date-picker" title="DatePicker" wide code={`import { DatePicker } from '../ui/date-picker.tsx'

<DatePicker value={value} onChange={setValue} placeholder="选择日期" />
<DatePicker mode="month" value={monthValue} onChange={setMonthValue} />`}>
      <div style={{ display: 'flex', gap: 'var(--dsh-space-24)', flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--dsh-space-4)', width: 220 }}>
          <DatePicker value={value} onChange={setValue} placeholder="选择日期" />
          <span style={cap}>day（缺省）：值 YYYY-MM-DD</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--dsh-space-4)', width: 220 }}>
          <DatePicker mode="month" value={monthValue} onChange={setMonthValue} />
          <span style={cap}>month：值 YYYY-MM，占位自动「选择月份」</span>
        </div>
      </div>
      <p style={{ margin: 'var(--dsh-space-12) 0 0', fontSize: 12, lineHeight: 1.8, color: 'var(--dsw-alias-label-tertiary)' }}>
        两个组件都有 <code>mode=&quot;month&quot;</code> 的月份选择形态（issue 010）：
        Calendar 变十二月年格（‹ › 按年翻、禁用回调按月生效），
        DatePicker 的弹层换年格、值格式换 YYYY-MM、占位自动「选择月份」。
        今日 / 选中态与 day 模式共用同一组 token。
      </p>
    </Demo>
  )
}

function FormSection() {
  const [submitted, setSubmitted] = useState<string | undefined>()
  return (
    <Demo id="form" title="Form" wide code={`import { Form } from '../ui/form.tsx'

<Form onSubmit={async () => { … }} disableWhilePending>
  <Field …>控件</Field>
  <Button variant="primary">提交</Button>
</Form>`}>
      <div style={{ width: 300 }}>
        <Form
          disableWhilePending
          onSubmit={async () => {
            await new Promise((resolve) => setTimeout(resolve, 600))
            setSubmitted(new Date().toLocaleTimeString('zh-CN'))
          }}
        >
          <Field name="f-title" label="记忆标题" description="提交期整表禁用（data-pending）">
            <Input defaultValue="示例记忆" />
          </Field>
          <Button variant="primary" size="sm" type="submit">提交</Button>
        </Form>
        {submitted !== undefined && <div style={{ fontSize: 12, color: 'var(--dsw-alias-state-success-primary)', marginTop: 'var(--dsh-space-8)' }}>已提交于 {submitted}</div>}
      </div>
    </Demo>
  )
}

export const inputSections: DemoSection = {
  group: '输入进阶',
  items: [
    { id: 'select', title: 'Select' },
    { id: 'select-cascade', title: 'Select（级联子菜单）' },
    { id: 'select-controlled', title: 'Select（受控展开 / 保持展开）' },
    { id: 'combobox', title: 'Combobox' },
    { id: 'slider', title: 'Slider' },
    { id: 'radio-group', title: 'RadioGroup' },
    { id: 'input-otp', title: 'InputOtp' },
    { id: 'calendar', title: 'Calendar' },
    { id: 'date-picker', title: 'DatePicker' },
    { id: 'form', title: 'Form' },
  ],
  node: (
    <>
      <SelectSection />
      <SelectCascadeSection />
      <SelectControlledSection />
      <ComboboxSection />
      <SliderSection />
      <RadioGroupSection />
      <InputOtpSection />
      <CalendarSection />
      <DatePickerSection />
      <FormSection />
    </>
  ),
}
