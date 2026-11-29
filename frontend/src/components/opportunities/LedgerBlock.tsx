/** 机会页「策略账本」(P1-B1 五个档位): 按 在用 / 观察 / 待定 / 冷冻 / 复活 分组。
 * 数据 = 板 meta.ledger (strategy_ledger.ledger_for 在当前 regime 的切片), 与出卡同源 (ledger_for_day 板/簿同源)。
 * 待定 / 冷冻 = 不出卡: 除颜色外有图标 + 「不出卡」文字 + 虚线左边, 一眼可辨。
 * 区间: #11 已合入 main (2faa44e), 后端切片 (strategy_ledger._cell_view) 带 ci_low / ci_high, 按全表同一刻度画区间条;
 *   历史旧簿没有这两个字段时显示「区间未返回」, 条宽不变, 不错位。单独合 #10 (不含 #11) 时区间也显示未返回。
 * 行高 (2026-11-29 Todo #20): 数据行 = 区间条 22px + 上下各 2px = 26px, 分组头 20px, 表头单行 24px, 区间刻度移到表底;
 *   手机 < md 改两行式 (不横向滚动)。
 * 列宽 (2026-11-29 Todo #22): 策略列宽 = clamp(当前各行实测最大名宽 + 20, 140, 260), 「95% 区间」列不设宽 = 吃剩余宽度,
 *   区间条宽 = 该列内容宽 (≥ CI_MIN_W)。容器不够时先保区间列 ≥ CI_COL_MIN, 策略名允许截断 (title 悬停看全名)。
 * 条宽 (2026-11-30 Todo #24): 条宽由 ledgerCiW 用「容器宽 − 策略列 − 定宽列 − pr-2」直接算, 不再量表底刻度格 ——
 *   旧做法先量 (策略列 = 首帧默认 200) 后改宽 (名宽到位 → 236), 刻度格变窄后没有重量 (后台标签加载等不再触发重排的路径),
 *   1440×900 条 482 / 列内容 446, 越出 36px。
 *   table-fixed 的 <col> 不认 clamp()/calc(% − px) (Chrome 实测按自动列平分), 所以策略列宽由 ledgerCols 算出写进 style.width。
 *   名宽用 canvas measureText 量 (纯测量不动布局, 不会「改宽 → 再量宽」循环)。 */
import type { SwingBoardsPayload } from '@/lib/api'
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { CI_MIN_W, CiAxis, CiBar, useContentWidth } from '@/components/opportunities/CiBar'
import { SIDE_ARROW } from '@/components/opportunities/terms'
import { ciScale, fR, LEDGER_TIERS, ledgerOf, ledgerRows, TIER_ICON, TIER_OFF } from '@/components/opportunities/p1'

const STATUS_NOTE: Record<string, string> = {
  disabled: '账本开关关闭 · 档位一律按在用 · 分数取回放汇总',
  unavailable: '本月无复核记录 · 全部规则按待定处理 · 今日不出卡',
}
const TIER_CHIP: Record<string, string> = {
  在用: 'bg-accent/10 text-accent dark:text-blue-300', 复活: 'bg-accent/10 text-accent dark:text-blue-300',
  观察: 'bg-elevated text-foreground', 待定: 'border border-dashed border-warning/70 text-warning', 冷冻: 'border border-dashed border-warning/70 text-warning',
}
/** 手机两行式区间条宽 = 第 2、3 轨 124 + gap 4 + 48 = 176 (定宽轨道, 与 M_ROW 一致); 也是容器未量到 (jsdom / 首帧前) 时的回退 (各布局里最窄的一档, 不会溢出)。
 *  每行与表底刻度同一个宽度, 0 基准同一横坐标。 */
export const CI_MOBILE_W = 124 + 4 + 48
/** 策略列宽 = clamp(实测最大名宽 + NAME_PAD, STRAT_MIN, STRAT_MAX)。真实规则最长名 platform_consolidation_breakout
 *  (600 13px Inter) 浏览器实测 206.1px → 207 + 20 + 2 = 229 (见 docs/ui-shots/README.md「Todo #22」)。260 = 绝对封顶, 防超长名把区间列挤没。 */
export const STRAT_MIN = 140
export const STRAT_MAX = 260
/** 名宽未量到 (jsdom / 首帧前) 时的策略列宽 */
export const STRAT_W = 200
/** 策略名格左右内边距 pl-3 + pr-2 */
export const NAME_PAD = 12 + 8
/** canvas measureText 与 DOM 排版的取整差 (实测 scrollWidth 比 canvas 宽至多 2px) */
export const NAME_SLACK = 2
/** 定宽列: 方向 64 + 滚动超额 76 + 样本 n 56 + 档位 96 (与 colgroup 一致) */
export const FIXED_W = 64 + 76 + 56 + 96
/** 区间列下限 = 条宽下限 + pr-2 (区间格 pl-0, 去掉 td 默认 1px 左内边距) */
export const CI_COL_MIN = CI_MIN_W + 8
/** 桌面表最小宽 (md 以上; 与 md:min-w-[640px] 一致) */
export const TABLE_MIN = 640
/** 策略列宽: 想要 = clamp(nameW + NAME_PAD, STRAT_MIN, STRAT_MAX) (nameW 未量到 → STRAT_W);
 *  容器不够时先保区间列 ≥ CI_COL_MIN, 余下给策略列 —— 1280 视口容器 654 → 162, 名宽 > 142 的会截断, 由 title 兜底。
 *  区间列不设宽, table-fixed 把剩余宽度全给它。 */
export function ledgerCols(containerW: number, nameW = 0): { strat: number; want: number } {
  const want = nameW > 0 ? Math.min(STRAT_MAX, Math.max(STRAT_MIN, Math.ceil(nameW) + NAME_PAD + NAME_SLACK)) : STRAT_W
  if (!(containerW > 0)) return { strat: want, want }
  return { strat: Math.max(0, Math.min(want, Math.max(containerW, TABLE_MIN) - FIXED_W - CI_COL_MIN)), want }
}
/** 区间条宽 (Todo #24): 与 ledgerCols 同一口径直接算, 不量格子 (消掉「先量后改宽」竞态, 只依赖容器宽与策略列宽两个输入)。
 *  桌面 (≥ md, table 轨道): 区间列 = max(容器宽, TABLE_MIN) − 策略列 − FIXED_W, 条宽 = 区间列 − pr-2 8, 下限 CI_MIN_W;
 *  手机 (< md, 两行式 grid): 定宽轨道 CI_MOBILE_W; 容器未量到: CI_MOBILE_W。 */
export function ledgerCiW(containerW: number, strat: number, desktop: boolean): number {
  if (!desktop || !(containerW > 0)) return CI_MOBILE_W
  return Math.max(CI_MIN_W, Math.max(containerW, TABLE_MIN) - strat - FIXED_W - 8)
}
/** ≥ md (768) = table 轨道; 无 matchMedia (jsdom) 按桌面 */
const MD_MQ = '(min-width: 768px)'
const subMd = (cb: () => void) => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const m = window.matchMedia(MD_MQ)
  m.addEventListener?.('change', cb)
  return () => m.removeEventListener?.('change', cb)
}
const isMd = () => typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia(MD_MQ).matches
/** 一组文字在 el 的字体下的最大渲染宽 (canvas measureText)。getComputedStyle().font 在 Chrome 常为空串, 必须分项拼; 无 canvas (jsdom) 时 0 */
export function maxTextWidth(el: Element, texts: string[]): number {
  const cx = document.createElement('canvas').getContext?.('2d')
  if (!cx) return 0
  const cs = getComputedStyle(el)
  cx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  return texts.reduce((m, t) => Math.max(m, cx.measureText(t).width), 0)
}
/** 手机 (< md) 两行式: 行 1 = 策略名 | 方向 | 档位; 行 2 = 超额 | 区间条 | n. 表头 / 表底刻度用同一套轨道, 390 宽不横滚 */
const M_ROW = 'max-md:grid max-md:grid-cols-[48px_124px_48px_minmax(0,1fr)] max-md:items-center max-md:gap-x-1 max-md:px-3'
const toneR = (v: number | null) => (v == null || Math.abs(v) < 0.005 ? 'text-foreground' : v > 0 ? 'text-bull dark:text-red-400' : 'text-bear')

export function LedgerBlock({ swing, names }: { swing: SwingBoardsPayload | null | undefined; names: Map<string, string> }) {
  const l = ledgerOf(swing)
  const rows = ledgerRows(l, names)
  const sc = ciScale(rows.flatMap((r) => [r.excess, r.lo, r.hi]))
  const groups = LEDGER_TIERS.map((t) => ({ t, rows: rows.filter((r) => r.tier === t) })).filter((g) => g.rows.length > 0)
  const other = rows.filter((r) => !(LEDGER_TIERS as string[]).includes(r.tier))
  if (other.length) groups.push({ t: other[0].tier as never, rows: other })
  const [wrapRef, wrapW] = useContentWidth<HTMLDivElement>()
  const desktop = useSyncExternalStore(subMd, isMd, () => true)
  const tableRef = useRef<HTMLTableElement>(null)
  const [nameW, setNameW] = useState(0)
  const nameKey = rows.map((r) => r.name).join('\u0001')
  useLayoutEffect(() => {
    const td = tableRef.current?.querySelector('[data-ledger-name]')
    if (!td || !(wrapW > 0)) return  // 未布局 (jsdom / display:none) 不量, 按 STRAT_W
    setNameW(maxTextWidth(td, nameKey.split('\u0001')))
  }, [nameKey, wrapW])
  const { strat } = ledgerCols(wrapW, nameW)
  const ciW = ledgerCiW(wrapW, strat, desktop)
  return (
    <section data-ledger="" className="mb-3 min-w-0 overflow-hidden rounded-card border border-border bg-surface">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2.5">
        <h2 className="shrink-0 text-[14px] font-semibold text-foreground">策略账本</h2>
        <span data-ledger-count={rows.length} className="text-[13px] font-semibold tabular-nums text-secondary">{rows.length}</span>
        {LEDGER_TIERS.map((t) => {
          const n = rows.filter((r) => r.tier === t).length
          return n ? <span key={t} data-ledger-tier-count={t} className={`rounded-[4px] px-1.5 text-[11px] font-medium leading-5 ${TIER_CHIP[t]}`}>{`${TIER_ICON[t]} ${t} ${n}`}</span> : null
        })}
        <span className="ml-auto text-right text-[12px] tabular-nums text-muted">
          {l ? `${l.month ?? ''} 复核 · ${l.regime ?? '—'}格 · 收缩 k=${l.k ?? '—'} · 超额 = 比 4h 门内随便挑每笔多出的 R` : ''}
        </span>
      </div>
      {!l ? <div data-ledger-empty="" className="px-3 pb-3 text-[13px] text-muted">机会板未返回账本切片</div> : <>
        {STATUS_NOTE[l.status] && <div data-ledger-status={l.status} className="mx-3 mb-2 rounded-btn border border-warning/50 bg-warning/10 px-2.5 py-1.5 text-[12px] font-semibold text-warning">{STATUS_NOTE[l.status]}</div>}
        {rows.length === 0 ? <div data-ledger-empty="" className="px-3 pb-3 text-[13px] text-muted">账本切片无规则</div> : (
          <div ref={wrapRef} className="overflow-x-auto">
            <table ref={tableRef} className="w-full table-fixed text-xs max-md:block md:min-w-[640px]" data-ledger-table="">
              <colgroup><col data-ledger-col="strategy" data-name-w={nameW ? nameW.toFixed(1) : undefined} style={{ width: strat }} /><col className="w-[64px]" /><col className="w-[76px]" /><col data-ledger-col="ci" /><col className="w-[56px]" /><col className="w-[96px]" /></colgroup>
              <thead className="max-md:block"><tr className={`border-b border-border text-[11px] leading-4 text-secondary ${M_ROW}`}>
                <th className="py-1 pl-3 text-left font-medium max-md:hidden">策略</th><th className="py-1 text-left font-medium max-md:hidden">方向</th>
                <th className="py-1 pr-2 text-right font-medium max-md:col-start-1 max-md:pr-0 max-md:text-left">滚动超额</th>
                <th className="py-1 pr-2 text-left font-medium max-md:col-span-2 max-md:col-start-2 max-md:pr-0" title="95% 区间 · 全表同一刻度 · 刻度见表底">95% 区间</th>
                <th className="py-1 pr-2 text-right font-medium max-md:col-start-4 max-md:pr-0">样本 n</th><th className="py-1 pr-3 text-left font-medium max-md:hidden">档位</th>
              </tr></thead>
              {groups.map((g) => (
                <tbody key={g.t} data-ledger-group={g.t} className="max-md:block">
                  <tr className="max-md:block"><td colSpan={6} className="bg-elevated/70 px-3 py-0.5 text-[11px] font-semibold leading-4 text-secondary max-md:block">
                    {`${TIER_ICON[g.t] ?? ''} ${g.t} ${g.rows.length}${TIER_OFF.has(g.t) ? ' · 不出卡' : ''}`}</td></tr>
                  {g.rows.map((r) => {
                    const off = TIER_OFF.has(r.tier)
                    return (
                      <tr key={r.key} data-ledger-row={r.key} data-tier={r.tier}
                        className={`border-b border-border/60 last:border-b-0 ${M_ROW} max-md:py-1 ${off ? 'shadow-[inset_3px_0_0_hsl(var(--warning))]' : ''}`}>
                        <td data-ledger-name="" className={`truncate py-0.5 pl-3 pr-2 text-[13px] font-semibold max-md:col-span-2 max-md:col-start-1 max-md:row-start-1 max-md:whitespace-normal max-md:break-words max-md:px-0 ${off ? 'text-secondary line-through decoration-warning/70' : 'text-foreground'}`} title={r.name === r.rule ? r.name : `${r.name} · ${r.rule}`}>{r.name}</td>
                        <td className="whitespace-nowrap py-0.5 text-[12px] text-secondary max-md:col-start-3 max-md:row-start-1">{SIDE_ARROW[r.side]}</td>
                        <td className={`whitespace-nowrap py-0.5 pr-2 text-right text-[13px] font-semibold tabular-nums max-md:col-start-1 max-md:row-start-2 max-md:pr-0 max-md:text-left ${toneR(r.excess)}`}>{fR(r.excess)}</td>
                        <td className="py-0.5 pl-0 pr-2 max-md:col-span-2 max-md:col-start-2 max-md:row-start-2 max-md:pr-0"><CiBar v={r.excess} lo={r.lo} hi={r.hi} min={sc.min} max={sc.max} width={ciW} dim={off} /></td>
                        <td className="whitespace-nowrap py-0.5 pr-2 text-right tabular-nums text-foreground max-md:col-start-4 max-md:row-start-2 max-md:pr-0"><span className="text-secondary md:hidden">{'n '}</span>{r.n ?? '—'}</td>
                        <td className="py-0.5 pr-3 max-md:col-start-4 max-md:row-start-1 max-md:justify-self-end max-md:pr-0"><span data-tier-chip={r.tier} className={`inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-[4px] px-1.5 text-[11px] font-semibold leading-none ${TIER_CHIP[r.tier] ?? 'bg-elevated text-secondary'}`}>
                          <span aria-hidden="true">{TIER_ICON[r.tier] ?? '·'}</span>{off ? `${r.tier}·不出卡` : r.tier}</span></td>
                      </tr>
                    )
                  })}
                </tbody>
              ))}
              {/* 区间刻度放表底 (像图表 x 轴): 表头单行, 刻度仍与每行 0 基准同一横坐标 */}
              <tfoot className="max-md:block"><tr data-ledger-axis="" className={`border-t border-border ${M_ROW}`}>
                <td colSpan={3} className="max-md:hidden" />
                <td data-ledger-axis-cell="" className="pb-0.5 pl-0 pr-2 pt-1 max-md:col-span-2 max-md:col-start-2 max-md:pr-0"><CiAxis min={sc.min} max={sc.max} width={ciW} /></td>
                <td colSpan={2} className="max-md:hidden" />
              </tr></tfoot>
            </table>
            <div data-ledger-legend="" className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 text-[11px] leading-4 text-secondary">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><i className="inline-block h-2 w-3 rounded-sm bg-accent" />区间整体 &gt; 0</span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><i className="inline-block h-2 w-3 rounded-sm" style={{ background: 'repeating-linear-gradient(45deg, hsl(var(--warning)) 0 2px, transparent 2px 4px)' }} />跨 0 的负段 · 不显著</span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><i className="inline-block h-2 w-3 rounded-sm bg-bear" />区间整体 &lt; 0</span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><i className="inline-block h-3 w-[2px] bg-foreground/75" />0 基准 · 全表同一刻度</span>
            </div>
          </div>
        )}
      </>}
    </section>
  )
}
