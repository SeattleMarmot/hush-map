# Hush · Campus map & Hush Index

Hush helps NYU Shanghai students compare study areas on a campus map. A numbered pin and the matching row always refer to the same place. Pick a row to open its floor, zoom in and check in. Pick a pin to highlight its rank. The dashboard is a local prototype with fictional ratings and illustrative access assumptions.

**先打开 [release/Hush.html](release/Hush.html)**。从 GitHub 下载单个文件后用浏览器打开，或下载整个仓库并解压。GitHub 的文件页面只显示源码。桌面版左图右榜，窄屏版先显示地图和首选地点。界面沿用英文，适合比赛演示。

## 试用顺序

1. 切换 Deep Focus、Individual Work、Group Discussion、Online Meeting 或 Take a Break。点右侧地点，观察左侧楼层、数字和选中状态。点地图上的数字可反向选中榜单。Fit map 回到整层。
2. 搜索可选空间，或点 Layers 查看 B2 至 9F 的楼层切片。公开包沿用虚构示意轮廓。团队本地版本才包含逐层独立底图、设施和已确认的会议室。图示不作导航依据。
3. 初期问卷请直接进入 [盲填入口](http://127.0.0.1:4196/#survey)，先按下节启动服务。点 Typical 填以往某次到访的日期类型、时段和记忆时效。点 Now 填当前观察，按上海时间记录。座位可跳过。问卷隐藏榜单与他人评价。
4. 首页顶栏 Check in 进入相同问卷。地图选中一个地点后再点 Check in，可直接评价该地点。通过首页进入的人可能已经看到评分，初期收集请使用独立入口。

## 两种运行方式

**单文件试用**　[Hush.html](release/Hush.html) 初次打开显示 Sample data。取消勾选后只计算当前浏览器、当前文件和地图版本的模拟记录，未经团队审核。演示样本在内存中独立生成，永远不计入问卷、CSV 或数据库。单文件无法同步到审核后台。导出前请保留原文件路径与浏览器配置。

**本机审核联调**　使用 Node.js 24，在仓库根目录运行以下命令。

```sh
npm ci
npm start
```

打开 [Dashboard](http://127.0.0.1:4196/) 或 [Check-in](http://127.0.0.1:4196/#survey)。服务版默认只显示审核后的有效汇总。没有样本时可选择 Preview sample rankings。另开一个终端，在同一目录运行以下命令获取临时码。

```sh
npm run review:campus
```

进入 [团队审核](http://127.0.0.1:4196/review)，临时码 30 分钟有效，重新生成会使旧码失效。团队命令 `npm run team:campus` 导出 CSV，附加 `-- exclude RECEIPT` 或 `-- remove RECEIPT` 可排除或删除指定试填记录。测试记录保留七天，导出的文件需要自行保管和清理。服务仅监听本机，按 Control+C 停止。使用同一服务的浏览器会看到同一批审核汇总。不同电脑的 SQLite 数据库各自独立。

**团队私有版**　已有本地输入时，用 `npm run build:private` 生成单文件 `release/Hush-Campus.html`，或用 `npm run campus` 启动带审核的本机服务。两种服务共用 4196 端口，同一时间只运行一种。示意地图和本地地图分库保存。切换版本前先停止旧进程。详见[底图工具说明](docs/floor-review.md)。原始参考图、私有几何、实际房号清单、试填记录和密钥均不进入 Git。请勿将私有 HTML 放在公共服务器上。

## 推荐怎样产生

- 地点按 `placeId + floorId + mapRevision` 关联。只有登记的参考学习区可上榜，目前为 5F 和 6F 的七个图书馆试点。其他楼层可浏览，允许提议的区域可模拟新增。7F 至 9F 只读。会议室用途不代表学生使用权限，受限点不开放填报。
- 审核员确认“保留”后，该地点当时已有的有效记录才可参与推荐。随后新增的记录需要再次确认。候选区须归并至同一版本、同层且楼翼相容的已保留参考点。待复核、无效、排除和短时重复记录不上榜。撤回后下一次刷新生效。原始记录保留原地点编号。
- Now 只取最近两小时内、当前上海时段和日期类型的现场观察。Typical 只取同一时段与同类日期的回忆，优先过去七天，样本不足时允许加入更早印象并显示提示。每一类至少需要三条同时评了噪声和拥挤度的有效记录。记录数不代表独立人数。
- Best match 优先使用 Now，单个地点没有足够实时观察时采用 Typical。Now only 禁用回退。推荐只接收汇总，服务每 30 秒或窗口重新获得焦点时刷新。审核撤销后可立即刷新页面。
- 评分沿用原活动权重中的安静与座位两项，按两者之和重新归一化。安静分为 (5 − 噪声中位数) × 25。舒适度按四档拥挤度的平均值反向映射至 0–100，空位有至少三条回答时按空位 80% 与拥挤 20% 合成。空位三档取 100、45、0。讨论和通话按演示地点规则过滤。匹配百分比不代表有空位的概率。尚未采集的光照和插座不进入分数。
- 这里仍是模拟环境。正式采集前需核对公共区域、使用规则、同意说明、数据保留期限、访问控制及共享服务。旧 CSV、旧版 SQLite 和跨地图坐标不会自动导入。

## 开发与分支

`main` 是整合后的唯一默认入口。新改动从 main 按任务分支开发。原来的问卷、审核、匹配和底图分支保留作历史参考，功能已在同一条主线中维护。[合并记录和文件位置](docs/unified.md)

| 任务 | 命令 |
|---|---|
| 本机前端预览 | `npm run dev` |
| 重建公开单文件 | `npm run build` |
| 检查类型、规范和单元测试 | `npm run typecheck`、`npm run lint`、`npm test` |
| 主站联动和审核测试 | `npm run build && npm run test:dashboard` |
| 独立 5F/6F 问卷 | `npm run build:library && npm run test:library` |
| 原独立本地服务 | `npm run collection`、`npm run review`、`npm run team`，端口 4195，数据库独立 |
| 旧服务和原网站回归 | `npm run test:collection`、`npm run test:e2e` |
| 私有底图与全校问卷 | `npm run build:campus && npm run test:floors && npm run test:campus` |

浏览器测试需要本机 Chrome。原比赛演示和同网工具移至 [release/legacy](release/legacy/)，[旧版操作说明](使用说明.md) 仅适用于该目录。当前主站没有开启局域网服务。
