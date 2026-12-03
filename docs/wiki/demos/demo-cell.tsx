// demo-cell：文档站的 Demo 原语（各分类文件共用）。
import { useMemo, type ReactNode } from 'react'
import registryJson from '../../../registry.json'

export interface NavItem {
  id: string
  title: string
}

export interface DemoSection {
  group: string
  items: NavItem[]
  node: ReactNode
}

export function Demo({ id, title, code, wide, item, children }: {
  id: string
  title: string
  code: string
  wide?: boolean
  /** 归属的 registry 条目名（缺省 = id）。变体 demo 用自己的锚点 id 时写它。 */
  item?: string
  children: ReactNode
}) {
  const desc = useMemo(() => {
    const entries = (registryJson as { items: { name: string; description: string }[] }).items
    return entries.find((i) => i.name === (item ?? id))?.description ?? ''
  }, [id, item])
  return (
    <section id={id} className="demo-section">
      <h3>{title}</h3>
      <p className="desc">{desc}</p>
      <div className={wide === true ? 'demo-stage demo-stage-wide' : 'demo-stage'}>{children}</div>
      <pre className="demo-code">{code}</pre>
    </section>
  )
}
