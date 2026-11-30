// @vitest-environment jsdom
/** Todo #25 守门: 机会页「今日机会 / 持仓」改固定槽位扫描行, 盘中异动不再等高拉伸。
 *  真浏览器几何 (同组行高差 0、拉齐空白 0、决策槽无裁字、归因展开行高不变、雷达短组空白 ≤ 1px、390 无横向溢出)
 *  见 docs/ui-shots/compare/25-geometry.json (探针 docs/ui-shots/tools/probe25.py); jsdom 没有布局引擎,
 *  这里锁住产生这些几何的契约 (行轨道定高、格子结构与可选事实无关、浮层不进行内、雷达不用 auto-rows-fr)。 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { OppRadarView, RadarBlip } from '@/lib/api'
import { BoardCards, HoldCards, ROW, SCAN } from './Cards'
import { RADAR_BODY, RADAR_CARD, RADAR_GRID } from './Desk'
import { CARDS, swingWith } from './__fixtures__/p1'
import { OPP } from './__fixtures__/p1scenes'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
// 测试环境不处理 CSS (?raw 拿到空串), 直接读源文件
const css = readFileSync(resolve(__dirname, '../../index.css'), 'utf8')
let root: Root
let host: HTMLDivElement
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })
const render = async (el: React.ReactNode) => { await act(async () => { root.render(el) }) }
const $$ = (s: string) => [...host.querySelectorAll(s)] as HTMLElement[]
/** CSS 里某个选择器块的正文 (第一处) */
const block = (src: string, sel: string) => { const i = src.indexOf(`${sel} {`); return i < 0 ? '' : src.slice(i, src.indexOf('}', i)) }
/** 一行的「格子」结构: 网格区 (oc-xx) 的有序列表, 透过 display: contents 的包装层 */
const cells = (row: Element) => [...row.querySelectorAll(':scope > *, :scope > .contents > *')]
  .map((e) => (e.className.match(/\boc-(id|kd|px|st|fx|sz|rl|ac)\b/) ?? [])[1]).filter(Boolean)

it('扫描行契约: 列表不是卡片网格 (无 auto-rows-fr / min-h 硬撑 / 半列轨道), 行 = .opp-row, 行轨道在 CSS 里定高', async () => {
  expect(SCAN).toContain('opp-scan')
  for (const k of ['auto-rows-fr', 'grid-template-columns', '--card-min', 'min-h-']) expect(SCAN).not.toContain(k)
  expect(ROW).toContain('opp-row')
  expect(ROW).not.toMatch(/min-h-\[|h-\[|first:border-t-0/)   // 首行不能少边线 (实测曾 52 vs 53px)
  await render(<BoardCards swing={swingWith([CARDS.t0, CARDS.t0b, CARDS.observe, CARDS.t1])} quotes={{}} quotesAt={null} model={new Map()} ctx={{}} nav={100000} onOpen={() => {}} />)
  for (const g of $$('[data-board-grid], [data-observe-grid]')) {
    expect(g.className).toBe(SCAN)
    expect(g.hasAttribute('data-grid-fill')).toBe(false)          // 不再走 FillGrid 等高网格
  }
  for (const r of $$('[data-board-card]')) expect(r.className.startsWith(ROW)).toBe(true)
  // 行轨道三档都定高、列宽定宽 (每行是独立网格, max-content 会让各行列线错开): 手机 20+20+20+36, 480–760 20+20+36, ≥ 760 20+20
  expect(css).toContain('.opp-scan { container-type: inline-size; }')
  const phone = block(css, '.opp-row')
  expect(phone).toContain('grid-template-rows: 20px 20px 20px 36px')
  expect(phone).toContain('grid-template-columns: 76px minmax(0, 1fr) 120px')
  const mid = block(css.slice(css.indexOf('@container (min-width: 480px)')), '  .opp-row')
  expect(mid).toContain('grid-template-rows: 20px 20px 36px')
  expect(mid).toContain('grid-template-columns: minmax(0, 1fr) 100px 120px')
  const wide = block(css.slice(css.indexOf('@container (min-width: 760px)')), '  .opp-row')
  expect(wide).toContain('grid-template-rows: 20px 20px;')
  expect(wide).toContain('grid-template-columns: 60px 76px 108px minmax(0, 1fr) 72px 100px 40px')
  for (const b of [phone, mid, wide]) expect(b).not.toMatch(/max-content|auto\b/)
  const oc = block(css, '.opp-row .oc')
  for (const k of ['overflow: hidden', 'white-space: nowrap', 'height: 100%']) expect(oc).toContain(k)
  // Todo #30: 价格尺格的行盒 = 行轨 (手机 18+18 = 36 预算, ≥ 760 20+20); 行盒比行轨高会每行向下溢出 (曾 leading-5 20px vs 18px 轨 → 2px 重叠)
  const rl = block(css, '.opp-row .oc-rl')
  expect(rl).toContain('grid-template-rows: 18px 18px')
  expect(rl).toContain('line-height: 18px')
  const rlWide = block(css.slice(css.indexOf('@container (min-width: 760px)')), '  .opp-row .oc-rl')
  expect(rlWide).toContain('grid-template-rows: 20px 20px')
  expect(rlWide).toContain('line-height: 20px')
  expect(block(css, '[data-fact-rest]')).toContain('clip-path: inset(50%)')   // 读屏文字整棵子树不绘制 (Todo #30)
})

it('详略一致: 可选事实再多, 每行的格子结构都一样; 提示槽只露一条, 其余进 +N (DOM 里在, 悬停看全)', async () => {
  const bare = { ...CARDS.t0, symbol: 'AAA', card_id: 'AAA', timing_tier: undefined, headwind: false }
  const busy = { ...CARDS.t0b, symbol: 'BBB', card_id: 'BBB', headwind: true }
  const model = new Map<string, 'long' | 'short'>([['BBB', 'long']])   // 策略做空、模型看涨 → 模型反向
  await render(<BoardCards swing={swingWith([bare, busy])} quotes={{}} quotesAt={null} model={model}
    ctx={{ BBB: { earnings: { date: '2026-12-02', timing: 'amc' } } }} nav={100000} onOpen={() => {}} />)
  const [a, b] = ['AAA', 'BBB'].map((s) => host.querySelector(`[data-board-card="${s}"]`)!)
  expect(cells(a)).toEqual(['id', 'kd', 'px', 'st', 'fx', 'sz', 'rl', 'ac'])
  expect(cells(b)).toEqual(cells(a))
  expect(a.querySelector('[data-fact-slot]')!.getAttribute('data-fact-slot')).toBe('0')   // 没有事实 = 空槽, 不收行
  const fx = b.querySelector('[data-fact-slot]')!
  expect(fx.getAttribute('data-fact-slot')).toBe('4')                                        // 财报 / 模型反向 / 逆风 / 跨日有效
  expect(fx.querySelector(':scope > .contents [data-card-earn]')!.textContent).toBe('财报 12-02')  // 优先级最高的那条上屏
  expect(fx.querySelector('[data-fact-more]')!.textContent).toBe('+3')
  expect(fx.querySelector('[data-fact-rest]')!.className).toBe('sr-only')                   // 读屏可读 (不是 display: none)
  expect(fx.querySelector('[data-fact-rest]')!.textContent).toBe('模型反向，逆风，跨日有效')
  expect(document.querySelector('[data-fact-panel]')).toBeNull()                            // 不点 = 不出浮层
  expect(fx.getAttribute('title')).toBe('财报 12-02 · 模型反向 · 逆风 · 跨日有效')
  // 决策信息都在主层: 代码 / 方向 / 现价 / 进场状态 / 止损与目标 / 股数 / 形态
  const t = b.textContent!
  for (const k of ['BBB', '↓ 做空', '等进场', '止损亏', '目标赚', '40 股']) expect(t).toContain(k)
  expect(b.querySelector('[data-ruler-stop]')!.textContent).toMatch(/^止损 /)
  expect(b.querySelector('[data-card-kind]')).not.toBeNull()
})

it('归因: 展开是挂在 body 的浮层 (role=dialog, 焦点移入, Esc 收起焦点归还), 行内结构与 class 不变 (不把整组拉高); 再点收起', async () => {
  await render(<BoardCards swing={swingWith([CARDS.t0b])} quotes={{}} quotesAt={null} model={new Map()} ctx={{}} nav={null} onOpen={() => {}} />)
  const row = host.querySelector('[data-board-card="AMD"]')!
  const before = { html: cells(row).join(), cls: row.className, n: row.querySelectorAll('*').length }
  const btn = row.querySelector('[data-attr-toggle="AMD"]') as HTMLElement
  await act(async () => { btn.click() })
  const panel = document.querySelector('[data-attr-panel="AMD"]') as HTMLElement
  expect(panel).not.toBeNull()
  expect(row.contains(panel)).toBe(false)
  expect(panel.parentElement).toBe(document.body)
  expect(panel.className).toContain('fixed')
  expect({ html: cells(row).join(), cls: row.className, n: row.querySelectorAll('*').length }).toEqual(before)
  expect(panel.getAttribute('role')).toBe('dialog')
  expect(document.activeElement).toBe(panel)                                                // 打开: 焦点移进浮层
  await act(async () => { (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })   // 从获焦的浮层发出 (真实路径)
  expect(document.querySelector('[data-attr-panel="AMD"]')).toBeNull()
  expect(document.activeElement).toBe(btn)                                                  // Esc 收起: 焦点回到按钮
  await act(async () => { btn.click() })
  expect(document.querySelector('[data-attr-panel="AMD"]')).not.toBeNull()
  await act(async () => { btn.click() })
  expect(document.querySelector('[data-attr-panel="AMD"]')).toBeNull()
})

it('+N 是按钮: 点开 (触屏可用) = body 里的浮层列出全部提示, 行内结构不变, 点击不冒泡到行 (不开个股预览); Esc 收起焦点归还', async () => {
  const busy = { ...CARDS.t0b, symbol: 'BBB', card_id: 'BBB', headwind: true }
  const opened: string[] = []
  await render(<BoardCards swing={swingWith([busy])} quotes={{}} quotesAt={null} model={new Map([['BBB', 'long' as const]])}
    ctx={{ BBB: { earnings: { date: '2026-12-02', timing: 'amc' } } }} nav={null} onOpen={(s) => opened.push(s)} />)
  const row = host.querySelector('[data-board-card="BBB"]')!
  const before = { html: cells(row).join(), cls: row.className, n: row.querySelectorAll('*').length }
  const more = row.querySelector('[data-fact-more]') as HTMLButtonElement
  expect(more.tagName).toBe('BUTTON')
  expect(more.getAttribute('aria-expanded')).toBe('false')
  await act(async () => { more.click() })
  const panel = document.querySelector('[data-fact-panel]') as HTMLElement
  expect(panel.parentElement).toBe(document.body)
  expect(row.contains(panel)).toBe(false)
  expect(panel.className).toContain('fixed')
  expect([...panel.querySelectorAll('[data-fact-item]')].map((e) => e.textContent)).toEqual(['财报 12-02', '模型反向', '逆风', '跨日有效'])
  expect(more.getAttribute('aria-expanded')).toBe('true')
  expect(document.activeElement).toBe(panel)
  expect(opened).toEqual([])
  expect({ html: cells(row).join(), cls: row.className, n: row.querySelectorAll('*').length }).toEqual(before)
  await act(async () => { (panel.firstElementChild as HTMLElement).click() })                // 浮层里点击也不开预览
  expect(opened).toEqual([])
  await act(async () => { (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })   // 从获焦的浮层发出 (真实路径)
  expect(document.querySelector('[data-fact-panel]')).toBeNull()
  expect(document.activeElement).toBe(more)
})

it('持仓警示优先: 同时「移出自选 · 周四开盘平仓」与「已跌破止损」时, 状态格写动作, 提示格第一条是「已跌破止损」(不被收进 +N)', async () => {
  const base = OPP.full.radar_view! as OppRadarView
  const arm = base.blips[0] as RadarBlip & { hold: NonNullable<RadarBlip['hold']> }
  const coin = { ...arm, symbol: 'COIN', side: 'long' as const,
    hold: { ...arm.hold, exit_code: 'exit_watch_removed' as const, exit_open_day: '2026-11-26', avg: 220, stop_now: 215, stop_initial: 215, target: 240, price: 210.33 } }
  await render(<HoldCards view={{ ...base, blips: [coin] }} quotes={{}} quotesAt={null} model={new Map()} onOpen={() => {}} />)
  const row = host.querySelector('[data-hold="COIN"]')!
  expect(row.querySelector('.oc-st span')!.textContent).toBe('周四开盘平仓')
  const fx = row.querySelector('[data-fact-slot]')!
  expect(fx.querySelector(':scope > .contents')!.textContent).toBe('已跌破止损')
  expect(fx.querySelector('[data-fact-more]')!.textContent).toBe('+1')
  expect(fx.querySelector('[data-fact-rest]')!.textContent).toBe('移出自选')
  await act(async () => { (fx.querySelector('[data-fact-more]') as HTMLElement).click() })
  expect([...document.querySelectorAll('[data-fact-panel] [data-fact-item]')].map((e) => e.textContent)).toEqual(['已跌破止损', '移出自选'])
})

it('持仓: 同一行模板; 「原因 · 动作」型提醒状态槽只写动作, 原因进提示槽; 全部提醒仍在 data-hold-tags 里', async () => {
  const base = OPP.full.radar_view! as OppRadarView
  const arm = base.blips[0] as RadarBlip & { hold: NonNullable<RadarBlip['hold']> }
  const view: OppRadarView = { ...base, blips: [
    arm,
    { ...arm, symbol: 'COIN', hold: { ...arm.hold, exit_code: 'exit_watch_removed', exit_open_day: '2026-11-26', stop_moved: true, stop_initial: 230 } },
  ] }
  await render(<HoldCards view={view} quotes={{}} quotesAt={null} model={new Map()} onOpen={() => {}} />)
  const [arm0, coin] = ['ARM', 'COIN'].map((s) => host.querySelector(`[data-hold="${s}"]`)!)
  expect(cells(arm0)).toEqual(['id', 'kd', 'px', 'st', 'fx', 'sz', 'rl', 'ac'])
  expect(cells(coin)).toEqual(cells(arm0))
  expect(host.querySelector('[data-hold-grid]')!.className).toBe(SCAN)
  const st = coin.querySelector('.oc-st')!
  expect(st.querySelector('span')!.textContent).toBe('周四开盘平仓')                        // 动作不被省略号吃掉
  expect(st.getAttribute('title')).toContain('移出自选 · 周四开盘平仓')
  expect(coin.querySelector('[data-hold-tags]')!.textContent).toContain('移出自选')
  expect(coin.querySelector('[data-stop-initial]')!.textContent).toBe('原止损 230.00')
  expect(coin.querySelector('[data-ruler-stop]')!.textContent).toBe('止损 228.27')
  // 「第 N 天」三档都常显 (手机档状态格 = 两列宽, 动作 + 天数放得下; 实测见 25-geometry.json)
  expect(coin.querySelector('[data-hold-days]')!.textContent).toBe('第 2 天 / 最多 5')
  // 价格条只与止损价 / 目标价同行, 金额在下一行 (金额再长也不吃条宽)
  const [top, bottom] = [...coin.querySelector('[data-ruler]')!.children]
  expect(top.querySelector('[data-ruler-stop]') && top.querySelector('[data-ruler-bar]') && top.querySelector('[data-ruler-target]')).toBeTruthy()
  expect(bottom.querySelector('[data-ruler-loss]') && bottom.querySelector('[data-ruler-gain]')).toBeTruthy()
  expect(bottom.querySelector('[data-ruler-bar]')).toBeNull()
})

it('盘中异动: 不再 auto-rows-fr 等高 (短组不被拉高); 每组限高 + 卡内滚动 + 滚动条常显; 栏数按区块宽度切, 不按视口', () => {
  expect(RADAR_GRID).not.toContain('auto-rows-fr')
  expect(RADAR_GRID).not.toMatch(/(^|\s)(md|lg|xl|2xl):(grid-cols|columns)-/)              // 右栏 340px 里不能被视口断点切成两条窄栏
  expect(RADAR_GRID).toContain('radar-cols')
  expect(css).toContain('.radar-flow { container-type: inline-size; }')
  const q = css.slice(css.indexOf('@container (min-width: 640px)'))
  expect(block(q, '  .radar-cols')).toContain('columns: 2')
  for (const k of ['max-h-[400px]', 'overflow-hidden', 'break-inside-avoid', 'flex-col', 'min-h-0']) expect(RADAR_CARD).toContain(k)
  for (const k of ['overflow-y-auto', 'min-h-0', 'flex-1', 'scroll-y-visible']) expect(RADAR_BODY).toContain(k)
})
