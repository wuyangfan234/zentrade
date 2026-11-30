// 净值图几何纯函数。jsdom 无布局: 这里锁「产生几何的契约」, 实际像素以真浏览器渲染为准。
import { describe, expect, it } from 'vitest'
import { baseLabelY, buildGeom, fmtTick, niceTicks, pickTimeLabels, placeTooltip, textW, TIME_LABEL_DY, windowDrawdown } from './equityChart'

describe('niceTicks', () => {
  it('取 1/2/2.5/5 × 10^k 的整刻度, 3–5 档, 全落在值域内', () => {
    for (const [lo, hi] of [[99_700, 104_300], [100_000, 100_659], [95_000, 130_000], [99.5, 100.5], [1_000_000, 1_000_037]]) {
      for (const target of [3, 4, 5]) {
        const { ticks, step } = niceTicks(lo, hi, target)
        expect(ticks.length).toBeGreaterThanOrEqual(3)
        expect(ticks.length).toBeLessThanOrEqual(5)
        const mant = step / 10 ** Math.floor(Math.log10(step))
        expect([1, 2, 2.5, 5].some(m => Math.abs(mant - m) < 1e-6)).toBe(true)
        for (const t of ticks) {
          expect(t).toBeGreaterThanOrEqual(lo - 1e-6)
          expect(t).toBeLessThanOrEqual(hi + 1e-6)
          expect(Math.abs(t / step - Math.round(t / step))).toBeLessThan(1e-6)
        }
      }
    }
  })

  it('刻度文字是 $ 千分位, 步长 ≥ 1 不带小数', () => {
    expect(fmtTick(104_000, 1000)).toBe('$104,000')
    expect(fmtTick(100_250, 250)).toBe('$100,250')
    expect(fmtTick(100.5, 0.5)).toBe('$100.5')
  })
})

describe('windowDrawdown', () => {
  it('按窗口内滚动峰值算最大回撤与当前回撤 (负数)', () => {
    const r = windowDrawdown([100, 110, 99, 105, 120, 114])
    expect(r.max).toBeCloseTo(99 / 110 - 1, 10)
    expect(r.peakIdx).toBe(1)
    expect(r.troughIdx).toBe(2)
    expect(r.current).toBeCloseTo(114 / 120 - 1, 10)
  })
  it('一路新高 = 0 回撤', () => {
    expect(windowDrawdown([100, 101, 102])).toMatchObject({ max: 0, current: 0 })
  })
})

describe('pickTimeLabels', () => {
  const days = (from: string, n: number) => {
    const out: string[] = []
    const d = new Date(`${from}T12:00:00Z`)
    while (out.length < n) {
      const wd = d.getUTCDay()
      if (wd !== 0 && wd !== 6) out.push(d.toISOString().slice(0, 10))
      d.setUTCDate(d.getUTCDate() + 1)
    }
    return out
  }
  const xsFor = (n: number, w: number) => Array.from({ length: n }, (_, i) => 4 + (i / (n - 1)) * (w - 8))

  it('月份边界标「N 月」, 最新一天必标, 标签互不重叠且不出图', () => {
    for (const W of [300, 600, 1000]) {
      const dates = days('2026-10-06', 38)
      const labels = pickTimeLabels(dates, xsFor(dates.length, W), W)
      expect(labels[labels.length - 1].i).toBe(dates.length - 1)
      expect(labels.find(l => l.month)?.text).toBe('11 月')
      for (const l of labels) {
        expect(l.x - textW(l.text) / 2).toBeGreaterThanOrEqual(-0.01)
        expect(l.x + textW(l.text) / 2).toBeLessThanOrEqual(W + 0.01)
      }
      for (let k = 1; k < labels.length; k += 1) {
        const a = labels[k - 1]
        const b = labels[k]
        expect(b.x - a.x).toBeGreaterThanOrEqual((textW(a.text) + textW(b.text)) / 2)
      }
    }
  })

  it('跨年的 1 月边界标年份', () => {
    const dates = days('2026-12-20', 12)
    const labels = pickTimeLabels(dates, xsFor(dates.length, 800), 800)
    expect(labels.map(l => l.text)).toContain('2027 年')
  })

  it('点少且空间够时每天都标', () => {
    const dates = ['2026-09-28', '2026-09-29', '2026-09-30']
    expect(pickTimeLabels(dates, xsFor(3, 600), 600).map(l => l.text)).toEqual(['09-28', '09-29', '09-30'])
  })
})

describe('placeTooltip', () => {
  const plot = { l: 0, t: 8, r: 500, b: 210 }
  it('夹在绘图区内, 且不盖住当前点', () => {
    const poly: [number, number][] = Array.from({ length: 40 }, (_, i) => [4 + i * 12.6, 60 + 40 * Math.sin(i / 4)])
    for (const k of [0, 10, 20, 39]) {
      const pt = poly[k]
      const box = { w: 150, h: 98 }
      const p = placeTooltip(pt, box, plot, poly)
      expect(p.x).toBeGreaterThanOrEqual(plot.l)
      expect(p.x + box.w).toBeLessThanOrEqual(plot.r)
      expect(p.y).toBeGreaterThanOrEqual(plot.t)
      expect(p.y + box.h).toBeLessThanOrEqual(plot.b)
      const covers = pt[0] >= p.x && pt[0] <= p.x + box.w && pt[1] >= p.y && pt[1] <= p.y + box.h
      expect(covers).toBe(false)
      // 有空白处时不压线: 盒内不含任何顶点
      expect(poly.filter(([x, y]) => x >= p.x && x <= p.x + box.w && y >= p.y && y <= p.y + box.h)).toHaveLength(0)
    }
  })
  it('曲线贴顶时浮层落到下方空白处', () => {
    const poly: [number, number][] = Array.from({ length: 20 }, (_, i) => [4 + i * 26, 20])
    const p = placeTooltip(poly[19], { w: 150, h: 98 }, plot, poly)
    expect(p.y).toBeGreaterThan(20)
    expect(p.covered).toBe(0)
  })
  it('无处可放时报告压线数 (静止态据此隐藏)', () => {
    const tight = { l: 0, t: 0, r: 200, b: 100 }
    const zig: [number, number][] = Array.from({ length: 41 }, (_, i) => [i * 5, i % 2 ? 5 : 95])
    expect(placeTooltip(zig[40], { w: 150, h: 60 }, tight, zig).covered).toBeGreaterThan(0)
  })
})

describe('buildGeom', () => {
  const pts = [
    { date: '2026-10-06', nav: 100_000 },
    { date: '2026-10-07', nav: 99_200 },
    { date: '2026-10-08', nav: 101_500 },
  ]
  it('每天一个真实顶点、基线在值域内、价格轴宽容得下最长刻度', () => {
    for (const [W, H] of [[1054, 240], [324, 176]]) {
      const g = buildGeom(pts, 100_000, W, H)
      expect(g.xy).toHaveLength(3)
      expect((g.line.match(/[ML]/g) ?? []).length).toBe(3)
      expect(g.baseY).toBeGreaterThan(g.plot.t)
      expect(g.baseY).toBeLessThan(g.plot.b)
      expect(g.ticks.length).toBeGreaterThanOrEqual(3)
      expect(g.ticks.length).toBeLessThanOrEqual(5)
      for (const t of g.ticks) expect(textW(t.text) + 8).toBeLessThanOrEqual(g.axisW)
      // 相邻刻度至少 16px, 文字不会叠
      for (let k = 1; k < g.ticks.length; k += 1) expect(Math.abs(g.ticks[k].y - g.ticks[k - 1].y)).toBeGreaterThanOrEqual(16)
      // 顶点与刻度在绘图区里, 价格轴在右侧
      for (const [x] of g.xy) expect(x).toBeLessThanOrEqual(g.plot.r)
      expect(g.plot.r + g.axisW).toBe(W)
    }
  })
  it('基线高于全部净值时 (全程亏损) 仍画在图内', () => {
    const g = buildGeom([{ date: '2026-10-06', nav: 95_000 }, { date: '2026-10-07', nav: 96_000 }], 100_000, 600, 240)
    expect(g.baseY).toBeGreaterThan(g.plot.t)
    for (const [, y] of g.xy) expect(y).toBeGreaterThan(g.baseY)
  })
})

describe('baseLabelY', () => {
  // 11px 字盒 = [y − 11, y + 3] (真浏览器量得); 时间轴文字 y = plot.b + TIME_LABEL_DY
  const box = (y: number) => [y - 11, y + 3] as const
  it('基线叫法文字与时间轴文字至少留 4px; 下方放不下时翻到基线上方', () => {
    // 手机档 (H=180): 盈利且本金贴近底部 = 线上实测场景 (原 y = baseY + 13 时间距 0px)
    const nav = [{ date: '2026-10-06', nav: 100_000 }, { date: '2026-11-27', nav: 108_000 }]
    const g = buildGeom(nav, 100_000, 324, 180)
    const y = baseLabelY(g.baseY, g.plot, true)
    expect(box(g.baseY + 13)[1]).toBeGreaterThan(box(g.plot.b + TIME_LABEL_DY)[0] - 4)
    expect(y).toBe(g.baseY - 5)
    // 扫一遍基线高度: 无论偏好哪侧, 字盒都不贴时间轴、不出图、不压基线
    for (let baseY = g.plot.t; baseY <= g.plot.b; baseY += 1) {
      for (const prefer of [true, false]) {
        const ly = baseLabelY(baseY, g.plot, prefer)
        const [top, bottom] = box(ly)
        expect(box(g.plot.b + TIME_LABEL_DY)[0] - bottom).toBeGreaterThanOrEqual(4)
        expect(top).toBeGreaterThanOrEqual(0)
        expect(bottom < baseY || top > baseY).toBe(true)
      }
    }
  })
  it('空间够时守原侧: 最新点在基线上方 → 文字放基线下方', () => {
    const g = buildGeom([{ date: '2026-10-06', nav: 95_000 }, { date: '2026-10-07', nav: 110_000 }], 100_000, 1054, 240)
    expect(baseLabelY(g.baseY, g.plot, true)).toBe(g.baseY + 13)
    expect(baseLabelY(g.baseY, g.plot, false)).toBe(g.baseY - 5)
  })
})
