/** 机会卡 P1-B2 字段的卡面呈现: 时效标记 (T0 跨日有效 / T1 盘中切换 + 锚定价) + 观察级徽章 + 可展开的逐条归因。
 * 字段契约以 docs/P1-B2-CARD-ATTRIBUTION.md 为准; 归因逐条列出参与打分的规则, 不只给总分。
 * Todo #25: 扫描行只有一个「提示」固定槽 —— 可选事实 (财报 / 模型反向 / 逆风 / 时效 / 观察级) 按优先级排, 槽里只露第一条,
 *   其余收进「+N」按钮: 点开 (触屏也能点) 是挂在 body 的小浮层列出全部提示; 收起的提示另有一份 sr-only 文字给读屏。
 *   归因同样是浮层。两种浮层都不改行高、不推下面的行。 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { SwingBoardCard } from '@/lib/api'
import { badge } from '@/components/ui/badge'
import { toast } from '@/components/Toast'
import { anchorText, fR, gateText, isObserve, isReference, REFERENCE_HINT, REFERENCE_LABEL, TIER_EN_ZH } from '@/components/opportunities/p1'

export const OBSERVE_HINT = '观察级不进纸面下单簿'

/** 一条可选事实: node = 上屏的徽章, text = 悬停汇总用的纯文字 */
export type Fact = { key: string; node: ReactNode; text: string }

/** 可收缩的徽章: 固定槽放不下时在徽章内省略 (…), 全文在 title; 放得下时与 badge() 外观一致 */
export function Chip({ cls, text, title, ...rest }: { cls: string; text: string; title?: string } & Record<`data-${string}`, string | undefined>) {
  return (
    <span {...rest} title={title ?? text} className={cls} style={{ flexShrink: 1, minWidth: 0, maxWidth: '100%' }}>
      <span className="min-w-0 truncate">{text}</span>
    </span>
  )
}

/** 机会卡的时效 / 观察级 / 逆风事实, 按优先级排 (逆风 > 盘中切换 > 锚定价 > 跨日有效 > 观察级 / 参考级) */
export function timingFacts(c: SwingBoardCard): Fact[] {
  const out: Fact[] = []
  if (c.headwind) out.push({ key: 'headwind', text: '逆风', node: <Chip data-headwind="" cls={badge('warn')} text="逆风" title="盘中切换后这个方向上限为 0 · 未成交卡排到后面" /> })
  if (c.timing_tier === 'T1') {
    out.push({ key: 't1', text: '⚡ 盘中切换', node: <Chip data-timing="T1" cls={badge('warn')} text="⚡ 盘中切换" title={c.t1 ? `${c.t1.from ?? ''} → ${c.t1.to ?? ''} · 有效至 ${c.t1.valid_until ?? '—'}` : undefined} /> })
    const a = anchorText(c.t1)
    out.push({ key: 'anchor', text: a, node: <span data-anchor="" className="min-w-0 truncate text-[12px] tabular-nums text-secondary">{a}</span> })
  } else if (c.timing_tier === 'T0') out.push({ key: 't0', text: '跨日有效', node: <Chip data-timing="T0" cls={badge('status')} text="跨日有效" /> })
  if (isReference(c)) out.push({ key: 'ref', text: REFERENCE_LABEL, node: <Chip data-reference-badge="" cls={badge('limit')} text={REFERENCE_LABEL} title={REFERENCE_HINT} /> })
  else if (isObserve(c)) {
    const t = c.timing_tier === 'T1' ? '观察级·不进纸面下单' : '观察级'
    out.push({ key: 'obs', text: t, node: <Chip data-observe-badge="" cls={badge('limit')} text={t} /> })
  }
  return out
}

type PopAt = { top?: number; bottom?: number; left: number; right: number; width: number; maxH: number }

/** 行内按钮触发的浮层 (挂 body 的 position: fixed): 贴按钮右对齐, 下方放不下且上方更宽时翻到按钮上方;
 * 页面滚动 / 改窗口大小时跟着按钮重新定位 (不收起: 点击时浏览器把按钮滚进视口也会触发 scroll); 点外面 / Esc 收起。
 * 打开时焦点移进浮层 (role=dialog), Esc 收起后焦点回到触发按钮。
 * 必须挂 body: 扫描行外层 .opp-scan 是 container (自带 layout containment = fixed 子元素的包含块), 留在行内会被区块 overflow-hidden 裁掉。 */
function usePopover(maxW: number, minH: number) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<PopAt | null>(null)
  const place = () => {
    if (!btn.current || typeof window === 'undefined') return
    const r = btn.current.getBoundingClientRect()
    const vw = window.innerWidth || maxW + 16, vh = window.innerHeight || 600
    const width = Math.min(maxW, vw - 16)
    const left = Math.max(8, Math.min(r.right - width, vw - width - 8))
    const right = Math.max(8, vw - r.right)
    const below = vh - r.bottom - 12, above = r.top - 12
    if (below < minH && above > below) setAt({ bottom: vh - r.top + 4, left, right, width, maxH: Math.max(80, above) })
    else setAt({ top: r.bottom + 4, left, right, width, maxH: Math.max(80, below) })
  }
  useLayoutEffect(() => { if (open) place() }, [open])
  useEffect(() => {
    if (!open) return
    panel.current?.focus({ preventScroll: true })
    const down = (e: MouseEvent | TouchEvent) => { if (!panel.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    document.addEventListener('mousedown', down)
    document.addEventListener('touchstart', down)
    // 捕获阶段挂在 window: 浮层自身的 onKeyDown 会 stopPropagation (防止冒泡到行), 冒泡阶段的 document 监听收不到 Esc
    window.addEventListener('keydown', key, true)
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('touchstart', down)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open])
  /** fit = 宽度随内容 (右缘对齐按钮, 封顶 maxW); 否则定宽 */
  const style = (fallbackW: number, fit = false) => (!at ? { width: fallbackW }
    : fit ? { top: at.top, bottom: at.bottom, right: at.right, maxWidth: at.width, maxHeight: at.maxH }
      : { top: at.top, bottom: at.bottom, left: at.left, width: at.width, maxHeight: at.maxH })
  return { open, setOpen, btn, panel, at, style }
}

const STOP = { onClick: (e: { stopPropagation: () => void }) => e.stopPropagation(), onKeyDown: (e: { stopPropagation: () => void }) => e.stopPropagation() }
const FACT_W = 240

/** 「提示」固定槽: 露第一条, 其余进 +N 按钮 —— 点开 (鼠标 / 触屏 / 键盘) 是浮层列出全部提示; 悬停槽位同样有全文 (title)。
 * 收起的提示另放一份 sr-only (读屏可读, 不占行内位置); 没有事实时留空槽 (行高不变)。 */
export function FactSlot({ facts, className = '', ...rest }: { facts: Fact[]; className?: string } & Record<`data-${string}`, string | undefined>) {
  const [first, ...more] = facts
  const all = facts.map((f) => f.text).join(' · ')
  const pop = usePopover(FACT_W, 120)
  return (
    <span {...rest} data-fact-slot={facts.length} title={all || undefined} className={`oc oc-fx !gap-1 ${className}`}>
      {first && <span className="contents">{first.node}</span>}
      {more.length > 0 && <span className="contents" {...STOP}>
        <button ref={pop.btn} type="button" data-fact-more={more.length} aria-expanded={pop.open} aria-haspopup="dialog" aria-label={`另有 ${more.length} 条提示`}
          onClick={() => pop.setOpen((v) => !v)}
          className="ml-auto shrink-0 rounded-chip bg-elevated px-[3px] text-[11px] font-medium leading-5 text-secondary hover:text-foreground">{`+${more.length}`}</button>
        {/* 读屏文字 (Todo #30): 子节点用普通行内包装 (不再 display: contents), 保留 data-* 钩子与读屏内容;
         * index.css 另给 [data-fact-rest] 加 clip-path: inset(50%), 子孙的绘制一律被 1×1 框裁掉 */}
        <span data-fact-rest="" className="sr-only">{more.map((f, i) => <span key={f.key}>{i > 0 && '，'}{f.node}</span>)}</span>
        {pop.open && typeof document !== 'undefined' && createPortal(
          <div ref={pop.panel} data-fact-panel="" role="dialog" aria-label="全部提示" tabIndex={-1} {...STOP} style={pop.style(FACT_W, true)}
            className="fixed z-50 flex w-max flex-col items-start gap-1 overflow-y-auto whitespace-nowrap rounded-btn border border-secondary/40 bg-surface px-2.5 py-2 text-[12px] shadow-lg outline-none">
            {facts.map((f) => <span key={f.key} data-fact-item={f.key} className="flex max-w-full">{f.node}</span>)}
          </div>,
          document.body,
        )}
      </span>}
    </span>
  )
}

/** 观察级卡的下单按钮: 点了只提示, 不进下单链 */
export function ObserveOrderButton({ symbol, hint = OBSERVE_HINT }: { symbol: string; hint?: string }) {
  return (
    <button type="button" data-observe-order={symbol} title={hint}
      onClick={(e) => { e.stopPropagation(); toast(`${symbol} · ${hint}`, 'error') }}
      onKeyDown={(e) => e.stopPropagation()}
      className="inline-flex h-5 shrink-0 items-center rounded-btn border border-dashed border-secondary/70 px-1.5 text-[12px] font-medium text-secondary hover:text-foreground">
      下单
    </button>
  )
}

const PANEL_W = 420

/** 归因: 按钮在行内, 展开是浮层 (usePopover: 挂 body、位置不够时翻到上方、点外面 / Esc 收起、焦点移入与归还), 不改行高、不推下面的行。 */
export function AttrToggle({ c, names }: { c: SwingBoardCard; names: Map<string, string> }) {
  const { open, setOpen, btn, panel, style } = usePopover(PANEL_W, 160)
  const sc = c.score_components
  const has = !!sc || !!c.gate_id || c.regime_state !== undefined
  if (!has) return null
  return (
    <span className="contents" {...STOP}>
      <button ref={btn} type="button" data-attr-toggle={c.symbol} aria-expanded={open} title={sc ? `${sc.rules.length} 条规则` : undefined} onClick={() => setOpen((v) => !v)}
        className="whitespace-nowrap text-[12px] font-medium leading-5 text-accent hover:underline dark:text-blue-400">{open ? '归因 ▴' : '归因 ▾'}</button>
      {open && typeof document !== 'undefined' && createPortal(
        <div ref={panel} data-attr-panel={c.symbol} role="dialog" aria-label={`${c.symbol} 归因`} tabIndex={-1} {...STOP} style={style(PANEL_W)}
          className="fixed z-50 overflow-y-auto whitespace-normal rounded-btn border border-border bg-surface px-2.5 py-2 text-left text-[12px] shadow-lg outline-none">
          {sc && sc.rules.length > 0 ? (
            <table className="w-full table-fixed tabular-nums">
              <thead><tr className="text-[11px] text-muted">
                <th className="text-left font-medium">规则</th><th className="w-[52px] text-left font-medium">档位</th>
                <th className="w-[38px] text-right font-medium">n</th><th className="w-[56px] text-right font-medium">超额</th><th className="w-[58px] text-right font-medium">收缩分</th>
              </tr></thead>
              <tbody>
                {sc.rules.map((r) => (
                  <tr key={r.strategy} data-attr-rule={r.strategy}>
                    <td className="truncate pr-1 text-foreground" title={r.strategy}>{names.get(`${r.strategy}|${c.side}`) ?? names.get(r.strategy) ?? r.strategy}</td>
                    <td className="text-secondary">{TIER_EN_ZH[r.tier] ?? r.tier}</td>
                    <td className="text-right text-secondary">{r.n}</td>
                    <td className="text-right text-foreground">{fR(r.excess)}</td>
                    <td className="text-right font-semibold text-foreground">{fR(r.shrunk)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <div className="text-muted">无参与打分的规则</div>}
          {sc && <div data-attr-total="" className="mt-1 border-t border-border/60 pt-1 text-secondary">
            {`合计 ${fR(sc.total)} · k = ${sc.k} · 收缩分 = 超额 × n / (n + k)`}</div>}
          <div className="mt-0.5 text-secondary">{`市场状态 ${c.regime_state ?? '未提供'}`}</div>
          <div className="mt-0.5 break-all text-secondary" title={c.gate_id}>{`放行门 ${gateText(c.gate_id)}`}</div>
        </div>,
        document.body,
      )}
    </span>
  )
}
