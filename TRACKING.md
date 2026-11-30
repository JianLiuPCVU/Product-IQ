# Product IQ — Tracking Plan, 3.1.1 Preview

状态：实现与模拟验证完成，尚未注册/核验 Amplitude 实际到达。不用于宣称正式埋点交付完成。

## 通道与兼容

所有业务事件均为 Segment `track`。本插件没有独立产品页面浏览，因此不发送 `page`；侧栏和抽屉不是购物网站的 page view。旧版 `Product IQ - Displayed data on Pdp Success` 的 page 事件不双发、不改写历史；新版采用 `Product IQ - View Product Insights`，须在数据侧明确区分两者。

复用 1.0.4 的 Segment Source Write Key（见 analytics-worker.js），使用 HTTPS HTTP Batch API，不下载/执行远程脚本。源码不含 Amplitude 项目 API Key，未修改 Segment/Amplitude 后台配置。确认 Source 的 cloud-mode Amplitude destination 和订阅映射能接收 Track、Identify 和 Group；旧版包含 device-mode Amplitude 插件，所以 Segment 接收成功不等于 Amplitude 到达。不要用虚构用户或大量测试事件污染生产数据。

## 公共事件属性

| 属性 | 类型/必填 | 取值与产生方式 |
| --- | --- | --- |
| category | Enum，全部必填 | Browse / Experience / Login，按下表固定；本轮无 Set up/Onboarding 事件 |
| platform | String，全部必填 | product_iq，公共层强制注入，不接受调用方覆盖 |
| Extension Version | String，全部必填 | manifest.version，如 3.1.0 |
| Retailer | Enum，有已授权商品上下文时必填 | Amazon / Walmart / Target，从已验证的当前商品解析；无商品、未登录、打开侧栏及登录事件省略 |
| Performance Mode | Enum，有已授权商品上下文时必填 | Amazon 使用 Real Time / History；Walmart 和 Target 固定 History，无 Tab 也可表示数据口径 |

不发送 Mode、Tab、Entry、Sub Tab、Page Type 或 Feature Module。不发送 pluginType、integrationType 或旧版 commerce 值，避免含义混用。

## 事件定义

下表中全部事件带上述适用的公共属性。名称前缀均为 `Product IQ - `，所有通道为 track。

| 完整事件名称 | category | 精确触发条件及排除 | 专属属性 | 分析问题 |
| --- | --- | --- | --- | --- |
| Product IQ - Open Side Panel | Browse | 每个 panel.html 文档初始化一次；不因重绘、商品切换、窗口切回重复。未知浏览器关闭动作不推测为 Close | 无 | 有多少侧栏打开、多少匿名/已登录用户使用侧栏？ |
| Product IQ - Login Success | Login | 获得有效 Pacvue accessToken 并完成本地会话保存；账户选择、SSO 跳转本身不代表成功。userinfo 补充失败不否认已完成登录；自动续期不计 | 无 | 有多少登录流程完成？ |
| Product IQ - Login Fail | Login | 用户提交登录或选择账户后，流程返回失败或抛出错误；多账户待选择不是失败；不采原始错误 | Error Code | 登录成功/失败结果的比例如何？ |
| Product IQ - View Product Insights | Browse | 授权后的核心绩效首次展示至少一个有效数值，真实 0 有效；所有值缺失、只拿到价格或 Catalog 不计。同一商品浏览段只一次；手动刷新、日期、模式切换、迟到接口、悬停和重绘不重复；切换到不同商品或离开商品再回来算新浏览段，重新打开侧栏也重新计。部分源失败但已有有效核心数据仍计，不能解释成全部接口成功 | 无 | 有多少用户在各 Retailer 实际看到有效绩效？不是去重商品数，也不是 API 成功率 |
| Product IQ - Change Date Range | Experience | 用户选择结束日期并应用一个与当前不同的有效范围；仅翻月、开始日选择、点外关闭不计 | Date Range Days | 用户常分析多长的历史范围？ |
| Product IQ - Switch Performance Mode | Browse | Amazon 用户切换至另一模式，状态已变更；重复点当前模式不计。Performance Mode 表示切换后的值；不等接口完成 | Previous Performance Mode | Real Time 与 History 使用比例和切换方向如何？ |
| Product IQ - Change Selected Metrics | Experience | 用户点击指标，选中集合已变更后一次；默认选择/重新渲染不计 | Selected Metrics, Selected Count | 用户常选择哪些指标组合？ |
| Product IQ - Click Refresh | Experience | 用户点击刷新一次；仅表达意图，不暗示数据刷新成功 | 无 | 用户主动刷新的频率如何？ |
| Product IQ - Open Product Information | Browse | 基础信息从收起变为展开一次；渲染、收起不计 | 无 | 有多少用户查看商品基础信息？ |
| Product IQ - Change Selected Sellers | Experience | Amazon 用户改变价格图的卖家显示集合一次；不带卖家名称/ID。默认前三个、接口刷新重建图例不计 | Selected Count | 用户是否主动调整卖家价格对比范围？ |
| Product IQ - Click Open Pacvue | Experience | 有已授权商品，用户点击跳转按钮，发起新标签页打开；不声称目的页已加载 | 无 | 插件向 Pacvue 主产品导流多少次？ |

### 专属属性定义

| 属性 | 类型 | 必填事件 | 允许值/产生方式 |
| --- | --- | --- | --- |
| Error Code | Enum | Login Fail | Authentication Failed；固定脱敏分类，包含普通认证、多账户确认或 SSO 流程失败，不带服务端自由文本 |
| Date Range Days | Number | Change Date Range | 非负整数，起止日期的含首尾天数；实际有效区间至少 1 天。不发送具体起止日期 |
| Previous Performance Mode | Enum | Switch Performance Mode | Real Time / History，用户点击前的模式 |
| Selected Metrics | Array of String | Change Selected Metrics | 当前选中 0–3 个指标的固定内部 ID，顺序与图表一致；空数组表示全部取消；仅接受白名单 |
| Selected Count | Number | Change Selected Metrics、Change Selected Sellers | 当前选中的数量，非负整数；指标数由过滤后的 Selected Metrics 长度计算 |

Selected Metrics 的实际取值：Amazon 为 metrics.js 的 lists（Real Time/History）的 ID；Walmart/Target 为 retail.js 的零售平台定义 ID。完整白名单由 analytics.js 的 metricIds 和 cvr 构成；不是任意用户输入。不采集指标值、卖家名称、商品 ID、客户名或完整 URL。

本轮没有接口加载 Success/Fail 事件，避免把产品分析用作技术监控。View Product Insights 不是一个声明所有数据源成功的 Success 结果事件。Refresh/Open Pacvue 只能验证点击，故使用 Click，不虚构 Success。

## 用户和账户

公共层识别仅取 Pacvue /User/userinfo 的 userId、clientId；不从用户名、邮箱或 token 推算身份。userId 沿用旧版 String(userId).padStart(5,'0')，仅允许数字来源。Identify traits：Userid（原始数字 ID 的字符串）、ClientID（存在时）、Server Region（US→COM，EU→EU，CN→CN）。本轮无需姓名/邮箱，未采集。

登录成功及有会话的侧栏初始化时恢复身份，相同身份不重复 Identify；首次缺失身份时异步读取 userinfo，不阻塞商品数据加载。身份获取失败可暂时匿名，不能声称所有事件已关联用户。已有用户/客户 ID 随自动 token 续期保留。Group 沿用非 CN 使用 clientId 的方式，traits 为空；事件 context.groupId 带当前客户 ID。CN 不 Group。

登出、无会话初始化以及会话过期进入登录界面时清除后续事件的身份并重新生成 anonymousId。已入队事件保留产生时身份；账户改变后不能重写旧事件身份。Identify/Group 与业务事件按服务工作线程串行入队，业务层不自行重复附加 userId/userName/ClientID 属性。

## 可靠性和数据边界

- manifest 新增且仅新增 `https://api.segment.io/*` host permission。
- 只有本扩展 panel.html 能提交埋点消息；后台按事件/属性白名单再次过滤。
- 使用本机扩展存储的独立队列（最多 100 条，保留 24 小时）；每批最多 20 条；每个事件最多 3 次发送尝试，messageId 不变。429/5xx/离线保留到下次活动或服务工作线程启动重试；其他 4xx 不反复重试。没有后台定时器/永久必达保证。
- 上报异步，不阻塞登录、日期选择、图表或数据查询；单次网络等待最多 5 秒。不输出认证/请求响应日志。
- HTTP 接收成功只是 Segment 收集确认，不是目标系统入库确认。
- 商店隐私披露需覆盖匿名标识、用户/客户 ID 和功能使用行为，以及向 Segment/Amplitude 的传输；不采集交易/绩效数值。不能继续声称没有使用行为分析。

## 验收

本地：29 项自动测试覆盖白名单、保留字段、ID 规范、登出隔离、串行顺序、去重、离线重试与次数上限。QA 模拟交互验证 7/18/17/9 指标显示、两次异步源只产生一次浏览、日期和刷新不增加浏览计数、不同 Retailer 正确区分、旧响应和空数据不误报。

真实验收步骤：

1. 在原扩展条目加载本版，核对固定 ID 和版本 3.1.0。
2. 打开侧栏，登录并分别浏览三个平台；切换日期、模式、指标、Seller 和基础信息，点击刷新与 Pacvue 跳转。
3. 在 Segment Source Debugger 核对事件名称、channel、User ID、category、platform 和专属属性；重绘/切回窗口不新增业务事件。
4. 在 Amplitude 检查相同事件、用户关联和客户分组是否到达。若 Segment 有、Amplitude 无，检查 Source 下的 cloud-mode 目标、订阅映射/过滤与目标项目，不能仅因批量接口 200 就验收。
5. 把本表登记到共享 Tracking Plan，确认状态/Owner，并核对商店隐私披露后再正式发布。旧报表如筛 platform=commerce，需显式纳入 product_iq 才能对比历史。

## 3.1.1 修复与诊断

传输显式通过 globalThis.fetch 调用，避免浏览器原生方法 this 绑定问题。升级时按 Extension Version 重发一次当前身份的 Identify/Group，旧事件保持原身份和原 messageId。原有 3 次/24 小时上限不变，超过上限的旧事件不会被伪造补发。productIqAnalytics.lastDelivery 仅记录最后一次状态（Accepted/Rejected/Request Failed）、HTTP 状态或受限 errorType、时间和批量条数。不记录请求体、完整 URL、错误原文或 Token。Accepted 仅代表 HTTP 2xx，仍需目标系统核验。新增浏览器原生方法接收者与诊断脱敏测试，总计 31 项通过。
