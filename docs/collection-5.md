# Issue 5 · 采集契约与验收

适用范围为本机、多浏览器、虚构回答。当前离线包与服务版从同一套示意地点和表单出发。没有登录、自由文本、媒体、GPS、设备指纹、真实采集模式或实时推荐。

## 提交和访问边界

- [问卷适配器](../src/collection/adapter.ts) 统一使用 `submit(row)`。离线版可用 `exportCsv("Places" | "Observations")` 读取同一浏览器的本地记录。集中版编译为独立入口，浏览器只向同源 `POST /api/observations` 写入，不读取本机离线数据。旧 shared room 不在调用链中。
- 请求为严格 JSON 对象 `{session, row}`。session 是单页随机数。row 使用[问卷校验](../src/collection/data.ts)中的精确字段，拒绝未知字段、额外坐标、pilot 来源和两个空评分。分组由服务端目录解析，客户端只交稳定 ID。首写的客户端时钟与服务器相差不得超过 5 分钟。Now 的时段必须符合 observedAt 的上海本地时间。Typical 必须选择时段且不得包含 observedAt。
- [服务](../scripts/collection/server.ts)只在 127.0.0.1 监听，检查 Host、Origin 和 Fetch Metadata，不开放跨域。请求体限 2 KiB，整个演示实例每分钟最多 60 次公开提交。限流返回 429 和 Retry-After。无访问日志，不保存原始 IP、浏览器标识或 session。仅返回状态码，保存成功及相同重放均为 204。非法 JSON 或媒体类型、非法记录、同编号冲突、暂时失败分别返回 400/415、422、409、503。
- [SQLite](../scripts/collection/store.ts) 使用外键、严格表、唯一请求号和写事务。先提交事务再确认。重试比较已校验行的摘要，先检查已保存的请求，再判断时间和当前地图。旧请求即使超过时钟窗口也可原样重放。网络异常保留本页原请求，8 秒超时后可重试。关闭、刷新或改答案不会保留未确认的草稿。未写入的过期请求会被拒绝，需重新确认情况再交。
- 同一页、同版本、同地点楼层、同类型时段及相同评分在 90 秒内重复，后续行标为 short_repeat。相似度键仅短暂留在内存，页面刷新或服务重启可重置此判断。它不能识别同一人，也不能阻止蓄意刷票。新到访与不同页面的独立回答仍可计入。相同请求号的防重放由数据库持久执行。
- 团队命令从 `.local/collection-demo/team.key` 读取每次启动重新生成的随机凭据，使用 Authorization Bearer 访问 `GET /team/snapshot` 或 `POST /team/review`。查询和导出由同一本机操作员执行。服务不提供静态目录、CSV 下载地址、前端密钥或管理网页。目录权限 0700，密钥、SQLite 和 CSV 以 0600 创建。拥有同一系统账户文件访问权的人也有管理能力。仅用于可信单机，不能代替正式团队身份鉴别。
- 原始观察按追加方式写入。exclude 另写审核记录，原始值保留，汇总不计。remove 删除该条和审核信息，仅短期保留请求号和删除时间以拒绝重放。示范保留期 7 天，启动、写入、查询及运行中每分钟清理到期记录。停机期间在下次启动清理。地点目录保留以支持跨版本。导出、测试工件、备份需操作员另行清理。演示期约定不构成正式隐私政策。

## 字段与地图

| 文件 | 规则 |
| --- | --- |
| Places.csv | 一行一个示意分组。以 place_id、floor_id、map_revision 联合关联，floor 为楼层显示名，wing 为方向，place_name 为标签。x_norm、y_norm 是归一化的分组锚点，绝不存点击位置。verification_status 中 reference 仍待核实，pending 单列复核。集中目录包括八个参考区和两个候选区，即使无人填写也显示。 |
| Observations.csv | observation_id 由服务生成，request_id 对应客户端 reportId 和回执。联合外键同上。report_type 为 live 或 typical。time_block 为 morning、midday、afternoon、evening。observed_at 仅限现场，client_at 为客户端提交时间，submitted_at 为服务器落库时间，均为 UTC。timezone 为 Asia/Shanghai。collection_version 为 library-checkin-1，source 只允许 demo。status 为 included、short_repeat 或 excluded。 |
| 评分 | noise_level 为 1–5，crowd_level 为 Empty、Some people、Busy、Full。Not sure 在库中为 NULL，在 CSV 中为空。两项不同时为空。按文本导入 ID 列以免表格软件截断。 |
| Coverage.csv | 每个地点版本一行，四个时段各一列。每格分 Now 和 Typical。complete 表示两题均有效，partial 表示缺一题，need 表示距三条完整记录还差几条。met 仅说明暂定数量达标，review 表示待审核。 |
| Summary.csv | 每个地点版本 × 时段 × 类型一行。提供 included_n、complete、partial、needed、action、expired_n、freshness 和两套指标。n 为有效数，missing 为该题空值数，missing_fraction 以该组 included_n 为分母。distribution 用竖线按噪声 1–5 或拥挤 1–4 顺序列出频数。median 为有效等级排序后中间值，偶数取中间两项均值。无分母时比例留空，无有效值时中位数留空。 |

上海时间早上 05–11、中午 11–14、下午 14–18、晚上 18–次日 05，左闭右开。汇总按 source、地点、楼层、地图版本、时段和类型分开计算，只保留 included 且请求号唯一的行。Now 超过 2 小时标为过期，freshness 区分 recent、mixed、expired、no_data。覆盖和分布描述保留期内的历史样本，包含已过期的 Now。Typical 没有现场时效。没有分贝、人流量或实时状态推断。

[分析脚本](../scripts/collection/analysis.ts)使用可调整假设。每题有效数 0 为 no_data，1–2 为 low_n。噪声最大最小相差至少 3 档、拥挤相差至少 2 档时标 disagreement。三条完整回答只用于安排补采，不能证明有代表性。候选区先复核再安排。旧版本应按 map_revision 筛掉后再做当前补采计划。

换图时同步更新获准公开的简化 SVG、manifest、demo-groups 和版本号。服务对目录与分组做版本指纹核对，同版本目录变动拒绝启动。仅替换 SVG 文件字节仍需人工检查并升版。旧版本关联在保留期内不被覆盖。问卷入口当前限定 5F、6F，扩展需更新楼层筛选、素材打包、楼层方向文案和分组并回归，提交和存储协议可沿用。原消防图与照片不得入库。

## 可复现实验

运行 `npm run simulate`。固定时钟及示例 ID 来自[生成脚本](../scripts/collection/simulation.ts)，真实服务使用随机 ID。两次快照各有四份 CSV。

- before 仅一条 n6-f 早上 Typical，噪声 1，标 low_n，尚差两条。after 有三条完整回答，噪声分布为 1|1|0|0|1，中位数 2。拥挤分布为 1|1|0|1，中位数 2。两题均有 disagreement，不能因达标而宣称一致。
- n505 下午 Now 有 12 条，早上和中午为零，优先补后两格。下午记录均已过期，只作覆盖分析。pending-n5-04 缺噪声，n6-d 缺拥挤，两者分别有一个有效指标。
- w5-groups 在上海午夜前后同页重复，另有隔天到访。三条原始记录保留两条参与分析，时效 mixed。每次请求都原样发两遍。最终 20 条原始记录、19 条计入，其中 17 条完整、2 条部分缺失。无数据格保留，两个版本与换图由单独测试验证。

## 自动化验收记录

基线 `86ac78f`，Node 24.24.0，macOS Chrome。用现有锁文件对应的本机依赖副本执行，未从零联网重装依赖。检查与输出如下。

| 项目 | 本机结果 |
| --- | --- |
| lint、typecheck、build、build:collection、build:library | 均通过。Vite 提示移除 Zod 的一条注释，构建成功。保留原仓库发布包，重建离线版另作测试。 |
| npm test | 31 通过。包括错误字段和时间拒绝、重复与隔天、跨午夜、排除/删除、留存到期、换图和合成统计。 |
| npm run test:collection | 1 个集成场景通过。独立 Chrome 进程 A 为 1366×860，B 为 390×844 触屏模拟。A 选 5F 西侧 Group study rooms、Now、3、Busy。B 选 6F 北侧 Library F、Typical、Morning、2、Not sure。 |
| 集中服务 | 模拟服务写入后丢失响应，重试请求体相同。团队快照仅两条，对应两个不同楼层，均能唯一关联。重启换密钥并重放后两行逐字段一致。旧密钥无效。另测断网恢复、5F 候选区、排除与删除、超大包和限流。 |
| 访问控制 | 两个页面直接读快照均返回 401，公开写入路径的 GET 返回 404。错误密钥与匿名删除遭拒，跨来源提交 403，错误楼层 422，冲突重放 409。根目录未提供密钥、数据库或 CSV。 |
| npm run test:library | 原文件和重新打包的文件各 12 项通过，覆盖 1366、390、320 像素宽，含放大、拖移、键盘、触控、待核实点、离线保存和导出。原文件 Git blob 为 92332a2510cc3389bf430e46f69f0333382871dc。 |
| npm run test:e2e | 原应用 36 项通过。旧房间仅作为独立模拟回归，未用于问卷。 |
| 本地入口 | npm run collection 和 npm run team 已测试，操作库初始 0 条，10 行地点，10 行覆盖，80 行分组明细。与模拟脚本及双浏览器库隔离。 |

复现双浏览器证据见 [测试源码](../tests/collection.browser.ts)。运行后检查 `.local/multi/` 下的 overview.png、phone-overview.png、5F-now.png、6F-typical.png、retry.png、saved.png 及四份同名 CSV。截图检查发现说明浮层曾遮挡地图，已更名隔离样式并加入不遮挡断言。测试没有验证真机、实际校园几何、真实反馈、生产安全、并发容量或断电恢复。

## P2 留给方舟和 Sarah

尚未进行真人试填。由团队组织 5–8 位自愿同学，说明可以跳过或退出，全部使用指定虚构回答。手机上可用离线 HTML 测操作路径，集中版保持本机，不临时开放同网。

- [ ] 轮换两种任务先后顺序。从看见校园首页计时，到成功提示停止。分别试 5F 已知点 Now、6F 已知点 Typical 指定时段。两题都需作答，至少一次试 Not sure。
- [ ] 测试放大、平移、切楼层、改点、继续与退出。加点时点同一分区两侧，确认只产生一个候选区域。检查同学能否说清 Now 与 Typical、分区与单个座位的区别。
- [ ] 按任务汇总尝试数、完成数、完成秒数、首次选错楼层或地点次数、误解选项次数和中途退出次数。首次误选率和退出率以该任务尝试数为分母。无需姓名、联系方式、设备编号、音视频或真实评价。
- [ ] 分别计算已完成任务的中位数，暂定 Now ≤15 秒，Typical ≤20 秒。报告退出人数，勿将退出样本当成零秒。先修复重复误选和时间语义误解，再讨论地图精度。

## 真实试点前仍需决定

1. 取得地图使用及试点许可，核实楼层、方向、地点、时间段和分组，去除敏感细节。审定知情说明、保留期限、退出和回执删除流程，覆盖导出与备份。
2. 选择获准区域内的托管环境。小规模单实例可用持久加密磁盘上的 SQLite，禁止把唯一数据库放在临时文件系统。多实例时可迁移到受管 PostgreSQL，保留复合外键、唯一请求号、事务和权限隔离。按版本迁移地点，校验行数、孤儿记录、幂等和恢复演练。正式库从空观察表开始，不导入任何 demo 行。
3. 建立独立的 pilot 构建、数据库和凭据。部署前完成 HTTPS、团队个人认证和最小权限、密钥轮换、访问审计、日志最小化、限流策略、备份恢复及删除演练。当前硬编码仅允许 demo，无公网或同网开关。重新验收权限、弱网、并发、真机与隐私后再决定是否开放。
