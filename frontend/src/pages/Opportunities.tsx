/**
 * 机会页 (0.29.0 起一个请求 GET /api/opportunities/page 取齐整页, 某块失败只在那一块写读取失败)。
 * 0.41.0 (10-28 产品决策 「非显然档」): 一页作战台 —— 状态栏 (保留) + 大盘状态条 + 共振 + 四栏同屏 + 持仓。
 *   四栏顺序按大盘状态 (普涨 / 平常 / 普跌) 换; 共振卡只进影子账本。雷达图与页底引擎明细退役。
 * 0.51.0 (11-06 产品决策): 状态栏下 = 盘前判断 (08:35 ET 大盘三档) → 今日多空 (自选看多 5 / 看空 5), 再往下原样。
 *   状态变化由后端帧经 SSE 推送, 页面立即重取; 30/60 秒轮询保留作兜底。
 * 0.52.2 (11-06 产品决策选 A): 今日多空标为模型观察; 机会板独立; 共振与三个盘面引擎归入只记录雷达。
 * 2026-11-29 Todo #25: 今日机会 / 持仓改固定槽位扫描行; 盘中异动挪进右栏末尾 (平衡两栏高度, 不拉伸短栏)。
 * 2026-11-15 B 方案 (产品决策选定): 状态行 → 大盘方向置顶 → 左栏 今日机会 / 我的持仓 (价格尺卡片, 左亏右赚) ·
 *   右栏 账户名额 (次要) / 集中风险 / 模型打分 → 盘中异动四组完整列出。价格尺现价跟报价推送刷新。
 *   来源边界不变: 只有今日机会 (机会板) 进入模拟下单; 模型打分与盘中异动只作参考, 不合成分数、不改方向。
 */
import { lazy, Suspense, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Settings2 } from 'lucide-react'
import { RulesConsole } from '@/components/opportunities/RulesConsole'
import { StatusLine } from '@/components/opportunities/StatusRail'
import { COL_ORDER, RadarFull } from '@/components/opportunities/Desk'
import { LsRankEmpty, ModelCard } from '@/components/opportunities/LsRank'
import { MarketHero } from '@/components/opportunities/MarketHero'
import { BoardCards, HoldCards, modelSides } from '@/components/opportunities/Cards'
import { AccountCard, ConcRisk } from '@/components/opportunities/SideRail'
import { AutoCard } from '@/components/opportunities/AutoSelect'
import { AsOfView } from '@/components/opportunities/AsOfView'
import { RegimeBar } from '@/components/opportunities/RegimeBar'
import { LedgerBlock } from '@/components/opportunities/LedgerBlock'
import { regimeOf } from '@/components/opportunities/p1'
import { displayStrategyName } from '@/lib/strategyDisplay'
import { ACTIVE_PHASES, useOppPage, useOppQuotes } from '@/components/opportunities/useOppPage'
import { hm, md } from '@/components/opportunities/format'
import { badge } from '@/components/ui/badge'
import { api, type OppPagePayload, type SwingBoardsPayload } from '@/lib/api'

// 个股预览 (K 线 / 分时, 含 ~1MB ECharts) 只在点开后才需要: 懒加载, 不进首屏包。
const StockPreviewDialog = lazy(() => import('@/components/StockPreviewDialog').then((m) => ({ default: m.StockPreviewDialog })))

function SectionError({ name, err }: { name: string; err: string }) {
  return <div data-section-error={name} className="mb-3 rounded-card border border-dashed border-danger/40 px-3 py-3 text-xs text-danger">{`${name}读取失败 · ${err}`}</div>
}

/** 规则 id → 中文名 (账本 / 归因用): 板卡与历史卡的 strategies + 自动选策略行; 键 = id 与 id|side */
export function ruleNames(d: OppPagePayload | undefined): Map<string, string> {
  const m = new Map<string, string>()
  const put = (id: string, name: string, side?: string) => {
    if (!id || !name) return
    const n = displayStrategyName(name)
    if (side) m.set(`${id}|${side}`, n)
    if (!m.has(id)) m.set(id, n)
  }
  const sw = d?.swing
  for (const c of [...(sw?.long ?? []), ...(sw?.short ?? []), ...(sw?.history ?? [])]) for (const s of c.strategies ?? []) put(s.id, s.name, c.side)
  const au = d?.auto
  for (const r of [...(au?.picks?.long ?? []), ...(au?.picks?.short ?? []), ...(au?.bench ?? [])]) put(r.id, r.name, r.side)
  return m
}

/** 页头第二行: 数据时点 (信号日 / 机会板刷新) */
export function headMeta(sw: SwingBoardsPayload): string {
  return [sw.as_of ? `信号日 ${md(sw.as_of)}` : '', sw.refresh?.last_at ? `机会板刷新 ${hm(sw.refresh.last_at)}（北京）` : ''].filter(Boolean).join(' · ')
}

/** 2026-11-15 历史日回看: 页头日期选择 (默认今天; 只列有冻结文件的过去交易日) */
function AsOfPicker({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const q = useQuery({ queryKey: ['opportunities', 'asof-days'], queryFn: () => api.oppAsofDays(), staleTime: 600_000 })
  const days = [...(q.data?.days ?? [])].reverse()
  return (
    <select data-asof-picker aria-label="回看日期" title="回看那天页面上的冻结数据"
      className="shrink-0 rounded-input border border-border bg-surface px-1.5 py-0.5 text-xs tabular-nums text-foreground"
      value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">今天</option>
      {days.map((x) => <option key={x} value={x}>{x}</option>)}
    </select>
  )
}

function Head({ d, onGear, asof, onAsof }: { d: OppPagePayload | undefined; onGear: () => void; asof: string | null; onAsof: (v: string | null) => void }) {
  const sw = d?.swing
  return (
    <div data-head className="mb-3 flex items-center gap-2">
      <h1 className="shrink-0 text-lg font-semibold tracking-tight">机会</h1>
      <span className={badge('limit')} title="模拟账户 · 无真实下单">模拟</span>
      {asof ? <span data-asof-head className={badge('warn')}>{`回看 ${asof}`}</span>
        : sw && <span data-swing-head className="min-w-0 truncate text-xs tabular-nums text-muted">{headMeta(sw)}</span>}
      <span className="ml-auto" />
      <AsOfPicker value={asof} onChange={onAsof} />
      <button type="button" aria-label="规则" title="规则设置" data-gear onClick={onGear}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn text-secondary hover:bg-elevated hover:text-foreground max-md:h-11 max-md:w-11">
        <Settings2 className="h-[18px] w-[18px]" />
      </button>
    </div>
  )
}

export function Opportunities() {
  const [asof, setAsof] = useState<string | null>(null)
  const q = useOppPage(asof === null)
  const d = q.data
  const [open, setOpen] = useState<string | null>(null)
  // 地址带 ?rules=1 时直接打开规则设置 (策略页「入选策略」按钮跳过来)
  const [consoleOpen, setConsoleOpen] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('rules') === '1',
  )
  const errs = d?.errors ?? {}
  const view = d?.radar_view ?? null
  const desk = d?.desk ?? null
  const order = COL_ORDER[desk?.regime.key ?? 'normal']
  const res = useMemo(() => new Set((desk?.resonance ?? []).map((x) => x.symbol)), [desk])
  const model = useMemo(() => modelSides(d?.ls_rank), [d])
  const names = useMemo(() => ruleNames(d), [d])
  const nav = d?.themes?.nav ?? d?.swing?.equity ?? d?.ls_rank?.equity ?? null
  // 价格尺现价: 今日机会 / 持仓 / 盘中异动里出现的票, 盘前 / 开盘 / 盘中跟报价推送刷新
  const quoteSyms = useMemo(() => {
    if (!d) return []
    return [...[...(d.swing?.long ?? []), ...(d.swing?.short ?? [])].map((c) => c.symbol), ...(view?.blips ?? []).filter((b) => b.hold).map((b) => b.symbol),
      ...(d.gaps?.rows ?? []).map((r) => r.symbol), ...(d.radar?.is_today ? [...d.radar.picks, ...d.radar.others].map((r) => r.symbol) : []),
      ...(d.intraday?.active ?? []).map((c) => c.symbol), ...(desk?.resonance ?? []).map((x) => x.symbol)]
  }, [d, view, desk])
  const live = useOppQuotes(quoteSyms, !asof && ACTIVE_PHASES.has(d?.phase?.phase ?? ''))
  // 预览里左右切票顺序 = 今日机会 → 持仓 → 模型打分 → 盘中异动, 同票只出现一次
  const navList = useMemo(() => {
    if (!d) return []
    const seen = new Set<string>()
    const all = [...[...(d.swing?.long ?? []), ...(d.swing?.short ?? [])].filter((c) => c.state !== 'holding').map((c) => c.symbol),
      ...(view?.blips ?? []).filter((b) => b.hold).map((b) => b.symbol),
      ...(d.ls_rank?.long ?? []).map((r) => r.symbol), ...(d.ls_rank?.short ?? []).map((r) => r.symbol),
      ...(desk?.resonance ?? []).map((x) => x.symbol), ...(d.intraday?.active ?? []).map((c) => c.symbol), ...(d.radar?.picks ?? []).map((r) => r.symbol),
      ...(d.gaps?.rows ?? []).map((r) => r.symbol)]
    return all.filter((s) => !seen.has(s) && seen.add(s)).map((symbol) => ({ symbol }))
  }, [d, desk, view])
  const stale = !!(q.isError && d)
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 pb-24 md:px-6">
      <Head d={d} onGear={() => setConsoleOpen(true)} asof={asof} onAsof={setAsof} />
      {asof && <AsOfView day={asof} onOpen={setOpen} />}
      {!asof && q.isLoading && <div data-loading role="status" className="py-12 text-center text-sm text-muted">加载中</div>}
      {!asof && q.isError && !d && <div data-error className="py-6 text-sm text-danger">{(q.error as Error)?.message || '读取失败'}</div>}
      {!asof && stale && <div data-stale className="mb-2 rounded-btn border border-warning/40 bg-warning/10 px-3 py-1.5 text-xs font-semibold text-warning">{`刷新失败 · 当前为 ${hm(d!.generated_at)}（北京）的数据`}</div>}
      {d && !asof && (
        <>
          {view ? <StatusLine view={view} /> : <SectionError name="状态栏" err={errs.radar_view ?? errs.swing ?? '无数据'} />}
          <RegimeBar regime={regimeOf(d.swing)} clockEt={view?.clock.et} tradingDay={view?.clock.trading_day} />
          <MarketHero mood={d.mood} desk={desk} moodError={errs.mood} deskError={errs.desk} />
          <div data-opp-grid className="grid items-start gap-x-3 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div data-opp-main className="min-w-0">
              <BoardCards swing={d.swing} error={errs.swing} quotes={live.quotes} quotesAt={live.at} model={model} ctx={d.ctx ?? {}} nav={nav} onOpen={setOpen} names={names} />
              {!errs.swing && <LedgerBlock swing={d.swing} names={names} />}
              {view && <HoldCards view={view} swing={d.swing} quotes={live.quotes} quotesAt={live.at} model={model} onOpen={setOpen} />}
            </div>
            <aside data-opp-rail className="min-w-0">
              {view && <AccountCard view={view} nav={nav} />}
              {errs.themes ? <SectionError name="集中风险" err={errs.themes} /> : d.themes ? <ConcRisk t={d.themes} /> : null}
              {errs.auto ? <SectionError name="入选策略" err={errs.auto} /> : d.auto ? <AutoCard v={d.auto} onOpen={() => setConsoleOpen(true)} /> : null}
              {errs.ls_rank ? <SectionError name="模型打分" err={errs.ls_rank} /> : d.ls_rank ? <ModelCard d={d.ls_rank} onOpen={setOpen} /> : <LsRankEmpty />}
              {/* Todo #25: 盘中异动（仅参考）从通栏挪进右栏末尾 —— 左栏改扫描行后实测 1440 左栏 1254px / 右栏 465px，右栏下方大片空。 */}
              {/* 只换位置不拉伸；< xl 右栏落到主栏下方，盘中异动仍在页尾。 */}
              <RadarFull order={order} onOpen={setOpen} desk={desk}
                d={{ gaps: d.gaps, radar: d.radar, intraday: d.intraday, view, errors: errs, chg: desk?.regime.chg ?? {}, quotes: live.quotes, res }} />
            </aside>
          </div>
        </>
      )}
      {open && (
        <Suspense fallback={null}>
          <StockPreviewDialog symbol={open} onClose={() => setOpen(null)} navList={navList.length ? navList : [{ symbol: open }]} onNavigate={setOpen} />
        </Suspense>
      )}
      {consoleOpen && <RulesConsole settings={d?.settings ?? null} auto={d?.auto ?? null} onClose={() => setConsoleOpen(false)} />}
    </div>
  )
}
