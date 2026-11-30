import { useEffect, useMemo, useRef, useState } from 'react'
import { baseLabelY, buildGeom, placeTooltip, TIME_LABEL_DY, windowDrawdown, type EquityPoint } from './equityChart'

export type { EquityPoint } from './equityChart'

/** 基线: 账号真实本金 (initial_equity) 或拿不到时的窗口首日净值, 两者叫法不同, 不混。 */
export interface EquityBase {
  value: number
  kind: 'principal' | 'window'
}

const UP = 'hsl(var(--bull))'
const DOWN = 'hsl(var(--bear))'
const GRID = 'hsl(var(--border))'
const AXIS_TEXT = 'hsl(var(--fg-secondary))'
const FALLBACK_W = 640
// 桌面 240px (原 132 太扁); 容器窄于 560 (手机) 降到 180
const H_DESKTOP = 240
const H_COMPACT = 180
const COMPACT_BELOW = 560
// 浮层尺寸: 桌面五行竖排; 手机三行两列 (图矮, 竖排放不下)。宽固定, 高为估算, 只用于挑位置
const TIP = { w: 150, h: 98 }
const TIP_COMPACT = { w: 208, h: 62 }

function fmtUsd(n: number): string {
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
}

function fmtSignedUsd(n: number): string {
  return `${n >= 0 ? '+' : '-'}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`
}

function fmtPct(r: number): string {
  return `${r >= 0 ? '+' : ''}${(r * 100).toFixed(2)}%`
}

/** 回撤恒为非正: 0 写「0.00%」, 不带正号。 */
function fmtDd(r: number): string {
  return r < -0.00005 ? `-${(Math.abs(r) * 100).toFixed(2)}%` : '0.00%'
}

const tone = (r: number) => (r >= 0 ? 'text-bull' : 'text-bear')

/** 容器实际像素宽度; 无布局环境 (测试) 回退固定宽度。 */
function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(FALLBACK_W)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => { if (el.clientWidth > 0) setW(el.clientWidth) }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

/**
 * 纸面账户日终净值图 (纯 SVG, 无图表库)。
 *
 * - 每个交易日一个真实日终净值顶点, 不插值、不平滑; 后端没有开高低收, 所以不画蜡烛、不画柱。
 * - 右侧价格轴 (nice 刻度, $ 千分位) + 水平网格 + 底部时间轴 (月份边界标「N 月」)。
 * - 折线与面积按基线分色: 基线之上红 (--bull), 之下绿 (--bear); 面积只填到基线。
 * - 十字光标吸附到当日真实点 (纵线 + 横线 + 轴上价格/日期气泡); 浮层给日期 · 净值 · 当日 · 累计 · 相对基线差额,
 *   静止时停在最新一点旁, 位置按「盖住曲线最少」挑。
 * - 顶部读数行固定给最新一日的「当日」「累计」两个口径 + 窗口内最大回撤与当前回撤 (只按本窗口算, 不是全程)。
 * - 按容器真实像素宽度绘制 (不靠 viewBox 拉伸)。
 */
export function EquityCurve({ points, base }: { points: EquityPoint[]; base: EquityBase }) {
  const [hover, setHover] = useState<number | null>(null)
  const [boxRef, W] = useWidth<HTMLDivElement>()
  const last = points.length - 1
  const compact = W < COMPACT_BELOW
  const H = compact ? H_COMPACT : H_DESKTOP
  const tipBox = compact ? TIP_COMPACT : TIP
  const baseWord = base.kind === 'principal' ? '本金' : '窗口起点'
  // 「累计」只在基线是真实本金时成立; 退回窗口起点时改叫「窗口内」, 不让人当成开户以来
  const cumWord = base.kind === 'principal' ? '累计' : '窗口内'
  const diffWord = base.kind === 'principal' ? '较本金' : '较起点'

  const g = useMemo(() => buildGeom(points, base.value, W, H), [points, base.value, W, H])
  const dd = useMemo(() => windowDrawdown(points.map(p => p.nav)), [points])
  // 窗口切换后旧的悬停下标可能越界
  const hv = hover != null && hover <= last ? hover : null

  const shown = hv ?? last
  const statOf = (i: number) => {
    const cur = points[i]
    const prev = i > 0 ? points[i - 1] : null
    return {
      cur,
      dayRet: prev && prev.nav > 0 ? cur.nav / prev.nav - 1 : null,
      cumRet: base.value > 0 ? cur.nav / base.value - 1 : 0,
      diff: cur.nav - base.value,
    }
  }
  const latest = statOf(last)
  const s = statOf(shown)
  const tip = placeTooltip(g.xy[shown], tipBox, g.plot, g.xy)
  const { plot } = g
  const baseClamped = Math.min(Math.max(g.baseY, plot.t), plot.b)
  const sideColor = (v: number) => (v >= base.value ? UP : DOWN)
  // 轴上气泡/基线胶囊附近的刻度文字让位 (网格线保留)
  const busyYs = [baseClamped, g.xy[shown][1]]
  const tickHidden = (y: number) => busyYs.some(b => Math.abs(b - y) < 14)
  const xLabelHidden = (x: number) => hv != null && Math.abs(g.xy[hv][0] - x) < 40
  // 基线文字放在最新点的另一侧, 避免压住收尾一段曲线; 下方贴住时间轴时翻到上方 (手机图矮时常见)
  const baseWordY = baseLabelY(g.baseY, plot, points[last].nav >= base.value)
  const pickIndex = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect()
    if (!(r.width > 0)) return null
    const x = clientX - r.left
    if (x < plot.l || x > plot.r) return null
    const i = points.length === 1 ? 0 : Math.round((x - g.xy[0][0]) / g.slot)
    return Math.min(Math.max(i, 0), last)
  }
  const onPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const i = pickIndex(e.clientX, e.currentTarget)
    if (i != null) setHover(i)
  }

  return (
    <div ref={boxRef}>
      <div data-equity-readout className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[11px] tabular-nums">
        <span className="text-secondary">{`最新 ${latest.cur.date.slice(5)}`}</span>
        <span className="text-[13px] font-medium text-foreground">{fmtUsd(latest.cur.nav)}</span>
        <span className="text-secondary">
          当日 <span className={latest.dayRet == null ? 'text-secondary' : tone(latest.dayRet)}>{latest.dayRet == null ? '—' : fmtPct(latest.dayRet)}</span>
        </span>
        <span className="text-secondary">
          {cumWord} <span className={tone(latest.cumRet)}>{fmtPct(latest.cumRet)}</span>
        </span>
        <span data-equity-dd className="text-secondary md:ml-auto"
          title={dd.max < 0 ? `${points[dd.peakIdx].date.slice(5)} → ${points[dd.troughIdx].date.slice(5)}` : undefined}>
          窗口内最大回撤 <span className="text-foreground">{fmtDd(dd.max)}</span>
        </span>
        <span data-equity-dd-current className="text-secondary">
          当前回撤 <span className="text-foreground">{fmtDd(dd.current)}</span>
        </span>
      </div>

      <div className="relative">
        <svg
          data-equity-curve
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full touch-pan-y select-none"
          role="img"
          aria-label={`净值曲线，${points.length} 个交易日`}
          onMouseLeave={() => setHover(null)}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id="equity-fill-up" gradientUnits="userSpaceOnUse" x1="0" y1={plot.t} x2="0" y2={baseClamped}>
              <stop offset="0%" stopColor={UP} stopOpacity="0.26" />
              <stop offset="100%" stopColor={UP} stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="equity-fill-down" gradientUnits="userSpaceOnUse" x1="0" y1={baseClamped} x2="0" y2={plot.b}>
              <stop offset="0%" stopColor={DOWN} stopOpacity="0.03" />
              <stop offset="100%" stopColor={DOWN} stopOpacity="0.26" />
            </linearGradient>
            <clipPath id="equity-clip-up"><rect x={0} y={0} width={W} height={baseClamped} /></clipPath>
            <clipPath id="equity-clip-down"><rect x={0} y={baseClamped} width={W} height={Math.max(0, H - baseClamped)} /></clipPath>
          </defs>

          {/* 水平网格 + 右侧价格刻度 */}
          {g.ticks.map(t => (
            <g key={t.v}>
              <line data-equity-grid x1={plot.l} x2={plot.r} y1={t.y} y2={t.y} stroke={GRID} strokeWidth={1} />
              {!tickHidden(t.y) && (
                <text data-equity-ytick x={plot.r + 8} y={t.y} dominantBaseline="middle" fontSize={11} fill={AXIS_TEXT} className="tabular-nums">
                  {t.text}
                </text>
              )}
            </g>
          ))}
          {/* 底部时间轴: 轴线 + 刻度短线 + 标签; 月份边界加一条虚竖线 */}
          <line x1={plot.l} x2={plot.r} y1={plot.b + 0.5} y2={plot.b + 0.5} stroke={GRID} strokeWidth={1} />
          {g.labels.map(l => (
            <g key={points[l.i].date}>
              <line x1={g.xy[l.i][0]} x2={g.xy[l.i][0]} y1={plot.b} y2={plot.b + 4} stroke={GRID} strokeWidth={1} />
              {l.month && <line data-equity-month-grid x1={g.xy[l.i][0]} x2={g.xy[l.i][0]} y1={plot.t} y2={plot.b} stroke={GRID} strokeWidth={1} strokeDasharray="2 3" />}
              <text
                data-equity-label
                x={l.x}
                y={plot.b + TIME_LABEL_DY}
                textAnchor="middle"
                fontSize={11}
                fill={AXIS_TEXT}
                fontWeight={l.month ? 600 : undefined}
                className="tabular-nums"
                opacity={xLabelHidden(l.x) ? 0 : 1}
              >
                {l.text}
              </text>
            </g>
          ))}

          {/* 面积: 基线上红、下绿, 只填到基线 */}
          <path data-equity-area-up d={g.area} fill="url(#equity-fill-up)" clipPath="url(#equity-clip-up)" />
          <path data-equity-area-down d={g.area} fill="url(#equity-fill-down)" clipPath="url(#equity-clip-down)" />

          {/* 基线 (虚线) + 右侧标签: 叫法在图内右端、金额在价格轴的虚线胶囊里 */}
          <line
            data-equity-baseline
            x1={plot.l}
            x2={plot.r}
            y1={g.baseY}
            y2={g.baseY}
            stroke={AXIS_TEXT}
            strokeOpacity={0.75}
            strokeDasharray="6 4"
            strokeWidth={1}
          />
          <rect x={plot.r + 2} y={g.baseY - 9} width={g.axisW - 4} height={18} rx={3} fill="hsl(var(--elevated))" stroke={AXIS_TEXT} strokeOpacity={0.5} strokeDasharray="3 2" />
          <text data-equity-baseline-label fontSize={11} fill={AXIS_TEXT} className="tabular-nums">
            <tspan x={plot.r - 10} y={baseWordY} textAnchor="end">{`${baseWord} `}</tspan>
            <tspan x={plot.r + 8} y={g.baseY + 4} fill="hsl(var(--fg-primary))">{fmtUsd(base.value)}</tspan>
          </text>

          {/* 折线: 同一条路径按基线裁成上红下绿两段 */}
          <path data-equity-line d={g.line} fill="none" stroke={UP} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" clipPath="url(#equity-clip-up)" />
          <path data-equity-line-down d={g.line} fill="none" stroke={DOWN} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" clipPath="url(#equity-clip-down)" />

          {/* 十字光标: 吸附到当日真实点 */}
          {hv != null && (
            <g data-equity-crosshair pointerEvents="none">
              <line x1={g.xy[hv][0]} x2={g.xy[hv][0]} y1={plot.t} y2={plot.b} stroke={AXIS_TEXT} strokeOpacity={0.55} strokeDasharray="1 3" strokeLinecap="round" strokeWidth={1.25} />
              <line x1={plot.l} x2={plot.r} y1={g.xy[hv][1]} y2={g.xy[hv][1]} stroke={AXIS_TEXT} strokeOpacity={0.55} strokeDasharray="1 3" strokeLinecap="round" strokeWidth={1.25} />
            </g>
          )}

          {/* 每个交易日一个真实顶点; 点密 (间距 < 14px) 时常态只留高亮点 */}
          {g.xy.map(([px, py], i) => {
            const strong = i === shown
            const c = sideColor(points[i].nav)
            return (
              <circle
                key={points[i].date}
                data-equity-point
                data-active={strong || undefined}
                cx={px}
                cy={py}
                r={strong ? 4 : g.slot >= 14 ? 2 : 0}
                fill={strong ? c : 'hsl(var(--surface))'}
                stroke={c}
                strokeWidth={strong ? 2 : 1.25}
              />
            )
          })}

          {/* 价格轴气泡: 悬停=光标处净值, 静止=最新净值 (按基线分色) */}
          <g data-equity-price-tag pointerEvents="none">
            <rect x={plot.r + 2} y={g.xy[shown][1] - 9} width={g.axisW - 4} height={18} rx={3}
              fill={hv != null ? 'hsl(var(--fg-primary))' : sideColor(points[last].nav)} />
            <text x={plot.r + 8} y={g.xy[shown][1] + 4} fontSize={11} fontWeight={600} fill="hsl(var(--surface))" className="tabular-nums">
              {fmtUsd(points[shown].nav)}
            </text>
          </g>
          {/* 时间轴日期气泡 */}
          {hv != null && (() => {
            const w = 44
            const x = Math.min(Math.max(g.xy[hv][0] - w / 2, plot.l), plot.r - w)
            return (
              <g data-equity-date-tag pointerEvents="none">
                <rect x={x} y={plot.b + 3} width={w} height={17} rx={3} fill="hsl(var(--fg-primary))" />
                <text x={x + w / 2} y={plot.b + 15} textAnchor="middle" fontSize={11} fontWeight={600} fill="hsl(var(--surface))" className="tabular-nums">
                  {points[hv].date.slice(5)}
                </text>
              </g>
            )
          })()}

          {/* 命中区: 每个交易日一条竖带 */}
          {g.xy.map(([px], i) => {
            const x0 = Math.max(plot.l, px - g.slot / 2)
            return (
              <rect
                key={`hit-${points[i].date}`}
                data-equity-hit={i}
                x={x0}
                y={0}
                width={Math.max(1, Math.min(g.slot, plot.r - x0))}
                height={plot.b}
                fill="transparent"
                onMouseOver={() => setHover(i)}
              />
            )
          })}
        </svg>

        {/* 静止态若找不到不压线的位置就不显示 (读数行已有最新值); 悬停时总显示 */}
        {(hv != null || tip.covered === 0) && <div
          data-equity-tooltip
          className="pointer-events-none absolute whitespace-nowrap rounded-md border border-border bg-surface px-2.5 py-1.5 text-[11px] leading-4 tabular-nums shadow-sm"
          style={{ left: tip.x, top: tip.y, width: tipBox.w }}
        >
          <div className="flex items-center justify-between gap-2 text-secondary">
            <span>{s.cur.date}</span>
            <span>{hv == null ? '最新' : '日终'}</span>
          </div>
          <div className={compact ? 'grid grid-cols-2 gap-x-3' : undefined}>
            <div className="flex justify-between gap-1"><span className="text-secondary">净值</span><span className="font-medium text-foreground">{fmtUsd(s.cur.nav)}</span></div>
            <div className="flex justify-between gap-1"><span className="text-secondary">当日</span><span className={s.dayRet == null ? 'text-secondary' : tone(s.dayRet)}>{s.dayRet == null ? '—' : fmtPct(s.dayRet)}</span></div>
            <div className="flex justify-between gap-1"><span className="text-secondary">{cumWord}</span><span className={tone(s.cumRet)}>{fmtPct(s.cumRet)}</span></div>
            <div className="flex justify-between gap-1"><span className="text-secondary">{diffWord}</span><span className={tone(s.diff)}>{fmtSignedUsd(s.diff)}</span></div>
          </div>
        </div>}
      </div>
    </div>
  )
}
