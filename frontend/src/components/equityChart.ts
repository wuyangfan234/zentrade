// 净值图的几何与刻度纯函数 (EquityCurve 用)。全部按真实像素计算, 不依赖 DOM, 便于单测三档宽度。
// 数据口径: 每个交易日一个日终净值, 不插值、不平滑、不造开高低收。

export interface EquityPoint {
  date: string
  nav: number
}

export interface Plot {
  l: number
  t: number
  r: number
  b: number
}

/** 刻度数字格式: $ 千分位, 步长 < 1 才带小数。 */
export function fmtTick(v: number, step: number): string {
  const d = step >= 1 ? 0 : step >= 0.1 ? 1 : 2
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`
}

/**
 * 在 [lo, hi] 内取「好看」的刻度 (1 / 2 / 2.5 / 5 × 10^k), 刻度数落在 [min, max] 内并尽量接近 target。
 * 不改动值域 (值域由数据决定), 只在值域内取整刻度。
 */
export function niceTicks(lo: number, hi: number, target = 4, min = 3, max = 5): { ticks: number[]; step: number } {
  const span = hi - lo
  if (!(span > 0) || !Number.isFinite(span)) return { ticks: [lo], step: 1 }
  const mag = 10 ** Math.floor(Math.log10(span / target))
  const steps: number[] = []
  for (const m of [0.1, 1, 10]) for (const k of [1, 2, 2.5, 5]) steps.push(k * m * mag)
  let best: { ticks: number[]; step: number; score: number } | null = null
  for (const step of steps) {
    const ticks: number[] = []
    // 浮点误差: 先按整数格数算, 再乘回
    const first = Math.ceil(lo / step - 1e-9)
    const last = Math.floor(hi / step + 1e-9)
    for (let k = first; k <= last; k += 1) ticks.push(Number((k * step).toFixed(6)))
    const n = ticks.length
    if (n < 2) continue
    // 落在 [min,max] 内优先, 其次接近 target; 同分取大步长 (更疏)
    const score = (n < min || n > max ? 100 : 0) + Math.abs(n - target)
    if (!best || score < best.score || (score === best.score && step > best.step)) best = { ticks, step, score }
  }
  return best ? { ticks: best.ticks, step: best.step } : { ticks: [lo, hi], step: span }
}

/** 估算 11px 界面字体 (tabular-nums) 下一段刻度文字的像素宽度: 数字/符号约 6.4px, 汉字 11px。 */
export function textW(s: string, fontPx = 11): number {
  let w = 0
  for (const ch of s) w += /[\u4e00-\u9fff]/.test(ch) ? fontPx : fontPx * 0.58
  return Math.ceil(w)
}

/** 窗口内回撤: 只看传入的这段日终净值 (不是全程)。返回负数小数 (如 -0.0215)。 */
export function windowDrawdown(navs: number[]): { max: number; current: number; peakIdx: number; troughIdx: number } {
  if (navs.length === 0) return { max: 0, current: 0, peakIdx: 0, troughIdx: 0 }
  let peak = navs[0]
  let peakAt = 0
  let max = 0
  let peakIdx = 0
  let troughIdx = 0
  for (let i = 0; i < navs.length; i += 1) {
    if (navs[i] > peak) { peak = navs[i]; peakAt = i }
    const dd = peak > 0 ? navs[i] / peak - 1 : 0
    if (dd < max) { max = dd; peakIdx = peakAt; troughIdx = i }
  }
  const hi = Math.max(...navs)
  const current = hi > 0 ? Math.min(0, navs[navs.length - 1] / hi - 1) : 0
  return { max, current, peakIdx, troughIdx }
}

export interface TimeLabel {
  i: number
  text: string
  x: number
  month: boolean
}

/**
 * 底部时间刻度: 月份边界标「N 月」(跨年的 1 月标「YYYY 年」), 其余 MM-DD。
 * 优先级: 最新一天 → 月份边界 → 第一天 → 其余从左到右; 与已选标签中心距不足 (半宽和 + gap) 就跳过。
 * x 已夹在 [半宽, W − 半宽] 内 (标签居中对齐顶点, 不出图)。
 */
export function pickTimeLabels(dates: string[], xs: number[], W: number, gap = 14): TimeLabel[] {
  const n = dates.length
  if (n === 0) return []
  const monthStart = (i: number) => i > 0 && dates[i].slice(0, 7) !== dates[i - 1].slice(0, 7)
  const text = (i: number) => {
    if (!monthStart(i)) return dates[i].slice(5)
    const mm = dates[i].slice(5, 7)
    return mm === '01' ? `${dates[i].slice(0, 4)} 年` : `${Number(mm)} 月`
  }
  const order: number[] = [n - 1]
  for (let i = 1; i < n; i += 1) if (monthStart(i) && i !== n - 1) order.push(i)
  if (n > 1) order.push(0)
  for (let i = 1; i < n - 1; i += 1) if (!monthStart(i)) order.push(i)
  const picked: TimeLabel[] = []
  for (const i of order) {
    const t = text(i)
    const w = textW(t)
    const x = Math.min(Math.max(xs[i], w / 2), W - w / 2)
    const ok = picked.every(p => Math.abs(p.x - x) >= (w + textW(p.text)) / 2 + gap)
    if (ok) picked.push({ i, text: t, x, month: monthStart(i) })
  }
  return picked.sort((a, b) => a.i - b.i)
}

/**
 * 浮层摆放: 在绘图区内按网格扫一遍候选位置, 代价 = 盖住的曲线采样点数 × 1000 + 横跨十字光标竖线 500 + 离当前点的距离;
 * 盖住当前点本身代价极高。即优先找「不压线」的空白处, 其中离点最近的那个。
 * 返回 covered = 盖住的曲线采样点数 (0 = 完全不压线), 调用方静止态据此决定是否显示。
 */
export function placeTooltip(
  pt: readonly [number, number],
  box: { w: number; h: number },
  plot: Plot,
  poly: readonly (readonly [number, number])[],
): { x: number; y: number; covered: number } {
  const [px, py] = pt
  const samples: [number, number][] = []
  for (let k = 0; k < poly.length; k += 1) {
    const [x0, y0] = poly[k]
    samples.push([x0, y0])
    if (k + 1 < poly.length) {
      const [x1, y1] = poly[k + 1]
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4))
      for (let s = 1; s < steps; s += 1) samples.push([x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps])
    }
  }
  const maxX = Math.max(plot.l, plot.r - box.w)
  const maxY = Math.max(plot.t, plot.b - box.h)
  const xs: number[] = []
  for (let x = plot.l; x < maxX; x += 8) xs.push(x)
  xs.push(maxX)
  const ys: number[] = []
  for (let y = plot.t; y < maxY; y += 4) ys.push(y)
  ys.push(maxY)
  const m = 3
  let best = { x: maxX, y: plot.t, cost: Infinity, covered: 0 }
  for (const x of xs) {
    // 先筛出落在这一列横向范围内的采样点, 再逐行数
    const col = samples.filter(([sx]) => sx >= x - m && sx <= x + box.w + m)
    const coversPtX = px >= x - 8 && px <= x + box.w + 8
    for (const y of ys) {
      let cost = coversPtX && py >= y - 8 && py <= y + box.h + 8 ? 1e7 : 0
      if (px >= x - 2 && px <= x + box.w + 2) cost += 500
      let covered = 0
      for (const [, sy] of col) if (sy >= y - m && sy <= y + box.h + m) covered += 1
      cost += covered * 1000
      const cx = Math.max(x, Math.min(px, x + box.w))
      const cy = Math.max(y, Math.min(py, y + box.h))
      cost += Math.hypot(cx - px, cy - py)
      if (cost < best.cost) best = { x, y, cost, covered }
    }
  }
  return { x: best.x, y: best.y, covered: best.covered }
}

// 11px 文字在 SVG 里相对 y (基线) 的上下沿: 真浏览器量得字盒 = [y − 11, y + 3]
const ASC_11 = 11
const DESC_11 = 3
// 时间轴文字的 y = plot.b + 16 (EquityCurve 与此处共用)
export const TIME_LABEL_DY = 16

/**
 * 基线叫法文字 (「本金」/「窗口起点」) 的 y。默认放在最新点的另一侧;
 * 放下方时字盒下沿与时间轴文字上沿至少留 gap, 留不出就翻到基线上方; 上方出图才退回下方。
 * 不压缩图高、不藏时间轴。
 */
export function baseLabelY(baseY: number, plot: Plot, preferBelow: boolean, gap = 4): number {
  const below = baseY + 13
  const above = baseY - 5
  const belowFits = below + DESC_11 + gap <= plot.b + TIME_LABEL_DY - ASC_11
  const aboveFits = above - ASC_11 >= 0
  if (preferBelow) return belowFits || !aboveFits ? below : above
  return aboveFits || !belowFits ? above : below
}

export interface ChartGeom {
  W: number
  H: number
  plot: Plot
  axisW: number
  lo: number
  hi: number
  step: number
  xy: [number, number][]
  line: string
  area: string
  baseY: number
  ticks: { v: number; y: number; text: string }[]
  labels: TimeLabel[]
  slot: number
}

/**
 * 整图几何。H 为整张 SVG 高; 右侧价格轴宽按最长刻度文字算; 底部 22px 放时间刻度。
 * 值域 = 净值 ∪ 基线, 上下各留 8% (完全平盘时给基线 ±0.5%)。
 */
export function buildGeom(points: EquityPoint[], base: number, W: number, H: number): ChartGeom {
  const values = points.map(p => p.nav)
  let lo = Math.min(base, ...values)
  let hi = Math.max(base, ...values)
  const span = hi - lo
  const pad = span > 0 ? span * 0.08 : Math.max(Math.abs(base) * 0.005, 1)
  lo -= pad
  hi += pad
  const top = 8
  const bottom = 22
  const innerH = H - top - bottom
  const target = innerH >= 170 ? 5 : innerH >= 120 ? 4 : 3
  const { ticks, step } = niceTicks(lo, hi, target, 3, 5)
  const texts = ticks.map(v => fmtTick(v, step))
  const baseText = fmtTick(base, Math.min(step, 1))
  const axisW = Math.max(...texts.map(s => textW(s)), textW(baseText)) + 16
  const plot: Plot = { l: 0, t: top, r: W - axisW, b: top + innerH }
  const innerW = plot.r - plot.l
  const n = points.length
  // 点间距; 两端各留半个间距以内的 4px, 让首末顶点与高亮圆不贴边
  const edge = 4
  const x = (i: number) => (n === 1 ? plot.l + innerW / 2 : plot.l + edge + (i / (n - 1)) * (innerW - edge * 2))
  const y = (v: number) => plot.t + (1 - (v - lo) / (hi - lo)) * innerH
  const xy = points.map((p, i) => [x(i), y(p.nav)] as [number, number])
  const baseY = y(base)
  const line = xy.map(([px, py], i) => `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ')
  const area = `${line} L${xy[n - 1][0].toFixed(1)},${baseY.toFixed(1)} L${xy[0][0].toFixed(1)},${baseY.toFixed(1)} Z`
  const slot = n > 1 ? (innerW - edge * 2) / (n - 1) : innerW
  return {
    W, H, plot, axisW, lo, hi, step, xy, line, area, baseY,
    ticks: ticks.map((v, k) => ({ v, y: y(v), text: texts[k] })),
    labels: pickTimeLabels(points.map(p => p.date), xy.map(p => p[0]), plot.r),
    slot,
  }
}
