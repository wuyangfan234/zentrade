"""Todo #20 几何探针: 机会页账本行高 / 卡片高宽 / 390 溢出. 离线 mock (同 docs/ui-shots/tools/shoot.py 的拦截法).
用法: python3 probe.py <base_url> <scenes.json> <out_dir> [prefix]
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

# 最挤的卡: full 场景 + 每张卡财报 + 模型反向 (ls_rank 反方向) + T1/观察级 (full 自带)
crowd = copy.deepcopy(D['OPP']['full'])
syms = [c['symbol'] for c in crowd['swing']['long'] + crowd['swing']['short']]
crowd['ctx'] = {s: {'earnings': {'date': '2026-11-27', 'timing': 'amc'}} for s in syms}
def row(s, side, i):
    return {'symbol': s, 'rank': i + 1, 'pct': 0.9, 'side': side, 'young': False, 'close': 100, 'atr': 3, 'spark': None, 'pre_pct': None, 'ref': 100,
            'stop': 95, 'qty': 10, 'earnings': None, 'tags': [], 'prev_rank': None}
longs = {c['symbol'] for c in crowd['swing']['long']}
crowd['ls_rank'] = {'contract': 'ls-rank-v1', 'day': '2026-11-25', 'hold_until': '2026-11-28', 'as_of': '2026-11-25', 'made_at': None, 'model': 'm', 'trained_to': '2026-09-30',
                    'hold_days': 3, 'stop_atr': 2, 'risk_usd': 50, 'pre': None,
                    'backtest': {'period': '2024', 'long': {'mean_atr': 0.1, 'win': 0.5, 'rand': 0.4}, 'short': {'mean_atr': 0.1, 'win': 0.5, 'rand': 0.4}},
                    'long': [row(s, 'long', i) for i, s in enumerate(syms) if s not in longs],
                    'short': [row(s, 'short', i) for i, s in enumerate(syms) if s in longs],
                    'all': [], 'settle': {'days': 0, 'check_days': 0, 'total': None, 'weeks': [], 'last': None}}
crowd['ls_rank']['all'] = crowd['ls_rank']['long'] + crowd['ls_rank']['short']
D['OPP']['crowd'] = crowd

PLAN = [  # (scene, width, theme)
    ('full', 1280, 'dark'), ('full', 1440, 'dark'), ('full', 1920, 'dark'), ('full', 390, 'dark'),
    ('full', 1440, 'light'), ('full', 390, 'light'),
    ('crowd', 1280, 'dark'), ('crowd', 1440, 'dark'), ('crowd', 1920, 'dark'), ('crowd', 390, 'dark'),
    ('two', 1440, 'dark'), ('two', 1920, 'dark'), ('sparse', 1440, 'dark'), ('sparse', 1920, 'dark'), ('four', 1920, 'dark'),
    ('ci', 1440, 'dark'), ('ci', 390, 'dark'), ('ci', 1440, 'light'), ('ci', 390, 'light'),
    ('ci', 1280, 'dark'), ('ci', 1920, 'dark'), ('ci', 1920, 'light'),  # Todo #22 三档列宽
]
ONLY = set(filter(None, os.environ.get('ONLY', '').split(',')))

MEASURE = r"""() => {
  const R = (el) => el.getBoundingClientRect()
  const de = document.documentElement
  const out = { docOverflowX: de.scrollWidth - de.clientWidth }
  const led = document.querySelector('[data-ledger]')
  if (led) {
    const rows = [...led.querySelectorAll('[data-ledger-row]')].map(r => +R(r).height.toFixed(1))
    const grp = [...led.querySelectorAll('[data-ledger-group] > tr:first-child')].map(r => +R(r).height.toFixed(1))
    const th = led.querySelector('thead tr'); const tf = led.querySelector('tfoot tr')
    const sc = led.querySelector('table')?.parentElement
    const zero = [...led.querySelectorAll('[data-ci-zero]')].map(l => Math.round(R(l).left))
    const trunc = [...led.querySelectorAll('[data-ledger-row] td, [data-ledger-row] td *')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'hidden').map(e => e.textContent.trim())
    out.ledger = { rowH: rows, groupH: grp, headH: th && getComputedStyle(th).display !== 'none' ? +R(th).height.toFixed(1) : null, footH: tf ? +R(tf).height.toFixed(1) : null,
      legendH: led.querySelector('[data-ledger-legend]') ? +R(led.querySelector('[data-ledger-legend]')).height.toFixed(1) : null,
      blockH: +R(led).height.toFixed(1), scrollX: sc ? sc.scrollWidth - sc.clientWidth : null, zeroSpread: zero.length ? Math.max(...zero) - Math.min(...zero) : null, trunc }
    // Todo #22: 每列宽 / 区间条实宽 / 策略名自然宽 (含 pl-3 pr-2) / 账本与卡片网格左右缘
    if (th && getComputedStyle(th).display !== 'none') out.ledger.cols = [...th.children].map(c => +R(c).width.toFixed(1))
    const bars = [...led.querySelectorAll('[data-ci-bar]')].map(b => +R(b).width.toFixed(1))
    out.ledger.ciW = [...new Set(bars)]
    const ax = led.querySelector('[data-ci-axis]'); out.ledger.axisW = ax ? +R(ax).width.toFixed(1) : null
    const cv = document.createElement('canvas').getContext('2d')
    const nameTd = led.querySelector('[data-ledger-row] td')
    if (nameTd) { cv.font = getComputedStyle(nameTd).font; out.ledger.nameText = Math.max(...[...led.querySelectorAll('[data-ledger-row] > td:first-child')].map(t => cv.measureText(t.textContent).width)).toFixed(1) }
    const tb = led.querySelector('table'), lr = R(led), tr = tb ? R(tb) : null
    const grid = document.querySelector('[data-board-grid]')
    out.ledger.box = { left: +lr.left.toFixed(1), right: +lr.right.toFixed(1), tableL: tr && +tr.left.toFixed(1), tableR: tr && +tr.right.toFixed(1),
      gridL: grid ? +R(grid).left.toFixed(1) : null, gridR: grid ? +R(grid).right.toFixed(1) : null }
  }
  out.grids = [...document.querySelectorAll('[data-grid-fill]')].map(g => {
    const name = g.getAttributeNames().filter(a => a.startsWith('data-') && !['data-grid-fill', 'data-grid-cols', 'data-in-zone'].includes(a))[0]
    const cards = [...g.children]
    const rows = {}
    for (const c of cards) { const r = R(c); (rows[Math.round(r.top)] ||= []).push(r) }
    const gr = R(g), cs = getComputedStyle(g)
    const L = gr.left + parseFloat(cs.paddingLeft), Rr = gr.right - parseFloat(cs.paddingRight)
    const rowInfo = Object.values(rows).map(rs => ({ n: rs.length, h: rs.map(r => +r.height.toFixed(1)), w: rs.map(r => +r.width.toFixed(1)),
      left: +(Math.min(...rs.map(r => r.left)) - L).toFixed(1), right: +(Rr - Math.max(...rs.map(r => r.right))).toFixed(1) }))
    // 卡内溢出 / 价格尺与脚注折行
    const bad = []
    for (const c of cards) {
      const cr = R(c)
      for (const e of c.querySelectorAll('*')) { const r = R(e); if (r.width && (r.bottom > cr.bottom + 0.5 || r.right > cr.right + 0.5)) { bad.push('overflow:' + c.textContent.slice(0, 8)); break } }
      for (const s of c.querySelectorAll('[data-ruler-stop],[data-ruler-target],[data-ruler-loss],[data-ruler-gain]')) if (R(s).height > 17) bad.push('ruler-wrap:' + s.textContent)
      const foot = c.querySelector('[data-card-foot]')
      if (foot) { const tops = [...foot.children].map(k => R(k).top); if (tops.length && Math.max(...tops) - Math.min(...tops) > 8) bad.push('foot-wrap:' + c.getAttribute('data-board-card')) }
      const st = c.querySelector('[data-card-state]')
      if (st) { const tops = [...st.querySelectorAll(':scope > *, :scope > [data-card-timing] > *')].filter(k => getComputedStyle(k).display !== 'contents').map(k => R(k).top); if (tops.length && Math.max(...tops) - Math.min(...tops) > 8) bad.push('state-wrap:' + c.getAttribute('data-board-card')) }
    }
    return { name, cols: +(g.getAttribute('data-grid-cols') || 0), contentW: +(Rr - L).toFixed(1), rows: rowInfo, bad }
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

            def make(sc):
                def h(route):
                    path = route.request.url.split('://', 1)[1].split('/', 1)[1]
                    if path.startswith('api/intraday/stream'):
                        return
                    path = '/' + (path if path.startswith('api/opportunities/quotes') else path.split('?')[0])
                    b = payload(path, sc)
                    route.fulfill(status=200 if b is not None else 404, content_type='application/json', body=json.dumps(b if b is not None else {'detail': 'x'}, ensure_ascii=False))
                return h
            page.route('**/api/**', make(sc))
            page.goto(BASE + '/', wait_until='domcontentloaded')
            page.wait_for_selector('[data-board]', timeout=20000)
            page.wait_for_timeout(700)
            page.add_style_tag(content='html,body,#root,#root>div{height:auto!important;min-height:0!important;overflow:visible!important}main{height:auto!important;overflow:visible!important}')
            page.wait_for_timeout(300)
            name = f'{PREFIX}{sc}-{w}-{theme}'
            m = page.evaluate(MEASURE)
            m['errs'] = errs
            res[name] = m
            page.screenshot(path=str(OUT / f'{name}.png'), full_page=True)
            page.locator('[data-board]').screenshot(path=str(OUT / f'{name}-board.png'))
            if page.locator('[data-ledger]').count():
                page.locator('[data-ledger]').screenshot(path=str(OUT / f'{name}-ledger.png'))
            ctx.close()
        br.close()
    (OUT / f'{PREFIX}probe.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
    for k, v in res.items():
        led = v.get('ledger') or {}
        print(k, 'ovX', v['docOverflowX'], 'errs', len(v['errs']), '| ledger row', sorted(set(led.get('rowH', []))), 'grp', sorted(set(led.get('groupH', []))), 'head', led.get('headH'),
              'foot', led.get('footH'), 'legend', led.get('legendH'), 'block', led.get('blockH'), 'scrollX', led.get('scrollX'), 'zero', led.get('zeroSpread'), 'trunc', led.get('trunc'))
        if led.get('cols') or led.get('ciW'):
            print('    cols', led.get('cols'), 'ciW', led.get('ciW'), 'axisW', led.get('axisW'), 'nameText', led.get('nameText'), 'box', led.get('box'))
        for g in v['grids']:
            print('   ', g['name'], 'cols', g['cols'], 'cw', g['contentW'], [(r['n'], r['h'], r['w'], r['left'], r['right']) for r in g['rows']], 'bad', g['bad'][:6])
        if v['errs']:
            print('   ERRS', v['errs'][:3])


if __name__ == '__main__':
    run()
