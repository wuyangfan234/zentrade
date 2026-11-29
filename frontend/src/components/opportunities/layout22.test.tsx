// @vitest-environment jsdom
/** Todo #22 守门: 机会页策略账本列宽按容器自适应 —— 策略列按实测最大名宽 clamp(名宽 + 20 + 2, 140, 260)、
 *  95% 区间列吃剩余宽度、区间条随格宽、容器不够时先保区间列 (策略名截断 + title 兜底)。
 *  注意: jsdom 不排版, 下面的宽度全部由 mock 注入, 只锁「产生几何的契约」; 三档真实几何 (列宽 / trunc / 0 基准差)
 *  以 docs/ui-shots/tools/probe20.py 真浏览器实测为准 (docs/ui-shots/compare/22-geometry.json)。 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CI_COL_MIN, FIXED_W, LedgerBlock, ledgerCols, NAME_PAD, NAME_SLACK, STRAT_MAX, STRAT_MIN, STRAT_W, TABLE_MIN } from './LedgerBlock'
import { CI_MIN_W, CiAxis, CiBar } from './CiBar'
import { swingWith } from './__fixtures__/p1'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root
let host: HTMLDivElement
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks() })
const render = async (el: React.ReactNode) => { await act(async () => { root.render(el) }) }
const $$ = (s: string) => [...host.querySelectorAll(s)]

/** 真实规则最长名 platform_consolidation_breakout (backend/config/*_rule_history.json) 在 600 13px Inter 下的
 *  Chromium 实测渲染宽 (probe20 `real` 场景 nameText, 见 docs/ui-shots/README.md「Todo #22」); 夹具最长名 volume_price_surge 实测 126.5 */
const LONGEST_NAME_PX = 206.1
const FIXTURE_LONGEST_PX = 126.5
/** 三档视口下账本容器实测内容宽 (probe20: 表宽 = 卡片网格宽) */
const VIEWPORT_W = { 1280: 654, 1440: 814, 1920: 1038 } as const

it('策略列宽 = clamp(实测名宽 + 内边距 + 余量, 140, 260): 按名宽伸缩, 260 绝对封顶, 未量到按 200', () => {
  expect([STRAT_MIN, STRAT_MAX, STRAT_W, NAME_PAD, NAME_SLACK]).toEqual([140, 260, 200, 20, 2])
  const want = (w: number) => ledgerCols(4000, w).want
  expect(want(LONGEST_NAME_PX)).toBe(229)                     // 207 + 20 + 2
  expect(want(FIXTURE_LONGEST_PX)).toBe(149)
  expect(want(40)).toBe(STRAT_MIN)                            // 很短的名也不窄于 140
  expect(want(900)).toBe(STRAT_MAX)                           // 超长名不把区间列挤没
  expect(want(0)).toBe(STRAT_W)
  expect(ledgerCols(0, LONGEST_NAME_PX).strat).toBe(229)      // 容器未量到时按想要宽
  // 想要宽能放下, 文字区 ≥ 实测名宽 (不截断)
  expect(ledgerCols(814, LONGEST_NAME_PX).strat - NAME_PAD).toBeGreaterThanOrEqual(LONGEST_NAME_PX)
})

it('三档列宽: 1440 / 1920 放得下真实最长名且区间列吃剩余; 1280 物理放不下, 保区间列 ≥ 200, 策略列让到 162', () => {
  expect(CI_MIN_W).toBe(192)
  expect(CI_COL_MIN).toBe(CI_MIN_W + 8)
  expect(FIXED_W).toBe(64 + 76 + 56 + 96)
  const cols = Object.values(VIEWPORT_W).map((W) => { const { strat } = ledgerCols(W, LONGEST_NAME_PX); return [strat, W - FIXED_W - strat] })
  expect(cols).toEqual([[162, 200], [229, 293], [229, 517]])
  for (const [, ci] of cols) expect(ci).toBeGreaterThanOrEqual(CI_COL_MIN)
  // 1280 冲突: 同时满足需容器 ≥ 292 + 200 + 229 = 721 > 654
  expect(FIXED_W + CI_COL_MIN + ledgerCols(4000, LONGEST_NAME_PX).want).toBeGreaterThan(VIEWPORT_W[1280])
  // md 下限 (表最小宽 640): 区间列仍 ≥ 下限; 比表最小宽还窄时表横滚, 列宽不再缩
  const s640 = ledgerCols(TABLE_MIN, LONGEST_NAME_PX).strat
  expect(TABLE_MIN - FIXED_W - s640).toBe(CI_COL_MIN)
  expect(ledgerCols(500, LONGEST_NAME_PX).strat).toBe(s640)
})

it('colgroup: 策略列写像素宽 ≤ 260, 区间列不设宽 (弹性), 档位列仍最右 96px; 策略名格 title = 全名 (截断兜底)', async () => {
  await render(<LedgerBlock swing={swingWith([])} names={new Map([['tv_halftrend|short', '半趋势翻空']])} />)
  const cols = $$('[data-ledger-table] colgroup col') as HTMLTableColElement[]
  expect(cols.length).toBe(6)
  const [strat, side, ex, ci, n, tier] = cols
  expect(strat.getAttribute('data-ledger-col')).toBe('strategy')
  expect(parseFloat(strat.style.width)).toBeLessThanOrEqual(STRAT_MAX)
  expect(strat.style.width).toMatch(/px$/)
  expect(ci.getAttribute('data-ledger-col')).toBe('ci')
  expect(ci.className).toBe('')
  expect(ci.style.width).toBe('')
  expect([side, ex, n, tier].map((c) => c.className)).toEqual(['w-[64px]', 'w-[76px]', 'w-[56px]', 'w-[96px]'])
  const th = $$('thead th').map((t) => t.className)
  expect(th[5]).toContain('text-left')
  expect(th[0]).toContain('text-left')
  expect(th[1]).toContain('text-left')
  expect(th[2]).toContain('text-right')
  expect(th[4]).toContain('text-right')
  const tds = $$('[data-ledger-name]') as HTMLTableCellElement[]
  expect(tds.length).toBe(7)
  for (const td of tds) { expect(td.className).toContain('truncate'); expect(td.title.startsWith(td.textContent!)).toBe(true) }
  expect(tds.find((t) => t.textContent === '半趋势翻空')!.title).toBe('半趋势翻空 · tv_halftrend')
  expect(tds.find((t) => t.textContent === 'volume_price_surge')!.title).toBe('volume_price_surge')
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
  expect(Number(wide.getAttribute('data-ci-w'))).toBeGreaterThan(Number(d.getAttribute('data-ci-w')) * 2)
  expect(wide.getAttribute('data-ci-cross')).toBe('1')
})

it('接线: 策略列宽 = ledgerCols(容器宽, canvas 量的最大名宽); 区间条宽 = 表底刻度格内容宽, 每行与刻度同宽 (jsdom 注入宽度, 不是三档实测)', async () => {
  // jsdom 无 canvas: 注入按字符计宽的 measureText, 并核对字体串由 computed style 分项拼出
  const fonts: string[] = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    return { set font(f: string) { fonts.push(f) }, measureText: (t: string) => ({ width: t.length * 7 }) } as unknown as CanvasRenderingContext2D
  } as never)
  const longest = 'volume_price_surge'.length * 7  // 夹具最长名, 126
  for (const [vw, W] of Object.entries(VIEWPORT_W)) {
    const { strat } = ledgerCols(W, longest)
    const ciInner = W - FIXED_W - strat - 8
    const cw = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      if (this.hasAttribute('data-ledger-axis-cell')) return ciInner
      if (this.querySelector?.(':scope > [data-ledger-table]')) return W
      return 0
    })
    act(() => root.unmount()); root = createRoot(host)
    await render(<LedgerBlock swing={swingWith([])} names={new Map()} />)
    const col = host.querySelector('[data-ledger-col="strategy"]') as HTMLTableColElement
    expect(col.getAttribute('data-name-w'), vw).toBe(longest.toFixed(1))
    expect(col.style.width, vw).toBe(`${strat}px`)
    const bars = $$('[data-ci-bar]')
    expect(bars.length, vw).toBe(7)
    for (const b of bars) expect(b.getAttribute('width'), vw).toBe(String(ciInner))
    const axis = host.querySelector('[data-ci-axis]')!
    expect(axis.getAttribute('width'), vw).toBe(String(ciInner))
    const zeros = $$('[data-ci-zero]').map((l) => Number(l.getAttribute('x1')))
    const axisZero = Number([...axis.querySelectorAll('text')].find((t) => t.textContent === '0')!.getAttribute('x'))
    expect(Math.max(...zeros) - Math.min(...zeros), `${vw} zeroSpread`).toBe(0)
    expect(zeros[0], vw).toBeCloseTo(axisZero, 6)
    cw.mockRestore()
  }
  expect(fonts.length).toBeGreaterThan(0)
})
