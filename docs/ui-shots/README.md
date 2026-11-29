# Todo #10 P1 UI 检查截图

真浏览器渲染 (Playwright + Chromium headless, Vite dev 实挂载), 拦截 `/api/**` 喂虚拟数据。
数据字段形状对齐后端真实返回 ([P1-B2 归因字段契约](../P1-B2-CARD-ATTRIBUTION.md)), 来源
`frontend/src/components/opportunities/__fixtures__/p1scenes.ts`, 用 [tools/dump-scenes.mjs](tools/dump-scenes.mjs) 导成 JSON,
[tools/shoot.py](tools/shoot.py) 截图并自检。全部为虚拟数据, 非实时行情。

## 交付边界 (如实说明)

- **机会页账本的 95% 区间 = #10 (前端画条) + #11 (后端给数) 合起来交付, 只靠 #10 不生效。**
  - 后端卡 #11 已合入 main (`2faa44e`, `strategy_ledger._cell_view` 输出 `ci_low` / `ci_high`)。
  - 本分支基于 `1a57c1c`, 自身不含 #11; 与 main 试合 (`git merge-tree`) 无冲突。本分支合入 main 后两卡同时在, 账本按区间条显示。
  - 在本分支上单独运行 (不含 #11), 或读到 #11 之前落盘、缺这两个字段的历史旧簿时, 对应行显示「区间未返回」, 条宽不变不错位。
- **账本区间截图为 #11 合并后的预期效果**: [states/ledger-ci-forward-compat.png](states/ledger-ci-forward-compat.png)
  用的是 `__fixtures__/p1scenes.ts` 里字段形状对齐 (`ci_low` / `ci_high`) 的模拟值, 不是真实后端数据。
  主截图的模拟账本数据不带这两个字段 (等同 #11 之前的载荷或历史旧簿), 所以各行写「区间未返回」。
- **冷冻理由**: 账本切片不带「哪条触发冷冻」。只有拿到区间上限且 < 0 时才写「区间上限 X < 0」, 否则写
  「冷冻 · 触发条件未返回 (复核连负 / 区间上限为负 / 延续上月冷冻 之一)」, 不猜具体原因。

## 主截图 (1440×900 桌面 / 390 宽手机)

| 页面 | 桌面 | 手机 |
|---|---|---|
| 机会页 (满: 5 张可下单卡 + 观察级 1 + T1 1, 账本 7 条分五个档位, 归因展开) | [opp-desktop.png](opp-desktop.png) | [opp-mobile.png](opp-mobile.png) |
| 因子页 (满: 在用 3 + 挑战 4, 理由行 7, 槽位 1 与槽位 3 闭环展开) | [factor-desktop.png](factor-desktop.png) | [factor-mobile.png](factor-mobile.png) |

因子页理由行开头写出处「账本·<当前 regime>格 <月份>」, 与左侧「回放」超额列不同源, 不混用。
槽位 3 (策略打分) 闭环写明「不在策略账本 · 口径 = 周度 IC · 打分只给选股结果排序 · 不出机会卡」;
截图数据里打分策略列表为空, 所以展开处显示「暂无打分因子」, 有数据时的渲染由 vitest 用例守着。

## 数据密度

- 稀疏: [机会页单卡](states/opp-sparse-desktop.png) · [机会页 0 候选](states/opp-empty-desktop.png) · [因子页只在用 1 条](states/factor-sparse-desktop.png)
- 异常 (观察级卡 + T1 卡 + 无 regime 降级 + 账本 unavailable):
  [机会页桌面](states/opp-anomaly-desktop.png) · [机会页手机](states/opp-anomaly-mobile.png) ·
  [因子页桌面](states/factor-anomaly-desktop.png) · [因子页手机](states/factor-anomaly-mobile.png)
- 宽屏 1920 满卡: [states/opp-full-wide.png](states/opp-full-wide.png)
- 末行补齐分支 (自检断言网格实际 (列数, 末行张数) 等于期望, 确认分支真跑到):
  - 3 列 4 张 (末行剩 1, 1920 宽): [states/grid-3col-4cards.png](states/grid-3col-4cards.png) 末行一张跨满 3 列
  - 5 列 7 张 (末行剩 2): [states/grid-5col-7cards.png](states/grid-5col-7cards.png) 末行两张跨 3 + 2 列补满。
    机会页容器最大宽 1440px, 真实布局下今日机会网格最多 3 列; 这张是在页面加载前注入 CSS 把卡最小宽度收窄到 180px 模拟出的 5 列,
    只为在真浏览器里跑一遍 (5 列, 末行 2 张) 分支。「5 列 4 张」没有末行可补 (`auto-fit` 直接收成 4 列), 所以用 7 张。

## 用户指定三处细节: 修前 / 修后

修前 = 基线 `1a57c1c` 同一份数据同一脚本。

**细节 10 的出处**: 用户说的「选股槽位只有 2 张卡却占 3 列」出自参考稿 `docs/prototype/factor-next.html`
([prototype-factor-desktop.png](compare/prototype-factor-desktop.png)); **现行因子页没有这种卡片网格**。
同一问题在现行代码里出现在机会页卡片网格 (`Cards.tsx` 的 `GRID`, `auto-fill`), 本卡修的是这里;
因子页新增的闭环卡片小网格也用同一套规则。持仓卡网格与今日机会共用 `GRID`, 也一并换成末行补齐 (不在任务明确范围内, 特此说明)。

| 细节 | 修前 | 修后 |
|---|---|---|
| 10 卡片网格右缘留白 (1920 宽, 2 张卡) | [10-grid-before.png](compare/10-grid-before.png) 2 张卡占 3 列, 右侧空一列 | [10-grid-after.png](compare/10-grid-after.png) `auto-fit` 收掉空列 |
| 10 多行末行 (1920 宽, 3 列 5 张) | — | [10-grid-wide-5cards-after.png](compare/10-grid-wide-5cards-after.png) 末行两张跨 2 + 1 列补满 |

末行规则 (Todo #10 原版, 已被 Todo #20 取代, 见下「Todo #20」): 3 列及以下直接补满; 4 列及以上每张最多跨 2 列。
现行: 末行 / 不足一行的卡与上排同宽、整体居中 (左右空白相等), 任何卡不超过一列宽、不拉满整行。
| 11 95% 区间条区分度 | [11-12-ci-reason-before.png](compare/11-12-ci-reason-before.png) 固定 −0.15~+0.25 全幅, 虚线 0, 无端点数 | [11-12-ci-reason-after.png](compare/11-12-ci-reason-after.png) 刻度按数据收紧 (全表同一把), 0 基准实线贯穿, 跨 0 负段琥珀斜纹, 端点标数值, 最小宽 8px |
| 12 淘汰理由警示度 | 同上 (原页面无理由列) | 同上: 换下 / 待定·不出卡 行浅琥珀底 + 加粗, 触发条件 (如「超额 −0.11R ≤ 0」「区间上限 −0.01R < 0」) 高亮 + 下划线 |

## 自检结果

[check.json](check.json) (17 张, 含宽屏、末行补齐分支与区间兼容场景): JS 报错 / 横向溢出 / 新组件文字截断 / 文字重叠 /
对比度 (WCAG AA) / 计数断言 (账本总数与各档、今日机会、观察级、槽位 1 闭环今日卡数、槽位 3 闭环引用策略数 = 实际行/卡数;
网格末行左右空白相差 ≤ 2px, 任何卡不超过一列宽且 ≥ 2 列时不拉满整行 (Todo #20), 末行补齐场景的实际 (列数, 末行张数) 等于期望; 同表 0 基准对齐) / 两页 regime 指纹一致 —— 全部 0。

复跑: 前端起 Vite dev (`BACKEND_PORT` 指向不存在的端口即可), 然后
`node docs/ui-shots/tools/dump-scenes.mjs <scenes.json>` (在 frontend 目录) →
`PW_CHROMIUM=<chrome-headless-shell 路径> python3 docs/ui-shots/tools/shoot.py http://127.0.0.1:<端口> <scenes.json> <输出目录>`。

## Todo #20 机会页: 策略账本行高 + 卡片高度 / 宽度 (桌面与手机同步)

离线 mock 真渲染 (同上夹具 + 「最挤卡」场景: 每张卡加财报 + 模型反向 + T1 / 观察级), 暗色为主, 亮色各一张。
几何由 [tools/probe20.py](tools/probe20.py) 用 `getBoundingClientRect` 量出, 原始数据 [compare/20-geometry.json](compare/20-geometry.json)。

| 区块 | 修前 | 修后 |
|---|---|---|
| 1440 整页 (暗) | [20-1440-dark-before.png](compare/20-1440-dark-before.png) | [20-1440-dark-after.png](compare/20-1440-dark-after.png) |
| 1440 机会卡区 (暗) | [20-board-1440-dark-before.png](compare/20-board-1440-dark-before.png) 末张 ORCL 拉满整行 | [20-board-1440-dark-after.png](compare/20-board-1440-dark-after.png) 同宽居中 · 亮色 [20-board-1440-light-after.png](compare/20-board-1440-light-after.png) |
| 1440 账本区 (暗, 带区间) | [20-ledger-1440-dark-before.png](compare/20-ledger-1440-dark-before.png) | [20-ledger-1440-dark-after.png](compare/20-ledger-1440-dark-after.png) · 亮色 [20-ledger-1440-light-after.png](compare/20-ledger-1440-light-after.png) |
| 1920 · 3 列 4 张 (末行 1 张) | [20-board-1920-four-dark-before.png](compare/20-board-1920-four-dark-before.png) 末张拉满整行 | [20-board-1920-four-dark-after.png](compare/20-board-1920-four-dark-after.png) 落在中间一列 |
| 1920 · 只有 1 张 | [20-board-1920-one-dark-before.png](compare/20-board-1920-one-dark-before.png) 一张 1014px 宽矮条 | [20-board-1920-one-dark-after.png](compare/20-board-1920-one-dark-after.png) 一列宽居中 |
| 390 机会卡 | [20-board-390-dark-before.png](compare/20-board-390-dark-before.png) | [20-board-390-dark-after.png](compare/20-board-390-dark-after.png) · 亮色 [20-board-390-light-after.png](compare/20-board-390-light-after.png) |
| 390 账本 | [20-ledger-390-dark-before.png](compare/20-ledger-390-dark-before.png) 表宽 640px 横向滚动 | [20-ledger-390-dark-after.png](compare/20-ledger-390-dark-after.png) 两行式不横滚 · 亮色 [20-ledger-390-light-after.png](compare/20-ledger-390-light-after.png) |

| 实测 (px) | 修前 | 修后 |
|---|---|---|
| 账本数据行 (桌面) | 34 | 26 |
| 账本分组头 | 24 | 20 |
| 账本表头 | 42.5 (标题 + 刻度两行) | 24.5 (单行; 刻度移到表底 20.5) |
| 账本 390 横向可滚 (scrollWidth − clientWidth) | 284 | 0 (两行式, 每条 58) |
| 机会卡高 (常规 / 最挤) | 213 / 213 | 183 / 209 |
| 持仓卡高 | 186 (下限硬撑) | 159 (内容自然高, 下限 150) |
| 同排高差 | 0 | 0 |
| 1280 / 1440 / 1920 列数 × 卡宽 | 2 × 310 / 2 × 390 / 3 × 331 | 不变 |
| 末行 / 不足一行的单卡宽 (1440 / 1920) | 790 / 1014 (拉满) | 390 / 331 (与上排同宽居中) |
| 390 `documentElement.scrollWidth − clientWidth` | 0 | 0 |

## Todo #22 机会页: 策略账本列宽按容器自适应 (1280 / 1440 / 1920)

同上离线 mock 真渲染。几何由 [tools/probe20.py](tools/probe20.py) 量出 (每列 `<th>` 宽、区间条实宽、策略名渲染宽、表 / 卡片网格左右缘),
原始数据 [compare/22-geometry.json](compare/22-geometry.json)。三组: **修前** = `54cfebd`; **v1** = `dfef9ef` (复审打回版, 策略列写死封顶 200); **修后** = 本次。

### 复审更正: 策略名宽度的依据

- 夹具账本最长名只有 `volume_price_surge`。v1 报告里的「122.5px」不是账本里的实测值; 探针当时报的 `nameText = 90.0` 也不对:
  `getComputedStyle(td).font` 在 Chrome 里是空串, canvas 退回默认 10px sans-serif。探针已改为按 `fontStyle fontWeight fontSize fontFamily` 分项拼字体串
  (实测为 `600 13px Inter, "HarmonyOS Sans SC", "PingFang SC", system-ui, sans-serif`), 并用 `scrollWidth` 交叉核对 (两者最多差 2px)。
- 账本显示的是 `backend/config/{swing,watchlist}_rule_history.json` 里的全部规则。探针新增 `real` 场景 = `ci` + 4 个真实长 id + 3 条带中文别名的显示名。
  Chromium 实测渲染宽 (px): `platform_consolidation_breakout` **206.1** · `long_lower_shadow_reversal` 181.1 · `three_down_days_overnight` 176.0 ·
  `UT Bot（ATR 追踪止损）翻多` 175.2 · `Supertrend（超级趋势）翻多` 174.8 · `macd_below_zero_revival` 161.4 · `Phantom 4h（幻影）波段` 153.7 ·
  夹具最长 `volume_price_surge` 126.5。
- v1 写死 200 时, 1440 / 1920 / 1024 都新增截断 `platform_consolidation_breakout`、`long_lower_shadow_reversal` (修前这几档 `trunc` 为空), 违反 #20「不倒退」。

### 现行规则

策略列宽 = `clamp(ceil(当前各行最大名宽) + 20 (pl-3 + pr-2) + 2 (canvas 与排版的取整差), 140, 260)`, 名宽用 canvas `measureText` 量
(纯测量不动布局, 不会出现「改宽 → 再量宽」的循环)。260 是绝对上限, 防止未来出现超长名把区间列挤没。区间列不设宽, 吃剩余宽度。
容器不够时**先保区间列 ≥ 200 (条宽 192 + pr-2)**, 余下宽度给策略列。

**1280 的取舍**: 654 − 292 (方向 / 超额 / n / 档位) − 200 = 162。真实最长名要 229, 「区间列 ≥ 192」和「策略列 ≥ 最长名」需要容器 ≥ 721px, 物理上不可能同时满足。
取舍是保区间条 (这个账本的主要信息), 策略名允许截断; 每个策略名格都有 `title` = 全名 (有中文显示名时附规则 id, 如「UT Bot（ATR 追踪止损）翻多 · tv_ut_bot」), 悬停可看。
1280 实测截断 7 条 (取自 `after-real-1280-dark.trunc`): `UT Bot（ATR 追踪止损）翻多`、`platform_consolidation_breakout`、`Supertrend（超级趋势）翻多`、
`long_lower_shadow_reversal`、`macd_below_zero_revival`、`three_down_days_overnight`、`Phantom 4h（幻影）波段`。修前 1280 的策略列也只有 170, **同样截断这 7 条**, 不是新增。

### 每列宽 (px, 顺序 = 策略 / 方向 / 滚动超额 / 95% 区间 / 样本 n / 档位)

真实长名 (`real` 场景):

| 视口 | 表宽 | 修前 | v1 (打回) | **修后** | 区间条 修前 → 修后 | `trunc` 修前 / v1 / 修后 |
|---|---|---|---|---|---|---|
| 1280 | 654 | 170/64/76/192/56/96 | 162/…/200/… | **162**/64/76/**200**/56/96 | 176 → 192 | 7 / 7 / 7 (同一批) |
| 1440 | 814 | 330/64/76/192/56/96 | 200/…/322/… | **229**/64/76/**293**/56/96 | 176 → 285 | 0 / **2** / 0 |
| 1920 | 1038 | 554/64/76/192/56/96 | 200/…/546/… | **229**/64/76/**517**/56/96 | 176 → 509 | 0 / **2** / 0 |
| 1024 | 750 | 266/64/76/192/56/96 | 200/…/258/… | **229**/64/76/**229**/56/96 | 176 → 221 | 0 / **2** / 0 |
| 768 | 容器 494, 表 640 横滚 | 156/64/76/192/56/96 | 148/…/200/… | **148**/64/76/**200**/56/96 | 176 → 192 | 7 / 7 / 7 |
| 390 | 两行式 | 区间轨 176 | 不变 | 不变 | 176 → 176 | 0 / 0 / 0 |

夹具名 (`ci` 场景, 最长 126.5 → 策略列 149):

| 视口 | 修前 | 修后 | 区间条 修前 → 修后 |
|---|---|---|---|
| 1280 | 170/64/76/192/56/96 | **149**/64/76/**213**/56/96 | 176 → 205 |
| 1440 | 330/64/76/192/56/96 | **149**/64/76/**373**/56/96 | 176 → 365 |
| 1920 | 554/64/76/192/56/96 | **149**/64/76/**597**/56/96 | 176 → 589 |

768 断点: 视口 768 时已是 md (表格式), 容器 494 < 表最小宽 640, 表横向可滚 146px。修前也是 146, 是既有行为, 本卡不改。
1024 时容器 750, 无横滚, 策略列 229 与区间列 229 并存, 无截断。

不倒退 (修前 = 修后): 数据行 26 / 26.5 (`real` 12 行时 26.5 / 27, 修前同值) · 分组头 20 / 20.5 · 表头 24.5 · 表底刻度 20.5 · 图例 28 ·
`blockH` full 424 / 402、ci 351 / 329、real 559 / 537 · 390 两行式 `blockH` 712 / 575 / 1043 ·
所有档位 `zeroSpread` = 0、`documentElement` 横向溢出 = 0、控制台报错 0; 除 1280 / 768 上面列出的、修前就有的 7 条外, `trunc` 均为空。

### 截图

| 区块 | 修前 | v1 (打回) | 修后 |
|---|---|---|---|
| 1280 真实长名 (暗) | [22-real-1280-dark-before.png](compare/22-real-1280-dark-before.png) | [22-real-1280-dark-v1.png](compare/22-real-1280-dark-v1.png) | [22-real-1280-dark-after.png](compare/22-real-1280-dark-after.png) |
| 1440 真实长名 (暗) | [22-real-1440-dark-before.png](compare/22-real-1440-dark-before.png) | [22-real-1440-dark-v1.png](compare/22-real-1440-dark-v1.png) | [22-real-1440-dark-after.png](compare/22-real-1440-dark-after.png) |
| 1920 真实长名 (暗) | [22-real-1920-dark-before.png](compare/22-real-1920-dark-before.png) | [22-real-1920-dark-v1.png](compare/22-real-1920-dark-v1.png) | [22-real-1920-dark-after.png](compare/22-real-1920-dark-after.png) |
| 1440 真实长名 (亮) | [22-real-1440-light-before.png](compare/22-real-1440-light-before.png) | — | [22-real-1440-light-after.png](compare/22-real-1440-light-after.png) |
| 768 / 1024 (md 断点上下) | [768](compare/22-real-768-dark-before.png) · [1024](compare/22-real-1024-dark-before.png) | — | [768](compare/22-real-768-dark-after.png) · [1024](compare/22-real-1024-dark-after.png) |
| 390 两行式 | — | — | [22-real-390-dark-after.png](compare/22-real-390-dark-after.png) · 夹具 [22-ledger-390-dark-after.png](compare/22-ledger-390-dark-after.png) |
| 夹具名 1280 / 1440 / 1920 (暗) | [1280](compare/22-ledger-1280-dark-before.png) · [1440](compare/22-ledger-1440-dark-before.png) · [1920](compare/22-ledger-1920-dark-before.png) | — | [1280](compare/22-ledger-1280-dark-after.png) · [1440](compare/22-ledger-1440-dark-after.png) · [1920](compare/22-ledger-1920-dark-after.png) |
| 夹具名 亮色 | [22-ledger-1440-light-before.png](compare/22-ledger-1440-light-before.png) | — | [1440](compare/22-ledger-1440-light-after.png) · [1920](compare/22-ledger-1920-light-after.png) |
| 1920 是否给账本加 max-width | [22-1920-maxwidth-variant.png](compare/22-1920-maxwidth-variant.png) 表宽限 814, 右缘停在 x=1191 | — | [22-1920-fullwidth-chosen.png](compare/22-1920-fullwidth-chosen.png) **采用: 不加** |

### 其余取值依据 (复审已放行, 未改)

- **为什么不用纯 CSS**: table-fixed 的 `<col>` 写 `clamp(140px, calc(100% − 492px), 220px)`, Chrome 实测会当成自动列, 与区间列平分宽度; 所以策略列宽由 `ledgerCols(容器宽, 名宽)` 算出后写进 `style.width`。
- **区间条测宽用 ResizeObserver, 不用 viewBox**: 条宽 = 表底刻度格的实测内容宽, 每行与刻度用同一个 `width`, 刻度按真实像素重算; 端点数字恒为 10px, 0 基准线宽 2px、区间最小 8px、斜纹 4px 周期都不随宽度拉伸。区间格 `pl-0` 修掉了手机下 1px 溢出。
- **1920 不加 max-width**: 不加时账本表左右缘 377 / 1415, 与上方卡片网格完全一致; 加 814 上限后右缘停在 1191, 不落在三列卡片的任何一条列边 (377–708 / 718–1049 / 1059–1415) 上, 右侧多出 224px 空带, 而表头说明文字仍铺满整宽, 更不平衡。
