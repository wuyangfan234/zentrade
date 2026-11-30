"""Todo #10 UI 检查: 真浏览器 (Playwright Chromium) 渲染机会页 / 因子页, 拦截 /api/** 喂 dump-scenes.mjs 导出的虚拟数据。

用法: python3 shoot.py <base_url> <scenes.json> <out_dir> [prefix]
  - 双视口 1440x900 / 390x844; 三档密度 (满 / 稀疏 / 空 / 异常);
  - 自检: JS 报错 (console error + pageerror) / 横向溢出 / 新组件文字截断 / 文字重叠 / 对比度 / 计数断言 / 两页 regime 指纹一致;
  - 结果写 <out_dir>/<prefix>check.json, 任一项非 0 → 退出码 1。
兼容 macOS 自带 Python 3.9。"""
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

assert sys.version_info >= (3, 8), sys.version
BASE, SCENES, OUT = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
PREFIX = sys.argv[4] if len(sys.argv) > 4 else ''
OUT.mkdir(parents=True, exist_ok=True)
D = json.loads(SCENES.read_text(encoding='utf-8'))
VIEWS = {'desktop': {'width': 1440, 'height': 900}, 'mobile': {'width': 390, 'height': 844}, 'wide': {'width': 1920, 'height': 1080},
}
# Todo #30: 机会页自 Todo #25 起是扫描行 (.opp-scan > .opp-row), 不再走 FillGrid; 原「末行 (列, 张数)」期望与 --card-min 强制 5 列已删,
# 换成 COUNT_JS 里对扫描行的真实检查: 列表 = opp-scan 且无 data-grid-fill / data-grid-cols, 每行列轨数与行高按容器宽档位核对, 行内文字不溢出所在格。
# FillGrid 现只在因子页 (FactorSlots); 整轮至少要量到一个因子页 [data-grid-fill]、且所有有卡的机会页场景都量到扫描行, 否则记 coverage 问题 (防检查空转)。
ONLY = set(filter(None, os.environ.get('ONLY', '').split(',')))  # 只跑这些场景 (调试用)
# Todo #29: 机会页不再渲染策略账本表, [data-ledger] 移出检查范围; COUNT_JS 反向断言机会页不得出现 [data-ledger]
SCOPE = '[data-regime-bar],[data-board],[data-slot="board"]'

CHECK_JS = r"""(scopeSel) => {
  const de = document.documentElement
  const res = { overflowX: Math.max(0, de.scrollWidth - de.clientWidth), trunc: [], overlap: [], contrast: [] }
  const scopes = [...document.querySelectorAll(scopeSel)]
  // Todo #30: 只量「屏上真看得见」的文字。sr-only (absolute + 1×1 + overflow hidden / clip rect(0…)) 及其子孙 (含 display: contents 透出的)
  // 只给读屏, 不算截断 / 重叠; 其余元素取「自身盒 ∩ 所有 overflow ≠ visible 的祖先」= 可见矩形, 宽或高 ≤ 1px 视为不可见。
  // 真截断 (省略号 / 被格子裁) 与真重叠 (两段可见文字的可见矩形相交) 照报 —— 每次运行先用 SELFTEST_JS 注入探针验证这一点。
  const ZERO_CLIP = /rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/
  const srOnly = (el, cs) => (cs.position === 'absolute' || cs.position === 'fixed') && (ZERO_CLIP.test(cs.clip) || /inset\(50%\)/.test(cs.clipPath)
    || (el.clientWidth <= 1 && el.clientHeight <= 1 && cs.overflowX !== 'visible'))
  const shown = (el) => {
    const cs0 = getComputedStyle(el)
    if (cs0.visibility === 'hidden' || cs0.display === 'none' || srOnly(el, cs0)) return null
    const r = el.getBoundingClientRect(); let L = r.left, T = r.top, R = r.right, B = r.bottom
    for (let e = el.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e)
      if (cs.display === 'contents') continue
      if (srOnly(e, cs)) return null
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const p = e.getBoundingClientRect()
        if (cs.overflowX !== 'visible') { L = Math.max(L, p.left); R = Math.min(R, p.right) }
        if (cs.overflowY !== 'visible') { T = Math.max(T, p.top); B = Math.min(B, p.bottom) }
      }
    }
    return R - L > 1 && B - T > 1 ? { left: L, top: T, right: R, bottom: B } : null
  }
  const ownText = (el) => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1] }
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const bgOf = (el) => {
    const layers = []
    for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break } }
    let base = [255, 255, 255]
    for (const c of layers.reverse()) base = [0, 1, 2].map(i => c[i] * c[3] + base[i] * (1 - c[3]))
    return base
  }
  for (const sc of scopes) {
    const leaves = [], boxes = new Map()
    for (const el of sc.querySelectorAll('*')) {
      if (el instanceof SVGElement || !ownText(el)) continue
      const b = shown(el); if (b) { leaves.push(el); boxes.set(el, b) }
    }
    for (const el of leaves) {
      const cs = getComputedStyle(el)
      if ((cs.overflow === 'hidden' || cs.textOverflow === 'ellipsis' || cs.overflowX === 'hidden') && el.scrollWidth > el.clientWidth + 1)
        res.trunc.push(el.textContent.trim().slice(0, 40))
      const fg = parse(cs.color); if (!fg) continue
      const bg = bgOf(el); const f = [0, 1, 2].map(i => fg[i] * fg[3] + bg[i] * (1 - fg[3]))
      const L1 = lum(f), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)
      const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700
      const need = (size >= 24 || (bold && size >= 18.66)) ? 3 : 4.5
      if (ratio < need) res.contrast.push(`${el.textContent.trim().slice(0, 30)} ${ratio.toFixed(2)}<${need}`)
    }
    const rects = leaves.map(el => ({ el, r: boxes.get(el) }))
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j]
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
      if (w > 1 && h > 1) res.overlap.push(`${a.el.textContent.trim().slice(0, 20)} × ${b.el.textContent.trim().slice(0, 20)}`)
    }
  }
  return res
}"""

COUNT_JS = r"""() => {
  const q = (s) => [...document.querySelectorAll(s)]
  const bad = []
  const eq = (name, a, b) => { if (a !== b) bad.push(`${name}: 页面 ${a} ≠ 实际 ${b}`) }
  // Todo #29 守门: 机会页只展示交易机会, 策略账本 (档位 / 理由 / 区间) 只在因子页「机会板 · 做多策略」槽位
  if (document.querySelector('[data-opp-grid]') && document.querySelector('[data-ledger]')) bad.push('机会页出现策略账本表 [data-ledger] (Todo #29 已移除)')
  const oc = document.querySelector('[data-observe-count]')
  if (oc) eq('观察级计数', Number(oc.getAttribute('data-observe-count')), q('[data-observe-grid] [data-board-card]').length)
  const bs = document.querySelector('[data-board] h2 + span')
  if (bs) eq('今日机会计数', Number(bs.textContent), q('[data-board-grid] [data-board-card]').length)
  for (const r of q('[data-loop-rule]')) {
    const c = r.querySelector('[data-loop-count]'); eq(`闭环 ${r.getAttribute('data-loop-rule')}`, Number(c.getAttribute('data-loop-count')), r.querySelectorAll('[data-loop-card]').length)
  }
  // 末行不偏到一侧: 末行左右空白相差 ≤ 2px (居中对称); Todo #20 起任何卡不超过一列宽 (末行与上排同宽, 不拉满整行)
  for (const g of q('[data-grid-fill]')) {
    const kids = [...g.children]; if (!kids.length) continue
    const cs = getComputedStyle(g), gr = g.getBoundingClientRect()
    const L = gr.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), Rr = gr.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth)
    const rects = kids.map(k => k.getBoundingClientRect()), top = Math.max(...rects.map(r => Math.round(r.top)))
    const row = rects.filter(r => Math.round(r.top) === top)
    const lg = Math.min(...row.map(r => r.left)) - L, rg = Rr - Math.max(...row.map(r => r.right))
    const name = g.getAttributeNames().filter(a => a.startsWith('data-') && a !== 'data-grid-fill')[0]
    if (Math.abs(lg - rg) > 2) bad.push(`末行偏一侧 ${name}: 左 ${Math.round(lg)} 右 ${Math.round(rg)}`)
    const gap = parseFloat(cs.columnGap) || 0, ncol = Number(g.getAttribute('data-grid-cols') || 0)
    const col = ncol > 0 ? (Rr - L - gap * (ncol - 1)) / ncol : Rr - L
    for (const r of rects) if (r.width > col + 2) bad.push(`卡宽超过一列 ${name}: ${Math.round(r.width)}px > ${Math.round(col)}px`)
    if (ncol >= 2) for (const r of rects) if (r.width >= Rr - L - 2) bad.push(`单卡拉满整行 ${name}`)
  }
  for (const f of q('[data-loop-factor]')) {
    const c = f.querySelector('[data-loop-count]'); eq(`打分闭环 ${f.getAttribute('data-loop-factor')}`, Number(c.getAttribute('data-loop-count')), f.querySelectorAll('[data-loop-strategy]').length)
  }
  // 同一张表的区间条: 0 基准线横坐标一致 (全表同一刻度)
  for (const t of q('table')) {
    const xs = [...t.querySelectorAll('[data-ci-zero]')].map(l => Math.round(l.getBoundingClientRect().left))
    if (xs.length > 1 && Math.max(...xs) - Math.min(...xs) > 1) bad.push(`0 基准未对齐: ${xs.join(',')}`)
  }
  // Todo #30 扫描行结构 (替代旧 GRID_EXPECT): 列表是 opp-scan 而非 FillGrid; 每行列轨数 / 行高按 .opp-scan 内容宽的档位
  //   (< 480: 3 列 4 行轨 = 121px; 480–760: 3 列 3 行轨 = 97px; ≥ 760: 7 列 2 行轨 = 53px, 均含 6+6 内边距与 1px 上边线);
  //   每行占满列表宽; 行内可见文字的盒不越出所在格子 (含 .oc-rl 的两条 18px 行轨)。
  const scan = []
  for (const g of q('[data-board-grid], [data-observe-grid]')) {
    const gname = g.hasAttribute('data-board-grid') ? 'data-board-grid' : 'data-observe-grid'
    if (!g.classList.contains('opp-scan')) bad.push(`${gname} 不是扫描行列表 (缺 opp-scan)`)
    if (g.hasAttribute('data-grid-fill') || g.hasAttribute('data-grid-cols')) bad.push(`${gname} 仍挂着 FillGrid 属性`)
    const cw = g.clientWidth - parseFloat(getComputedStyle(g).paddingLeft) - parseFloat(getComputedStyle(g).paddingRight)
    const [wantCols, wantRows, wantH] = cw >= 760 ? [7, 2, 53] : cw >= 480 ? [3, 3, 97] : [3, 4, 121]
    const rows = [...g.querySelectorAll(':scope > [data-board-card]')]
    const gr = g.getBoundingClientRect()
    const hs = []
    for (const r of rows) {
      const cs = getComputedStyle(r), rr = r.getBoundingClientRect(), sym = r.getAttribute('data-board-card')
      if (!r.classList.contains('opp-row') || cs.display !== 'grid') { bad.push(`${sym} 不是 .opp-row 网格行`); continue }
      const cols = cs.gridTemplateColumns.trim().split(/\s+/).length, trs = cs.gridTemplateRows.trim().split(/\s+/).length
      if (cols !== wantCols || trs !== wantRows) bad.push(`${sym} 列/行轨 ${cols}×${trs} ≠ 容器宽 ${Math.round(cw)} 档位 ${wantCols}×${wantRows}`)
      if (Math.abs(rr.height - wantH) > 0.5) bad.push(`${sym} 行高 ${rr.height.toFixed(1)} ≠ ${wantH}`)
      if (Math.abs(rr.width - gr.width) > 1.5) bad.push(`${sym} 行宽 ${Math.round(rr.width)} ≠ 列表宽 ${Math.round(gr.width)}`)
      hs.push(Math.round(rr.height * 10) / 10)
      for (const cell of r.querySelectorAll('.oc, .oc-rl > div')) {
        const cb = cell.getBoundingClientRect(); if (cb.height < 1) continue
        for (const t of cell.querySelectorAll('*')) {
          const tcs = getComputedStyle(t)
          if (!/^inline/.test(tcs.display) && tcs.display !== 'block' && tcs.display !== 'flex') continue
          if (![...t.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue
          // sr-only 等脱离文档流的读屏文字 (自身或格内任一祖先 absolute / fixed) 不占格, 不量
          let out = false
          for (let e = t; e && e !== cell; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'absolute' || p === 'fixed') { out = true; break } }
          if (out) continue
          const tb = t.getBoundingClientRect(); if (tb.height < 1) continue
          if (tb.top < cb.top - 0.5 || tb.bottom > cb.bottom + 0.5)
            bad.push(`${sym} 行盒越出格子: 「${t.textContent.trim().slice(0, 16)}」 ${tb.top.toFixed(1)}–${tb.bottom.toFixed(1)} 超出 ${cb.top.toFixed(1)}–${cb.bottom.toFixed(1)}`)
        }
      }
    }
    scan.push({ name: gname, width: Math.round(cw), cols: wantCols, rows: rows.length, heights: [...new Set(hs)] })
  }
  const grids = q('[data-grid-fill]').map(g => ({ name: g.getAttributeNames().filter(a => a.startsWith('data-') && a !== 'data-grid-fill' && a !== 'data-grid-cols' && a !== 'data-in-zone')[0],
    cols: Number(g.getAttribute('data-grid-cols') || 0), n: g.children.length }))
  return { grids, scan, bad, fp: document.querySelector('[data-regime-bar]')?.getAttribute('data-regime-fp') ?? null,
    cards: q('[data-board-card]').length, reasons: q('[data-reason-row]').length, observe: q('[data-observe] ').length }
}"""

# 判据自检 (Todo #30): 每次运行在第一个场景里注入探针 —— 真截断 1 处、真重叠 1 对、sr-only 长文字 (含 display: contents 子节点) 若干,
# 要求 CHECK_JS 报出前两者且不报 sr-only; 任一不满足 → selftest 计入问题数 (判据被改瞎 / 放宽到永远通过时会失败)
SELFTEST_JS = r"""() => {
  const box = document.createElement('div')
  box.setAttribute('data-shoot-probe', '')
  box.style.cssText = 'position:fixed;left:0;top:0;width:320px;height:80px;background:#fff;color:#000;z-index:99999;font:12px/20px sans-serif'
  box.innerHTML = '<span style="position:absolute;left:0;top:0;display:block;width:40px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">PROBE-TRUNC 被截断的长文字</span>'
    + '<span style="position:absolute;left:100px;top:0">PROBE-A 重叠</span><span style="position:absolute;left:110px;top:6px">PROBE-B 重叠</span>'
    + '<span class="sr-only">PROBE-SR 读屏长文字 不该算截断</span>'
    + '<span class="sr-only"><span class="contents"><span>PROBE-SR2 透出</span></span><span>PROBE-SR3 并排</span></span>'
    + '<span style="position:absolute;left:200px;top:40px;width:60px;height:20px;overflow:hidden"><span style="position:relative;top:30px">PROBE-CLIP 被裁到格外</span></span>'
  document.body.appendChild(box)
}"""


def selftest(page):
    page.evaluate(SELFTEST_JS)
    r = page.evaluate(CHECK_JS, '[data-shoot-probe]')
    page.evaluate("document.querySelector('[data-shoot-probe]').remove()")
    bad = []
    if not any(t.startswith('PROBE-TRUNC') for t in r['trunc']):
        bad.append(f'真截断没被抓到: trunc={r["trunc"]}')
    if not any('PROBE-A' in o and 'PROBE-B' in o for o in r['overlap']):
        bad.append(f'真重叠没被抓到: overlap={r["overlap"]}')
    leak = [x for x in r['trunc'] + r['overlap'] if 'PROBE-SR' in x or 'PROBE-CLIP' in x]
    if leak:
        bad.append(f'不可见文字被误报: {leak}')
    print('SELFTEST', 'ok' if not bad else bad, 'trunc', r['trunc'], 'overlap', r['overlap'])
    return bad


def payload(path, scene):
    page_kind, sc = scene
    opp = D['OPP'][sc if page_kind == 'opp' or sc != 'sparse' else 'sparse']
    if path == '/api/auth/status':
        return {'configured': True, 'authenticated': True}
    if path == '/api/settings':
        return {'onboarding_completed': True}
    if path == '/api/settings/setup-checklist':
        return {'items': [], 'summary': {'required_missing': [], 'recommended_missing': [], 'ready': True}, 'dismissed': True}
    if path == '/api/opportunities/page':
        return opp
    if path == '/api/opportunities/rules':
        return {'catalog': (D['RULES_SPARSE'] if sc in ('sparse', 'empty') else D['RULES_FULL'])['catalog'], 'ruleset': {'version': 52, 'enabled': []}}
    if path == '/api/opportunities/asof/days':
        return {'today': '2026-11-25', 'days': []}
    if path == '/api/factor-lab/page':
        return D['LAB']
    if path.startswith('/api/opportunities/quotes'):
        return {'quotes': {}, 'at': None}
    # 外围接口 (外壳 / 打分槽位): 最小合法返回, 不让 404 弹提示干扰截图; 本卡不涉及这些区块
    return PERIPHERAL.get(path)


PERIPHERAL = {
    '/api/alerts': {'alerts': [], 'total': 0}, '/api/analysis-menus': {'items': []}, '/api/custom-signals': {'signals': []},
    '/api/data/version': {'version': 'dev'}, '/api/intraday/indices': {'indices': [], 'quotes': {}},
    '/api/intraday/status': {'quote_age_ms': None, 'is_trading_hours': False, 'last_fetch_ms': None},
    '/api/pipeline/jobs': {'items': [], 'jobs': []}, '/api/settings/preferences': {}, '/api/settings/data-sources': {'sources': [], 'items': []},
    '/api/settings/capability-matrix': {'rows': [], 'items': []}, '/api/strategies': {'strategies': []},
    '/api/factors': {'factors': []}, '/api/backtest/mining/runs': {'items': []},
}


def run():
    results, fps, selftest_bad = {}, {}, None
    seen = {'scan_rows': 0, 'fill_grids': 0}
    plan = [('opp', s) for s in ('full', 'two', 'four', 'seven', 'sparse', 'empty', 'anomaly', 'ci')] + [('factor', s) for s in ('full', 'sparse', 'anomaly')]
    with sync_playwright() as p:
        exe = os.environ.get('PW_CHROMIUM')  # 本机 playwright 包与已缓存浏览器版本不一致时显式指定
        br = p.chromium.launch(executable_path=exe) if exe else p.chromium.launch()
        for kind, sc in plan:
            for vname, vp in VIEWS.items():
                if sc in ('sparse', 'empty', 'two', 'ci') and vname == 'mobile':
                    continue
                if sc in ('four', 'seven') and vname in ('mobile', 'desktop'):
                    continue
                if vname == 'wide' and (kind != 'opp' or sc not in ('two', 'full', 'four', 'seven')):  # 宽屏: 2 张 / 5 张 (3,2) / 4 张 (3,1) / 7 张强制 5 列 (5,2)
                    continue
                if ONLY and sc not in ONLY:
                    continue
                ctx = br.new_context(viewport=vp, device_scale_factor=2 if vname == 'mobile' else 1, locale='zh-CN', color_scheme='light')
                page = ctx.new_page()
                errs, misses = [], []
                page.on('console', lambda m, errs=errs: errs.append(m.text) if m.type == 'error' else None)
                page.on('pageerror', lambda e, errs=errs: errs.append(f'pageerror {e}'))

                def make(scene, misses):
                    def handle(route):
                        path = route.request.url.split('://', 1)[1].split('/', 1)[1]
                        if path.startswith('api/intraday/stream'):
                            return  # SSE 保持挂起 (不回应): 不触发「正在重连」提示
                        path = '/' + (path if path.startswith('api/opportunities/quotes') else path.split('?')[0])
                        body = payload(path, scene)
                        if body is None:
                            misses.append(path)
                            route.fulfill(status=404, content_type='application/json', body='{"detail":"mock 未提供"}')
                        else:
                            route.fulfill(status=200, content_type='application/json', body=json.dumps(body, ensure_ascii=False))
                    return handle
                handle = make((kind, sc), misses)
                page.route('**/api/**', handle)
                page.goto(BASE + ('/' if kind == 'opp' else '/factors'), wait_until='domcontentloaded')
                sel = '[data-board]' if kind == 'opp' else '[data-slot="board"]'
                try:
                    page.wait_for_selector(sel, timeout=15000)
                except Exception:
                    page.screenshot(path=str(OUT / f'{PREFIX}DEBUG-{kind}-{sc}-{vname}.png'), full_page=True)
                    print('TIMEOUT', kind, sc, vname, page.url, 'misses', sorted(set(misses)), 'errs', errs[:5])
                    raise
                if kind == 'opp' and sc == 'full' and page.locator('[data-attr-toggle="AMD"]').count():
                    page.click('[data-attr-toggle="AMD"]')
                if kind == 'factor':
                    for t in ('board', 'scoring'):
                        if page.locator(f'[data-loop-toggle="{t}"]').count():
                            page.click(f'[data-loop-toggle="{t}"]')
                page.wait_for_timeout(400)
                # Layout 的 <main> 是内部滚动容器: 截图前展开成文档流, full_page 才能截到整页 (只作用于截图)
                page.add_style_tag(content='html,body,#root,#root>div{height:auto!important;min-height:0!important;overflow:visible!important}'
                                   'main{height:auto!important;overflow:visible!important}')
                page.wait_for_timeout(200)
                name = f'{PREFIX}{kind}-{sc}-{vname}'
                page.screenshot(path=str(OUT / f'{name}.png'), full_page=True)
                # 细节对照的局部截图
                if kind == 'factor' and sc == 'full' and vname == 'desktop':
                    page.locator('[data-slot="board"]').screenshot(path=str(OUT / f'{PREFIX}detail-ci-reason.png'))
                if kind == 'opp' and sc in ('two', 'full', 'four', 'seven') and vname in ('desktop', 'wide'):
                    page.locator('[data-board]').screenshot(path=str(OUT / f'{PREFIX}detail-grid-{sc}-{vname}.png'))
                if selftest_bad is None:
                    selftest_bad = selftest(page)
                chk = page.evaluate(CHECK_JS, SCOPE)
                cnt = page.evaluate(COUNT_JS)
                print('SCAN' if kind == 'opp' else 'GRID', name, cnt['scan'] if kind == 'opp' else cnt['grids'])
                if kind == 'opp' and cnt['cards'] and not cnt['scan']:
                    cnt['bad'].append('机会页有卡但没有量到扫描行列表 (扫描行检查空转)')
                if kind == 'opp':
                    seen['scan_rows'] += sum(g['rows'] for g in cnt['scan'])
                else:
                    seen['fill_grids'] += len(cnt['grids'])
                fps.setdefault(sc, {})[kind] = cnt['fp']
                # 404 的接口只允许是本页用不到的外围接口 (由页面自己的「读取失败」兜住, 不算 JS 报错)
                errs = [e for e in errs if 'Failed to load resource' not in e]
                results[name] = {'js_errors': errs, 'overflowX': chk['overflowX'], 'trunc': chk['trunc'], 'overlap': chk['overlap'],
                                 'contrast': chk['contrast'], 'count_bad': cnt['bad'], 'cards': cnt['cards'],
                                 'reason_rows': cnt['reasons'], 'fp': cnt['fp'], 'scan': cnt['scan'], 'mock_404': sorted(set(misses))}
                ctx.close()
        br.close()
    fp_bad = [f'{sc}: 机会页 {v.get("opp")} ≠ 因子页 {v.get("factor")}' for sc, v in fps.items() if 'opp' in v and 'factor' in v and v['opp'] != v['factor']]
    summary = {k: {m: (len(v[m]) if isinstance(v[m], list) else v[m]) for m in ('js_errors', 'overflowX', 'trunc', 'overlap', 'contrast', 'count_bad')} for k, v in results.items()}
    selftest_bad = selftest_bad or []
    if not ONLY:
        selftest_bad += [f'覆盖不足: 整轮 {k} = 0 (对应检查空转)' for k, v in seen.items() if not v]
    print('coverage', seen)
    total = sum(sum(x.values()) for x in summary.values()) + len(fp_bad) + len(selftest_bad)
    (OUT / f'{PREFIX}check.json').write_text(json.dumps({'summary': summary, 'fp_mismatch': fp_bad, 'selftest': selftest_bad, 'detail': results}, ensure_ascii=False, indent=1), encoding='utf-8')
    for k, v in summary.items():
        print(k, v, 'cards', results[k]['cards'], 'reasons', results[k]['reason_rows'], 'fp', results[k]['fp'])
    print('fp_mismatch', fp_bad)
    print('selftest', selftest_bad or 'ok')
    print('TOTAL_ISSUES', total)
    return 0 if total == 0 else 1


if __name__ == '__main__':
    sys.exit(run())
