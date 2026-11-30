"""Todo #25 几何探针: 机会页今日机会 / 持仓 / 盘中异动四组「同组高差 · 卡内空白 · 折行 · 两栏高差 · 雷达短组空白」。
离线 mock (拦截 /api/**, 同 probe20 的做法), 夹具 = p1scenes 的 full 场景 + 混杂的可选事实 (财报 / 模型反向 / 参考级)
+ 4 笔持仓 (提醒标签有多有少) + 盘中异动四组长短悬殊 (高开低开 14 行 / 开盘量 5 / 盘中走强 1 / 共振 0)。
用法: python3 probe25.py <base_url> <scenes.json> <out_dir> [prefix]
"""
import copy
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE, SCENES, OUT = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
PREFIX = sys.argv[4] if len(sys.argv) > 4 else ''
OUT.mkdir(parents=True, exist_ok=True)
D = json.loads(SCENES.read_text(encoding='utf-8'))

desk = copy.deepcopy(D['OPP']['full'])
sw = desk['swing']
# 参考级多头 (被行情关) 一张, 让三组都出现
ref = copy.deepcopy(sw['short'][0])
ref.update({'symbol': 'INTC', 'side': 'long', 'card_id': 'INTC-long', 'grade': 'observe', 'blocked': 'observe_only', 'reference': True, 'verdict': None,
            'price': 24.1, 'close': 24.0, 'entry_zone': [23.6, 23.9], 'stop': 23.1, 'target': 25.2})
sw['long'].append(ref)
# 可选事实只落在部分卡上 (现实里就是这样): 财报 AMD / MU, 模型反向 NVDA / AVGO
desk['ctx'] = {'AMD': {'earnings': {'date': '2026-12-02', 'timing': 'amc'}}, 'MU': {'earnings': {'date': '2026-12-17', 'timing': 'amc'}}}


def lrow(s, side, i):
    return {'symbol': s, 'rank': i + 1, 'pct': 0.9, 'side': side, 'young': False, 'close': 100, 'atr': 3, 'spark': None, 'pre_pct': None, 'ref': 100,
            'stop': 95, 'qty': 10, 'earnings': None, 'tags': [], 'prev_rank': None}


desk['ls_rank'] = {'contract': 'ls-rank-v1', 'day': '2026-11-25', 'hold_until': '2026-11-28', 'as_of': '2026-11-25', 'made_at': None, 'model': 'm', 'trained_to': '2026-09-30',
                   'hold_days': 3, 'stop_atr': 2, 'risk_usd': 50, 'pre': None,
                   'backtest': {'period': '2024', 'long': {'mean_atr': 0.1, 'win': 0.5, 'rand': 0.4}, 'short': {'mean_atr': 0.1, 'win': 0.5, 'rand': 0.4}},
                   'long': [lrow(s, 'long', i) for i, s in enumerate(['NVDA', 'AVGO', 'PLTR', 'COIN', 'AAPL'])],
                   'short': [lrow(s, 'short', i) for i, s in enumerate(['RKLB', 'MSTR', 'INTC', 'CRCL', 'SNDK'])],
                   'all': [], 'settle': {'days': 0, 'check_days': 0, 'total': None, 'weeks': [], 'last': None}}
desk['ls_rank']['all'] = desk['ls_rank']['long'] + desk['ls_rank']['short']

# 持仓 4 笔: 提醒标签 0 / 1 / 2 / 3 个
arm = desk['radar_view']['blips'][0]


def hold(sym, side, avg, price, stop, target, **kw):
    b = copy.deepcopy(arm)
    b['symbol'], b['side'] = sym, side
    h = b['hold']
    h.update({'avg': avg, 'price': price, 'stop_now': stop, 'stop_initial': stop, 'target': target, 'qty': kw.pop('qty', 20)})
    h.update(kw)
    return b


desk['radar_view']['blips'] = [
    arm,
    hold('TSLA', 'long', 342.0, 336.4, 333.9, 362.0, stop_dist_atr=0.4, earnings={'date': '2026-12-01', 'timing': 'amc', 'reduce_day': '2026-11-30'}, day_n=3),
    hold('PLTR', 'long', 168.2, 181.5, 172.0, 190.0, stop_initial=160.5, stop_moved=True, day_n=4),
    hold('COIN', 'short', 262.0, 255.1, 271.0, 240.0, exit_code='exit_next_open', exit_open_day='2026-11-26', day_n=5),
]
gap_syms = ['NVDA', 'AMD', 'AVGO', 'MU', 'ORCL', 'TSLA', 'META', 'PLTR', 'COIN', 'MSTR', 'RKLB', 'SNDK', 'CRCL', 'LITE']
desk['gaps'] = {'at': '2026-11-25T09:00:00-05:00', 'live': False, 'threshold_pct': 3, 'checked': 24,
                'rows': [{'symbol': s, 'gap_pct': (4.8 - i * 0.7) if i % 2 == 0 else -(3.1 + i * 0.3), 'role': '持仓' if s in ('TSLA', 'PLTR') else None} for i, s in enumerate(gap_syms)]}


def orow(s, rank, rvol, pick):
    return {'symbol': s, 'rvol': rvol, 'dir': 1, 'open': 100, 'or_high': 102.4, 'or_low': 99.1, 'or_close': 101.8, 'prev_close': 98.7, 'gap_pct': 1.3,
            'or_chg_pct': 1.9, 'atr': 3.1, 'pick': pick, 'rank': rank, 'chg_now_pct': 2.4}


desk['radar'] = {'contract': 'open-radar-v1', 'today': '2026-11-25', 'ready_at': '09:51', 'pending': False,
                 'replay': {'period': '2024', 'hit': 0.6, 'other': 0.4, 'ctl_hit': 0.5, 'ctl_other': 0.4, 'after_0935_mean_pct': 0.3}, 'stats': None,
                 'day': '2026-11-25', 'is_today': True, 'at': '2026-11-25T09:51:00-05:00', 'eligible': 40,
                 'picks': [orow('LITE', 1, 3.4, True), orow('AAOI', 2, 2.8, True)], 'others': [orow('ARM', None, 1.6, False), orow('DELL', None, 1.4, False), orow('TSM', None, 1.2, False)],
                 'push': {'enabled': True, 'min_rvol': 2.5, 'today': None}}
desk['intraday'] = {'contract': 'intraday-v1', 'today': '2026-11-25', 'now': '2026-11-25T11:20:00-05:00',
                    'active': [{'contract': 'intraday-v1', 'card_id': 'i1', 'symbol': 'MRVL', 'side': 'long', 'day': '2026-11-25', 'check': '10:00', 'fired_at': '2026-11-25T10:00:00-05:00',
                                'slot': 1, 'entry_ref': 88.2, 'entry': 88.4, 'stop': 86.1, 'target': 93.0, 'risk': 2.3, 'stop_pct': 2.6, 'target_pct': 5.2, 'hold_days': 5,
                                'status': 'open', 'price': 89.9, 'day_n': 1}],
                    'history': [], 'stats': None, 'replay': {'n': 1, 'win': 0.5, 'mean_r': 0.1, 'ci_r': [0, 0.2], 'train_mean_r': 0.1, 'period': '2024', 'sig': 0},
                    'checks_today': [], 'next_check': '12:00', 'rule': {'min_chg': 2, 'min_rvol': 1.5, 'min_er': 0.4, 'min_above': 0.6, 'max_pull': 0.3, 'hold_days': 5, 'target_r': 2}}
desk['desk'] = {'contract': 'opp-desk-v1', 'regime': {'key': 'normal', 'spy': 0.31, 'qqq': 0.52, 'n': 24, 'up': 13, 'down': 11, 'up3': 2, 'chg': {}, 'at': '2026-11-25T11:20:00-05:00'},
                'resonance': [], 'shadow': {'rule': 'n>=2', 'n': 6, 'settled': 4, 'mean5': None, 'win5': None, 'since': None}}
D['OPP']['desk'] = desk

# 最挤: 每张卡都带 财报 + 模型反向 + 逆风 + 时效, 价格四位数 —— 行高必须与 desk 一样, 提示槽只露一条 + N
crowd = copy.deepcopy(desk)
for c in crowd['swing']['long'] + crowd['swing']['short']:
    c['headwind'] = True
    if c['symbol'] == 'AVGO':
        for k in ('price', 'close', 'stop', 'target'):
            c[k] = round(c[k] * 7.3, 2)
        c['entry_zone'] = [round(v * 7.3, 2) for v in c['entry_zone']]
all_syms = [c['symbol'] for c in crowd['swing']['long'] + crowd['swing']['short']]
crowd['ctx'] = {s: {'earnings': {'date': '2026-12-02', 'timing': 'amc'}} for s in all_syms}
crowd['ls_rank']['long'] = [lrow(s, 'long', i) for i, s in enumerate(c['symbol'] for c in crowd['swing']['short'])]
crowd['ls_rank']['short'] = [lrow(s, 'short', i) for i, s in enumerate(c['symbol'] for c in crowd['swing']['long'])]
for b in crowd['radar_view']['blips']:
    b['hold']['earnings'] = {'date': '2026-12-01', 'timing': 'amc', 'reduce_day': '2026-11-30'}
    b['hold']['exit_code'] = 'exit_watch_removed'
    b['hold']['exit_open_day'] = '2026-11-26'
D['OPP']['crowd'] = crowd

PLAN = [('crowd', 1440, 'dark'), ('crowd', 1280, 'dark'), ('crowd', 390, 'dark'), ('desk', 1180, 'dark'), ('desk', 1280, 'dark'), ('desk', 1440, 'dark'), ('desk', 1920, 'dark'), ('desk', 390, 'dark'),
        ('desk', 1440, 'light'), ('desk', 390, 'light'), ('two', 1440, 'dark'), ('sparse', 1440, 'dark')]
ONLY = set(filter(None, os.environ.get('ONLY', '').split(',')))

MEASURE = r"""() => {
  const R = (el) => el.getBoundingClientRect()
  const vis = (e) => { const r = R(e); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'contents' }
  const de = document.documentElement
  const out = { docOverflowX: de.scrollWidth - de.clientWidth }
  // 卡 / 行内「为拉齐留下的空白」= 实际高 − 自然高 (去掉网格拉伸与 min-height 后内容撑出的高)。
  // 旧卡的空白在价格尺与脚注之间 (脚注 mt-auto), 只量卡底会漏掉, 所以按自然高算。
  const blank = (c) => {
    const h = R(c).height
    const keep = [c.style.alignSelf, c.style.minHeight, c.style.height, c.style.maxHeight]
    c.style.alignSelf = 'start'; c.style.minHeight = '0'; c.style.height = 'auto'; c.style.maxHeight = 'none'
    const nat = R(c).height
    ;[c.style.alignSelf, c.style.minHeight, c.style.height, c.style.maxHeight] = keep
    return +(h - nat).toFixed(1)
  }
  const wrapOf = (box) => { if (!box) return false; const tops = [...box.querySelectorAll(':scope > *, :scope > [data-card-timing] > *')].filter(vis).map(k => Math.round(R(k).top)); return tops.length > 0 && Math.max(...tops) - Math.min(...tops) > 8 }
  // 手机端按钮有透明 ::after 补足 36px 点击区 (index.css), 不占布局, 但会撑大 scrollWidth: 量裁字时先关掉
  const tt = document.createElement('style'); tt.textContent = 'main button::after{content:none!important}'; document.head.appendChild(tt)
  const GROUPS = [['board', '[data-board-grid]'], ['observe', '[data-observe-grid]'], ['reference', '[data-reference-grid]'], ['hold', '[data-hold-grid]']]
  out.groups = {}
  for (const [k, sel] of GROUPS) {
    const g = document.querySelector(sel); if (!g) continue
    const items = [...g.querySelectorAll('[data-board-card],[data-hold]')]
    const hs = items.map(c => +R(c).height.toFixed(1)), ws = items.map(c => +R(c).width.toFixed(1))
    const bl = items.map(blank)
    out.groups[k] = { n: items.length, cols: new Set(items.map(c => Math.round(R(c).left))).size, h: hs, hDiff: +(Math.max(...hs) - Math.min(...hs)).toFixed(1), w: [...new Set(ws)],
      blank: bl, blankMax: Math.max(...bl), stateWrap: items.filter(c => wrapOf(c.querySelector('[data-card-state],[data-hold-tags]'))).map(c => c.getAttribute('data-board-card') || c.getAttribute('data-hold')),
      footWrap: items.filter(c => wrapOf(c.querySelector('[data-card-foot]'))).map(c => c.getAttribute('data-board-card') || c.getAttribute('data-hold')),
      overflowX: items.filter(c => c.scrollWidth > c.clientWidth + 1).map(c => c.getAttribute('data-board-card') || c.getAttribute('data-hold')),
      // 扫描行: 固定格里有没有被裁掉的字 (提示槽按设计只露一条 + N, 也一并检查不被裁)
      clip: items.flatMap(c => [...c.querySelectorAll('.oc:not(.oc-ac), .oc:not(.oc-ac) *, .oc-rl > div > span')].filter(e => vis(e) && !e.closest('[data-fact-rest], .sr-only') && e.scrollWidth > e.clientWidth).map(e => (c.getAttribute('data-board-card') || c.getAttribute('data-hold')) + '@' + ((e.closest('.oc, .oc-rl')?.className.match(/oc-(id|kd|px|st|fx|sz|rl)/) || [])[1] || '?') + ':' + e.textContent.trim().slice(0, 18))),
      rowH: [...new Set(hs)],
      barEnds: [...new Set(items.map(c => { const b = c.querySelector('[data-ruler-bar]'); return b ? Math.round(R(b).left - R(c).left) + '..' + Math.round(R(c).right - R(b).right) : '-' }))] }
  }
  tt.remove()
  const main = document.querySelector('[data-opp-main]'), rail = document.querySelector('[data-opp-rail]')
  if (main && rail) { const a = R(main), b = R(rail); out.cols = { mainH: +a.height.toFixed(0), railH: +b.height.toFixed(0), diff: +(a.height - b.height).toFixed(0), side: Math.round(a.left) === Math.round(b.left) ? 'stacked' : 'two' } }
  out.radar = [...document.querySelectorAll('[data-col]')].map(c => {
    const body = c.querySelector('[data-col-body]'); const r = R(c)
    const cs = getComputedStyle(body)
    const content = [...body.children].reduce((s, k) => s + R(k).height, 0) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)
    return { k: c.getAttribute('data-col'), h: +r.height.toFixed(0), bodyH: body.clientHeight, contentH: +content.toFixed(0), blank: Math.max(0, +(body.clientHeight - content).toFixed(0)),
      scroll: body.scrollHeight > body.clientHeight + 1, visibleBar: body.classList.contains('scroll-y-visible'), top: Math.round(r.top), left: Math.round(r.left) }
  })
  return out
}"""


def payload(path, sc):
    if path == '/api/auth/status':
        return {'configured': True, 'authenticated': True}
    if path == '/api/settings':
        return {'onboarding_completed': True}
    if path == '/api/settings/setup-checklist':
        return {'items': [], 'summary': {'required_missing': [], 'recommended_missing': [], 'ready': True}, 'dismissed': True}
    if path == '/api/opportunities/page':
        return D['OPP'][sc]
    if path == '/api/opportunities/rules':
        return {'catalog': D['RULES_FULL']['catalog'], 'ruleset': {'version': 52, 'enabled': []}}
    if path == '/api/opportunities/asof/days':
        return {'today': '2026-11-25', 'days': []}
    if path.startswith('/api/opportunities/quotes'):
        return {'quotes': {}, 'at': None}
    return {'/api/alerts': {'alerts': [], 'total': 0}, '/api/analysis-menus': {'items': []}, '/api/custom-signals': {'signals': []},
            '/api/data/version': {'version': 'dev'}, '/api/intraday/indices': {'indices': [], 'quotes': {}},
            '/api/intraday/status': {'quote_age_ms': None, 'is_trading_hours': False, 'last_fetch_ms': None},
            '/api/pipeline/jobs': {'items': [], 'jobs': []}, '/api/settings/preferences': {}, '/api/settings/data-sources': {'sources': [], 'items': []},
            '/api/settings/capability-matrix': {'rows': [], 'items': []}, '/api/strategies': {'strategies': []}}.get(path)


def summary(m):
    s = []
    for k, g in m['groups'].items():
        s.append(f"{k}: n={g['n']} cols={g['cols']} w={g['w']} hDiff={g['hDiff']} h={sorted(set(g['h']))} blankMax={g['blankMax']} stateWrap={g['stateWrap']} footWrap={g['footWrap']} barEnds={g.get('barEnds')} ovX={g['overflowX']} clip(决策槽)={[x for x in g.get('clip', []) if '@fx:' not in x and '@kd:' not in x]} ellipsis(提示/形态槽)={[x for x in g.get('clip', []) if '@fx:' in x or '@kd:' in x]}")
    if m.get('cols'):
        s.append(f"cols: {m['cols']}")
    s.append('radar: ' + ' | '.join(f"{r['k']} h={r['h']} content={r['contentH']} blank={r['blank']} scroll={r['scroll']} bar={r['visibleBar']} @({r['left']},{r['top']})" for r in m['radar']))
    if m.get('attrOpen'):
        s.append(f"attrOpen: {m['attrOpen']}")
    return s


def run():
    res = {}
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path=os.environ.get('PW_CHROMIUM') or None)
        for sc, w, theme in PLAN:
            if ONLY and sc not in ONLY:
                continue
            mob = w == 390
            ctx = br.new_context(viewport={'width': w, 'height': 844 if mob else 900}, device_scale_factor=2 if mob else 1, locale='zh-CN')
            ctx.add_init_script("try{localStorage.setItem('tf-theme','%s')}catch(e){}" % theme)
            page = ctx.new_page()
            errs = []
            page.on('pageerror', lambda e, errs=errs: errs.append(str(e)))
            page.on('console', lambda m, errs=errs: errs.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)

            def h(route, _req=None, sc=sc):
                path = route.request.url.split('://', 1)[1].split('/', 1)[1]
                if path.startswith('api/intraday/stream'):
                    return
                path = '/' + (path if path.startswith('api/opportunities/quotes') else path.split('?')[0])
                b = payload(path, sc)
                route.fulfill(status=200 if b is not None else 404, content_type='application/json', body=json.dumps(b if b is not None else {'detail': 'x'}, ensure_ascii=False))
            page.route('**/api/**', h)
            page.goto(BASE + '/', wait_until='domcontentloaded')
            page.wait_for_selector('[data-board]', timeout=20000)
            page.wait_for_timeout(800)
            page.add_style_tag(content='html,body,#root,#root>div{height:auto!important;min-height:0!important;overflow:visible!important}main{height:auto!important;overflow:visible!important}')
            page.wait_for_timeout(300)
            name = f'{PREFIX}{sc}-{w}-{theme}'
            m = page.evaluate(MEASURE)
            m['errs'] = errs
            page.screenshot(path=str(OUT / f'{name}.png'), full_page=True)
            for sel, tag in (('[data-board]', 'board'), ('[data-holdings]', 'hold'), ('[data-radar-section]', 'radar')):
                if page.locator(sel).count():
                    page.locator(sel).first.screenshot(path=str(OUT / f'{name}-{tag}.png'))
            # 展开第一张卡的归因: 同组其他卡高度不得跟着变
            tg = page.locator('[data-attr-toggle]')
            if tg.count():
                tg.first.click()
                page.wait_for_timeout(250)
                m2 = page.evaluate(MEASURE)
                b0, b1 = m['groups'].get('board', {}), m2['groups'].get('board', {})
                m['attrOpen'] = {'boardH': b1.get('h'), 'changed': [i for i, (a, b) in enumerate(zip(b0.get('h', []), b1.get('h', []))) if abs(a - b) > 0.5],
                                 'panel': page.locator('[data-attr-panel]').count()}
                page.locator('[data-board]').first.screenshot(path=str(OUT / f'{name}-board-attr.png'))
            res[name] = m
            ctx.close()
        br.close()
    (OUT / f'{PREFIX}probe.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
    for k, v in res.items():
        print(k, 'ovX', v['docOverflowX'], 'errs', len(v['errs']))
        for line in summary(v):
            print('   ', line)
        if v['errs']:
            print('   ERRS', v['errs'][:3])


if __name__ == '__main__':
    run()
