# 统一网站的合并记录

## 从哪个分支继续

主入口为 main。首次整合以 `feature/sarah-campus-checkin` 和 `feature/library-checkin-quality` 为两个父版本。地图和问卷的共同起点是 `experiment/library-5f6f-collection`。无需依次合并其余所有分支。

| 既有分支 | 保留的能力 | 现在的位置 |
|---|---|---|
| feature/3-fictional-annotation | 基础数据、地点与地图交互 | src/domain、src/features |
| feature/study-space-matching | 五种用途、权重和交谈限制 | src/domain/matching.ts、src/dashboard/signals.ts |
| experiment/library-5f6f-collection | 独立试填和 CSV | src/collection、release/Library-5F-6F.html |
| feature/collection-review | 连续标注、反馈、SQLite、审核与导出 | scripts/collection、src/collection/ReviewDesk.tsx |
| feature/campus-floor-geometry | 分层图形、坐标与 SVG | src/floors、scripts/floors.ts |
| feature/sarah-campus-checkin | 全校问卷、缩放、楼层与试点位置 | src/collection/CampusSurvey.tsx、campus.ts |
| feature/library-checkin-quality | 评分示例、空位、日期、时效、受限点、区域化提议、兼容读取 | src/collection/App.tsx、data.ts、areas.ts |
| main | 首页、地图与榜单、问卷和审核后的汇总 | index.html、src/dashboard、scripts/collection |

## 这次为什么这样合并

- 地图与榜单共享同一地点对象。点击地点同时移动视图、切换楼层并标记对应的榜单行。楼层切片取各层现有轮廓，点击后回到北向平面。地图没有额外采集个人定位。
- 早期问卷和主站使用同一套表单、存储与服务。通过 `/#survey` 直接进入时不显示同伴评分。要为主站提供数据，请用 4196 的问卷入口。4195 的旧图书馆工具与历史离线文件仍用于回归。旧记录保留原版本，未对齐的区域不可直接拼接。
- 本机服务以区域为单位审核。审核操作将已有有效记录的引用存入 approvals，后续提交不自动通过。将建议合并入已有地点时保留原始内容和历史，重新复核可以撤销。只向主站提供当前时段的汇总。审核端覆盖率和导出仍按原始区域统计。
- 公共包使用之前的示意轮廓，11 层可切换，部分轮廓复用。私有版各层独立。新增可推荐地点前，应先核实学生权限、公共区域边界、交谈规则和坐标，再增加地点、更新地图版本并补测试。暂时没有全校实测排名。

## 联调验收

在隔离的本机服务中，使用三个测试会话为同一个试点选择 Typical、当前上海日期类型和时段，填写虚构评分。首次审核前榜单为空。审核保留后刷新，确认能从榜单跳转到相应图钉。将其改回重新复核，刷新确认排名消失。然后检查实时与历史分开、候选区归并、重复请求和受限地点。对应的自动化在 tests/dashboard.test.ts 和 tests/dashboard.browser.ts。
