# Todo #10 P1 UI 检查截图

真浏览器渲染 (Playwright + Chromium headless, Vite dev 实挂载), 拦截 `/api/**` 喂虚拟数据。
数据字段形状对齐后端真实返回 ([P1-B2 归因字段契约](../P1-B2-CARD-ATTRIBUTION.md)), 来源
`frontend/src/components/opportunities/__fixtures__/p1scenes.ts`, 用 [tools/dump-scenes.mjs](tools/dump-scenes.mjs) 导成 JSON,
[tools/shoot.py](tools/shoot.py) 截图并自检。全部为虚拟数据, 非实时行情。

> **现状 (2026-11-30 Todo #29)**: 机会页只展示交易机会, **不再渲染策略账本表**。策略账本本身仍在后端出卡使用,
> 各策略的档位 / 理由 / 95% 区间在因子页「机会板 · 做多策略」槽位查看, 行为与文案不变。
> 下文 #10 / #20 / #22 / #24 中关于「机会页账本表」的截图、行高与列宽几何是当时的历史记录, 对应组件 `LedgerBlock` 已删除。
> 自检脚本同步: [tools/shoot.py](tools/shoot.py) 去掉账本计数段与账本局部截图, 改为反向断言「机会页出现 `[data-ledger]` 即失败」;
> [tools/probe20.py](tools/probe20.py) 删掉账本几何段, 机会页出现 `[data-ledger]` 时退出码 1。
> 实渲染 (Vite dev + Playwright Chromium, 虚拟数据, 机会板 meta 仍带 7 条账本切片): 机会页 [1440×900](compare/29-opp-1440x900.png) /
> [390×844](compare/29-opp-390x844.png) 无 `[data-ledger]`、无「策略账本」字样, 今日机会 7 卡与我的持仓正常;
> 因子页槽位 [29-factor-slot-board-1440.png](compare/29-factor-slot-board-1440.png) 理由行 7 / 区间条 7 照常。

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
- 末行补齐分支 (Todo #10 时的卡片网格截图, 存档; 机会页自 Todo #25 起改为扫描行, 对应断言已在 Todo #30 换成扫描行结构检查, 见「自检结果」):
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

[check.json](check.json) (17 张, 含宽屏与区间兼容场景; Todo #30 用现行代码真跑重新生成): JS 报错 / 横向溢出 / 新组件文字截断 / 文字重叠 /
对比度 (WCAG AA) / 计数断言 (今日机会、观察级、槽位 1 闭环今日卡数、槽位 3 闭环引用策略数 = 实际行/卡数; 机会页不得出现 `[data-ledger]` (Todo #29);
扫描行结构 (Todo #30, 见下); 因子页 FillGrid 末行左右空白相差 ≤ 2px、任何卡不超过一列宽且 ≥ 2 列时不拉满整行 (Todo #20); 同表 0 基准对齐) / 两页 regime 指纹一致 / 判据自检 —— 全部 0。

**Todo #30 自检口径修正** (修前同一脚本在 main 8e972ea 上报 75 项: 截断 41 / 重叠 31 / 计数 3):

- **截断与重叠只量屏上看得见的文字**: sr-only (absolute + 1×1 + overflow hidden 或 `clip: rect(0…)`) 及其全部子孙不计;
  其余文字取「自身盒 ∩ 所有 overflow ≠ visible 的祖先」作可见矩形, 截断看是否被裁、重叠用可见矩形求交。修前 41 项截断全是 `进场 …` 读屏文字的 1×1 盒, 桌面 12 项重叠是 `+N` 读屏文字里 display: contents 子节点的几何盒。
- **判据自检**: 每轮第一个场景注入探针 (真截断 1 处、真重叠 1 对、sr-only 长文字与 display: contents 子节点、被祖先裁到格外的文字), 必须报出前两者且不报后两者, 否则计入问题数。
  另外实测: 把 `.oc-rl` 行高改回 20px → 手机报 14 项重叠 + 28 项「行盒越出格子」; 给目标价标签注入 30px 宽省略 → 每个机会页场景报 7 项截断。
- **扫描行结构替代旧「末行 (列, 张数)」期望**: 机会页自 Todo #25 起是扫描行, 不再有 FillGrid, 原 `GRID_EXPECT` 与强制 5 列的 `--card-min` 注入已删。
  现在逐行核对: 列表是 `opp-scan` 且不挂 `data-grid-fill` / `data-grid-cols`; 每行列轨 × 行轨与行高按 `.opp-scan` 内容宽档位 (< 480: 3×4 = 121px; 480–760: 3×3 = 97px; ≥ 760: 7×2 = 53px); 行宽 = 列表宽; 行内文字的行盒不越出所在格子。
  整轮至少量到一个扫描行和一个因子页 `[data-grid-fill]`, 否则记「覆盖不足」(防检查空转)。
- **真缺陷两处**: 手机价格尺格行轨 18px, 文字行盒 `leading-5` 20px, 每行向下溢出 2px (`止损 184.44 × 止损亏 −$116` 等 14 项)。现在 `.oc-rl` 的 line-height 跟着行轨走 (18px; ≥ 760 为 20px), 行高不变 (53 / 121px)。
  `+N` 的读屏文字里, Chip 节点外面套的是 `display: contents` 包装, 子节点的几何盒会伸到 1×1 框外 (手机 `锚定 591.37 · 实时报价 11:02` 宽 165px)。实测 elementFromPoint 打不到它, 屏上本来就看不见。
  现在包装层改成普通行内 span, 并给 `[data-fact-rest]` 加 `clip-path: inset(50%)`, 整棵子树都不绘制; 节点与 `data-*` 钩子保留, 读屏内容不变。
  没有改成纯文本: 现有测试靠这些钩子做正反断言 (如参考级卡「不得有 `[data-observe-badge]`」), 去掉节点会让反向断言变成永远通过。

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

## Todo #25 机会页: 卡片墙改固定槽位扫描行 (今日机会 / 持仓 / 盘中异动)

用户原话: 「zentrade机会页 UI 再次深度优化，卡片排版混乱，长短不一，详略不一，留白过大。看看成熟投研工作台怎么做的，允许重构 UI 界面。」
几何探针 [`tools/probe25.py`](tools/probe25.py) (离线夹具, 拦截 `/api/**`), 全部数字见 [`compare/25-geometry.json`](compare/25-geometry.json)。
场景 `desk` = p1scenes 的 full + 部分卡带财报 / 模型反向 + 参考级 1 张 + 4 笔持仓 (提醒 0~3 条) + 盘中异动四组 14 / 5 / 1 / 0 行;
`crowd` = 每行都带财报 + 模型反向 + 逆风 + 时效, 一只票价格放大到四位数, 持仓都带「移出自选 · 周四开盘平仓」+ 财报减仓。

### 先看成熟投研台 (只借密度原则)

| 来源 (公开页) | 借了什么 | 没借什么 |
|---|---|---|
| Bloomberg Launchpad Monitor 入门手册 [Emory 版 PDF](http://business.library.emory.edu/handouts/files/bloomberg%20launchpad%20guide.pdf) | 一票一行、固定列集 (手册: 一个 Monitor 最多 14 列); 列名改短 (手册例: `Vol` 代替 `Volume`) → 格内只放短名词 + 数字 | 黑底琥珀字、多窗口拼屏、英文列名、功能键快捷 |
| Bloomberg Enhanced Launchpad [产品页](https://www.bloomberg.com/latam/producto/launchpad/) | 「把 sparklines、区间条直接放进工作表单元格」→ 价格尺缩成格内一条定高 18px 的条, 两端价位列对齐 | 自由公式格、手动排版字体颜色 |
| TradingView 自选列表 [列设置帮助](https://in.tradingview.com/support/solutions/43000487210-i-want-to-add-or-remove-columns-to-the-watchlist/) · [分组 / Advanced view 说明](https://chartwatch.tv/tradingview-watchlist) | 同一列表分组 (section), 组内排序不打散组 → 今日机会 / 观察级 / 参考级 共用同一套列; 财报 / 新闻在另一页 (Advanced view) 而不是撑高行 → 可选事实进「提示」槽 + 悬停, 归因进浮层 | 用户自选列、按列头排序、右侧窄栏常驻 |
| Koyfin [Watchlist Views](https://www.koyfin.com/help/my-views/) · 手机 [Detail View](https://koyfin.canny.io/mobile-app/p/view-watchlist-columns) | 一个视图 = 一套固定列; 手机上更多指标走 Detail View, 不把行加宽 → 手机档改四行固定模板, 不横向滚动 | 可保存多套视图、汇总行 |

### 选型: 扫描行, 不用固定模板卡

- **为什么不是固定模板卡**: 卡片墙即使每张卡定高, 也只能做到「同排等高」, 列在不同卡之间对不齐 (1440 主栏 2 列、1920 3 列, 同一字段在每张卡里的横坐标都不同), 眼睛无法竖着扫; 末行不足一列又要居中留空 (#20 的半列轨道)。定高还得按「最挤的卡」定, 普通卡照样留白。扫描行一票一行, 同一档所有行同一套定宽轨道, 列天然对齐, 行高由 CSS 行轨道定死, 不存在「拉齐」这回事。
- **模板按容器宽切三档** (container query, 不按视口; 同一视口下主栏宽随右栏变):
  - 容器 ≥ 760px (1180 / 1440 / 1920): 两行 7 列 `60 | 76 | 108 | 弹性 | 72 | 100 | 40` = 代码·方向 | 现价·涨跌 | 进场状态·还差 | 止损价 [条] 目标价 / 止损亏 … 目标赚 | 股数·占资金 | 形态 / 提示 | 下单 / 归因。行高 53px。
  - 480–760px (1280 主栏 654): 三行 `弹性 | 100 | 120`。行高 97px。
  - 更窄 (手机 390): 四行 `76 | 弹性 | 120`, 价格尺通栏。行高 121px。
- **价格尺**: 保留条 (现价在止损—目标之间的位置一眼可见), 但缩成格内定高 18px 的条; 止损价 / 目标价是条两端的列对齐数字, 止损盈亏 / 目标盈亏在下一行两端。**止损在左、目标在右, 做空也一样** (几何函数 `rulerGeo` 未改)。条只与价格标签同行: 若与金额同列, 四位数金额会把 1440 的条挤到 54px (实测, 已改)。价格标签至少 72px, 同档各行条的两端在同一横坐标。
- **1280 下几列**: 不再是「几列卡」, 是一列行; 1280 主栏 654px 走三行模板, 价格条 332px。1440 两行模板, 条 116px (crowd 四位数行 99px); 1920 条 340px。
- **可选事实** (财报 / 模型反向 / 逆风 / 盘中切换 / 跨日有效 / 观察级 / 处理提醒的其余条 / 原止损): 进「提示」固定槽, 按优先级只露第一条, 其余收进 `+N` (悬停 = 全部; DOM 里仍在, 读屏可读)。徽章放不下时在徽章内省略号, 不顶出格子。
- **归因**: 改成挂在 `body` 的浮层 (`position: fixed`, 贴按钮右下), 不进行内、不改行高。必须挂 body: `.opp-scan` 是 container, 自带 layout containment, 会成为 fixed 子元素的包含块, 留在行内会被区块 `overflow-hidden` 裁掉。
- **进场区间数字**: 到区时写在「进场状态」第二行; 未到 / 已穿过时只在状态格悬停与读屏文字里 (条上蓝带是位置, 「还差 x%」是距离), 不再单占一行脚注。这是本次唯一从主层挪走的数字, 不在「决策信息不删」清单里, 如需常显可在宽档给条下方加一行 (会让 1440 的条再窄一截)。
- **盘中异动**: 去掉 `auto-rows-fr` 等高; 每组 `max-h-[400px]` + 组内滚动 + `.scroll-y-visible` 不变, 条数不截断; 区块挪进右栏末尾 (只换位置, 不新增、不拉伸), 栏数按区块自身宽度切: 右栏 340px 里单列, 右栏落到主栏下方 (< xl) 时两栏顺排 (CSS columns, 卡不跨栏)。
- **两栏平衡**: 左栏改扫描行后 1440 左 1254 / 右 465 (差 789)。在「把本页已有次要区块换位置」范围内比较了两种: 账本移出左栏 (差仍约 455) vs 盘中异动 (仅参考) 进右栏 (差 −261), 取后者。两栏高差随当天数据变 (异动组少时左栏更长), 不靠拉伸短栏。
- **不变**: 出卡、裁决、打分、许可、交易环、API 契约、词表语义、数据源; `GRID` / `CARD` / `FillGrid` 导出原样保留 (因子页与入选策略卡仍用), 因子页未改。

### 修前 / 修后几何 (暗色; 亮色数字与暗色相同)

同组高差 = 同一分组里各卡 / 各行高度的最大差; 拉齐空白 = 实际高 − 自然高 (去掉网格拉伸与 min-height 后内容撑出的高)。

| 宽度 · 场景 | 修前 卡高 (今日 / 观察 / 参考 / 持仓) | 修前 拉齐空白 max | 修前 归因展开 | 修后 行高 (四组同值) | 修后 同组高差 / 拉齐空白 | 修后 归因展开 |
|---|---|---|---|---|---|---|
| 1180 desk | 183 / 263 / 239 / 183 | 52 (观察) · 24 (持仓) | 5 张卡 183 → 342.5 | 53 | 0 / 0 | 行高不变 |
| 1280 desk | 183 / 241 / 217 / 183 | 52 · 24 | 183 → 342.5 | 97 | 0 / 0 | 不变 |
| 1440 desk | 183 / 217 / 217 / 159 | 28 | 183 → 306.5 | 53 | 0 / 0 | 不变 |
| 1920 desk | 183 / 217 / 217 / 159 | 28 | 183 → 306.5 | 53 | 0 / 0 | 不变 |
| 390 desk | 183 / 217 / 217 / 159 | 28 | 183 → 306.5 | 121 | 0 / 0 | 不变 |
| 1440 crowd | 183 / 217 / 217 / 183 | 0 | 183 → 306.5 | 53 | 0 / 0 | 不变 |
| 1280 crowd | 211 / 245 / 217 / 187 | 28 · 4 | 211 → 370.5 | 97 | 0 / 0 | 不变 |
| 390 crowd | 211 / 245 / 217 / 183 | 28 | 211 → 334.5 | 121 | 0 / 0 | 不变 |

- **状态行折行** (修前): 1180 / 1280 观察级 META、参考级 INTC、持仓 TSLA / COIN 折行; crowd 1280 / 390 今日机会 5 张全折行, crowd 1440 持仓 4 张全折行。修后各格 `nowrap`, 决策槽 (代码 / 现价 / 进场状态 / 止损·目标 / 股数) 裁字 0 处, 提示 / 形态槽省略号 0 处 (crowd 场景、零容差)。
- **列对齐** (修后): 同一档里每列只有一个横坐标 (1440: 现价 80 / 状态 164 / 价格尺 280 / 股数 574 / 提示 654); 390 是 96 (中途一版曾用 `max-content` 各行自算, 提示槽横坐标 119–225 不等, 已改定宽)。
- **价格条宽** (修后): 1180 208 · 1280 332 · 1440 116 (crowd 四位数行 99) · 1920 340 · 390 162; 同档各行条两端同一横坐标 (crowd 四位数行偏 8px)。中途一版条与金额同列时 1440 只有 65–91 (crowd 54), 已改。
- **横向溢出**: 修前修后所有宽度 `documentElement` 横向溢出 = 0, 控制台报错 0。

| 盘中异动 (1440) | 盘中走强 (1 行) | 开盘量 (5 行) | 高开低开 (14 行) | 多信号共振 (0) |
|---|---|---|---|---|
| 修前 卡高 / 卡内空白 | 400 / 310 | 400 / 102 | 400 / 0 (组内滚动) | 400 / 322 |
| 修后 卡高 / 卡内空白 | 108 / 0 | 347 / 0 | 400 / 0 (组内滚动, 滚动条常显) | 79 / 1 |

1920 修前同样 293 / 54 / 0 / 322; 1180 修后在右栏落到主栏下方后两栏顺排 (91 / 299 | 400 / 79), 空白 ≤ 1。

| 两栏高 (左 / 右, 差) | 1280 | 1440 | 1920 | two 1440 | sparse 1440 |
|---|---|---|---|---|---|
| 修前 | 2069 / 465 (1604) | 1997 / 465 (1532) | 1782 / 465 (1317) | 918 / 257 (662) | 657 / 257 (401) |
| 修后 | 1782 / 1515 (267) | 1254 / 1515 (−261) | 1232 / 1515 (−283) | 711 / 690 (22) | 397 / 690 (−293) |

### 截图 (Playwright 真渲染, 离线夹具)

| 区块 | 修前 | 修后 |
|---|---|---|
| 1440 暗 整页 | [25-desk-1440-dark-before.png](compare/25-desk-1440-dark-before.png) | [25-desk-1440-dark-after.png](compare/25-desk-1440-dark-after.png) |
| 1440 暗 归因展开 | [25-desk-1440-dark-board-attr-before.png](compare/25-desk-1440-dark-board-attr-before.png) | [25-desk-1440-dark-board-attr-after.png](compare/25-desk-1440-dark-board-attr-after.png) |
| 1440 暗 盘中异动 | [25-desk-1440-dark-radar-before.png](compare/25-desk-1440-dark-radar-before.png) | [25-desk-1440-dark-radar-after.png](compare/25-desk-1440-dark-radar-after.png) |
| 1440 暗 最挤 (crowd) 今日机会 / 持仓 | [机会](compare/25-crowd-1440-dark-board-before.png) · [持仓](compare/25-crowd-1440-dark-hold-before.png) | [机会](compare/25-crowd-1440-dark-board-after.png) · [持仓](compare/25-crowd-1440-dark-hold-after.png) |
| 390 暗 今日机会 / 持仓 | [机会](compare/25-desk-390-dark-board-before.png) · [持仓](compare/25-desk-390-dark-hold-before.png) | [机会](compare/25-desk-390-dark-board-after.png) · [持仓](compare/25-desk-390-dark-hold-after.png) |
| 1440 亮 今日机会 / 持仓 | [机会](compare/25-desk-1440-light-board-before.png) · [持仓](compare/25-desk-1440-light-hold-before.png) | [整页](compare/25-desk-1440-light-after.png) · [机会](compare/25-desk-1440-light-board-after.png) · [持仓](compare/25-desk-1440-light-hold-after.png) |
| 1280 / 1920 暗 今日机会 | — | [1280](compare/25-desk-1280-dark-board-after.png) · [1920](compare/25-desk-1920-dark-board-after.png) |

整页截图里右下角的 AI 助手悬浮球是固定定位, 会压在被拉长的截图中部, 属截图方法的伪影。

守门测试 [`layout25.test.tsx`](../../frontend/src/components/opportunities/layout25.test.tsx): 行轨道三档定高定宽、格子结构与可选事实多少无关、提示槽只露一条 + N、归因浮层不在行内、持仓「原因 · 动作」提醒拆分、盘中异动无 `auto-rows-fr` 且栏数按区块宽度切。旧实现上 5 条全红 (另有 3 条改过的旧断言同红), 新实现全绿。复审返工后共 7 条, 其中 4 条在 6ddd15a 的实现上红 (sr-only / 焦点 / +N 按钮浮层 / 警示优先)。

### 复审返工 (审查 CHANGES_REQUESTED @ 6ddd15a)

**+N 在手机上看不到 → 改成可点浮层。** `+N` 原来是 `<span>`，收起的提示放在 `display: none` 里，只能靠悬停 `title` 看，触屏没有悬停，读屏也读不到。现在：

- `+N` 是按钮（`aria-expanded` / `aria-haspopup="dialog"`），点击不冒泡到行（不会顺带打开个股预览）。点开是挂在 `body` 的浮层（`role="dialog"`），宽度随内容、右缘对齐按钮；下方不足 120px 且上方更宽时翻到按钮上方。点外面（含 `touchstart`）或 Esc 收起；打开时焦点移进浮层，Esc 后焦点回到按钮。行内结构和行高不变。
- 定位、翻转、关闭和焦点逻辑抽成 `usePopover`，归因浮层也改用它，所以归因同样有焦点移入与归还。
- 收起的提示从 `hidden` 改成 `sr-only`（逗号分隔），读屏能读到。
- 持仓提示槽顺序改为：其余警示（已跌破止损 / 近止损 / 财报减仓）→ 原因（移出自选）→ 模型反向 → 保本 / 锁盈 → 原止损。同时「移出自选 · 周四开盘平仓」与「已跌破止损」时，状态格写「周四开盘平仓」，提示格第一条是「已跌破止损」。
- **一处真 bug（jsdom 测不出来）：** 浮层自己的 `onKeyDown` 会 `stopPropagation`（防止冒泡到行），React 18 会在 portal 容器上停掉原生事件，挂在 `document` 冒泡阶段的 Esc 监听因此收不到。真浏览器里 Esc 关不掉，原测试却是绿的，因为它直接在 `document` 上派发事件。现在改为监听 `window` 捕获阶段；测试改成从获焦的浮层派发 Esc，把监听改回旧写法时这 2 条测试会红。

390 手机触屏实测（Playwright `has_touch` + 按坐标 `touchscreen.tap`，crowd 场景，暗 / 亮各一组）：

| 用例 | 按钮 top–bottom | 浮层 top–bottom | 行高 点前 → 点后 | 浮层内容 | Esc 收起 / 焦点归还 / 点外面收起 |
|---|---|---|---|---|---|
| board | 260–280 | 284–400 | 121 → 121 | 财报 12-02 · 模型反向 · 逆风 · 跨日有效 | True / True / True |
| hold | 260–280 | 284–376 | 121 → 121 | 近止损 · 财报减仓 11-30 · 移出自选 | True / True / True |
| hold-flip | 754–774 | 638–750 | 121 → 121 | 财报减仓 11-30 · 移出自选 · 锁盈 · 原止损 160.50 | True / True / True |

横向溢出 0；亮色结果与暗色相同。截图：

- 今日机会：[暗](compare/25-r2-390-dark-board-factmore-open.png) · [亮](compare/25-r2-390-light-board-factmore-open.png)
- 持仓（警示在前）：[暗](compare/25-r2-390-dark-hold-factmore-open.png) · [亮](compare/25-r2-390-light-hold-factmore-open.png)
- 持仓，近屏幕底部时翻到上方：[暗](compare/25-r2-390-dark-hold-flip-factmore-open.png) · [亮](compare/25-r2-390-light-hold-flip-factmore-open.png)

改后整套宽度重跑 `probe25`（[`compare/25-r2-geometry.json`](compare/25-r2-geometry.json)）：所有场景、所有分组同组高差 0，拉齐空白 0，决策槽裁字 0，横向溢出 0。代价是 crowd 场景的持仓行提示槽第一条变成「财报减仓 11-30」，1280 / 1440 下有 3 行出现省略号，390 下 1 行；全文在 `+N` 浮层和悬停里。desk 场景没有省略号。
探针量裁字时会先关掉手机按钮的透明 `::after`（index.css 用它把点击区补到 36px，不占布局，但会让 `scrollWidth` 虚高，造成误报）。

**盘中异动摆在哪：两种摆法实测。** 页面空带 = 两栏底差（堆叠时为 0）+ 盘中异动区内 CSS 两栏底差。用同一个探针、同一份夹具，只换 `RadarFull` 的位置：

| 场景 宽度 | 右栏末尾：左 / 右（差） | 空带 | 页底通栏：左 / 右（差） | 空带 |
|---|---|---|---|---|
| desk 1180 (堆叠) | 1232 / 1037 (195) | 90 | 1232 / 465 (767) | 90 |
| desk 1440 (两栏) | 1254 / 1515 (-261) | 261 | 1254 / 465 (789) | 879 |
| desk 1920 (两栏) | 1232 / 1515 (-283) | 283 | 1232 / 465 (767) | 857 |
| two 1180 (堆叠) | 689 / 514 (176) | 0 | 689 / 257 (433) | 0 |
| two 1440 (两栏) | 711 / 690 (22) | 22 | 711 / 257 (455) | 455 |
| two 1920 (两栏) | 689 / 690 (0) | 0 | 689 / 257 (433) | 433 |
| sparse 1180 (堆叠) | 397 / 514 (-116) | 0 | 397 / 257 (141) | 0 |
| sparse 1440 (两栏) | 397 / 690 (-292) | 292 | 397 / 257 (141) | 141 |
| sparse 1920 (两栏) | 397 / 690 (-292) | 292 | 397 / 257 (141) | 141 |
| **合计** | | **1240** | | **2996** |

**结论：保留「右栏末尾」。** desk 和 two 场景下它的空带小得多（1440：261 对 879；two 1440：22 对 455），合计 1240 对 2996。只有 sparse（今日机会和持仓各 1 行）是页底通栏更好（141 对 292）。1180 左右栏堆叠，两种摆法空带相同（desk 都是盘中异动区内两栏底差 90）。两种摆法都只是换位置，没有新增区块，也没有拉伸短栏。

**死常量。** `CARD` / `CARD_MIN_H` / `CARD_FOOT` 在生产代码里已经没人用，已删除，连同 `AutoSelect.test.tsx` 里那条「机会卡网格等高」的恒绿用例。`layout20.test.tsx` 的卡片高度用例改名为守因子页 `GRID.replace` 的前提（`auto-rows-fr ` 和 `--card-min:280px` 两段必须原样在）。`Cards.tsx` 头注释改成实话：`GRID` / `FillGrid` 现在只有因子页在用。
