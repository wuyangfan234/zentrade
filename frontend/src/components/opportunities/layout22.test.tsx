// @vitest-environment jsdom
/** Todo #22 守门 (余下部分): 区间条 CiBar / 刻度 CiAxis 接受像素宽度参数 —— 因子页「机会板 · 做多策略」槽位仍在用。
 *  2026-11-30 Todo #29: 机会页策略账本表已移除, 原账本列宽 (ledgerCols / colgroup / 接线) 用例随 LedgerBlock 一并删除。 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CI_MIN_W, CiAxis, CiBar } from './CiBar'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root
let host: HTMLDivElement
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks() })
const render = async (el: React.ReactNode) => { await act(async () => { root.render(el) }) }
const $$ = (s: string) => [...host.querySelectorAll(s)]

it('CiBar / CiAxis 接受宽度参数, 默认不再是 176 而是 CI_MIN_W; 端点数字字号固定 (按像素画, 不靠 viewBox 拉伸)', async () => {
  await render(<><CiBar v={0.1} lo={-0.05} hi={0.2} min={-0.3} max={0.3} /><CiBar v={0.1} lo={-0.05} hi={0.2} min={-0.3} max={0.3} width={538} /><CiAxis min={-0.3} max={0.3} width={538} /></>)
  const [d, wide] = $$('[data-ci-bar]') as SVGSVGElement[]
  expect(d.getAttribute('width')).toBe(String(CI_MIN_W))
  expect(d.getAttribute('width')).not.toBe('176')
  expect(wide.getAttribute('width')).toBe('538')
  expect(host.querySelector('[data-ci-axis]')!.getAttribute('width')).toBe('538')
  for (const s of [d, wide]) {
    expect(s.hasAttribute('viewBox')).toBe(false)
    for (const t of s.querySelectorAll('[data-ci-label]')) expect(t.getAttribute('font-size')).toBe('10')
  }
  expect(Number(wide.getAttribute('data-ci-w'))).toBeGreaterThan(Number(d.getAttribute('data-ci-w')) * 2)
  expect(wide.getAttribute('data-ci-cross')).toBe('1')
})
