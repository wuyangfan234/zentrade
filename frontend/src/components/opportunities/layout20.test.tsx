// @vitest-environment jsdom
/** Todo #20 守门: 机会页策略账本行高 / 卡片高度 / 末行同宽居中 / 手机账本两行式。
 *  真浏览器几何 (行高 26px、同排高差 0、390 不横滚) 见 docs/ui-shots/compare/20-*; 这里锁住产生这些几何的契约。 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LedgerBlock } from './LedgerBlock'
import { CiBar, CI_BAR_H } from './CiBar'
import { BoardCards, CARD, CARD_MIN_H, FillGrid, GRID, gridCols, lastRowLayout } from './Cards'
import { CARDS, swingWith } from './__fixtures__/p1'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root
let host: HTMLDivElement
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks() })
const render = async (el: React.ReactNode) => { await act(async () => { root.render(el) }) }
const $$ = (s: string) => [...host.querySelectorAll(s)]

it('区间条高 ≤ 24px 且块级显示 (不留行内基线空隙): 账本数据行 = 条高 + 上下各 2px ≤ 28px', async () => {
  expect(CI_BAR_H).toBeLessThanOrEqual(24)
  await render(<CiBar v={0.1} lo={-0.05} hi={0.2} min={-0.3} max={0.3} />)
  const svg = host.querySelector('[data-ci-bar]') as SVGSVGElement
  expect(Number(svg.getAttribute('height'))).toBe(CI_BAR_H)
  expect(svg.style.display).toBe('block')
  // 端点数字 / 0 基准 / 跨 0 语义保留
  expect(svg.querySelector('[data-ci-zero]')).not.toBeNull()
  expect(svg.getAttribute('data-ci-cross')).toBe('1')
  expect(svg.querySelectorAll('[data-ci-label]').length).toBeGreaterThan(0)
  for (const t of svg.querySelectorAll('text')) expect(Number(t.getAttribute('y'))).toBeLessThan(CI_BAR_H)
})

it('账本行高契约: 数据格 / 分组头 py-0.5, 表头单行 (刻度移到表底且与区间条同宽), 色义图例 4 条都在', async () => {
  await render(<LedgerBlock swing={swingWith([])} names={new Map()} />)
  const rows = $$('[data-ledger-row]')
  expect(rows.length).toBe(7)
  for (const r of rows) for (const td of r.querySelectorAll(':scope > td')) {
    expect(td.className).toContain('py-0.5')
    expect(td.className).not.toMatch(/(^|\s)py-1(\s|$)/)
  }
  for (const g of $$('[data-ledger-group] > tr:first-child > td')) expect(g.className).toContain('py-0.5')
  expect(host.querySelector('thead [data-ci-axis]')).toBeNull()
  const axis = host.querySelector('tfoot [data-ledger-axis] [data-ci-axis]')!
  expect(axis.getAttribute('width')).toBe(host.querySelector('[data-ci-bar]')!.getAttribute('width'))
  for (const th of $$('thead th')) expect(th.className).not.toMatch(/(^|\s)py-1\.5(\s|$)/)
  const legend = host.querySelector('[data-ledger-legend]')!.textContent!
  for (const t of ['区间整体 > 0', '跨 0 的负段 · 不显著', '区间整体 < 0', '0 基准 · 全表同一刻度']) expect(legend).toContain(t)
})

it('手机账本两行式: 表最小宽度只在 md 以上生效, 每行在 < md 是 4 轨网格 (策略名 | 方向 | 档位 / 超额 | 区间条 | n)', async () => {
  await render(<LedgerBlock swing={swingWith([])} names={new Map()} />)
  const table = host.querySelector('[data-ledger-table]')!
  expect(table.className).toContain('md:min-w-[640px]')
  expect(table.className.split(/\s+/)).not.toContain('min-w-[640px]')
  for (const r of $$('[data-ledger-row]')) {
    expect(r.className).toContain('max-md:grid')
    expect(r.className).toContain('max-md:grid-cols-[48px_124px_48px_minmax(0,1fr)]')
    const [name, , ex, bar, n, chip] = [...r.querySelectorAll(':scope > td')].map((td) => td.className)
    expect(name).toContain('max-md:row-start-1')
    expect(chip).toContain('max-md:row-start-1')
    expect(ex).toContain('max-md:row-start-2')
    expect(bar).toContain('max-md:row-start-2')
    expect(n).toContain('max-md:row-start-2')
    expect(name).toContain('max-md:whitespace-normal')  // 策略名在手机上换行不截断
  }
  // 手机区间条轨道 = 124 + 4 + 48 = 176 = 条宽, 0 基准与表底刻度同一横坐标
  expect(host.querySelector('[data-ci-bar]')!.getAttribute('width')).toBe('176')
})

it('卡片高度: 不再用 186px 硬撑, 下限 150–170px; 网格仍 auto-rows-fr 同排等高、不用 items-start; 宽度走 --card-min', () => {
  expect(CARD).not.toContain('min-h-[186px]')
  expect(CARD_MIN_H).toBeGreaterThanOrEqual(150)
  expect(CARD_MIN_H).toBeLessThanOrEqual(170)
  expect(CARD).toContain(`min-h-[${CARD_MIN_H}px]`)
  expect(GRID).toContain('auto-rows-fr')
  expect(GRID).not.toContain('items-start')
  expect(GRID).toContain('auto-fit')
  expect(GRID).toContain('[--card-min:280px]')
  expect(GRID).toContain('var(--card-min)')
})

it('机会卡: 时效 / 观察级标签并进状态行 (少占一行), data 属性不变', async () => {
  const t1 = { ...CARDS.t1, symbol: 'META', card_id: 'META-t1' }
  await render(<BoardCards swing={swingWith([CARDS.t0, t1])} quotes={{}} quotesAt={null} model={new Map()} ctx={{}} nav={null} onOpen={() => {}} />)
  for (const c of $$('[data-board-card]')) {
    expect(c.querySelector('[data-card-state] [data-card-timing]')).not.toBeNull()
    expect(c.querySelector(':scope > [data-card-timing]')).toBeNull()
  }
})

it('末行同宽居中: 半列单位, 每张卡 = 一列宽, 左右空白相等, cols ≥ 2 时绝不拉满整行', () => {
  expect(lastRowLayout(2, 1)).toEqual({ spans: [2], offset: 1 })
  expect(lastRowLayout(3, 1)).toEqual({ spans: [2], offset: 2 })  // 正好落在中间一列
  expect(lastRowLayout(3, 2)).toEqual({ spans: [2, 2], offset: 1 })
  for (let c = 2; c <= 8; c += 1) for (let r = 1; r < c; r += 1) {
    const { spans, offset } = lastRowLayout(c, r)
    const used = spans.reduce((a, b) => a + b, 0)
    expect(spans.every((s) => s === 2)).toBe(true)
    expect(used).toBeLessThan(c * 2)
    expect(c * 2 - used - offset).toBe(offset)
  }
  expect(lastRowLayout(3, 0)).toEqual({ spans: [], offset: 0 })
  expect(lastRowLayout(1, 0)).toEqual({ spans: [], offset: 0 })
  // 列数 = 能放下几张 280px 卡 (gap 10): 1920 → 3 列 / 1440 → 2 / 1280 → 2 / 390 → 1; 无布局 → 0
  expect(gridCols(1014, 280, 10)).toBe(3)
  expect(gridCols(790, 280, 10)).toBe(2)
  expect(gridCols(630, 280, 10)).toBe(2)
  expect(gridCols(332, 280, 10)).toBe(1)
  expect(gridCols(0, 280, 10)).toBe(0)
})

it('FillGrid: 有布局时改半列轨道, 满行每张跨 2, 末行 / 不足一行的卡同宽居中', async () => {
  const real = window.getComputedStyle
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => {
    if (!(el as HTMLElement).hasAttribute?.('data-grid-fill')) return real(el)
    return { columnGap: '10px', paddingLeft: '12px', paddingRight: '12px', gridTemplateColumns: '', getPropertyValue: (k: string) => (k === '--card-min' ? '280px' : '') } as unknown as CSSStyleDeclaration
  })
  let width = 1038  // 内容宽 1014 → 3 列
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
  const kids = (n: number) => Array.from({ length: n }, (_, i) => <div key={i} data-k={i} />)
  await render(<FillGrid data-t="">{kids(4)}</FillGrid>)
  const g = host.querySelector('[data-grid-fill]') as HTMLElement
  expect(g.dataset.gridCols).toBe('3')
  expect(g.style.gridTemplateColumns).toBe('repeat(6, minmax(0, 1fr))')
  const cols = () => [...g.children].map((k) => (k as HTMLElement).style.gridColumn)
  expect(cols().slice(0, 3)).toEqual(['span 2', 'span 2', 'span 2'])
  expect(cols()[3]).toMatch(/^3 \/ span 2$/)
  await render(<FillGrid data-t="">{kids(1)}</FillGrid>)
  expect(cols()).toEqual(['3 / span 2'])  // 一行只有 1 张: 中间一列, 不拉满
  width = 814  // 内容宽 790 → 2 列
  await render(<FillGrid data-t="">{kids(3)}</FillGrid>)
  expect(g.dataset.gridCols).toBe('2')
  expect(cols()).toEqual(['span 2', 'span 2', '2 / span 2'])  // 2 列剩 1 张: 一列宽, 左右各空半列
})
