// @vitest-environment jsdom
/** Todo #22 守门: 机会页策略账本列宽按容器自适应 —— 策略列封顶、95% 区间列吃剩余宽度、区间条随格宽、全表 0 基准同一横坐标。
 *  真浏览器三档列宽 (1280 / 1440 / 1920) 见 docs/ui-shots/compare/22-*; 这里锁住产生这些几何的契约。 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CI_COL_MIN, FIXED_W, LedgerBlock, ledgerCols, STRAT_W, TABLE_MIN } from './LedgerBlock'
import { CI_MIN_W, CiAxis, CiBar } from './CiBar'
import { swingWith } from './__fixtures__/p1'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root
let host: HTMLDivElement
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks() })
const render = async (el: React.ReactNode) => { await act(async () => { root.render(el) }) }
const $$ = (s: string) => [...host.querySelectorAll(s)]

/** 实测最长策略名 (volume_price_surge, 13px 半粗) 渲染宽, 见 docs/ui-shots/README.md「Todo #22」 */
const LONGEST_NAME_PX = 122.5
const NAME_PAD = 12 + 8  // pl-3 + pr-2
/** 三档视口下账本容器实测内容宽 (probe20: 表宽 = 卡片网格宽) */
const VIEWPORT_W = { 1280: 654, 1440: 814, 1920: 1038 } as const

it('策略列有宽度上限: 封顶 STRAT_W (200–260 区间内, ≥ 最长策略名 ×1.3), 不再无限吃剩余宽度', () => {
  expect(STRAT_W).toBeGreaterThanOrEqual(200)
  expect(STRAT_W).toBeLessThanOrEqual(260)
  expect(STRAT_W - NAME_PAD).toBeGreaterThanOrEqual(Math.round(LONGEST_NAME_PX * 1.3))
  expect(ledgerCols(814).strat).toBe(STRAT_W)
  expect(ledgerCols(1038).strat).toBe(STRAT_W)
  expect(ledgerCols(4000).strat).toBe(STRAT_W)
  expect(ledgerCols(0).strat).toBe(STRAT_W)  // 未量到宽度时按上限, 不塌
})

it('三档列宽: 区间列 = 剩余宽度且 ≥ 192 + pr-2; 1280 策略列仍放得下最长策略名; 宽屏余量全给区间列', () => {
  expect(CI_MIN_W).toBe(192)
  expect(CI_COL_MIN).toBe(CI_MIN_W + 8)
  expect(FIXED_W).toBe(64 + 76 + 56 + 96)
  const ci: number[] = []
  for (const W of Object.values(VIEWPORT_W)) {
    const { strat } = ledgerCols(W)
    const ciCol = W - FIXED_W - strat
    expect(ciCol).toBeGreaterThanOrEqual(CI_COL_MIN)
    expect(strat - NAME_PAD).toBeGreaterThanOrEqual(LONGEST_NAME_PX)
    ci.push(ciCol)
  }
  expect(ci).toEqual([200, 322, 546])
  expect(ledgerCols(VIEWPORT_W[1280]).strat).toBe(162)
  // md 下限 (表最小宽 640): 区间列仍 ≥ 下限, 策略列仍放得下最长策略名
  const s640 = ledgerCols(TABLE_MIN).strat
  expect(TABLE_MIN - FIXED_W - s640).toBe(CI_COL_MIN)
  expect(s640 - NAME_PAD).toBeGreaterThanOrEqual(LONGEST_NAME_PX)
  expect(ledgerCols(500).strat).toBe(s640)  // 比表最小宽还窄: 表横滚, 列宽不再缩
})

it('colgroup: 策略列写死像素宽 ≤ 上限, 区间列不设宽 (弹性), 档位列仍最右 96px, 方向 / 超额 / n 不变', async () => {
  await render(<LedgerBlock swing={swingWith([])} names={new Map()} />)
  const cols = $$('[data-ledger-table] colgroup col') as HTMLTableColElement[]
  expect(cols.length).toBe(6)
  const [strat, side, ex, ci, n, tier] = cols
  expect(strat.getAttribute('data-ledger-col')).toBe('strategy')
  expect(parseFloat(strat.style.width)).toBeLessThanOrEqual(STRAT_W)
  expect(strat.style.width).toMatch(/px$/)
  expect(ci.getAttribute('data-ledger-col')).toBe('ci')
  expect(ci.className).toBe('')
  expect(ci.style.width).toBe('')
  expect([side, ex, n, tier].map((c) => c.className)).toEqual(['w-[64px]', 'w-[76px]', 'w-[56px]', 'w-[96px]'])
  // 档位表头仍是最后一列, 左对齐; 超额 / n 右对齐; 策略 / 方向左对齐
  const th = $$('thead th').map((t) => t.className)
  expect(th[5]).toContain('text-left')
  expect(th[0]).toContain('text-left')
  expect(th[1]).toContain('text-left')
  expect(th[2]).toContain('text-right')
  expect(th[4]).toContain('text-right')
})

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
  // 宽条的区间像素宽按比例放大 (同一数据, 538 vs 192), 区间最小宽度 / 跨 0 语义不变
  expect(Number(wide.getAttribute('data-ci-w'))).toBeGreaterThan(Number(d.getAttribute('data-ci-w')) * 2)
  expect(wide.getAttribute('data-ci-cross')).toBe('1')
})

it('区间条宽 = 表底刻度格实测内容宽: 三档下每行与刻度同宽, 全表 0 基准横坐标差 = 0', async () => {
  for (const [vw, W] of Object.entries(VIEWPORT_W)) {
    const ciInner = W - FIXED_W - ledgerCols(W).strat - 8
    const cw = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      if (this.hasAttribute('data-ledger-axis-cell')) return ciInner
      if (this.querySelector?.(':scope > [data-ledger-table]')) return W
      return 0
    })
    act(() => root.unmount()); root = createRoot(host)
    await render(<LedgerBlock swing={swingWith([])} names={new Map()} />)
    const bars = $$('[data-ci-bar]')
    expect(bars.length, vw).toBe(7)
    for (const b of bars) expect(b.getAttribute('width'), vw).toBe(String(ciInner))
    const axis = host.querySelector('[data-ci-axis]')!
    expect(axis.getAttribute('width'), vw).toBe(String(ciInner))
    expect(Number(axis.getAttribute('width')), vw).toBeGreaterThanOrEqual(CI_MIN_W)
    const zeros = $$('[data-ci-zero]').map((l) => Number(l.getAttribute('x1')))
    const axisZero = Number([...axis.querySelectorAll('text')].find((t) => t.textContent === '0')!.getAttribute('x'))
    expect(Math.max(...zeros) - Math.min(...zeros), `${vw} zeroSpread`).toBe(0)
    expect(zeros[0], vw).toBeCloseTo(axisZero, 6)
    const strat = host.querySelector('[data-ledger-col="strategy"]') as HTMLTableColElement
    expect(strat.style.width, vw).toBe(`${ledgerCols(W).strat}px`)
    cw.mockRestore()
  }
})
