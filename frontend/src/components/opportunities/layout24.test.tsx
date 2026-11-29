// @vitest-environment jsdom
/** Todo #24 守门: 账本区间条宽竞态 —— 条宽 = 区间列内容宽, 与加载顺序无关。
 *  旧缺陷: 条宽量的是表底刻度格, 首次量时策略列还是默认 STRAT_W(200), 名宽到位后策略列变窄 (实测 236), 区间列随之收窄,
 *  但 ResizeObserver 没再触发 (线上实测: 后台标签以 1440×900 加载) → 条比列宽 36px (列内容宽 446, 条 482); 前台 / 整页高度加载会重排刷新, 反而正确。
 *  这里用可控 ResizeObserver 复现两条加载路径: 「不再触发」(900 高) 与「重排后再触发」(整页高), 断言两条路径条宽同值且等于区间列内容宽。
 *  jsdom 不排版: 刻度格 clientWidth 由 mock 按「容器宽 − 当前策略列 style.width − 定宽列 − pr-2」读出 (即真浏览器 table-fixed 的结果),
 *  只锁契约; 三档真实几何以 probe 真浏览器实测为准。 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CI_MOBILE_W, FIXED_W, LedgerBlock, ledgerCiW, ledgerCols, STRAT_W, TABLE_MIN } from './LedgerBlock'
import { CI_MIN_W } from './CiBar'
import { swingWith } from './__fixtures__/p1'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root
let host: HTMLDivElement
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
const $$ = (s: string) => [...host.querySelectorAll(s)]

/** 三档视口账本容器实测内容宽 (probe20, 同 layout22) + #23 报告的 1440 实测 (容器 982 / 名宽 213.3 → 策略列 236 / 列内容 446) */
const VIEWPORT_W = { 1280: 654, 1440: 814, 1920: 1038 } as const
const REPORT_1440 = { W: 982, nameW: 213.3, strat: 236, ciInner: 446 }
/** 区间列内容宽 (table-fixed: 区间列 = 表宽 − 策略列 − 定宽列; 区间格 pl-0 pr-2) */
const ciInnerOf = (W: number, strat: number) => Math.max(W, TABLE_MIN) - strat - FIXED_W - 8

it('ledgerCiW = 区间列内容宽 (与 ledgerCols 同口径): #23 实测 1440 → 446, 不是旧值 482; 下限 192; 手机 / 未量到 = 176', () => {
  const { strat } = ledgerCols(REPORT_1440.W, REPORT_1440.nameW)
  expect(strat).toBe(REPORT_1440.strat)
  expect(ledgerCiW(REPORT_1440.W, strat, true)).toBe(REPORT_1440.ciInner)
  expect(ledgerCiW(REPORT_1440.W, STRAT_W, true)).toBe(482)  // 旧竞态停留的值 = 按默认 200 算出的宽
  for (const W of Object.values(VIEWPORT_W)) for (const nameW of [0, 126, 206.1, 900]) {
    const { strat: s } = ledgerCols(W, nameW)
    expect(ledgerCiW(W, s, true), `${W}/${nameW}`).toBe(ciInnerOf(W, s))
    expect(ledgerCiW(W, s, true)).toBeGreaterThanOrEqual(CI_MIN_W)
  }
  // 768~1024: 表 min-w 640 横滚, 容器 < 640 时按 640 算, 不会算成负值
  const s494 = ledgerCols(494, 206.1).strat
  expect(ledgerCiW(494, s494, true)).toBe(TABLE_MIN - s494 - FIXED_W - 8)
  expect(ledgerCiW(494, s494, true)).toBe(CI_MIN_W)
  // 手机两行式定宽轨道 124 + 4 + 48
  expect(CI_MOBILE_W).toBe(176)
  expect(ledgerCiW(358, 148, false)).toBe(176)
  expect(ledgerCiW(1038, 148, false)).toBe(176)
  expect(ledgerCiW(0, 148, true)).toBe(176)
})

/** 可控 ResizeObserver: fire() = 模拟一次重排 (整页高加载路径); 不调 = 900 高视口下不再触发 */
function stubRO() {
  const obs: { cb: ResizeObserverCallback; els: Element[] }[] = []
  class RO { cb: ResizeObserverCallback; els: Element[] = []; constructor(cb: ResizeObserverCallback) { this.cb = cb; obs.push(this) } observe(e: Element) { this.els.push(e) } unobserve() {} disconnect() { this.els = [] } }
  vi.stubGlobal('ResizeObserver', RO)
  return { fire: () => { for (const o of obs) if (o.els.length) o.cb([], o as unknown as ResizeObserver) } }
}

async function mount(W: number, reflow: boolean) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    return { font: '', measureText: (t: string) => ({ width: t.length * 7 }) } as unknown as CanvasRenderingContext2D
  } as never)
  const ro = stubRO()
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.querySelector?.(':scope > [data-ledger-table]')) return W
    if (this.hasAttribute('data-ledger-axis-cell')) {  // 真浏览器 table-fixed: 刻度格内容宽随「当前」策略列宽变
      const col = this.closest('table')!.querySelector('[data-ledger-col="strategy"]') as HTMLTableColElement
      return ciInnerOf(W, parseFloat(col.style.width))
    }
    return 0
  })
  act(() => root.unmount()); root = createRoot(host)
  await act(async () => { root.render(<LedgerBlock swing={swingWith([])} names={new Map()} />) })
  if (reflow) await act(async () => { ro.fire() })
  const col = host.querySelector('[data-ledger-col="strategy"]') as HTMLTableColElement
  const strat = parseFloat(col.style.width)
  const axisCell = host.querySelector('[data-ledger-axis-cell]') as HTMLElement
  const bars = $$('[data-ci-bar]').map((b) => Number(b.getAttribute('width')))
  const axis = Number(host.querySelector('[data-ci-axis]')!.getAttribute('width'))
  return { strat, colInner: axisCell.clientWidth, bars, axis }
}

it('两条加载路径同值: 900 高 (重排不再触发) 与整页高 (重排后再量) 条宽相同, 且 == 区间列内容宽; 名宽到位后不残留默认 200 时的旧宽', async () => {
  const longest = 'volume_price_surge'.length * 7  // 夹具最长名 126 → 策略列 148 (≠ 默认 200, 能暴露旧竞态)
  for (const [vw, W] of Object.entries(VIEWPORT_W)) {
    const a = await mount(W, false)
    const b = await mount(W, true)
    const { strat } = ledgerCols(W, longest)
    expect(strat, vw).not.toBe(STRAT_W)
    for (const r of [a, b]) {
      expect(r.strat, vw).toBe(strat)
      expect(r.bars.length, vw).toBe(7)
      for (const w of r.bars) expect(w, vw).toBe(r.colInner)  // 条宽 == 列内容宽 (差 0)
      expect(r.axis, vw).toBe(r.colInner)
      expect(r.colInner, vw).toBe(ciInnerOf(W, strat))
    }
    expect(a.bars, `${vw} 两路径`).toEqual(b.bars)
    expect(a.bars[0], vw).not.toBe(ciInnerOf(W, STRAT_W))  // 不是按默认策略列宽量出的旧值
  }
})

it('手机 (< md 两行式): 条宽 = 定宽轨道 176, 与容器宽无关', async () => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} }))
  const r = await mount(358, false)
  expect(new Set(r.bars)).toEqual(new Set([CI_MOBILE_W]))
  expect(r.axis).toBe(CI_MOBILE_W)
})
