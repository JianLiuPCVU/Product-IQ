# Pacvue Product IQ — AI 工程交接与开发约束

> 本文件是生产仓库的 AI 编程入口（建议文件名：`AGENTS.md`）。目标是让首次接手项目的编程 Agent 不依赖旧对话即可继续维护、定位问题、实现需求和安全发布。正文采用中文，保留源码中的英文术语、指标 ID、API 路径及函数名；用户界面默认英文。本文记录的是 **V4.2.2 迁移基线**，不是未来版本的永久冻结规范。

> 仓库结构说明：自 2026-12 起插件源码、`manifest.json`、`package.json` 与 `tests/` 位于仓库的 `extension/` 子目录；本文提到的“仓库根目录”加载、`npm test` 等操作均指在 `extension/` 内执行。

## 0. 接手时先做什么

### 0.1 基线和事实来源

| 项目 | 基线信息 |
|---|---|
| 产品 | Pacvue Product IQ（不再使用 Sidebar 作为产品名） |
| 当前代码版本 | `4.2.2`，Manifest 的 `version` / `version_name` 与 `package.json` 一致 |
| 原开发仓库 | `dbasztg1021/product-iq` |
| 原开发分支 | `feature/ux-refresh` |
| 原基线 commit | `ea533c99f1e665a32aeb2e5e856776926f6cdfa0` |
| 原基线 tree | `c04dc8445719166daedef54dccf233e6297b4d23` |
| 新 UI 的来源 | `JianLiuPCVU/demo-pages/UX-Colab/ProductIQ`，源 commit `ba4f0f0472b262d92a9b142f21394d0445bf89a8`；已整合，不能重新整体覆盖 |
| 迁移状态 | 用户准备将 4.2.2 转入生产专用仓库；新仓库地址、分支保护、CI/CD、发布负责人尚未提供 |
| 文档基准 | 2026-12-10，已读取上述 GitHub 基线源码及其 README、AGENT-PREVIEW、TRACKING；旧对话用于解释业务决策和已知实测 |

原仓库的 `main` 和 `feature/agent` 不是本次生产迁移的最新源码。新仓库可能采用全新的 Git 历史，不必要求其 commit SHA 与旧仓库相同；应以文件内容、版本与功能一致性核对迁移。不要从旧仓库重新拉取整套代码覆盖生产仓库。

**阅读优先级：** 当前已授权需求 > 新仓库实际源码及最近确认的产品决策 > 本文件的 4.2.2 规则 > README / AGENT-PREVIEW / TRACKING 中的历史记录。文档与当前代码冲突时，先指出差异、核实目标规则，再改动；不要根据旧 changelog 自动恢复旧行为。未经验证的接口推断不是正式契约。

### 0.2 初次接手执行步骤

1. 检查仓库状态：`git status --short`、当前分支、`git log -1`、`manifest.json`、`package.json`。如果有未提交的用户改动，保留，不擅自覆盖。
2. 阅读本文件及三个既有文档。按任务定位下文模块，先读相关函数、调用方和测试，再编辑。
3. 在干净的本地环境运行 `npm test`（实际执行才算通过）；检查失败是否为基线已有问题。建议 Node.js 22 LTS 或更新的兼容版本，项目未锁定 Node 版本；浏览器最低版本见 Manifest。
4. 用实际 Chrome/Edge 开发者模式加载仓库根目录（含 `manifest.json`），记录基线 UI、关键网络请求和测试结果。无真实授权账号时只用 mock，明确标注不能验证的部分。
5. 按新需求建立小范围改动/分支、补测试、提供可复现验收步骤。生产合并、商店提交、后端/SSO 配置变更、权限扩张都需对应负责人确认。

### 0.3 对 AI 的工作规则

- 不要为了代码风格或采用新框架重写已正常工作的功能；UI 调整不应修改 API、登录、权限、指标口径、会话和数据过滤。当前实现是经过多轮真实接口调试逐步形成的，很多看似冗余的字段有业务含义。
- 优先复用现有模块和测试。修改 API 前先对比主系统的 method、path、headers（脱敏）、payload、response 及真实数据口径；不要猜字段、大小写、日期格式或 HTTP 方法。没有真实样本时先用最小验证方案。
- 只处理本次需求的范围。生产环境不要自动尝试多种请求或静默放宽查询范围；更不能硬编码某客户的账户、ASIN 或 Vendor Group ID。
- 对用户报告：修改版本、影响范围、文件、验证结果、已知限制、回退方式。区分源码检查、mock、真实浏览器、真实账户及线上发布，不虚报测试或发布完成。
- 新代码不得将认证信息、客户业务数据、Agent 对话原文、真实请求样本写入源码、文档、日志、测试或 commit。对外部编程模型同样执行公司数据安全政策。生产账号、商店、第三方平台凭证由授权人员管理。

## 1. 产品目标、边界与当前能力

产品是基于 Chrome Manifest V3 的原生侧边栏扩展，可在零售网站商品详情页（PDP）展示当前 Pacvue 账户下的商品绩效，并在侧栏提供 Pacvue Agent 对话与 AI Insights。它不是独立后台、网站爬虫或外部模型客户端。当前没有自建中间服务；浏览器使用 Pacvue 已有 API。生产用户使用自己的 Pacvue 账户权限。

| 能力 | Amazon | Walmart | Target |
|---|---|---|---|
| PDP 商品识别 | ASIN + Market | US productId | US TCIN |
| 商品授权/可用性验证 | `checkAsinIfUser` | 精确匹配的账户范围绩效数据；无单独归属接口 | Catalog 精确匹配 TCIN；不是绝对归属证明 |
| 绩效模式 | Real Time / History | History | History |
| 粒度 | Real Time H/D/W/M，History D/W/M | D/W/M | D/W/M |
| 核心指标数 | Real Time 7，History 19（4.2.5 起含 Open PO） | 17 | 9 |
| YoY / PoP | Sales 支持，Inventory 不支持 | Table 支持，Sale Price 不参与比较 | Sales 支持，Inventory 不支持 |
| 商品信息 / Refresh | 有 | 有 | 有 |
| Open in Pacvue | 有，商品详情深链 | 无（4.2.1 移除） | 无（4.2.1 移除） |
| 独立 Price History | 有，卖家价格 | 无（4.2.1 移除，仍保留 Sale Price 绩效指标及返回字段） | 无 |
| AI Insights / Agent | US / EU 登录区支持（EU 自 4.2.5） | US / EU 登录区支持 | US / EU 登录区支持 |

**US 登录区 ≠ Amazon US Marketplace。** 登录区 `US/EU/CN` 决定服务域名；商品 market/countryCode 来自 PDP URL。US 登录区可能包含多个 Amazon Marketplace。Agent 当前支持 US 与 EU 登录区（4.2.5 起，按登录区选择 Agent 服务），CN 未验证仍关闭；这与浏览器商品市场无关。Walmart/Target URL 识别目前仅实现美国站。EU/CN 登录和完整数据覆盖仍需实际验收，不应对外声称已完全支持。

核心 UX：打开侧栏后登录；自动识别当前商品，加载数据；可选日期和对比、切换 Amazon 模式及粒度、选择最多三条指标曲线、悬停联动摘要；AI Insights 默认 Auto，Agent 可在普通网页做通用查询。切换浏览器网页不应自动重置正在进行的手动 Agent 对话。

## 2. 工程架构与文件导航

原生 HTML/CSS/JavaScript ES Modules，无 React/Vue、无运行时 npm 依赖、无需打包构建、无 content script、无购物站脚本注入。`package.json` 只配置原生 Node test runner。后端由 Pacvue 维护，仓库不包含后端服务实现。

```text
manifest.json ──> background.js ──> analytics-worker.js
             └─> panel.html + panel.css + agent.css
                  └─> panel.js (页面状态、登录、授权、协调数据)
                       ├─> core.js (URL / 区域 / 格式化)
                       ├─> api.js (认证 / HTTP / 市场范围缓存)
                       ├─> data.js + endpoints.js (Amazon)
                       ├─> retail.js + retail-endpoints.js (Walmart / Target)
                       ├─> periods.js + comparison.js + metrics.js (时间及指标口径)
                       ├─> chart.js + calendar.js + tooltip.js (显示与交互)
                       ├─> ai-insights.js (自动分析)
                       ├─> agent.js (手动 Agent 与对话 UI)
                       │    ├─> agent-protocol.js (与 Auto 共享协议)
                       │    ├─> agent-history.js / agent-debug.js
                       │    ├─> agent-report.js / agent-interactions.js
                       │    └─> thinking.js (分析步骤展示)
                       └─> analytics.js (事件白名单与转发)
```

| 文件/目录 | 职责及编辑时注意事项 |
|---|---|
| `manifest.json` | MV3、固定扩展公钥、名称、版本、权限、服务工作线程、side_panel 入口和 icon；不是普通 UI 文件 |
| `background.js` | 注册 analytics worker；`chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true})` |
| `panel.html` | 稳定 DOM IDs、登录、工作区、日期、对比、绩效和价格模块；Agent/AI Insights 由 JS 创建 |
| `panel.js` | 主控制器：`load`、`refreshData`、`requestSource`、`ensureSources`、`rows`、`insightSnapshot`、`renderMetrics`、`renderPrice`、登录与登出 |
| `api.js` | `Api`：登录、多账户选择、SSO、token 续期、请求、`requestMarketPerformance`、`marketVendorGroups` |
| `core.js` | `regions`、`identifyProduct`、`productKey`、`zone`、`format` |
| `endpoints.js` / `data.js` | Amazon 请求模板、`buildRequest`、`fetchSource`、`normalize`、`fetchDetail`、日期验证 |
| `retail-endpoints.js` / `retail.js` | Walmart/Target 独立契约、分页、Catalog、series 和指标公式 |
| `metrics.js` | Amazon 指标定义、`dashboardRows`、`summary`、`numeric`、`lastPoint`、`toggle`、`compact`；配色也是此处 |
| `periods.js` / `comparison.js` | API 时间标签规范化、`endInventory`、粒度、比较区间、比较配对、变化率 |
| `chart.js` | 原生 SVG、独立 Y 轴、自适应 X 轴、Tooltip、卖家价格和交互；不改变指标实际数据 |
| `calendar.js` | 单月日期选择、月/年快速选择、快捷范围、`mdy`；调用方保存 ISO 日期 |
| `panel.css` / `agent.css` | 基础样式及后续 UX 覆盖，`agent.css` 后加载且包含 Product Insights 样式；修改时检查最终 cascade |
| `agent.js` / `agent-protocol.js` | Agent 生命周期与网络协议；两者不能与 demo 版随意替换 |
| `ai-insights.js` | 独立 quick analysis 会话、快照 prompt、进度流、缓存、采纳会话 |
| `agent-history.js` | 本地 account-scoped history、记录校验、恢复中断状态 |
| `agent-report.js` / `agent-interactions.js` | 声明式报表、问答卡片与 follow-ups；不得执行服务端代码或业务动作 |
| `agent-debug.js` | 仅开发安装可用的脱敏、有限大小、内存调试缓冲 |
| `thinking.js` / `tooltip.js` | 展示分析进度、动画、提示；不得虚构后端已完成工作 |
| `analytics.js` / `analytics-worker.js` | Segment 白名单、身份、队列及传输；与业务查询隔离 |
| `price-display.js` | 旧 Walmart 价格稳定摘要 helper；4.2.1 后 panel 不再使用，但保留源码和测试，不代表需要恢复该模块 |
| `assets/` | 本地字体、授权文件、品牌及界面 SVG/PNG、五种扩展 icon；发布不能漏文件 |
| `tests/` | 4.2.5 起 22 个 `*.test.js` 文件（4.2.2 基线 17 个）；改动应针对对应模块补测试 |
| `README.md` / `AGENT-PREVIEW.md` / `TRACKING.md` | 详细历史变更、Agent 协议演进、埋点计划；历史描述不等于当前行为 |

## 3. 浏览器扩展身份、登录与数据安全

### 3.1 身份及权限不可随意改变

- `manifest_version: 3`，`minimum_chrome_version: "116"`（现有声明；生产兼容性仍需按实际使用的 API 验证）。固定扩展 ID：`jffeebkibghbhkfcfilaomonjnlobpmm`。保留 Manifest 的 `key` 原值，它是公钥，不是签名私钥。
- 现有权限仅 `storage`、`tabs`、`sidePanel`、`identity`。Host permissions 为 US/EU/CN 的 `api` / `apiuser` 域及 `https://api.segment.io/*`。不要为了省事申请 `<all_urls>`、`history`、`scripting`、`management` 或额外站点权限。
- `tabs` 用于读取当前活动标签页 URL 和监听切换，以识别商品。浏览器可能用广义浏览历史描述此权限；插件不读取用户其他历史记录，不扫描购物页正文。
- 页面入口固定 `panel.html`；没有远程 JavaScript、远程 SDK、外部字体或执行服务端返回的脚本。保持扩展 CSP 兼容。`agent-debug.js` 用 `chrome.management.getSelf()` 检测安装类型，不需要新增 management 权限。
- 改仓库位置不必改扩展 ID。若换为新商店条目或签名身份，需要先确认现有客户升级策略及 Okta 回调，不能把旧 ID、登录状态与历史自然迁移视为必然。

### 3.2 区域与登录接口

| Server region | 用户服务根地址 | 数据服务 origin | 主系统 web |
|---|---|---|---|
| US | `https://apiuser.pacvue.com/api` | `https://api.pacvue.com` | `https://product.pacvue.com` |
| EU | `https://apiuser-eu.pacvue.com/api` | `https://api-eu.pacvue.com` | `https://product-eu.pacvue.com` |
| CN | `https://apiuser.pacvue.cn/api` | `https://api.pacvue.cn` | `https://product.pacvue.cn` |

`Api.serviceRoot` 按 retailer 构造 `/commerce-admin-newui`、`/commerce-walmart-ventures-api`、`/commerce-target`。`retail.js` 的模板路径已有服务前缀，请求时先移除再交给 `requestService`，不要重复拼接。

登录状态机：

- `POST /Login/v2`：username/password；用户服务；返回 `code=212` 表示需选择账号（loginToken + userClients），不是登录失败。
- `POST /Login/onceTokenLogin`：token + userId；完成账号选择。`code=213` 进入 SSO。
- **Web-session SSO（4.2.3）**：登录页按钮 4.2.4 起名为 `Sign in with Pacvue website`（原 `Sign in with SSO`），密码用户也可用。用户先在 Pacvue 网页完成登录（含 `@colpal.com`、`@pg.com` 这类强制 SSO 客户的专属入口，如 `/login/colgate`；GroupM 等白标登录后跳转不影响），插件用浏览器网页会话 cookie 调一次 `GET {region.account}/User/crossAuthCode`（`credentials:'include'`），再以旧版 token 模式 `GET /login/byCrossAuthCodev2?authCode=…`（`credentials:'omit'`）换取插件自己的 token，之后与普通登录完全一致（`save`、userinfo、续期、Vendor Group）。`region.account` / `region.webLogin` 在 `core.js`，均已在 host permissions 内。无网页会话时打开 `webLogin`，并在 Pacvue 标签页离开登录/SSO 中转页（`core.isWebSessionReadyUrl`）或每 5 秒轮询（最多 10 分钟）时自动继续，Continue 为手动兜底；212 多账号复用选择界面并发送 `IsSSO:true`。一次性 code 与 token 不得记录。依赖网页内部接口（非插件正式契约），网页改动登录接口时需回归。强制 SSO 账号走 `/Login/v2` 会被后端以 HTTP 401 拒绝，属预期。
- SSO：`chrome.identity.launchWebAuthFlow`，Okta PKCE S256 + state 校验，回调 `chrome.identity.getRedirectURL('okta')`；固定 ID 时为 `https://jffeebkibghbhkfcfilaomonjnlobpmm.chromiumapp.org/okta`。`/front/oauth2/v1/token` 用数据服务，随后用户服务 `/Login/oktaTokenLogin`。客户端配置见 `api.js`，不要擅改或把 token 记录到日志。
- `code=200` 且存在 accessToken 才保存 `session`。`GET /User/userinfo` 获取 userName/mail（显示）及 userId/clientId（身份）。userinfo 失败不应伪造 ID，也不应否定已经成功的普通登录。
- `Api.ready()` 在过期前约 5 分钟触发续期，`/Login/refreshToken?refreshToken=...`，使用共享 `refreshing` promise。续期仍保留已验证身份信息。**refresh token 一次性有效**（续期返回新 refresh token，旧的随即失效；access token 有效期 10 小时，2026-12-17 实测）。每个窗口的侧边栏各有一个 `Api` 实例，共享同一 `session` 存储：4.2.4 起 `ready()` 续期前先读存储，若同账号已有更新的 session 则直接采纳；续期失败后立即及 `refreshRecheckMs`（1.5 秒）后各复查一次存储，只有存储中仍是失败的那个 refresh token 才清除登录；存储中为其他账号时不采纳也不清除，存储已清空时跟随登出。不要回退为续期失败即 `clear()`。登录、登出、续期递增 `epoch`，清除市场范围缓存；旧响应不得跨 epoch 生效。
- `Api.raw` 默认有 body 为 POST、无 body 为 GET，支持显式 method；注意无 body POST 的市场查询例外。认证请求 Authorization = tokenType/Bearer + accessToken，`credentials:'omit'`，JSON；HTTP 成功后普通 API 还要求 `code===200`，解包 `data`。有调用方 signal 时组合 60 秒超时，否则 30 秒。独立 Agent 接口不一定采用此 envelope。
- 密码只在表单/登录请求中使用，插件不持久化。4.2.4 起记住上次成功登录的 region 与 username（`loginPrefs`）并预填；浏览器密码管理器不会在插件页面保存/填充密码（2026-12-17 实测），因此不使用 Credential Management API；免输密码依靠网页登录态按钮 **Sign in with Pacvue website**（即 4.2.3 web-session 流程，密码用户与 SSO 用户通用）。插件存储中不得出现密码（`login-autofill.test.js` 检查）。Token 保存于扩展 `chrome.storage.local` 的 `session`，不是公司保险库；迁移时不要复制该存储到 Git。生产安全审查应评估存储、token 续期及跨面板一致性，不要误称本地存储已加密。

## 4. 商品识别与 Product Insights 生命周期

`core.js` 仅处理 HTTPS、受支持域名和路径，商品 ID 保留字符串，避免大整数精度丢失。

- Amazon：`amazon.<suffix>`，允许 `www.`，路径 `/dp/{ASIN}`、`/gp/product/{ASIN}`、`/d/{ASIN}`、`/asin/{ASIN}`；10 位字母数字 ASIN 转大写。suffix 映射：com→US、ca→CA、com.mx→MX、co.uk→UK、de→DE、fr→FR、it→IT、es→ES、nl→NL、se→SE、pl→PL、com.be→BE、co.jp→JP、in→IN、sg→SG、ae→AE、sa→SA、com.br→BR、com.au→AU、com.tr→TR、eg→EG。
- Walmart：`walmart.com`/`www.walmart.com`，`/ip/{id}` 或 `/ip/{slug}/{id}`；只用路径 productId，不用 catalogItemId。
- Target：`target.com`/`www.target.com`，`/p/-/A-{id}` 或 `/p/{slug}/-/A-{id}`；只用末端 TCIN，不用 preselect 或 query string。
- `productKey = retailer:countryCode:id`，相同 ASIN 不同市场是不同上下文。URL 不变的变体切换无法识别，这是现有限制，不要宣称已经解决。

`panel.js` 用 `chrome.tabs.query({active:true,currentWindow:true})`、`onActivated`、`onUpdated` 识别。`load(force)` 的关键机制：`navigationCheck` 防查询竞态；`sequence` 标识商品切换；`controller` 取消归属检查；`dataEpoch` 及 `sourceControllers` 隔离日期/刷新/商品请求。相同商品非强制加载时不重复查；手动刷新必须重新加载。非 PDP 清理旧商品并显示空状态。认证失败或未获授权不展示旧数据。

Amazon 授权：`POST /asinDetail/chrome/checkAsinIfUser`（相对 Amazon 服务根），body `{asin,countryCode}`，要求返回严格 `true`。`false` 才显示不关联，其他返回表示无法确认。Target 先查 Catalog；Walmart 无独立归属接口，依靠当前 token 范围与返回 productId/market 校验，不把无数据解释为“不属于账号”。

`refreshData` 清空数据、错误、状态及 AI Insights 当前请求；Amazon 单独启动 detail、price 和绩效请求，Target 用 Catalog detail，Walmart 用 Daily Table 补商品信息。`requestSource` 捕获商品、日期、`dataEpoch`、`sequence`，完成时检查两个 ticket；独立源 loading/error/Retry，不因慢库存阻塞已完成的销售。历史库存曾约 9–10 秒，是已观察到的后端延迟，不用伪造 0 或假进度解决。

## 5. Amazon API 契约（最高优先级回归项）

以下路径相对于 `/commerce-admin-newui`。完整固定字段在 `endpoints.js`，动态字段在 `data.js`，实际发送经 `api.js`。除 Market mapping 特殊说明外，下表均为 POST，传入 JSON body。

| Source / 功能 | API path | 市场字段 | 粒度 / 关键字段 |
|---|---|---|---|
| Realtime Sales | `/sales/realTimeSalesPerformance` | `markets:[countryCode]` + `vendorGroupIds` | `tabPosition:H/D/W/M`；H 时 `hourlyType:'Trend'`，其他为空；原 dimension Daily，非 H 比较时 Period；保留 `queryDailySalesData:false` |
| History Sales | `/sales/productSalesPerformance` | `markets` + `vendorGroupIds` | `tabPosition:D/W/M`、`dimension:'Period'`、`snsClientDate=day()`；Manufacturing / Retail 原大小写；对比时 `isShowCompare:true` |
| Realtime Inventory | `/Inventory/getHighlyAvailableInventoryPageChart` | `market:[countryCode]` + `vendorGroupIds` | 始终查 H 数据，`repSuggestionType:'4'`；其他粒度前端取桶内最新有效库存 |
| History Inventory | `/Inventory/getInventoryForecastPageChart` | `market` + `vendorGroupIds` | `dimension:Daily/Weekly/Monthly`、`distributorView:'MANUFACTURING'`、`sellingProgram:'RETAIL'`、`needSales:false`、**`needPurchase:true`**、`forecastType:'1'` |
| Price Tracker | `/bugBoxTracking/getBugBoxRate` | `countryCode`，无 vendorGroupIds | `asin`、`date:[start,end]`、起止日期、US `moneySymbol:'$'`；卖家序列，不使用绩效聚合参数 |
| ASIN Detail | `/asinDetail/getAsinDetail` | `countryCode` | `asin` 和 `asins` 均为同一 ASIN、`fromPageTab:'5'`、`date` 与起止日期一致；拒绝返回不匹配的 ASIN/market |
| Ownership | `/asinDetail/chrome/checkAsinIfUser` | `countryCode` | `{asin,countryCode}`，不加 Vendor Group 字段 |
| Market Mapping | `/accountManage/market/search` | 返回市场列表 | **无请求体 POST**，当前账号认证；见下节 |

动态日期 `startDate/endDate` 为 `YYYY-MM-DD`，`uniqueTimeZone` 使用现有 `zone()`（本机当年 1 月 1 日 UTC offset 小时数；不要自行改为实时 DST 偏移）。两个 searchKeys 位置（顶层、`productValue.searchKeys`）都设置当前 ASIN，`dateFilterMode:'Custom'`，保留模板中的 `searchType:'3'`、`searchKeyCondition:'0'` 等字段。不同 API 枚举大小写不可统一替换。

### 5.1 Vendor Group 过滤：不得回归

**背景：** 4.1.8 以前模板中的 `vendorGroupIds:[]` 直接发到后端，即使已传 `market:[US]`，History Inventory 仍返回远大于主系统的库存结果。曾只替换为主系统对应 Market 的 Vendor Group IDs，结果即恢复正确。根因是实际查询范围不足；不能据此断言后端必然混入了其他国家，可能是同市场账户组范围不同。研发确认数据来源为 `accountManage/market/search`。初次误用 GET 收到 HTTP 405，响应 `Allow: POST`，4.1.10 改为无 body POST 后继续推进。4.1.11 补实时库存，4.1.12 补两个 Sales。

当前实现：`data.fetchSource` 的四个核心绩效 source 均调用 `Api.requestMarketPerformance(path,body,signal)`；`buildRequest`/模板中的空数组只是构造占位，**最终网络请求不得发送空 Vendor Group 数组**。其他接口走原 `Api.request`，不要强行加过滤字段。

返回示意（合成数据，不是真实客户 ID）：

```json
{"code":200,"data":[{"name":"US","marketAccountList":[{"vendorGroupId":"101"},{"vendorGroupId":"102"}]},{"name":"CA","marketAccountList":[{"vendorGroupId":"201"}]}]}
```

`marketVendorGroups(rows)` 严格校验数组、市场 name、marketAccountList 和正数 ID；市场转大写，ID 转字符串、去重，只保存市场→IDs，忽略名称、Vendor Code 等不必要信息。对同一市场取全部返回 ID，不与 `hasSnsDataVendorIds` 求交集（此前是待调查的假设，未采用）。

`requestMarketPerformance` 读取 `body.markets ?? body.market`，要求唯一有效 market；等待 `ready`，记录 epoch，复用该 epoch 的 `marketScope.promise`；请求 `/accountManage/market/search` 时显式 `method:'POST'`、body undefined，走 authenticated requestService。并发销售/库存共享一个请求；不让某个商品的 abort 取消其他请求的共享查找。失败清除该 promise，以便 Retry。映射缺失、无 ID、响应无效、账号变化或调用者取消均阻止绩效请求。发送前再次检查 epoch，并将非空 `vendorGroupIds` 注入最终 body；保留原 market(s)、日期和业务字段。不得 fallback 到 `[]`、所有市场 IDs 或旧账号缓存。真实账号完全无 Vendor Group（如可能的非 Vendor 业务）目前会报错；是否支持此类账号需研发明确契约后设计，不得自行解除过滤。

History Inventory 返回中的 `openPurchaseOrderQuantity`（与 `xAxis` 对齐的数组）自 4.2.5 作为 History 指标 Open Purchase Order Quantity 展示，按最后有效值汇总；Pacvue 网页 Inventory 页顶部汇总使用 "Latest Data" 快照，日期可能晚于图表最后一个点，两者可能不同。`needPurchase:true` 曾特意保留以获取 WOC 等信息。即使主系统某个请求 `needPurchase:false`，也不能直接照抄；需分别验证参数影响。市场 scope 失败在 UI 显示 `Unable to resolve marketplace scope (HTTP xxx). Please retry.`（有可识别 HTTP 错误时）；没有 IDs 为 `No vendor groups available for this marketplace.`。

### 5.2 返回处理

Amazon 绩效 response 的 `xAxis` + 指标数组，或 `{periodData,compareData}`。`normalize` 产生 series `{key,label,points:[{time,value,axisLabel?}],comparePoints?}`，实际 0 保留，未返回位置为 null，不用 falsey fallback。Price 返回 `dataList`，每个 sellerId/seller/priceChangeData 映射到共享 axis，保留 price/bugBoxRate 元数据。不要将 `xAxis` 再按任意独立排序而丢失数组位置关系。

## 6. Walmart / Target API 契约

### 6.1 Walmart

只用 `POST /commerce-walmart-ventures-api/dataCenter/defaultTable`，不调用 Walmart Chart。`dataSet:'OmniMetrics'`、`aggregations:['productId']`、`filters.productId:[id]`、`dateDimension:Daily/Weekly/Monthly`，列组固定 OverallSales/OnlineSales/StoreSales/Advertising/Inventory。`pageSize=100`、按 date ascending，`hasNextPage` 完整分页（最多 1000 页），与 total 校验；发现空的后续页、重复 product-market-period、其他 productId/market、超范围日期或页数超限时报错，不拿部分页当完整区间总量。

D/W/M 按 API 请求原生聚合；`periodAxis` 建立期望时间桶，缺失记录以 null 表示。Daily 数据仍必须用于区间摘要及商品信息（最新有效名称、品牌/分类、图片、Sale/List Price、数据日期等），不能因为 4.2.1 隐藏独立 Price History 就删除 Daily Table、Sale Price 指标或返回字段。`walmartData` 仍返回 `series, recordCount, price, detail`；隐藏模块后不再调用 Walmart price render，`price-display.js` 的旧 helper 不是当前展示规范。

Walmart 无独立商品归属校验接口。对无数据提示当前商品、日期无记录，不能推断用户没有该商品权限。商品标识是路径中的 productId，禁止用其他 Walmart 数据 ID 替代，除非业务需求和后端契约确认。

### 6.2 Target

- `POST /commerce-target/catalog/page`：`targetProductSearchType:'TCIN'`、`targetProductSearchValue:[id]`、`tcinStatus:[1]`；最多 100 页，精确匹配 `String(tcin)===id`，第一条匹配用于基础信息，不能把多个 Vendor Catalog 行当多个商品汇总。未匹配提示 catalog scope 内未找到。Catalog 样本没有图片，不凭空补图。
- `POST /commerce-target/sale/getPerformanceChart`：`targetProductSearchType:'TCIN'`、`targetProductSearchValue:[id]`、`productGroupBy:'TCIN'`、`byProduct:true`、`dimension:Daily/Weekly/Monthly`。原生比较参数见第 7 节。
- `POST /commerce-target/inventory/inventoryProductChart`：`productSearchType:'TCIN'`、`productSearchKeys:[id]`、`dimension:'Period'`、`tabPosition:D/W/M`。不要回退到旧库存 URL。
- `normalizeTarget` 从 `xAxis` + `data` 下的 `xxxList` 映射指标，去掉 List 后缀；只在 `showCompare===true` 时读取相应 CompareList，不把比较数组当当前指标。

三个平台的图片渲染使用 HTTPS 且现有 host allowlist（Amazon 图片 CDN / Walmart 图片域）。新增图片来源先验证，不任意加载 URL。

## 7. 日期、粒度、对比、缓存与计算口径

### 7.1 日期与时间

默认日期 `day(-8)` 到 `day(-2)`，含首尾 7 天（避免最近尚未完整数据的时段）；用户实际选定范围保存为 `reportRange`，启动时验证后恢复。允许过去和今天，不允许未来日、无效日或 start>end。`calendar.js` 单月选择起止、年/月快速选择、Last 7/14 days、This week 快捷项；显示 `MM/DD/YYYY`，传给 API 与存储始终是 ISO `YYYY-MM-DD`。

`periods.js` 不是简单 `new Date(raw)`：不同源可能使用 MDY、DMY、`W44,2026 (25/10)`、`W44,2026 (10/25)`、`W43,10/25/2026`、`Oct-2026`、小时字符串。按源默认顺序（Amazon 历史库存 MDY，Sales DMY 等）并根据查询范围、周日起点对整个 response 推断统一日期顺序；不逐点混用。周桶周日起始，月桶首日；允许跨查询起始日的不完整首周/月。UTC 在此用作 wall-clock 日期表示，不是将 API 本地时间实际转换时区。

H/D/W/M API 聚合原则：Sales 及历史库存直接请求对应粒度，不能客户端用日数据重新发明周/月销售定义。Amazon Real Time Inventory 是例外，始终取得 H，通过 `endInventory` 按销售时间轴或 periodAxis，取桶内最后有效值；无值 null，不前向填充，不累加库存。默认粒度 Real Time H、其他 D；粒度状态独立保存于当前面板会话。

### 7.2 YoY / PoP

默认 None。YoY 前一年对应日（闰日 2/29 clamp 为 2/28）；PoP 紧邻当前起始日前、等长且不重叠的区间。`comparisonRange` 与 `comparisonFields` 是日期来源。

只对 Realtime Sales、History Sales、Walmart History、Target Sales 发送 native comparison。Amazon Sales 有 `compareStartDate/compareEndDate`、`isCompareCustom`（PoP true）、`onlyCompareSummaryData:false`；History Sales `isShowCompare:true`，Realtime Sales 非 H 时 `dimension:'Period'`。Walmart `isShowCompare:true,isCompareCustom:false,compareType:YoY/PoP`；Target Sales 同样，并设置 `popStartDate/popEndDate/yoyStartDate/yoyEndDate` 与 `onlyCompareSummaryData:false`。Inventory 与 Price 不做假比较，也不额外向前一年请求库存来模拟比较。

`pairedPoints` 允许 Amazon 当前和比较数组等长且都短于 xAxis 时按前缀对齐、尾部 null（3.4.1 修复）；其他不明确长度拒绝。比较请求失败而 base 尚无值时可回退到 **同市场、同日期、None 比较** 的请求取得当前数据；此 fallback 不得绕过 Vendor Group scope。变化率 `(current-previous)/abs(previous)*100`，百分比型指标显示百分点 pp；缺失、分母为零时不计算相对变化。

### 7.3 缓存和摘要 vs 曲线

`sourceKey` = source + 非默认 grain + 支持的 compare；日期/商品/刷新触发 `cancelData` 清空 loaded/errors/states，隔离旧响应。`ensureSources` 同时确保默认粒度及当前粒度所需源，去重请求。对比模式和粒度切换时复用可用数据；不要每次重绘重查。

**指标卡片与趋势图使用不同数据口径**：未 hover 的摘要基于默认粒度完整区间汇总（`rows(false)`）；趋势图与 hover 按当前粒度 `rows(true)`。悬停/键盘检查只显示对应时点，不修改区间范围，不触发 API 或自动分析；离开恢复摘要。切换粒度不能改变区间总额。比例类摘要用总量之比，而不是平均每日比例。

### 7.4 指标计算规则（源码定义为准）

通用：`numeric` 把 null、undefined、空字符串、非有限数变为 null，保留真实 0；缺失或必要分母 0 显示 `—`。Sum 忽略缺失但全缺失返回 null；库存/价格/WOC 取时间排序最后有效点；百分比单位由定义决定，不重复乘 100。`compact` 仅 UI K/M/B 格式，真实计算保留原值。Currency 随 `countryCode`，不要假定所有市场美元。

| Amazon 模式 | Sum | Ratio / derived | Latest valid | Mean |
|---|---|---|---|---|
| Real Time（7） | orderedRevenue, orderedUnits, cogs, glanceViews | avgSalePrice=revenue/units；cvr=units/views×100 | highlyAvailableInventory | 无 |
| History（19） | orderedRevenue, orderedUnits, shippedRevenue, shippedUnits, adSales, adSpend, glanceViews, adClicks | avgSalePrice=orderedRevenue/orderedUnits；shippedAsp=shippedRevenue/shippedUnits；totalRoas=adSales/adSpend；organicPv=glanceViews−adClicks；cvr=orderedUnits/glanceViews×100 | sellableOnHandUnits, sellableInTransitUnits, openPurchaseOrderQuantity（4.2.5，来自 History Inventory），woc | buyboxOwnership, netPpm（有效点算术平均，非加权） |

Walmart 17 个指标：`overallSalesAmount/Units`、`onlineSalesAmount/Units`、`storeSalesAmount/Units`、`adSalesAmount`、`adSpend` 求和；`overallAsp/onlineAsp/storeAsp` 对应销售额/销量；`digitalPenetration`=onlineSalesAmount/overallSalesAmount×100；`adRoas`=adSalesAmount/adSpend；`salePrice`、`overallOnHandUnits`、`overallInProgressUnits`、`overallWoc` 取最后有效。完整实际 ID 见 `retail.js`（Units 指上述前缀加 Units）。

Target 9 个指标：`saleAmount`、`saleQuantity`、`rmsAdSalesAmount`、`rmsAdSpend` 求和；`avgSalePrice`=saleAmount/saleQuantity；`rmsAdRoas`=rmsAdSalesAmount/rmsAdSpend；`onHandQuantity`、`onTransferQuantity`、`onPurchaseQuantity` 最新有效。

## 8. UI、图表与 4.2.x 改版约束

4.2.0 将 UI 团队的布局、样式、资源和交互选择性移植到 4.1.12；原 UI 仓库携带的是较早业务 JS，直接覆盖会丢 Vendor Group scope 及 Agent 4.1.8 兼容修复。**以后也不要把 demo 目录整体复制为生产代码**，包括 `index.html`、`dev/`、mock Chrome runtime。当前分支不包含这些 demo 文件。

- 结构：登录/账户选择；账户行、Product Insights / Agent 切换；商品行（平台+市场+ID）及信息、刷新、Amazon 专属跳转；日期/对比；AI Insights；模式 Tab（仅 Amazon）、选中摘要、Performance Trend、全指标列表；Amazon 专属 Price History。
- 商品基础信息默认折叠；没有 PDP 的空状态不显示上一商品；跨平台切换必须重新设置模块 `hidden`/disabled，不可残留 Amazon 功能到 Walmart/Target。
- 指标最多选三条，选第四条替换最早的选择，允许取消全部。不同平台及 Amazon 两模式独立记忆选中集合（当前面板）。默认 Amazon Revenue/Units/对应 Inventory，Walmart Overall Sales Amount/Units/On-Hand，Target Sale Amount/Quantity/On Hand。指标配色以 4.2.x 的 `metrics.colors` 为准：`#2363D5`、`#E26F35`、`#0BA68C`。
- 绩效图每个指标独立 Y 轴：一条左侧，两条左右，三条左一右二；同一指标 current/compare 共享轴，比较线虚线。3–5 个适应范围的刻度、K/M/B、百分比。全非负/全非正不无故跨零；轻微反号不扩成完整另一侧刻度（少数侧不超过主侧 20% 时仅按极值约 5% 余量）；真实负值、零线、hover 数值保留。不要改回强制对称或所有指标同一 Y 轴。
- X 轴根据文本宽度自动减少/倾斜标签，首尾尽量保留；窄绩效图区适当缩小轴字体。Tooltip 读原值、完整日期及比较时间，`chart.js` 使用 DOM/SVG 安全渲染。价格图独立共享价格轴，Amazon.com（若存在）置顶、橙色、默认前三卖家、可切换卖家；不套用独立绩效轴。
- 字体 Roboto Flex 变量字体本地 WOFF2，`assets/fonts/OFL.txt` 随包保留，body/控件/SVG 继承统一字体；字体就绪后重新测量绘图。禁止新增远程字体请求。
- 4.2.2 日期区域：`agent.css` 末尾的 container query（`.date-control` 的实际内容宽度而非浏览器名称）。给右侧 calendar icon 保留空间，`#dateRange` 可 wrap，date segments 不拆日期；≤350px 缩小间距及 padding，≤300px 隐藏重复的视觉 `Date Range` 标签，保留 accessible label 与完整两日期，极窄允许换行。真实 Chrome 与 Edge 的可用 CSS 像素宽度/滚动条/缩放可不同，不要用 UA sniff 或只针对某浏览器的固定偏移。新增布局要测宽度、缩放、字体、日期选中/End date 临时状态。
- `assets/extension-icons/{16,32,64,96,128}.png` 是用户提供的原图，已配置 manifest `icons` 与 `action.default_icon`；panel favicon 指向 16/32。浏览器原生 side panel 标题与 icon 由浏览器控制（Chrome 截图已显示 icon，Edge 截图未显示），不是页面内部 header。不要为了 Edge 原生标题补一条重复的标题栏。原登录 logo 与 AI Insights/Agent 的功能图标不等于扩展 icon，不混用。

## 9. Pacvue Agent 手动对话

### 9.1 范围和会话

使用同一 Pacvue 登录，不要求用户填写第三方大模型 API Key，不直接接 OpenAI/Claude 等供应商。4.2.5 起 Agent 按登录区选择服务：`agent-protocol.js` 的 `AGENT_REGIONS` 只含 US、EU，`eligible()` 为 `!!agentRegion(session.platform)`；`agentBase/agentSocketUrl/agentHeaders` 必须显式传入区域，未知区域及 CN 抛错（fail closed）。EU 端点、`region=eu`、`Region: eu` 取自 Pacvue EU 网页实际请求（2026-12-18），EU `GetSessionId` 已验证接受 token。允许无商品普通问答。持久化 history 及 Auto 额外需要可验证 userId+clientId。新增其他登录区（如 CN）不能只改 region 字符串，需要真实端点、授权和协议验证后再加入 `AGENT_REGIONS`。

`agent.js` 的 `installAgent({api,getContext,onAccountChanged})` 返回 sync/reset/refreshContext/openInsight/startFromInsights，管理 selected、generation、busy、session、socketToken、turn、abort 等。`readContext` 每次读取活动 URL，当前 URL 商品作为参考，只有与已授权 Product Insights 商品的 productKey 相同才附日期范围。用户可关闭 context；新产品不应中止已有手动会话或自动发送一条新消息。参考上下文不等于数据授权，服务端必须执行权限控制。

`productPrompt(question, product, range)` 按纯文本附加 Retailer、Market、ASIN / Walmart Product ID / TCIN、可用的 Product IQ selected date range；遵从用户明确问题优先。不要把 Walmart ID 写成 ASIN，或把日期从旧商品带入新商品。手动对话可让 Agent 自主查询其服务端允许的数据，但插件不执行写操作卡片。

### 9.2 连接协议（`agent-protocol.js`）

- `AGENT_BASE = https://api.pacvue.com/chatgpt-plugin/`（US；EU 为 `https://api-eu.pacvue.com/chatgpt-plugin/`，均经 `agentBase(platform)` 取得）
- `GET api/id_generator/GetSessionId`：通过 `response.text()` 得到正整数原始字符串（可能超 JS 安全整数范围）。不能 `response.json()` 后 Number 转换，不能加引号改变发送类型。
- WebSocket：`wss://api.pacvue.com/chatgpt-plugin/api/agent/paclawInsight?token=<URL-encoded Bearer token>&productLine=commerce&region=us&timeZone=<IANA timezone>`；EU 为 `wss://api-eu.pacvue.com/...&region=eu`。WebSocket URL 含 token，严禁打印完整 URL。
- `agentHeaders` 使用 Authorization Bearer、Region us/eu（按登录区）、productline commerce、timeZone、Web-Client-Id UUID、language EN、currency US、dateFormat 0、Commerce-Date-Format 2、webfrom 1。实际值从当前源码取，不复制用户 token。
- Chat 发送格式：`{"SessionId":12345678901234567890,"MessageType":"Chat","Messages":[{"Role":"user","Content":"..."}]}`。仅合成示例；SessionId 必须保留服务端原整数文字，`chatPayload()` 负责生成。
- `parseAgentEvent` 首先验证 sessionId/SessionId（若提供，必须是相同字符串），再解析 type。收到不匹配/非法 JSON，应断开、标记 invalidSession 并要求新 chat。

| 事件 | 现行处理 |
|---|---|
| `type:'step'` + object content | 展示后端发送的公开 step/status/content；不是私有思维链 |
| `type:'text'` | 累积 text，动画帧合并刷新 Markdown |
| `ask_user_question` / `followup_suggestions` | 校验结构后声明式呈现，用户选择/确认再发送 |
| `report_plan:true` / `report_data_id` | 计划文本或合法报告 ID，等待 end 后按规则显示/加载 |
| `type:'end'`, `turn_status:'completed'` | 完成本轮（仍检查 unsupported 等状态） |
| `turn_status:'await_input'` | 等待用户澄清/确认，不能当成功完整分析 |
| `[DONE]` / feature_ins_followup | ignore，不等于已完成 end |
| 未知 custom/action/generated_sql | unsupported，不执行、不展示成可信操作 |

**4.1.8 关键兼容修复：** 服务端会先发送 `type:'text',content:'',custom:{name:'enterprise.step.brand_context',value:...}`。它只是观察到的元数据 envelope。仅当空 content、custom 为对象、名称精确匹配且无 SQL/问答/followup/report 等附加字段时 `ignore`，丢弃 payload。其他 custom/action 继续 unsupported，禁止把所有 custom 放行。Auto 过去因此刚连上就失败，手动聊天却正常；必须保留这一特殊规则及对应测试。

手动会话可复用同 token 的 socket，使用 generation、socket identity、account guard 隔离旧事件。5 分钟无消息 timeout（每次消息重置），断连/超时不自动重发。Stop 仅停止本地接收、关闭 WS、保留部分回复；**服务端可能仍处理，不声称取消成功**。新 chat / account 切换应清理相应请求、进度定时器、报告及交互；旧请求不得污染新会话。

### 9.3 Chat History / 卡片 / 报表

`historyOwner(session)` 仅在 Agent 支持的登录区（US/EU）且 userId 和 clientId 均存在时返回编码后的 `[platform,String(userId),String(clientId)]`；不能用 display name 或 token 当持久化历史 owner。`agent.history.v1.<owner>.chat.<id>` 存 `{id,title,createdAt,updatedAt,invalid,turns}`；`agent.history.v1.<owner>.active` 存活动会话 ID。turn 记录 question/context/answer/status/note，可有 reportIds/questions/suggestions。未完成的 pending 恢复为 interrupted，不重新发送。历史存于本机扩展存储，不是跨设备服务端同步。登出不会无故删除各账户历史，但 UI 不能访问另一 owner 的历史。跨面板 session 变化触发 reset，避免旧面板串账号。

问答卡片：single/multi-select、Other、optionId 等需严格校验；`composeAnswers` 按服务端 answerMessage 组装，Other 按实际输入组装。`Use answers` 与 follow-up 都填入 composer，**需用户确认 Send**，不得覆盖未发送草稿。只有最新适用 turn 的卡片可交互；历史卡片只读。4.2.x 欢迎页建议及暂停后 Retry 同样使用 draft-before-send。Retry 是准备新的问题，不代表继续原 server turn 或自动重发。

报表：合法 `report_data_id` 为 32 位十六进制字符串。`POST /chatgpt-plugin/api/agent/GetDataById`，body `{id,type:'custom_card'}`，用当前认证/Agent headers。该接口 envelope 是 **`Code:200`、`Data`**（可能为 JSON 字符串），不是普通 API 小写 code/data。解码后 `{report:{charts:[...]},data_content:[...]}`；chart 的 `dataSource.blockId` 为 `data_block_<index>`，指向 data_content 数组。只支持声明式表格、文本及有限 SVG 图表（实际 schema 见 `agent-report.js` 和 AGENT-PREVIEW.md）；不 eval、不加载远程 HTML、不执行 SQL 或 action。限制：原始响应 ≤4,000,000 chars，charts≤20、blocks≤30，绘图/表格还有限行列数，未知图表 fallback。报告加载需检查账号、会话、请求生命周期；历史保存报告 ID，打开时重取，不把整份原始业务数据复制到本机历史。

### 9.4 Debug / 安全渲染

`agent-debug.js` 的 `isDevelopmentInstall` 只有 `management.getSelf().installType==='development'` 才允许 Debug；其他情况 fail closed。捕获 opt-in，默认省略普通文本内容；内存最多约 250 entries/400k chars，单条限制，脱敏 Bearer/JWT/已知 token 等；仍可能包含业务数据，因此不得未经审查转发。日志不含完整请求 URL、headers、出站 prompt、认证对象。不要在商店正式版打开 debug。

Markdown 与报表使用 textContent/DOM 节点，不允许直接渲染未清洗 innerHTML、执行 JS。读只读 notice 和 prompt 不是服务器权限边界。新增业务动作（投放、预算、订单等）必须另行设计授权、确认、审计，现版禁止执行。

## 10. AI Insights 自动分析

`panel.js.insightSnapshot` 用当前授权商品、日期、模式、比较状态和已加载的默认粒度指标；等待必要 base/comparison 源完成或失败后可降级，过滤所有无效指标，记录 unavailableSources、basis、valid observations、comparison，以及可用库存 first/last 与 net change。不是只取当前选中的三条指标，不依赖 hover，也不新增业务数据查询。

`ai-insights.js.installAIInsights`：默认 Auto on（`aiInsightsAuto` local storage），US/EU 且 verified historyOwner；context key=`[owner,productKey,start,end,mode,compare]`，内存缓存 5 分钟、最多 12 个结果、约 700ms debounce、90s timeout。刷新、日期/商品/模式/对比/账号变化或关闭 Auto 按生命周期清理本地请求，防止旧结果覆盖新上下文。不因为重绘/hover 重启分析。一个面板一条独立 quick WS，不抢占手动 Agent。关闭接收不保证服务端取消。

Prompt（`quickPrompt`）是自然语言与简洁指标行，显式 Retailer、Market、商品 ID、date；历史 JSON snapshot 形式在 Walmart 实测会遇到 Request Not Supported，4.1.6 改为纯文本后兼容三平台。保留英文格式要求：

- `BRIEF:` 18–35 words，业务结论 + 下一步行动，允许无紧急行动或证据不足。
- `DETAILS:` 至多两条证据/不确定性。
- `FOLLOWUPS:` 两条只读问题，优先保留 native suggestions，否则解析文本 fallback。
- 不主动查询额外数据、调用工具、做写操作；不机械复述数据，不编造阈值、因果、利润、缺货或采购量。库存 first/last 只是净变化，不能推断持续下降；0 可能是报告缺口但不直接删除真实 0。无比较时不能从总量推断趋势。Prompt 约束服务端模型行为，不是技术安全保证。

实际响应采用与手动 Agent 相同 protocol，但严格要求成功 `end`；questions、report/plan、unsupported、Request Not Supported、非完成状态均不得显示为正常摘要。保留 4.1.8 精确 ignore brand-context。`streamingBrief` 仅展示 BRIEF 的增量内容，不把未完整的 DETAILS/FOLLOWUPS 标题漏进卡片。进度用实际连接阶段及公开 step 标签；不显示服务端内部内容，不宣称即将完成。失败分类 `quickCode`（await_input/unsupported_*/request_not_supported/other_failure 等）和数字 timing 可在 Console 用于排查，不含业务数值、prompt 或 token。

`View Details` 只在成功完成后可打开：**采纳同一个已经完成的 Agent session/record** 到 account-scoped 本地历史，而不是重跑摘要或新建一个丢失上下文的 session。Auto 未被打开的结果不自动写入 history。若手动 Agent 正在工作或有草稿，拒绝切换，不覆盖。关闭 Auto 显示三个简洁 Ask AI shortcuts（Performance/Sales drivers/Opportunities），用户明确点击时用当前 product/date 启动新的手动 Agent 查询；不同于 follow-up 卡片的 draft-before-send，属于已存在的直接提问入口。

## 11. 埋点与隐私

详细 schema 看 `TRACKING.md` 和实际 `analytics.js`，不要将旧版 Tracking Plan 的版本号当当前功能清单。V4.2.1 后 Click Open Pacvue 仅 Amazon 场景触发。

- 所有业务事件为 Segment track，前缀 `Product IQ - `；`platform='product_iq'`，不是 commerce。公共属性 category（Browse/Experience/Login）、Extension Version、已授权上下文中的 Retailer（Amazon/Walmart/Target）和 Performance Mode（Real Time/History）。不用 Mode/Tab/Entry/Sub Tab/旧 platform 字段混合语义。
- 现有事件：Open Side Panel、Login Success、Login Fail、View Product Insights、Change Date Range、Switch Performance Mode、Change Selected Metrics、Click Refresh、Open Product Information、Change Selected Sellers、Click Open Pacvue。View Product Insights 每个实际授权商品浏览段首次有至少一个有效核心绩效值才计一次，0 有效，部分源失败仍可计；重绘、hover、同商品刷新、切粒度不重复。不要把它解释为全部 API 成功。
- 专属属性按白名单（Date Range Days、Previous Performance Mode、Selected Metrics/Count、固定 Error Code 等）。不采集 ASIN、URL、用户问题、卖家/客户名称、邮箱、绩效数值、凭证；身份只用 userId/clientId，userId 字符串 padStart(5,'0')，CN 不发送 group。实际 userId/clientId 属于需合规处理的标识。
- `analytics-worker.js` 通过 `chrome.runtime` 仅接受本扩展 panel.html 的消息，二次白名单，串行入队；`productIqAnalytics` 本地队列 max100，24h TTL，单批20，最多3次尝试，保留 messageId，429/5xx/网络失败留待下次活动，其他 4xx 丢弃，5 秒超时。不阻塞产品请求，不承诺后台永久必达。
- Segment `POST https://api.segment.io/v1/batch`，使用历史已配置的公共 Source Write Key（见源码，不在交接文档复制）。生产负责人需验证该 Source 是否适用新项目及 cloud-mode Amplitude destination/订阅。HTTP 2xx 只证明收集端接收，不能证明 Amplitude 入库；`productIqAnalytics.lastDelivery` 仅有限状态/错误分类，不记录业务数据。
- 商店隐私披露必须覆盖实际用户/客户 ID、匿名 ID、使用行为与第三方传输，也应覆盖 Agent 所传业务快照和用户问题及本地 history。不可笼统声称“不采集任何信息”。产品变更涉及新数据类型时同步隐私与 Tracking Plan。

## 12. 本地状态、迁移与回归风险

| 状态 | 生命周期 / key |
|---|---|
| `session` | `chrome.storage.local`，登录/续期/登出；包含认证信息，不复制到仓库 |
| `reportRange` | 本地持久化的 ISO start/end |
| `loginPrefs` | 4.2.4：上次成功登录的 region 与 username；不含密码，登出不清除 |
| `aiInsightsAuto` | 本地开关，默认 true |
| `agent.history.v1.*` | 按 owner 隔离的 chat 和 active 记录，保持兼容 |
| `productIqAnalytics` | 本机队列、匿名/身份、delivery 状态 |
| `marketScope` | `Api` 实例内存，epoch 绑定，不落盘 |
| `loaded/errors/states` | 当前 panel 商品/日期数据上下文，按 source/grain/compare |
| 选中指标、粒度、模式、compare | 当前面板会话内存，非服务端账号偏好 |
| Auto 缓存 / Debug buffer | 内存，账号/上下文隔离，不用于跨账号或跨设备恢复 |

新仓库迁移不应同时变更所有 key、public key、endpoint、event names。若要迁移存储 schema，单独设计向后兼容、失败恢复与隐私删除策略，保留旧用户登录/历史的可能性。不要让普通 UI 更新强制清除客户所有数据。

## 13. 测试、排查与发布门禁

### 13.1 本地开发指令

在新仓库根目录执行，Windows 示例（路径按实际新仓库替换）：

```powershell
cd <production-repository>
node --version
npm test
git status --short
```

项目无需 `npm install` 才能运行，也无需打包器。浏览器 `chrome://extensions` 或 `edge://extensions` → 开发者模式 → Load unpacked → 仓库根目录。修改后 Reload，关闭并重开侧栏。不要在购物页 DevTools 调试扩展网络；在侧栏本身 Inspect → Network/Console。Service worker 调试用于后台 analytics。版本从 Manifest 动态显示，不能加回本地请求完成的 `Updated HH:mm:ss`（容易误导为数据源更新时间）。

现有 Node 测试文件（17）：

| 测试文件 | 回归目标 |
|---|---|
| `core.test.js` | URL 识别、区域和 ID |
| `data.test.js` | payload、normalize、日期与 detail |
| `inventory-scope.test.js` | 四个 Amazon 绩效的 marketplace scope、共享 cache、失败/取消/账号隔离、sales 比较参数 |
| `inventory-http.test.js` | 无 body POST、原 GET/POST 不变、405 不查询无 scope 数据 |
| `retail.test.js` | Walmart 完整分页/缺失、Target Catalog/series/公式 |
| `periods.test.js` | H/D/W/M 参数、日期解析、末值库存 |
| `comparison.test.js` | YoY/PoP、native 参数、配对/变化率 |
| `metrics.test.js` | 汇总/公式/零与缺失、选择 |
| `chart-axis.test.js` | 独立刻度、正负值范围、X 轴自适应 |
| `ui-experience.test.js` | 轴标签、字体、旧 Walmart price helper（不代表当前 UI 要展示） |
| `agent-protocol.test.js` | SessionId 精度、消息事件、brand-context、未知类型 |
| `agent-history.test.js` | owner 隔离、恢复 |
| `agent-debug.test.js` | 调试脱敏与 dev install gate |
| `agent-interactions.test.js` | 只读问答/建议校验 |
| `agent-report.test.js` | 报表数据契约 |
| `ai-insights.test.js` | prompt、快照 key、库存净变化、BRIEF 流式提取、失败分类 |
| `analytics.test.js` | 白名单、身份、队列、传输、隐私 |
| `open-po.test.js` | 4.2.5 Open PO：仅 History、来源 History Inventory、取最后有效值、保留 0 |
| `agent-region.test.js` | 4.2.5 Agent 按登录区：US 不变、EU 端点/region/header、CN 与未知区域 fail closed、EU 历史隔离、调用点传入区域 |
| `session-refresh.test.js` | 4.2.4 多窗口续期：采纳其他面板的新 session、并发续期、真实过期、其他窗口登出/换账号 |
| `login-autofill.test.js` | 4.2.4 表单 name/autocomplete、只记住 region/username、不存密码且不用 Credential API、网页登录按钮文案 |
| `sso-login.test.js` | 4.2.3 web-session SSO：cookie 只用于取 code、换 token 不带 cookie、区域地址、缺少网页会话、错误、IsSSO、权限不扩张 |

### 13.2 最小真实验收矩阵（迁移后首次 release 必做）

- [ ] **身份**：安装/升级后的 ID、版本、图标、权限、旧登录/历史保持；登录失败/多账号选择/续期/登出；有条件时 SSO 和 EU/CN 验证。
- [ ] **Amazon**：US 及至少一个同账户非 US market，核对四个实际 payload 的 ASIN、market(s)、非空 Vendor Group IDs，与主系统同账号/market/日期/口径对比结果。Network 中 mapping 必须 POST；检查账号切换、空映射、失败 Retry、旧请求不能回填。确认 `needPurchase:true`、库存值、H/D/W/M、YoY/PoP 与详情/价格。
- [ ] **Walmart**：Daily + Weekly/Monthly、完整分页、17 指标、Sale Price 指标仍在但独立价格模块不在、商品详情和空数据；无 Open in Pacvue。Target Catalog 精确匹配、9 指标、库存/销售比较、无价格/跳转。
- [ ] **UI**：三平台往返切换、无 PDP、慢请求/错误/Retry、刷新；指标选第四条、hover、0/null、长标签、负数、窄面板、日期/快捷范围/年/月/键盘选择、日期图标不重叠；Chrome 与 Edge、实际 Roboto Flex、不同缩放和长时间范围。重点重测 4.2.2。
- [ ] **AI Insights**：三个平台真实 Auto、关闭/开启、失败处理、旧上下文丢弃、部分源失败；仅完成后 View Details 打开同一个 session，后续提问可延续；已有手动对话/草稿不被覆盖。
- [ ] **手动 Agent**：普通网页、三个 PDP、context toggle、日期随匹配商品更新；跨网页继续对话；长整数 session ID、step、stream、await_input、followups、report、Stop、Retry 填草稿、无自动重发；账号切换/历史恢复/关闭侧栏；未知 custom 不执行，brand-context 正常 ignore。
- [ ] **Debug 与安全**：unpacked 可 opt-in；实际正常安装/Store 无 Debug；无凭证或客户数据日志，无额外权限或远程脚本；前端与服务端账号权限安全审查。
- [ ] **埋点**：Segment Source Debugger 和 Amplitude 都验收，事件次数、字段、身份和 group；UI 改版及 Walmart/Target 取消跳转后行为一致；隐私披露和发布审核。

### 13.3 已知故障的诊断路线

| 现象 | 优先检查 |
|---|---|
| Amazon 库存/销售高于主系统 | 实际 Network payload 的 Market + vendorGroupIds；是否用旧 UI 源码覆盖 data/api；主系统同 scope 及 needPurchase；禁止前端随意除以倍数 |
| `Unable to resolve marketplace scope` / HTTP 405 | `accountManage/market/search` method 是否 POST 无 body，HTTP + code/data envelope、账号授权、返回 marketAccountList；不要空数组 fallback |
| 只有某个 source 慢或空 | `states/errors`、独立 Retry、时间粒度/权限/日期、真实 0 与 null；History Inventory 曾较慢，不以整体 loading 替代 |
| Walmart 总量异常 | 完整 pagination、productId/market/date、重复行、columnGroupTypes Inventory、原生 grain 和 default-grain 摘要；不要只读第一页 |
| 比较数据不显示 | 源是否支持、showCompare、compare 参数和返回长度、compareMode/key；缺失不造值 |
| Agent 手动正常、Auto 失败 | quickCode、是否 JSON prompt 被拒、brand-context 空 custom、end 是否 completed；核对四个 source 的快照 ready；不要放开所有 custom |
| View Details 打开后丢上下文 | 是否采纳原 record/session，owner 是否一致，是否误调用新 Chat 或重新分析 |
| Agent 断线/长时间无响应 | 当前 token、US、session raw ID 精度、region/header、公开 step、timeout；避免输出 token URL，停止不等于服务端取消 |
| 日期在 Chrome 溢出，Edge 正常 | agent.css 最终 cascade、容器实际宽度、calendar icon reserve、字体/缩放/滚动条；不要改 API 日期 |
| 工具栏有 icon，原生标题无 icon | manifest icons/default_icon、重载/重开、浏览器实现；不要伪造第二个 header |
| Segment 收到，Amplitude 无 | cloud-mode destination、订阅与目标项目、user/group 映射；不要因 HTTP 200 就宣称成功 |

### 13.4 当前验收证据与尚未完成事项

**已有事实：** 用户曾通过单独增加 Vendor Group IDs 验证 Amazon 历史库存差异消失；GET 映射收到真实 405 / Allow POST，研发确认 mapping endpoint。用户确认 4.1.8 brand-context 修复有效，早期 4.1.6/4.1.7 三平台 Auto 与若干手动/报告流程通过。4.1.12 相关 9 项模拟测试曾通过（工具环境 mock，不是完整 Node suite）。4.2.0 新 UI 用户反馈“测试都OK”；具体用例未逐条列出。4.2.1 提交后截图中 Chrome 原生标题 icon 已显示，Edge 标题无 icon；4.2.2 针对日期溢出做了 CSS 修改。

**不要将历史记录过度解释为生产验收：** README 记载 4.2.2 使用替代字体的独立 Chromium 宽度检查（13 种 240–500px）；本次交接未重跑或独立核验该记录。完整 4.2.2 `npm test` 未在本次交接执行，实际 Chrome/Edge 最新版本与 Roboto Flex 未在本次重新验收，不能宣称全部通过。生产迁移尚未执行，未确认新仓库、CI、线上发布与商店提交状态。真实多市场 Sales/实时库存数值一致性、无 Vendor Groups 账号行为、EU/CN/SSO、跨账号/跨面板、正式安装 Debug gate、Segment→Amplitude 收数等仍按验收矩阵核实；没有证据的项保持待确认。已有功能与历史验证不应被误称为新一轮端到端验收。

## 14. 生产仓库与发布建议（尚未代为决策）

### 14.1 迁移清单

- 以 4.2.2 的 **完整仓库文件树** 为迁移基线（不是商店 ZIP 的子集），保留 `tests/`、README、AGENT-PREVIEW、TRACKING、`.gitignore`、所有本地 assets/font license 与本 `AGENTS.md`。对照原 commit/tree 检查文件；新仓库不要携带真实登录存储、HAR、Console dump、客户样本、私钥、旧 release ZIP、node_modules 或本地环境配置。原 Git 历史是否保留由公司决定；迁移分支可以重新初始化但需记载来源。
- 在生产仓库建立清晰的默认分支、PR review、CI（至少 `npm test`、JS/JSON 检查、Manifest/版本一致性、资源路径与权限变更检查），指定发布和安全负责人。建议首次先把原 4.2.2 作为可回退 tag/基线 commit；后续需求使用独立分支。不要自动将旧 feature 分支或 main 合并进来。
- 确认使用既有 Chrome Web Store 条目还是新条目、固定 key/ID 与 Okta 允许回调，确认商店签名/发布权限、隐私披露、Segment Source 等。仓库迁移本身不代表商店更新。保持已安装用户升级路径，不擅自生成新 key。公钥可保留，私钥/凭证不得提交。
- 发布 ZIP 根目录直接含 `manifest.json`，保留所有运行所需 JS/CSS/HTML/assets/font license，排除 `.git`、测试、开发文档、node_modules、临时文件。`agent-debug.js` 仍须打包（被 agent.js import），依靠 install type gating 隐藏 UI；不要删模块导致正式版 import 失败。核验 ZIP 内容及真实安装。

### 14.2 后续版本维护约定

版本从 4.2.2 延续；按团队发布策略决定 patch/minor/major，旧对话中用户习惯每次可测试变更递增 patch。Manifest 的 `version`、`version_name`、`package.json` 及 README 当前标题同步；商店版本必须合法且大于已发布版本（新团队实际版本号先核实）。变更行为时同步相关规则、测试及追踪文档，避免只改 README 不改代码或反之。

建议每个任务的交付记录：

```text
需求 / 非目标：
基线版本和 commit：
修改文件与原因：
保留的接口/权限/数据口径：
实际运行的测试及结果：
无法验证或需要人工验收的部分：
版本、提交 / PR：
回滚方案：
```

## 15. 关键历史修复索引（只用于解释，不是待办）

| 版本 | 关键决定 |
|---|---|
| 3.0.x | 多平台支持、Target 正确库存 API、固定扩展 ID、统一产品名 |
| 3.1.x | 独立 platform=product_iq、HTTP Segment 埋点、修复 fetch this 绑定 |
| 3.2.x | 紧凑 UI、独立 Y 轴、少数符号侧不扩成完整刻度；3.2.3 负值修复 |
| 3.3.x | 原生 H/D/W/M、周日期格式兼容、Roboto Flex 本地化、移除 Updated |
| 3.4.x | native YoY/PoP；3.4.1 等长短比较数组位置对齐 |
| 4.0.x | Pacvue Agent、同会话、history、只读 cards/reports、Stop 与诊断 |
| 4.1.0–4.1.7 | Snapshot-only Auto、流式 BRIEF、行动建议、自然语言跨平台兼容、正式版隐藏 Debug |
| 4.1.8 | 精确忽略空 brand-context frame，其他 custom/action 保持不支持 |
| 4.1.9–4.1.12 | Market Mapping GET→POST，先历史库存再实时库存，最终四个 Amazon 绩效统一 Vendor Group scope |
| 4.2.0 | 选择性整合 UI 团队版本；不覆盖最新后端交互逻辑 |
| 4.2.1 | Walmart/Target 移除跳转，Walmart 移除独立 Price History；五种扩展 icon |
| 4.2.2 | 日期选择器按容器宽度响应式适配 |
| 4.2.3 | 借用 Pacvue 网页登录态的 SSO 登录（crossAuthCode → byCrossAuthCodev2），不新增权限 |
| 4.2.4 | 修复多窗口一次性 refresh token 导致的登出；记住 region/username；网页登录按钮改名为 Sign in with Pacvue website |
| 4.2.5 | Agent 与 AI Insights 支持 EU 登录区（api-eu chatgpt-plugin，region=eu），CN 仍关闭；History 新增 Open Purchase Order Quantity（PIN-5109） |

**最后提醒：** 本项目最重要的原则是，商品、市场、账号、时间口径和 Agent 会话必须精确对应。界面可以迭代，不能因为前端改造或错误兜底破坏这些边界。需要改变已确定业务规则时，先说明产品影响并取得明确需求，再动代码。
