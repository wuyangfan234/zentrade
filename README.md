# ZenTrade · 禅交易

[![CI](https://github.com/wuyangfan234/zentrade/actions/workflows/ci.yml/badge.svg)](https://github.com/wuyangfan234/zentrade/actions/workflows/ci.yml)
[![Version](https://img.shields.io/badge/version-0.58.0-2563eb)](CHANGELOG.md)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB)](backend/pyproject.toml)
[![Core license](https://img.shields.io/badge/core%20license-MIT-green)](LICENSE)

![ZenTrade 宣传图](screenshots/zentrade/promo.png)

> **链上美股交易**：[通过 Gate 邀请链接注册](https://www.gatesites.cc/zh/referral/registry?ref=UlNBXQ9Y&ref_type=103&page=superRebate)（推广链接，作者可能获得返佣；本项目与 Gate 无隶属关系。Gate 的服务地区限制以其用户协议为准，请先确认所在地区可用。推荐交易美股现货，不推荐进行高风险的合约交易！可能损失全部资金！）

> A self-hosted research, monitoring and paper-trading workspace for US swing trading.
>
> 自托管的美股波段研究、监控、回测与纸面交易系统。默认持有期不超过 7 个交易日，所有账户结果都来自模拟或纸面数据。

ZenTrade 把分散的研究流程放进同一条可审计链路：从市场数据、策略信号和机会卡，到风险许可、纸面成交、持仓管理与事件台账。每天可以没有机会；每个机会都应带触发区、失效点、目标区和时间边界。

**本项目不连接真实券商下单通道，不构成投资建议。Alpaca 镜像也只使用 paper-api。**

![ZenTrade 机会页](screenshots/zentrade/opportunities.png)

## 核心能力

| 模块 | 能力 |
| --- | --- |
| 机会工作台（`/`） | 大盘方向判断（08:35 原判 + 整点更新）、今日多空模型观察、按大盘三态（进攻 / 震荡 / 防守）限额并由策略账本打分的机会板，以及只记录的盘面雷达（盘前跳空、开盘放量、盘中强势、引擎共振）；按美东时段组织信息，结构见下文 |
| 盘面情报（`/intel`） | 侧栏「情报」页：核心指数、波动率与利率、市场宽度、板块与跨资产热力、宏观和财报日历、自选新闻；只展示，不直接触发交易。可在「设置 → 扩展页面」关闭菜单显示 |
| 策略研究 | 内置与自定义策略、因子检验、策略挖掘、回测、参数优化和样本外验证 |
| 纸面交易 | 风险预算、入场与退出、仓位管理、公司行动处理、只追加事件台账和净值重放 |
| 数据与扩展 | 数据源能力路由、Python 插件、YAML 自定义 HTTP 数据源、Parquet + DuckDB 本地存储 |
| AI 与对外接入 | 模型库可同时配置多个模型并按任务分配（如翻译用 DeepSeek、助手用 Claude）；API 密钥 + MCP 端点，让其他 agent 操作回测、策略、自选等全系统功能；新版本自动提醒 |
| 运维可观测 | 数据同步、报价、新闻、推送和保护性数据源的健康状态；支持桌面与移动端 |

| 盘面情报 | 纸面持仓 |
| --- | --- |
| ![盘面情报](screenshots/zentrade/intel.png) | ![纸面持仓](screenshots/zentrade/portfolio.png) |

<details>
<summary>查看更多界面</summary>

| 自选 | 个股分析 |
| --- | --- |
| ![自选](screenshots/zentrade/watchlist.png) | ![个股分析](screenshots/zentrade/stock-analysis.png) |

<p>
  <img src="screenshots/zentrade/m-opportunities.png" width="260" alt="手机版机会页">
  <img src="screenshots/zentrade/m-portfolio.png" width="260" alt="手机版持仓页">
</p>

</details>

截图中的账户数字均为纸面数据。

## 机会页结构

机会页自上而下：

1. **状态栏**：美东 / 北京双时钟、当前时段与下一事件、持仓名额、各引擎状态。
2. **大盘方向**：美东 08:35 生成大盘三档判断（偏多 / 观望 / 偏空）与六项依据（原判）；09:25 和 10:00–15:00 每个整点按同一份清单加「QQQ 现价」重判一次（半日市只到收盘前），页面大字显示最新一次并标时刻，原判缩成一行。原判与各次更新只追加、不改写，收盘后分别记分。情报页仍显示 08:35 原判；只展示，不推送。
3. **今日多空**：本地排名模型对自选给出看多 5 / 看空 5，只展示并做前向结算，不进入交易环、不写台账。
4. **大盘状态条**：普涨 / 平常 / 普跌，决定盘面雷达三栏的顺序。
5. **机会板**：用户可改的做多 / 做空策略按策略账本的收缩超额打分（待定、冷冻档不计分），再按大盘三态限额出卡（默认进攻 5 / 震荡 5 / 防守 0 张多头；空头只在防守态开、且为观察级）；一张卡是一张可挂的限价单（入场区、止损、目标、有效期）。开源默认方向门是日线 50 日均线门（`app/opportunity/direction_gate.py`），可通过插件替换。默认策略见 `app/services/swing_desk.py`（`DEFAULT_LONG` 现为空 / `DEFAULT_SHORT`），在机会页右上齿轮里修改，写入 `data/rules/swing.json`。机会页只展示交易机会，不显示策略账本表；各策略在当前大盘状态下的账本档位、理由与 95% 区间在因子页「机会板 · 做多策略」槽位查看。
6. **盘面雷达**：盘前跳空、开盘放量、盘中强势与引擎共振，只记录，不下单。
7. **持仓表**。

自选规则集按版本冻结：`data/rules/R{n}.json` 一版一文件，`data/rules/current.json` 指向当前版本，改勾选或参数会生成新版本。全新数据目录按 `app/services/watchlist_v4.py` 的 `DEFAULT_ENABLED` / `DEFAULT_PARAMS` 起步。规则与 3+3 都是运行数据，不进 Git。

## 默认交易纪律

以下默认值与 `backend/app/ledger/core.py`、`backend/app/services/` 中的当前实现一致；规则集可以在允许范围内覆盖部分参数。

| 约束 | 默认值 |
| --- | --- |
| 纸面初始权益 | $100,000 |
| 单笔计划风险 | 权益的 1% |
| 组合总风险 | 不超过权益的 6% |
| 基础持仓数 | 6；下单簿卡可按风险预算调整 |
| 单日新开风险 | 不超过权益的 5%；同板块同方向不超过 2% |
| 最长持有期 | 7 个交易日 |
| 开盘跳空保护 | 开盘越过触发区 2% 时作废 |
| 财报保护 | 财报前一个交易日禁开；持仓期涉及财报时按事件窗口减仓 |
| 成本模型 | $0.005/股，每笔最低 $1；滑点 5 bps |

## 快速开始

### 环境要求

- Docker 与 Docker Compose
- 一个 [Alpaca](https://alpaca.markets/) 账户及其 API Key；免费账户可用于基础行情，具体权限以 Alpaca 当前套餐为准
- 公网部署时，一个强访问密码和 HTTPS 反向代理或隧道

#### 系统配置建议

以下是单实例、单应用进程、几十只自选和常规日线研究的容量规划起点，不是所有数据规模下都保证够用的硬性最低要求。内存按整台主机计算，需同时容纳操作系统、Docker 与其他常驻服务；存储指宿主机的可用空间。

| 使用方式 | CPU | 内存 | 可用存储 | 适用场景 |
| --- | --- | --- | --- | --- |
| 轻量体验 | 2 核 | 4 GB | 20 GB | 小自选、基础监控与少量日线回测；模型季度训练或全市场同步时可能明显变慢，不建议叠加其他重任务 |
| 推荐全天候运行 | 4 核 | 8 GB | 50 GB SSD | 日常数据采集、今日多空模型、名单结算与常规研究任务；适合长期开机 |
| 较重研究 | 8 核及以上 | 16 GB 及以上 | 100 GB 及以上 SSD | 全市场多年数据、频繁矩阵回测或因子挖掘，以及较多分钟数据与研究产物 |

实际资源占用会随股票池、历史长度、分钟 K 线比例、回测矩阵和研究任务并发增加。`data/` 中的行情、事件台账、模型与研究产物会持续增长，Docker 镜像和备份也会占用空间；长期运行建议使用 SSD，并至少保留 20% 的空闲磁盘。这里的数值是配置建议，不是固定消耗或性能承诺。

#### 自进化模型与全天候运行

- **今日多空排名模型在本机训练，不需要 GPU。** 当前使用 scikit-learn 梯度提升模型，每季度重训一次，训练限制为 2 个计算线程。重训需要读取全市场历史日 K 并构建训练样本，短时的 CPU、内存和磁盘 I/O 压力会明显高于日常页面访问与排名计算；长期开启该模型时，建议至少采用上面的“推荐全天候运行”档。
- **可选的大模型功能与本地排名模型不同。** 新闻翻译、个股分析和 AI 策略生成默认通过 OpenAI 兼容 API 调用外部模型，本机不加载大模型权重，因此不额外要求 GPU，但会消耗网络与 API 额度。若自行改为本地大模型推理，所需内存或显存应按所选模型另行配置，不包含在上表内。
- **建议 7×24 小时持续运行。** 主机应关闭自动休眠，保持稳定网络与时间同步；Compose 默认使用 `restart: unless-stopped`。持续在线可按美东时间完成行情与盘前记录、盘后管道、名单生成和到期结算，持续积累前向样本，支持后续评估与季度重训。
- **全天候运行不等于全天训练或全天交易。** 今日多空模型常规每季度重训一次，平时主要做排名、结算与数据积累，且当前仅用于观察，不直接进入交易环。美股休市时没有常规盘中任务；停机后部分任务可以补跑，但实时报价、盘前记录等时点数据未必能完整恢复，开盘后才补出的名单也不计入前向成绩。

### 启动

```bash
git clone https://github.com/wuyangfan234/zentrade.git
cd zentrade
cp .env.example .env
chmod 600 .env
```

至少填写：

```ini
ALPACA_API_KEY_ID=your_key_id
ALPACA_API_SECRET_KEY=your_secret_key
AUTH_PASSWORD=replace_with_a_long_random_password
```

然后构建并启动：

```bash
docker compose up -d --build
```

打开 <http://localhost:3018>，按页面向导检查配置，并在「数据」页完成首次同步。运行时数据保存在 `./data`，不会因重新构建镜像而被纳入 Git。

默认只允许本机访问（端口绑定 `127.0.0.1`）。局域网访问在 `.env` 设置 `HOST=0.0.0.0`；公网访问请放在 HTTPS 反向代理或受信隧道之后。中国大陆网络构建可设置 `USE_CN_MIRROR=1`。

完整配置见 [配置规范](docs/configuration.md)，更新、备份、密码重置和老 CPU 兼容见 [部署指南](docs/deployment.md)。

### 可选服务

| 配置 | 用途 | 未配置时 |
| --- | --- | --- |
| `TICKFLOW_API_KEY` | 全市场盘中实时行情 | 使用 Alpaca IEX，覆盖与成交量口径受限 |
| `FINNHUB_API_KEY` | 新闻、财报核对、财务兜底与公司图标 | 对应增强能力减少 |
| `SEC_USER_AGENT` | SEC EDGAR 要求的联系标识 | SEC 财务与公告能力不可用或受限 |
| `QVERIS_API_KEY` | 期权、财报预期与电话会 | 对应付费增强项关闭 |
| `AI_*` | 个股分析、新闻翻译打标与 AI 策略生成 | AI 功能关闭，核心交易环不受影响 |
| 推送配置 | 飞书、企业微信、Webhook 或邮件 | 提醒仅保留在页面内 |

## 本地开发

要求 Python 3.11+、Node.js 20+、pnpm 9 和 [uv](https://docs.astral.sh/uv/)。

```bash
# 后端
cd backend
uv sync --extra dev --frozen
uv run --frozen pytest tests -q

# 前端
cd ../frontend
pnpm install --frozen-lockfile
pnpm test
pnpm build

# 可选：一次执行完整本地门禁
cd ..
bash scripts/gate.sh
```

前后端分开调试可使用 `./dev.sh`（Windows 使用 `dev.ps1`）。贡献规范与数据口径见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 架构摘要

```text
React / TypeScript UI
        │ HTTP + SSE
FastAPI API
        │
        ├─ 市场时钟：美东交易日、交易时段与持有期
        ├─ 数据能力总线：按数据源声明授予能力，缺失时明确降级
        ├─ 策略引擎：信号、因子、回测与研究候选
        ├─ 机会协议：触发、失效、目标和时间边界
        ├─ 证据许可：区分研究观察、可纸面执行与降级状态
        └─ 交易环 + 事件台账：准入、成交、管理、退出与重放
                 │
          Parquet + DuckDB + 本地 JSON
```

详见 [架构说明](docs/architecture.md)。

## 文档

- [部署指南](docs/deployment.md)
- [配置规范](docs/configuration.md)
- [架构说明](docs/architecture.md)
- [状态机一览](docs/state-machines.md)
- [策略指南](docs/strategy.md)
- [手动策略开发指南](docs/strategy-development.md)
- [策略语法标准](docs/strategy-standard.md)
- [因子与策略挖掘](docs/mining.md)
- [数据源插件开发](docs/plugin-development.md)
- [自定义 HTTP 数据源](docs/custom-data-source.md)
- [二次开发](docs/secondary-development.md)
- [API 密钥与 MCP 接入](docs/api-and-mcp.md)
- [维护脚本](backend/scripts/README.md)
- [贡献指南](CONTRIBUTING.md)
- [行为准则](CODE_OF_CONDUCT.md)
- [安全说明](SECURITY.md)
- [第三方声明](THIRD_PARTY_NOTICES.md)
- [更新日志](CHANGELOG.md)

## 安全边界

ZenTrade 是单用户、自托管应用，不是多租户服务。登录后拥有完整控制权；自定义 Python 策略的 AST 校验不是安全沙箱。扩展数据 URL 可能触发服务端请求，因此不要把实例开放给不受信任的人，也不要将 3018 端口直接暴露到公网。默认配置下 CORS 只允许同源，登录 Cookie 在 HTTPS 下自动加 `Secure`。「完全控制」API 密钥等同登录权限，只发给可信的 agent。部署前请阅读 [SECURITY.md](SECURITY.md)。

## 许可与归属

- ZenTrade 原创代码以 [MIT License](LICENSE) 发布，但不包括下列第三方组件。
- 项目基于 [TSP (tick-stock-panel)](https://github.com/shy3130/tick-stock-panel) 的 MIT 授权代码演进；上游版权与许可保留在 [LICENSE.upstream](LICENSE.upstream)。
- 部分策略移植保留 GPL-3.0、MPL-2.0、CC BY-NC-SA 4.0、非商用或作者原始声明；这些内容**不适用本项目的 MIT 授权**。
- 严格开源或商业使用前，必须逐项核对 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。含非商用限制的组件不应被理解为 OSI 意义上的全仓统一开源授权。
- 需要只含 OSI 许可内容的版本时，用 `python scripts/export_core.py --out <目录>` 导出开源核心版（清单见 `scripts/core_manifest.toml`）。

## 版本与构建

应用版本统一固定为 `0.58.0`，后续不再人工升号。具体构建用 Git 提交号区分，见 [版本与构建标识](docs/versioning.md)。

## 赞助

如果 ZenTrade 帮到了你，欢迎请作者喝杯咖啡。打赏完全自愿，不对应任何服务、功能或投资建议；Star、Issue 和 PR 同样是很好的支持。

<table>
  <tr>
    <td align="center"><img src="docs/assets/sponsor/wechat.png" alt="微信赞赏码" width="220"><br>微信赞赏</td>
    <td align="center"><img src="docs/assets/sponsor/alipay.jpg" alt="支付宝收钱码" width="180"><br>支付宝</td>
  </tr>
</table>

## 免责声明

本项目仅供学习、软件研究与量化方法验证。所有回测、信号、净值、收益和胜率均为历史模拟或纸面结果，不代表未来表现，不构成投资建议、证券咨询或交易推荐。第三方数据的准确性和可用性以其提供方为准。使用者须自行遵守适用法律法规、数据源条款和第三方许可，并承担全部使用风险。
