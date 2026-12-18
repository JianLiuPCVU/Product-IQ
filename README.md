# Pacvue Product IQ 4.2.5

Chrome 原生侧边栏插件，完整源码，无需构建。支持 Amazon、Walmart、Target 商品详情页；读取当前标签页 URL，不向购物页面注入代码。

## 安装或升级

解压后，用包含 manifest.json 的插件文件夹内文件替换旧目录内容，在 chrome://extensions 点击重新加载，关闭并重新打开侧边栏。保持加载目录不变以保留扩展 ID 和已有登录状态。首次安装开启开发者模式，加载包含 manifest.json 的文件夹。

## 4.2.5 Pacvue Agent and AI Insights for EU accounts; Open PO metric

- Jira PIN-5109: EU clients could not use Agent because Agent and AI Insights were gated to the US login region. The Pacvue EU website (2026-12-18) uses the same Agent protocol on `https://api-eu.pacvue.com/chatgpt-plugin/` with WebSocket `wss://api-eu.pacvue.com/chatgpt-plugin/api/agent/paclawInsight?...&region=eu` and header `Region: eu`; an EU extension-style token was accepted by EU `GetSessionId` (200; invalid token 401).
- `agent-protocol.js` now has `AGENT_REGIONS` (US, EU). `agentBase`, `agentSocketUrl` and `agentHeaders` require the session region (no default, unknown/CN fail closed). Agent (`GetSessionId`, WebSocket, `GetDataById`), AI Insights and local history (`historyOwner`, owner key still includes the region) are enabled for US and EU. CN stays disabled (not verified). No new permissions (`api-eu.pacvue.com` already allowed).
- Open Purchase Order Quantity (PIN-5109): Amazon History metrics add `openPurchaseOrderQuantity` (label as in Pacvue, "Open Purchase Order Quantity"), taken from the History Inventory chart response (`getInventoryForecastPageChart`), which already returns it aligned with `xAxis` (verified on the Pacvue EU Inventory page, 2026-12-18). Summarized like other inventory metrics as the latest valid value in the selected range, never summed, no YoY/PoP. The Pacvue Inventory page headline uses its own "Latest Data" snapshot, which can be a later date than the last chart point, so the extension value can differ from that headline. History now has 19 metrics.
- Buybox Ownership was already available under History (not in Real Time, whose API does not return it).
- Tests: `agent-region.test.js` (6), `open-po.test.js` (3), History count test updated to 19; suite 129/129. Not yet verified: an EU account sending a real Agent message and an EU AI Insights run in the extension (the website test could not separate token from cookie auth on the WebSocket).

## 4.2.4 Stay signed in across windows; login autofill

- Fix: users were signed out, typically the next day, when Product IQ was open in more than one browser window. Refresh tokens are single-use (verified 2026-12-17: a successful refresh returns a new refresh token and the old one stops working; access tokens last 10 hours), and each window's side panel held its own copy of the session. The panel that refreshed second used an invalidated token, treated the failure as an expired session and cleared the shared session for every window. `Api.ready()` now reads the stored session before refreshing and adopts a newer one of the same account, and after a failed refresh re-checks storage (immediately and after 1.5 s) before signing out. A different account stored by another window is not adopted or cleared; sign-out in another window is followed.
- Login convenience: the region and username of the last successful sign-in are remembered (`loginPrefs`) and prefilled. Product IQ never stores passwords. Browser password managers do not save or fill passwords on extension pages (verified 2026-12-17 in the real browser), so the earlier Credential Management API attempt was removed; password-free sign-in is the website-session button, now labelled **Sign in with Pacvue website** with the hint "Use your Pacvue web login, including company SSO" so password users find it too. Website sign-in error messages no longer say "SSO".
- Tests: `session-refresh.test.js` (6), `login-autofill.test.js` (4); existing logout-during-refresh test now waits for the request to start and gains a logout-before-request case. Suite 120/120. Real-browser check 2026-12-17: multi-window refresh and region/username prefill OK.

## 4.2.3 SSO sign-in via Pacvue website session

- Login adds **Sign in with SSO**. The user signs in on the Pacvue website first (any method, including enforced client SSO such as `product.pacvue.com/login/colgate`); the extension then uses that browser session once to request a one-time cross auth code (`GET {region}/user/api/User/crossAuthCode`, cookie) and exchanges it for its own token in legacy token mode (`GET /login/byCrossAuthCodev2?authCode=…`, no cookie). The returned token works with the existing user service, token refresh and Commerce APIs, so all later session handling is unchanged. If no website session exists, the extension opens the region's Pacvue sign-in page and continues automatically once the user is signed in (when a Pacvue tab finishes loading outside the sign-in/SSO redirect pages, plus a 5-second poll for up to 10 minutes; without a session the check returns 401 and creates no code). **Continue** remains as a manual fallback. Multi-account (212) after SSO reuses account selection and sends `IsSSO:true`.
- No new permissions: the website user service hosts (`api.pacvue.com`, `api-eu.pacvue.com`, `api.pacvue.cn`) are already in host permissions. Password login, Vendor Group scope, data APIs and analytics events are unchanged.
- Verified on 2026-12-17 from the Pacvue website context with a normal US account: cookie-only userinfo, crossAuthCode, legacy exchange (accessToken/refreshToken/expiresIn/tokenType), token on `apiuser.pacvue.com`, refresh and `accountManage/market/search`. Verified on 2026-12-17 in the real extension (dev build): the browser attached the website session to the extension's request, and an enforced-SSO US account (Colgate, GroupM white label) signed in with Amazon Real Time data, trend and AI Insights loading. Not yet verified: the other browser (Chrome vs Edge), the no-session → Continue path, EU/CN and multi-account after SSO.

## 4.2.2 Responsive date range layout

- Reserve space for the calendar icon; compact the date control when its own available width is limited. Hide the redundant visible Date Range label only at 300px field width or below, retaining the accessible label and both full dates. Allow wrapping at extreme narrow widths rather than overlapping the icon. No changes to calendar interaction, date formats, storage, request parameters or business logic.
- Local isolated Chromium layout checks passed at 13 viewport widths (240–500 CSS px) with fallback Arial; real extension and bundled font rendering require retest in Chrome and Edge.

## 4.2.1 Retailer-specific UI and extension icon

- Show Open in Pacvue only on Amazon product pages; retain Amazon deep link and its analytics event. Hide Price History for Walmart and Target, retain Amazon price chart and retry. Walmart combined history API, metrics (including any price data in the existing response), and product detail logic remain intact.
- Add all five original user-provided PNG icon sizes (16, 32, 64, 96, 128) to manifest icons and action.default_icon; add panel favicon. Browser-owned side-panel title chrome may choose whether to display an extension icon; no custom duplicate title bar. Existing extension ID and permissions unchanged.
- UI branch only. Verify on actual Chrome/Edge, especially browser-native icon rendering.

## 4.2.0 UX refresh test branch

- Port the ProductIQ UI from JianLiuPCVU/demo-pages at ba4f0f0472b262d92a9b142f21394d0445bf89a8 into the 4.1.12 production baseline. No demo entrypoint or mocked dev runtime is included. Preserve API/data/retailer/permissions/Agent protocol/history/debug/report/interactions and analytics modules.
- Bring in updated login and product layouts, date selector, charts, tooltips, local icons, Agent welcome/chat/history and progress display, and AI Insights layout. Metrics only change palette. Keep draft-before-send for suggestions and retry; no automatic resend. Progress only represents received public steps or a neutral waiting state.
- Feature branch feature/ux-refresh; not merged or published. Verify real extension login, three-retailer data, all Amazon market scope payloads, date/comparison/aggregation, Auto and View Details, Agent streaming, Stop, retry draft, question/report/history, Debug visibility and narrow widths before release.

## 4.1.12 Amazon sales marketplace scope

- Apply the same exact-market vendor-group mapping to History Sales and Real Time Sales (plural markets), in addition to both inventory sources (singular market). Share one account-epoch lookup/cache across all four sources. Block queries on missing/failed mapping instead of sending an empty vendor-group array. Preserve dates, comparisons, granularity and other request fields. Price Tracker, ASIN detail, access checks, other retailers and Agent are unchanged. Sales filtering is a consistency change based on the existing request contract; live sales parity and behavior for accounts without vendor groups still require verification.

## 4.1.11 Amazon real-time inventory market scope

- Reuse the authenticated marketplace vendor-group lookup and account-epoch cache for both Real Time Inventory and History Inventory. Pass all matching market group IDs; never query inventory with an empty scope. Preserve all other request fields and aggregation, including real-time hourly data. Sales, price, detail, Walmart, Target, Agent and permissions unchanged. Live real-time inventory parity requires retest.

## 4.1.10 Marketplace lookup HTTP method

- The live response confirmed HTTP 405 with Allow: POST. Explicitly send POST without a body for accountManage/market/search; preserve the existing HTTP method selection for all other requests. Surface HTTP status for marketplace lookup failures while continuing to block unscoped inventory. No changes to inventory filters, caching, permissions or Agent.

## 4.1.9 Amazon historical inventory market scope

- Resolve all vendor group IDs for the exact Amazon marketplace using the authenticated accountManage/market/search endpoint (GET, no body, inferred from supplied request without payload). Cache only marketplace-to-ID mapping in memory for the active API account epoch; share concurrent lookups, discard on sign-in/sign-out/token renewal and retry failures. Do not hard-code account IDs or intersect with SNS availability.
- Apply the nonempty group IDs to History Inventory only (all grains), preserve the existing market, ASIN, needPurchase and other request fields. If mapping is unavailable, invalid or empty for the market, show the existing source error/retry state rather than querying unfiltered inventory. Other sources, Agent, permissions and UI unchanged.
- Verified manually before this change: adding the four matching US group IDs corrected the inventory discrepancy. Developer confirmed the mapping endpoint; automatic request method, other markets and account transitions require live retest.

## 4.1.8 Agent compatibility hotfix

- Ignore the observed empty `enterprise.step.brand_context` progress envelope in both chat and automatic insights; continue waiting for the actual answer and completed turn. Other custom/action/report handling remains unchanged. No payload rendering or action execution. Log categorical unsupported-response or clarification reasons for Auto failures. No prompt, connection, permission, or storage changes. Live retest required.

## 4.1.7 Agent release candidate

- Product Insights includes default-on AI Insights for Amazon, Walmart and Target PDPs in the US login environment. Uses loaded metrics for a short actionable summary and opens the original analysis conversation via View details. Auto can be disabled; three compact Ask AI shortcuts remain.
- Pacvue Agent supports ongoing chat, product context, local account-scoped history, read-only question cards, follow-up suggestions and declarative reports.
- Store installs hide Debug; unpacked development installs retain opt-in capture. Remove Preview, retailer-context test label and elapsed time from customer UI; sanitized timing logs remain in Console. No new permissions, storage migration or backend changes.
- Non-US Agent access remains disabled. Business action cards are unsupported; client prompts are not a server-side permission boundary. Existing local histories and preferences are retained.
- Load the repository root from feature/agent for local validation. No build is required. Main remains the earlier stable baseline until an explicit release merge. Chrome Web Store submission is separate.

## 3.4.1

- Accept equally short Amazon Sales current/comparison arrays when the time axis is longer; keep returned positional values and leave missing trailing points null. Retain rejection of ambiguous lengths. No changes to other sources, requests, or UI.

## 3.4.0 Time Comparison

- None / YoY / PoP below the date picker; default None. YoY uses previous calendar-year dates (Feb 29 clamps to Feb 28); PoP uses the immediately preceding equal-day period.
- Native comparison response only: Amazon Sales, Walmart Table, Target Sales. No comparison requests for Amazon or Target Inventory, or Price History. Current and comparison share each metric axis, dashed comparison lines, comparison values in tooltips and changes on metric cards (percentage points for percent metrics). Missing data and zero denominators do not generate relative growth rates.
- Cache comparison by source, grain, mode and selected date range (cleared on date/product/refresh); use default-grain data for period summaries. No new endpoints or permissions. Real account verification required for hourly comparison, PoP enum and Target nonempty comparison values.

## 3.3.3

- Explicitly apply the bundled font to body as well as the root to override the browser extension default body font. Keep the existing inherited font for controls and SVG chart text. No data, API, permissions or authentication changes.

## 3.3.2

- Bundle the supplied Roboto Flex variable font as WOFF2, preserving all glyphs and variable axes, with its SIL Open Font License 1.1 in assets/fonts/OFL.txt. Load only the bundled font; remove the Google Fonts request and local-installed-face preference. Redraw charts once the font is loaded. No API, authentication, permissions or data logic changes.

## 3.3.1

- Resolve Amazon weekly date formats using a consistent response-wide date order, week-start and query-range evidence. Missing weeks remain missing. Monthly values remain as returned by the API.
- Prefer Roboto Flex across the UI and chart text. If not installed locally, load the public Google Fonts stylesheet (no account or product parameters); use system fonts if unavailable. No manifest permission changes.

## 3.3.0 Time Granularity

- Amazon Real Time 支持 H/D/W/M，其他模式支持 D/W/M；默认粒度保持原样。Performance Trend 右上角切换，日期范围及指标选择保持不变；各模式独立记住粒度（当前面板会话）。
- 各绩效接口直接请求相应 API 聚合参数，Walmart 继续使用 defaultTable 并按时间键排序、完整分页；Amazon Real Time Inventory 复用小时级数据，按对应日/周/月取最后一个有效值（保留零，缺失时不向前填充）。
- 统一绩效时间键，适配 Amazon Sales/Inventory 不同周日期格式，以及 Walmart/Target 周月格式。周起始按样本中的周日，保留跨查询起始日的不完整首周/月。
- 每个商品、日期范围、接口及粒度分别缓存，切换粒度仅获取缺少的数据，日期/商品变化或手动刷新清空缓存。指标卡片沿用默认粒度数据计算完整期间汇总，Hover 显示当前图表粒度的数据点；Walmart 价格历史与商品信息仍复用 Daily Table。Amazon Price History 不变，Target 不显示价格模块。
- 显示名统一为 Pacvue Product IQ，底部版本号读取 Manifest，移除 Updated 时间；登录、公钥、权限与既有埋点事件不变。
- 验证：54 项 Node 测试通过；13 份已提供的接口样本离线解析检查通过；Chromium 320px 模拟 API/Chrome 环境检查了三个平台的粒度、缓存、汇总、价格与版本显示。Weekly Table 样本仅含第 1 页，分页完整性另用模拟测试；Amazon History Inventory Monthly 样本 URL 与 Chart 返回结构不一致，沿用现有 Chart 路径；Walmart Monthly Inventory 样本未选择 Inventory，真实接口结果仍待验收。小时库存聚合使用模拟数据验证，真实账号环境待验收。

## 3.2.3 Minor-sign axis range fix

- 当较小一侧的绝对值不超过主侧最大绝对值的 20% 时，少数符号侧边界仅按实际极值加 5% 余量计算，避免把极小的负值向下扩展为完整负刻度。主侧刻度独立生成，空间不足时不显示少数侧边界标签。零线、原始曲线、Hover 与指标计算仍保留真实数值。
- 非负数据不跨零；明显的正负混合数据仍展示负数刻度。接口、登录、公钥、埋点及其他 UI 不变。

## 3.2.2 Performance Axis Fix

- Performance Trend 独立 Y 轴采用 3–5 个自适应刻度，避免少量负值导致大幅扩大负半轴；全非负／全非正数据不跨零。
- 允许混合正负数据采用半步偏移刻度，零线按真实位置以对应指标色的虚线展示。各轴刻度按自身数值范围定位；主轴生成中性网格线。
- 原始数值、指标卡片、Hover、X 轴、Price History、接口、登录、权限与埋点逻辑不变（版本属性自动升级）。

## 3.2.1 Chart Axis Preview

- Performance Trend：每条有数据的指标使用独立数值轴；一个指标在左侧，两个指标左右各一个，三个指标左一右二。每轴三个刻度，颜色与曲线一致，省略轴标题与纵向轴线。
- K/M/B 紧凑刻度；百分比保留 %，货币单位与完整数值见指标卡片/Tooltip。刻度宽度按实际文本计算，三指标时适当增加图表高度。
- X 轴日期使用 M/D，小时数据保留 HH:mm；按实际宽度自适应减少刻度，只有倾斜能有效增加可见标签时才采用 30° 或 45°。Hover 保留完整日期与真实值。
- 不改变 API、登录、权限、埋点逻辑、指标计算及 Price History 行为。时间粒度切换留待下阶段。

## 3.2.0 UI Experience

- 三个平台统一提高 UI 字号，保留双列指标列表和最多三个选中指标；长指标名换行，减少截断。
- 绩效及价格图表按实际宽度选择无重叠的日期刻度，短日期范围尽量逐日显示；小时数据保留小时分钟标签。原数据、Hover 与键盘查看方式不变。
- Walmart Price History：仅当所选范围每日价格均有效且完全相同才显示摘要；变价或部分缺失显示原曲线，缺失日提示覆盖情况；全部缺失、加载或失败不显示空图。
- Amazon 保留卖家价格图及图例，Target 保持无价格模块。API、登录、扩展权限、公钥、埋点逻辑和指标计算不变（版本属性自动升级）。
- 多 Y 轴、时间粒度和对比功能留待后续版本。37 项 Node 自动测试通过；Chromium 模拟接口及 DOM 检查覆盖 300／360／600px 布局、7 天日期标签、价格稳定／变动／部分缺失／全缺失／失败、Amazon／Target 切换。测试环境未安装真实扩展，真实账户数据与 Chrome 扩展环境仍需安装验收。

## 3.1.1 自动发送修复

默认传输通过 globalThis.fetch 调用，避免将队列对象作为浏览器 fetch 的 this。增加本机 lastDelivery 诊断（状态、HTTP 状态、受限错误类型、条数和时间），不记录原始错误文本。升级后重发一次 Identify/Group，避免旧版失败导致身份关联缺失；不恢复超过重试上限的旧事件。31 项测试通过，仍需真实浏览器自动发送和 Amplitude 到达验证。

## 3.1.0 埋点测试版

接入 Product IQ 产品行为埋点，统一 platform=product_iq，Retailer 区分商品平台。使用旧版 Segment Source Write Key，通过 HTTP Batch 上报；新增唯一 host permission 为 https://api.segment.io/*。不加载远程 SDK 或脚本。不采集姓名、邮箱、完整 URL、搜索词、商品名称、业务数值及认证信息。详情与完整事件表见 TRACKING.md。

29 项逻辑测试和两个包含事件次数断言的 DOM 模拟流程通过。真实 Segment/Amplitude 收数尚未验收，不把代码完成视为埋点交付完成。旧配置包含设备端 Amplitude 插件，HTTP 收集后能否在 Amplitude 到达需要工程师核对 Source 下的云端投递与订阅映射。首次安装后需在 Segment Debugger 和 Amplitude 验证。浏览器商店隐私披露应反映新增的使用行为分析和用户/客户 ID。

## 3.0.3 名称调整

扩展名称（商店、扩展列表和浏览器侧栏顶部标题）统一为 Pacvue Product IQ，HTML 页面标题与工具栏提示同步调整。侧栏内部 Logo 旁 ProductIQ 品牌字样保留。固定公钥、权限和功能均不变。

## 3.0.2 固定扩展 ID

加入 Chrome 开发者后台提供的公钥。扩展 ID：jffeebkibghbhkfcfilaomonjnlobpmm。SSO 回调地址：https://jffeebkibghbhkfcfilaomonjnlobpmm.chromiumapp.org/okta 。请与后台 Item ID 核对，并由工程师加入 Okta 允许回调列表。此次仅固定身份，不代表 SSO 已修复或实测通过。本地旧版如果原来 ID 不同，加载本版后需重新登录；同 ID 的商店版本不受影响。

## 3.0.1 修复

Target 库存请求改为 /inventory/inventoryProductChart。用户实测返回 7 天库存曲线，耗时约 1.45 秒；沿用三个库存指标及最后非空值口径。其他平台与 UI 不变。

## 3.0.0 多平台支持

- Amazon：保留 2.5.3 的 Real Time／History、指标口径、卖家价格历史及独立配色。
- Walmart：仅历史绩效，不显示 Tab；17 个指标。价格历史位于底部，仅一条 Sale Price 曲线，无 Seller 图例或切换。
- Target：仅历史绩效，不显示 Tab；9 个指标，不显示价格历史。
- 平台间切换独立保存本次打开侧栏期间的指标选择，最多选择三个。切换商品或日期后丢弃旧请求结果，防止串数据。

## 商品识别

Walmart 仅接受 HTTPS 的 walmart.com／www.walmart.com，路径为 /ip/数字 或 /ip/商品名称/数字，尾部斜杠可选。提取 productId，按字符串保留，不使用 catalogItemId。

Target 仅接受 HTTPS 的 target.com／www.target.com，路径为 /p/-/A-数字 或 /p/商品名称/-/A-数字，尾部斜杠可选。提取路径末端 TCIN。查询参数、片段及 preselect 均不用于识别。

## 数据来源与口径

Walmart 只调用 defaultTable，不使用 Chart；按天、productId 筛选，列组为 OverallSales／OnlineSales／StoreSales／Advertising／Inventory。每页请求 100 行，按返回的 hasNextPage 继续分页，全部完成后展示，异常或不完整分页报错，不用部分数据计算总量。Sale Price 使用 Table 的每日 salePrice。缺失日期保留空值，价格曲线不补零。

Walmart 指标：Overall Sales Amount／Units／ASP、Online Sales Amount／Units／ASP、Digital Penetration、Store Sales Amount／Units／ASP、Ad Sales／Spend／ROAS、Sale Price、Overall On Hand Units／In Progress Units／WOC。销售额、销量、广告销售额和花费求和；ASP 和 ROAS 使用区间总量相除；Digital Penetration = Online Sales / Overall Sales；价格和库存类取最后一个非空时点。

Target 先查询 Catalog，以至少一条精确匹配 TCIN 的记录作为继续查询依据，不重复汇总多个 Vendor 的 Catalog 记录。Catalog 沿用提供样例的 tcinStatus=[1] 范围；无匹配仅提示该目录范围未找到，不断言商品一定不属于当前账户。绩效调用 Sales 与 Inventory 接口。

Target 指标：Sales Amount、Sales Quantity、Average Sale Price、RMS Ad Sales、RMS Ad Spend、RMS Ad ROAS、On Hand Quantity、On Transfer Quantity、On Purchase Quantity。销售／广告金额和销量求和，ASP = Sales Amount / Sales Quantity，ROAS = RMS Ad Sales / RMS Ad Spend，库存取最后一个非空时点。

两平台公式曲线按每日数据计算，摘要按区间总量计算。缺少必要数据或分母为零显示 —，真实零值保留。Walmart 空绩效显示所选商品和日期无数据，不据此判断账户归属。商品基础信息使用接口实际返回内容；Target Catalog 样例没有商品图片，不补造图片。

## 验证与待实测

通过 23 项自动测试，Amazon 模拟 DOM 回归及三平台完整切换模拟检查。验证包括分页、17／9 个指标、价格图单线无图例、Target 隐藏价格、Catalog 精确匹配、旧请求隔离、空绩效以及 Amazon UI 恢复。

本版未完成真实 Chrome 视觉验收及 Walmart／Target 真实账号接口回归，需安装后验证权限、响应字段和性能。US 为本轮重点；EU／CN 和 SSO 暂未验证。新平台复用现有登录与 Token 续期；后端是否授予同一账号访问对应平台数据的权限仍以实测为准。Walmart／Target 顶部“打开 Pacvue”进入对应区域 Pacvue 首页，尚未配置商品深链。

以下为此前 Amazon 版本说明；历史配色变化以较新版本为准，3.0.1 的验证结果见上文。

## 2.5.3 Price History 独立配色

Price History 不再复用绩效图的亮蓝／紫红／金橙。Amazon.com 保留 #FF9900；其余卖家按顺序采用青绿 #008577、石墨灰 #5C6675、橄榄绿 #738531、可可棕 #8F5C42 等独立颜色。Amazon.com 存在时仍置顶，默认前三个卖家为橙色、青绿、石墨灰。绩效曲线、摘要、布局和交互保持原样。

## 2.5.2 Logo 和明亮配色

顶部 P 替换为用户提供的 Pacvue Icon_128x128.png，原图直接使用，保持比例。绩效曲线和对应摘要／选中指标改用亮蓝 #2563EB、紫红 #C026A3、金橙 #D58A00；其他卖家价格曲线也采用更明亮的配色，Amazon.com 仍为 #FF9900。布局和两列 10px 指标选择区不变，登录按钮仍为品牌橙色。

## 2.5.1 窄侧栏指标选择区

图表下方全量指标选择区改为每行两个，名称和数值统一 10px。上方三个选中指标摘要、曲线、配色和接口逻辑不变。名称过长仍省略，悬停可看完整信息。

## 2.5.0 模块顺序和紧凑选择区

顺序改为：日期 → Real Time／History（选中摘要、绩效曲线、全量指标选择区）→ Price History。

全量指标选择区采用三列紧凑单行条目。名称和数值均为正文 12px、正常字重及行高，减少内边距和间距，边框弱化。名称过长省略，悬停可查看完整名称、完整数值及统计口径；K／M／B 缩写和点击选线保留。上方三个选中摘要仍为主要数值展示。

绩效曲线配色改为蓝 #2366A8、青绿 #007F73、砖红 #A24D38，拉开色相差异；摘要、曲线和选中条目同步配色。白底和深色文字保留；Logo／登录按钮品牌橙色、Amazon.com 图例及价格曲线 #FF9900 保留。

通过 16 项自动测试、模拟 DOM 交互回归、模块顺序、HTML ID 及脚本语法检查。真实 Chrome 的视觉和首屏覆盖率尚需本机验证；没有保证任意侧栏和窗口高度下 Price History 均能完整显示。

## 此前布局调整

- 视觉扁平化：取消独立模块外框和多层留白，使用分割线区隔。缩小顶部、日期、标题、图表及指标卡片间距。首屏覆盖率取决于窗口大小和选择的分页，并非固定保证。
- Price History：左侧共享价格数轴；卖家列表在右侧纵向显示，Amazon.com 如存在则置顶。长名称省略，悬停可看全称；列表高度与图表相同，超出滚动。卖家仍可逐个切换显示。
- Real Time／History：Tab 与内容连成同一整体。顺序为「选中指标摘要 → 绩效图 → 全量指标选择区」。
- 选中指标摘要最多三个，非按钮，不可点击；名称和数值与曲线同色。选线仍通过下方全量卡片，最多三条，选第四个替换最早的选择。
- 下方卡片字号、字重、间距均弱化，Real Time 七个指标（含 COGS），History 十八个指标全部展示。大数 K／M／B，悬停显示完整数值和统计口径。
- 图表改用雾蓝、灰紫、暖棕等低饱和颜色，1.45px 细线，淡灰网格和坐标。移除密集数据点，仅悬停时突出当前点；仅有一个数据点时保留单点标识。
- 图表悬停或键盘左右方向键同步更新选中摘要和全量卡片，离开后恢复区间口径。提示信息浮在图上，避免悬停改变页面高度。
- 库存逻辑保持「按时间取最后一个非空值」，不改成最后一个空值，也不对库存求和。
- 商品信息默认折叠、顶部账户及操作按钮、日期面板修复、同商品／窗口切回不重查的逻辑保留。
- 不新增数据缓存、定时刷新；History Inventory 独立加载，needPurchase 仍为 true。

## 指标及口径

Real Time：COGS 求和；Ordered Revenue 求和；Ordered Units 求和；Average Sale Price = Revenue / Units；Glance Views 求和；Conversion Rate = Units / Glance Views（百分比）；Highly Available Inventory 取最新有效时点。

History：Ordered Revenue、Ordered Units、Shipped Revenue、Shipped Units、Ad Sales、Ad Spend、Glance Views、Ad Clicks 求和；Average Sale Price = Ordered Revenue / Ordered Units；Shipped ASP = Shipped Revenue / Shipped Units；Total ROAS = Ad Sales / Ad Spend；Organic PV = Glance Views − Ad Clicks；Conversion Rate = Ordered Units / Glance Views（百分比）；Sellable on Hand Units、Sellable in Transit Units、WOC 取最新有效时点；Buybox Ownership、Net PPM 对有效时点取算术平均。

公式类卡片使用相应区间总量计算；曲线使用对应时点的原始数值计算。分母为零或缺少必要数据时显示 —，不退回最后一个比率，不补零。均值忽略缺失值，保留真实零值。各指标曲线使用独立刻度，价格曲线共用价格刻度。

## 验证与限制

16 项自动测试通过。模拟 DOM 集成检查通过：7／18 个指标、选中摘要、卖家图例切换、Amazon.com 置顶、价格轴、日期翻月与区间选择、独立加载、同商品不重复查询、显式刷新、非商品清理、悬停标识等。HTML 顺序、唯一 ID、脚本语法均检查通过。另对库存最新时点为空时回退到最后非空值做了回归验证。

真实 Chrome 侧边栏视觉、窗口缩放和真实账户接口尚需本机回归；没有将模拟检查视为浏览器视觉验收。US 普通账号及五个数据接口之前已实测通过；EU／CN／SSO 仍暂缓。History Inventory 仍可能耗时约 9–10 秒。

登录和 Token 续期沿用现有模块，密码不保存，Token 仅存放在扩展本机存储。ASIN URL 未更新的变体切换仍无法识别。
