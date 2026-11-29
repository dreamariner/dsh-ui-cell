// dsh-ui-cell :: add 的 manifest 契约（issue 045）
//
// manifest 是消费端登记（前缀 / dsh-ui-cell 版本 / 组件清单），三条铁律钉住：
//   首次 add 落登记；后续 add 前缀不一致硬报错（产物类名已按旧前缀烘焙，
//   换前缀必须显式全量重 add）；存量组件版本落后于当前包时点名漂移清单。

import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { addComponents } from '../cli/add.ts'

const ROOT = join(import.meta.dirname, '..')

/** spec 里不直接 import package.json，走 fs 读（与 add.ts 的 cellVersion 同一来源）。 */
function cellVersion(): string {
  return (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version
}

interface ManifestShape {
  dshUiCellVersion: string
  prefix: string
  components: Record<string, string>
  updatedAt: string
}

function manifestOf(dir: string): ManifestShape {
  return JSON.parse(readFileSync(join(dir, 'src', 'client', 'ui', '.dsh-ui-cell.json'), 'utf8')) as ManifestShape
}

const dirs: string[] = []

afterEach(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
  dirs.length = 0
})

function freshDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'uicell-manifest-'))
  dirs.push(dir)
  return dir
}

describe('add 落 manifest（issue 045）', () => {
  it('首次 add 落 manifest：前缀、包版本、组件清单、日期齐全，基础层不单列', () => {
    const dir = freshDir()
    addComponents(['button'], { to: dir, prefix: 'dnt-' })

    const manifest = manifestOf(dir)
    expect(manifest.prefix).toBe('dnt-')
    expect(manifest.dshUiCellVersion).toBe(cellVersion())
    expect(manifest.components.button).toBe(cellVersion())
    expect(manifest.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    // 基础层随包版本，不单列
    expect(manifest.components.foundation).toBeUndefined()
    expect(manifest.components['style-injector']).toBeUndefined()
  })

  it('跨轮累积：第二次 add 的组件合进同一份 manifest，已有条目版本保留', () => {
    const dir = freshDir()
    addComponents(['button'], { to: dir, prefix: 'dnt-' })
    // 手动把 button 的登记版本改旧，模拟「上一轮用旧包安装」
    const manifest = manifestOf(dir)
    manifest.components.button = '0.0.1'
    writeFileSync(join(dir, 'src', 'client', 'ui', '.dsh-ui-cell.json'), JSON.stringify(manifest, null, 2))

    addComponents(['input'], { to: dir, prefix: 'dnt-' })

    const after = manifestOf(dir)
    expect(after.components.button).toBe('0.0.1') // 本轮没动 button，记录保留
    expect(after.components.input).toBe(cellVersion())
  })

  it('前缀不一致硬报错：错误信息含已登记前缀', () => {
    const dir = freshDir()
    addComponents(['button'], { to: dir, prefix: 'dnt-' })

    expect(() => addComponents(['input'], { to: dir, prefix: 'duc-' }))
      .toThrowError(/前缀不一致.*dnt-/)
  })

  it('存量组件版本落后 → note 点名漂移清单并给 --force 命令，add 后版本刷新', () => {
    const dir = freshDir()
    const manifest: ManifestShape = {
      dshUiCellVersion: '0.0.1',
      prefix: 'dnt-',
      components: { input: '0.0.1' },
      updatedAt: '2026-01-01',
    }
    const ui = join(dir, 'src', 'client', 'ui')
    mkdirSync(ui, { recursive: true })
    writeFileSync(join(ui, '.dsh-ui-cell.json'), JSON.stringify(manifest, null, 2))

    const result = addComponents(['input'], { to: dir, prefix: 'dnt-' })

    const drift = result.notes.find(note => note.includes('版本漂移'))
    expect(drift).toBeDefined()
    expect(drift).toContain(`input（0.0.1 → ${cellVersion()}）`)
    expect(drift).toContain('--force')
    expect(manifestOf(dir).components.input).toBe(cellVersion())
  })

  it('默认前缀 duc- 时出唯一性提醒（duc- 保留给示例与文档站）', () => {
    const dir = freshDir()
    const result = addComponents(['button'], { to: dir })

    const reminder = result.notes.find(note => note.includes('前缀提醒'))
    expect(reminder).toBeDefined()
    expect(reminder).toContain('唯一短名')
  })

  it('使用登记过的前缀重 add：校验通过，--force 更新语义不受影响', () => {
    const dir = freshDir()
    addComponents(['button'], { to: dir, prefix: 'dnt-' })
    expect(() => addComponents(['button'], { to: dir, prefix: 'dnt-', force: true })).not.toThrow()
    expect(manifestOf(dir).components.button).toBe(cellVersion())
  })
})
