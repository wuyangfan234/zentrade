// @vitest-environment jsdom
/** Todo #20 守门: 区间条高度 / 卡片高度 / 末行同宽居中。
 *  真浏览器几何 (同排高差 0、390 不横滚) 见 docs/ui-shots/compare/20-*; 这里锁住产生这些几何的契约。
 *  2026-11-30 Todo #29: 机会页策略账本表已移除, 原账本行高 / 手机两行式用例随组件删除; 区间条 (CiBar) 仍被因子页使用, 保留。 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CiBar, CI_BAR_H } from './CiBar'
import { BoardCards, FillGrid, GRID, gridCols, lastRowLayout } from './Cards'
import { CARDS, swingWith } from './__fixtures__/p1'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root
let host: HTMLDivElement
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks() })
const render = async (el: React.ReactNode) => { await act(async () => { root.render(el) }) }
const $$ = (s: string) => [...host.querySelectorAll(s)]

it('区间条高 ≤ 24px 且块级显示 (不留行内基线空隙): 因子页槽位行不被撑高', async () => {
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

it('因子页命中卡网格 (GRID 现只给 FactorSlots 用): 它靠 replace 改的两段 (auto-rows-fr / --card-min:280px) 必须原样在, 宽度走 --card-min', () => {
  // Todo #25: 机会页已改扫描行, 机会卡常量 CARD / CARD_MIN_H 删除; 这里守的是因子页的 GRID.replace 前提
  expect(GRID).toContain('auto-rows-fr ')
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
