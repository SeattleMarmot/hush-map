# Hush Map · 图书馆 5F / 6F 采集页

[打开离线网页](../release/Library-5F-6F.html)　·　[查看方舟的原版](https://github.com/SeattleMarmot/hush-map/tree/86ac78f2bf002bc1cca201c51bb4ecb78cf03117)　·　[回到项目说明](../README.md)

下载并解压后，用 Chrome 打开 `release/Library-5F-6F.html`。本次改动只涉及 5F / 6F 离线试填。原来的 Hush 推荐页和多人演示照常独立运行。地图、区域边界和评分阈值仍待校验，请使用虚构答案。

## 先试一次

选择 **6F → Library F → Now**，把噪声设为 **Quiet**、拥挤设为 **Busy**、空位设为 **Easy to find**。这三个选项可以同时成立，例如一间大阅览室约七成座位有人，仍有很多空位。提交后选 **Done → Demo CSV exports**，可分别下载地点表和观察表。

## 01　给评级加上共同参照

| 图 A · Now 现场反馈 | 图 B · Typical 过往印象 |
| --- | --- |
| ![噪声例子、拥挤程度和单独的可选空位](library-checkin/now.png) | ![周末、下午、近七日三个问题与评分](library-checkin/typical.png) |

**图 A 的 How noisy is it?** 每一档都给出可听见的行为，方便不同同学对照同一标准。五档依次为翻页或敲键盘、偶尔耳语、附近一组人轻声交谈、几组人同时说话、隔着房间大声喊话。分值表示主观等级，没有换算成分贝。

**图 A 的 How crowded is it?** 在所选区域内目测座位使用情况，独自一人选 Empty。有其他人在场时，使用率不足一半选 Some people，约 50%–89% 选 Busy，约 90% 及以上选 Full。分档是演示假设，待同学试填确认。噪声和拥挤各选一项，允许其中一项为 Not sure，导出时留空。

## 02　空位独立选填

**图 A 底部的 Any free seats?** 可以选容易找到、只剩少量、没有空位，或跳过。点 Clear seat answer 能撤回选择。拥挤描述占用比例，空位描述找座位的难度。留空表示未回答，不会自动计作没有座位，也不会根据拥挤度猜测。将来计算 Hush Index 时可单独使用这一列。

## 03　分别记录此刻与过去

- **图 A · Now** 在提交时自动按上海时区计算日期、工作日或周末和时段，另存 UTC 时间戳。
- **图 B · Typical** 选择工作日或周末、早上／中午／下午／晚间，以及近七天或更早。这样周一下午的印象可以和周六下午分开看。回忆只有提交时间，没有现场日期或现场时间戳。
- 改动任一时间条件会清空评分及空位，防止把上一段时间的感受带入另一个时段。工作日采用周一至周五，暂未接入调休和校历。

## 04　新增区域与受限地点

| 图 C · 预览待审区域 | 图 D · N606 只读标注 |
| --- | --- |
| ![可点击虚线范围选择一片新的学习区域，预览并确认](library-checkin/pin.png) | ![锁形图标和 Restricted 说明，右侧列表仅含可填报地点](library-checkin/6f.png) |

**图 C · Add a pin**　原来每层只有一个预设候选。现在可以在开放学习区的虚线内选不同位置，先看预览，再点 Use this area。点另一处可移动预览。靠近已有标记时会提示复用。系统只保存区域编号，地点表给出该区域的近似中心。缩放或拖动不会改变同一位置的分组。未提交的预览不会写入存储。

**图 D · Restricted**　按[上海纽约大学图书馆 N606 使用政策](https://library.shanghai.nyu.edu/scholars-space-policy)，研究生以及获批的本科生可以使用 Scholar’s Space。离线问卷无法核验身份，因此地图保留锁形标志，普通列表、区域选点、提交校验和审核归并均排除该房间。旧版留下的记录仍可导出，其归并目标为空。

### 团队怎样审核

1. 对照 Places 表中的 `pending` 行和地图检查实际位置。一个区域只列一次，多次提交仍各自占一条观察记录。
2. 若确认属于已有地点，在 [reviewed-pins.json](../src/collection/reviewed-pins.json) 的 `merges` 中加入一对编号。键为待审区域 ID，值为目标地点 ID。初始审核表为空。只允许同一地图版本、楼层、楼翼中的可填报地点。重新运行 `npm run build:library` 并验证导出。
3. 原始 `place_id` 保留，审核后的目标写入 `resolved_place_id`。以后在同一区域新增反馈会直接复用目标地点。审核由团队改配置并重建，学生端没有审核权限，也不连接线上数据库。

### CSV 核对

两个表使用 `place_id`、`floor_id` 和 `map_revision` 关联。需要再次导出时在原网页地址末尾添加 `#export` 并刷新。

| 字段 | 如何使用 |
| --- | --- |
| `noise_level`、`crowd`、`seats` | 噪声 1–5，拥挤四档，空位为 Yes / Limited / No 或空白。 |
| `report_type`、`time_block` | live 与 typical 分开分析。上海时间从 05、11、14、18 时依次进入四个时段。 |
| `day_type`、`visit_recency` | weekday 或 weekend。只有新 Typical 记录有 past_7_days 或 older。 |
| `observed_at_utc`、`observed_date_local`、`submitted_at_utc` | 前两项只用于 Now。最后一项是实际提交时间，不能用它推定回忆发生的日期。 |
| `status`、`resolved_place_id` | 地点状态为 reference、restricted、pending 或 merged。做汇总时过滤归并目标为空的行。 |
| `collection_version` | 同一浏览器、同一文件路径和地图版本下可读取旧版。旧数据中没问过的字段保持为空，旧 Now 可以按已有时间戳还原上海日期。 |

**真人试填前**　建议让两位同学在同一区域独立评分，比较“偶尔耳语”和“持续交谈”能否稳定区分。再试一处人多但好找座位的区域，验证拥挤与空位能否分开表达。最后用真机核对缩放点位、跨设备打开文件、现场区域边界和实际填写耗时。此次只用虚构数据和 Chrome 桌面、模拟触屏测试。浏览器存储不会自动跨设备同步。

[问卷](../src/collection/App.tsx) · [地图交互](../src/collection/DetailMap.tsx) · [区域与归并](../src/collection/areas.ts) · [数据校验和 CSV](../src/collection/data.ts) · [单元测试](../tests/collection.test.ts) · [离线交互测试](../tests/library.offline.ts)

## 合并前的团队核对

这份离线采集页与 `feature/collection-review`（`93b3466`）和 Issue #6 分开维护。合并前请先对照两边的数据契约，重点检查地点与区域 ID、地图版本、审核归并状态、空位缺失值、时间字段及旧记录迁移规则。当前离线包不会向审核系统写入数据。
