// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ portfolioOverview: vi.fn(), tradingStatus: vi.fn(), setupStatus: vi.fn(), portfolioLive: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return { ...actual, api: { ...actual.api, ...mocks } }
})

import { Portfolio } from './Portfolio'

let qc: QueryClient
let root: Root
let container: HTMLDivElement

async function render() {
  await act(async () => {
    root.render(<QueryClientProvider client={qc}><Portfolio /></QueryClientProvider>)
  })
  for (let i = 0; i < 3; i += 1) {
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
  }
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  mocks.setupStatus.mockResolvedValue({ setups: [] })
  mocks.tradingStatus.mockResolvedValue({
    booted: true, scheduled: true, in_session: false,
    protections: {
      earnings_auto: 'connected', corporate_actions_auto: 'connected',
      earnings_calendar: { status: 'connected', source: 'nasdaq', fetched_at: '2026-09-30T17:10:38.785475-04:00' },
    },
  })
  // Real production NAV series on 2026-10-01: two flat days, then the first positions.
  mocks.portfolioOverview.mockResolvedValue({
    cash: 46264.07, nav: 100648.27, open_risk: 2998.44, positions: [], events: [],
    nav_daily: [
      { date: '2026-09-28', nav: 100000 },
      { date: '2026-09-29', nav: 100000 },
      { date: '2026-09-30', nav: 100659.47 },
    ],
  })
  // 实时汇总给出账号真实本金 (initial_equity); 个别用例改成拿不到, 验退回「窗口起点」
  mocks.portfolioLive.mockResolvedValue({
    summary: { initial_equity: 100000, nav: 100648.27, cash: 46264.07 },
    positions: [], closed: [],
  })
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  qc.clear()
})

it('earnings freshness is shown as an ET clock time, not a raw ISO string', async () => {
  await render()
  const chip = container.querySelector('[data-chip="earnings"]')!
  expect(chip.textContent).toBe('财报保护 ✓')
  expect(chip.getAttribute('title')).toBe('来源 nasdaq · 更新于 09-30 17:10 ET')
  expect(container.innerHTML).not.toContain('17:10:38.785475')
})

it('equity curve: one real point per day, split colour around the real principal baseline, price/time axes, not bars', async () => {
  await render()
  expect(container.querySelectorAll('[data-nav-bar]')).toHaveLength(0)
  const curve = container.querySelector('[data-equity-curve]') as SVGElement
  expect(curve).not.toBeNull()
  const line = curve.querySelector('[data-equity-line]') as SVGPathElement
  const lineDown = curve.querySelector('[data-equity-line-down]') as SVGPathElement
  // 每个交易日一个顶点 (M + 2 段 L), 不插值
  expect((line.getAttribute('d') ?? '').match(/[ML]/g)).toHaveLength(3)
  // 同一条路径按基线裁成两段: 上红下绿
  expect(lineDown.getAttribute('d')).toBe(line.getAttribute('d'))
  expect(line.getAttribute('stroke')).toBe('hsl(var(--bull))')
  expect(lineDown.getAttribute('stroke')).toBe('hsl(var(--bear))')
  expect(line.getAttribute('clip-path')).toBe('url(#equity-clip-up)')
  expect(lineDown.getAttribute('clip-path')).toBe('url(#equity-clip-down)')
  expect(curve.querySelector('[data-equity-area-up]')?.getAttribute('fill')).toBe('url(#equity-fill-up)')
  expect(curve.querySelector('[data-equity-area-down]')?.getAttribute('fill')).toBe('url(#equity-fill-down)')
  expect(curve.querySelectorAll('[data-equity-point]')).toHaveLength(3)
  // 基线 = 账号真实本金 (与「累计收益」卡同一个数)
  expect(curve.querySelector('[data-equity-baseline]')).not.toBeNull()
  expect(curve.querySelector('[data-equity-baseline-label]')?.textContent).toBe('本金 $100,000')
  expect(container.querySelector('[data-kpi="total"]')?.textContent).toContain('本金 $100,000')
  // 右侧价格刻度 + 水平网格
  const ticks = [...curve.querySelectorAll('[data-equity-ytick]')].map(x => x.textContent ?? '')
  expect(ticks.length).toBeGreaterThanOrEqual(1)
  for (const t of ticks) expect(t).toMatch(/^\$\d{1,3}(,\d{3})*$/)
  expect(curve.querySelectorAll('[data-equity-grid]').length).toBeGreaterThanOrEqual(3)
  // 日期空间足够时每个交易日都标, 不漏标
  const labels = [...container.querySelectorAll('[data-equity-label]')].map(x => x.textContent)
  expect(labels).toEqual(['09-28', '09-29', '09-30'])
  // 顶部读数: 最新一日的当日与累计两个口径 + 窗口内回撤
  const readout = container.querySelector('[data-equity-readout]')?.textContent ?? ''
  expect(readout).toContain('最新 09-30')
  expect(readout).toContain('$100,659')
  expect(readout).toContain('当日 +0.66%')
  expect(readout).toContain('累计 +0.66%')
  expect(readout).toContain('窗口内最大回撤 0.00%')
  expect(readout).toContain('当前回撤 0.00%')
  // 静止: 浮层停在最新一点, 没有十字光标; 只有一个高亮点 (最新)
  const tip = container.querySelector('[data-equity-tooltip]')?.textContent ?? ''
  expect(tip).toContain('2026-09-30')
  expect(tip).toContain('较本金+$659')
  expect(container.querySelector('[data-equity-crosshair]')).toBeNull()
  expect(curve.querySelectorAll('[data-equity-point][data-active]')).toHaveLength(1)
  expect(curve.querySelector('[data-equity-point][data-active]')?.getAttribute('cx'))
    .toBe(curve.querySelectorAll('[data-equity-point]')[2].getAttribute('cx'))
  // 3 天 < 20, 不出窗口切换
  expect(container.querySelector('[data-equity-window]')).toBeNull()
})

it('hovering a day: tooltip (day vs cumulative vs principal diff), crosshair, single highlight; top readout stays on the latest day', async () => {
  await render()
  const hit = container.querySelector('[data-equity-hit="1"]') as SVGRectElement
  await act(async () => { hit.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })) })
  const tip = container.querySelector('[data-equity-tooltip]')?.textContent ?? ''
  expect(tip).toContain('2026-09-29')
  expect(tip).toContain('$100,000')
  expect(tip).toContain('当日+0.00%')
  expect(tip).toContain('累计+0.00%')
  expect(tip).toContain('较本金+$0')
  const readout = container.querySelector('[data-equity-readout]')?.textContent ?? ''
  expect(readout).toContain('最新 09-30')
  const active = [...container.querySelectorAll('[data-equity-point][data-active]')]
  expect(active).toHaveLength(1)
  expect(active[0].getAttribute('cx')).toBe(container.querySelectorAll('[data-equity-point]')[1].getAttribute('cx'))
  expect(container.querySelector('[data-equity-crosshair]')).not.toBeNull()
  expect(container.querySelector('[data-equity-date-tag]')?.textContent).toBe('09-29')
})

it('without the account principal the baseline is labelled as the window start, never as 本金', async () => {
  mocks.portfolioLive.mockRejectedValue(new Error('down'))
  await render()
  const curve = container.querySelector('[data-equity-curve]') as SVGElement
  expect(curve.querySelector('[data-equity-baseline-label]')?.textContent).toBe('窗口起点 $100,000')
  const readout = container.querySelector('[data-equity-readout]')?.textContent ?? ''
  expect(readout).toContain('窗口内 +0.66%')
  expect(readout).not.toContain('累计')
})

it('20 / 60 window toggle slices client-side; drawdown is computed inside the window', async () => {
  const nav: { date: string; nav: number }[] = []
  const d = new Date('2026-08-03T12:00:00Z')
  while (nav.length < 45) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) {
      const k = nav.length
      // 前 10 天先涨后深跌 (窗口外), 之后小幅震荡
      nav.push({ date: d.toISOString().slice(0, 10), nav: k < 5 ? 100000 + k * 2000 : k < 10 ? 92000 : 100000 + (k % 3) * 500 })
    }
    d.setUTCDate(d.getUTCDate() + 1)
  }
  mocks.portfolioOverview.mockResolvedValue({ cash: 0, nav: nav[44].nav, open_risk: 0, positions: [], events: [], nav_daily: nav })
  await render()
  const range = () => container.querySelector('[data-equity-range]')?.textContent ?? ''
  // 默认选中长窗口但只有 45 个点: 该档叫「全部」, 不再出现「60 日」选中却写 45 天
  const long = container.querySelector('[data-window="60"]') as HTMLButtonElement
  expect(long.getAttribute('aria-pressed')).toBe('true')
  expect(long.textContent).toBe('全部')
  expect(container.querySelector('[data-equity-window]')?.textContent).not.toContain('60 日')
  expect(range()).toContain('近 45 个交易日')
  expect(container.querySelectorAll('[data-equity-point]')).toHaveLength(45)
  const ddAll = container.querySelector('[data-equity-dd]')?.textContent ?? ''
  expect(ddAll).toContain(`${((92000 / 108000 - 1) * 100).toFixed(2)}%`)
  const btn = container.querySelector('[data-window="20"]') as HTMLButtonElement
  await act(async () => { btn.click() })
  expect(range()).toContain('近 20 个交易日')
  // 数据够 20 日的那一档照常叫「20 日」
  expect(btn.textContent).toBe('20 日')
  expect(container.querySelectorAll('[data-equity-point]')).toHaveLength(20)
  expect(btn.getAttribute('aria-pressed')).toBe('true')
  const dd20 = container.querySelector('[data-equity-dd]')?.textContent ?? ''
  expect(dd20).toContain(`${((100000 / 101000 - 1) * 100).toFixed(2)}%`)
  // 基线仍是账号本金, 不随窗口变
  expect(container.querySelector('[data-equity-baseline-label]')?.textContent).toBe('本金 $100,000')
})
