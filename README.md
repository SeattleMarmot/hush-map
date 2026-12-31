# Hush Map · 5F / 6F 问卷与团队审核

## 方舟和 Sarah 的快速上手指南

使用 `feature/collection-review` 分支。仅用虚构答案试填，地图分区尚待核实。

> 每台电脑各有一份本地数据库。GitHub 只同步代码。两人想看同一批记录时，在运行问卷的那台电脑上打开审核页。另一台电脑的 `127.0.0.1` 指向它自己。请勿分享临时码、密钥、数据库或导出文件。

### 1. 首次下载和安装

安装 [Node.js 24 和 npm](https://nodejs.org/en/download)。已拿到本分支的同学可以直接打开项目文件夹。首次下载任选一种方式。

- [下载这一版 ZIP](https://github.com/SeattleMarmot/hush-map/archive/refs/heads/feature/collection-review.zip)，解压后用 VS Code 打开包含 `package.json` 的文件夹，选择「终端 → 新建终端」。
- 使用 Git 时，在希望存放项目的位置执行以下命令。新目录名是 `hush-map-review`，不会切换其他工作目录的分支。

```sh
git clone --branch feature/collection-review --single-branch https://github.com/SeattleMarmot/hush-map.git hush-map-review
cd hush-map-review
```

在项目目录执行一次依赖安装。以后更换电脑或更新依赖锁文件时再运行。

```sh
npm ci
```

### 2. 终端 A 启动问卷

```sh
npm run collection
```

看到 `Fictional demo only` 后保持这个终端运行，打开 [填写问卷](http://127.0.0.1:4195/)。选择楼层和地点，填写 Now 或 Typical，再回答两道题。每条提交成功后即保存，Done 只结束本轮。

### 3. 终端 B 进入审核后台

在同一台电脑、同一份项目目录再开一个终端。VS Code 可点终端面板的「＋」。执行以下命令。

```sh
npm run review
```

复制终端最后一行的临时码，打开 [团队审核](http://127.0.0.1:4195/review)，粘贴到「临时码」并点「进入审核」。临时码有效期为 30 分钟。重新生成或重启服务会让旧码失效。用完点击「退出」。

首次验证时，在问卷页点 Feedback / Report an issue，写一条虚构建议并发送。回到审核页点「刷新 → 反馈」，确认能看到这条建议。「全部区域」用于逐区核对，「候选区」列出有记录或未处理反馈的待复核候选区，「异常提示」汇总需要人工判断的情况。

### 4. 导出、停止和下次启动

需要导出时，在终端 B 运行 `npm run team`。六份 CSV 位于 `.local/collection-demo/exports/`。其中 Feedback.csv 是反馈，AreaHistory.csv 是审核历史。macOS 的 Finder 可按 Command + Shift + . 显示隐藏文件夹。

在终端 A 按 Ctrl+C 停止。下次沿用同一目录，直接重复第 2、3 步。数据库按演示保留策略清理，重启服务不会重置所有数据。

| 常见问题 | 处理方法 |
| --- | --- |
| 找不到 npm 或 package.json | 安装 Node.js 24 后重开终端，确认当前文件夹有 package.json。Windows 若 PowerShell 拦截 npm.ps1，可改用命令提示符。 |
| 审核页打不开，找不到 team.key 或 collector.mjs | 先确认终端 A 已显示本机地址，两个终端都在同一份项目目录。使用服务打印的地址。 |
| 提示端口 4195 已占用 | 若本项目已运行，直接使用已有服务。否则在 macOS 终端运行 `COLLECTION_PORT=4196 npm run collection`，Windows PowerShell 先运行 `$env:COLLECTION_PORT=4196` 再运行 `npm run collection`。两个页面的端口都改成 4196。 |
| 审核页看不到刚填的内容 | 点刷新，确认使用同一台电脑、同一服务。直接双击离线 HTML 的记录只在该浏览器内保存。旧版 Hush 房间和 `npm run dev` 也不接入这里。 |

## 连续填写与团队审核

- 每条先保存再显示本次没有填写的其他区域。点名称继续，点 Another time here 补同一地点的另一个 Typical 时段，点 Done 直接结束。不要求填满。填过的区域只在当前标签页内记忆，刷新或结束后清空提示记录，不影响已保存的答案。
- 重点区域由方舟和 Sarah 共同确定。当前 [priority.json](src/collection/priority.json) 留空，确认后按地图版本配置地点 ID 数组并重新构建。例如 `{"library-demo-1":["n505"]}` 仅示范语法。重点区优先，其次同层，不使用其他人的填写记录排序。
- Feedback / Report an issue 独立于两道题，可跳过。仅用虚构内容。离线反馈仅保存在当前浏览器，Done 后可单独导出。要在团队端看到反馈，请使用下方集中版。
- 逐区查看候选区、异常提示和反馈，登记保留、建议并入同层参考区域、建议独立成区、无效或重新复核。审核历史保留原意见，不更改原始记录或当前统计。正式地图编辑与发布另行处理。未加入覆盖地图、自动补采任务或周末问题。

- 测试排除可用 `npm run team -- exclude RECEIPT`，删除单条模拟记录用 `npm run team -- remove RECEIPT`。将 RECEIPT 替换为成功页的 32 位回执。删除不可撤销。操作后重新导出并清理旧副本。

## 重现与核对

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:library
npm run test:collection
npm run simulate
npm run test:e2e
```

浏览器测试需要本机安装 Chrome。双进程测试会在 `.local/multi/` 生成截图和两条模拟记录的四份 CSV。模拟脚本在内存中重建固定样例，输出 `.local/synthetic/before/` 和 `.local/synthetic/after/`。这些目录均不会随 Git 分发。旧版 `npm run build` 会重建 Hush 打包文件，`npm run build:library` 会重新打包离线问卷。集中版只需 `npm run collection`，不会改写离线文件。

[数据契约、示例分析、验收证据与人工清单](docs/collection-5.md) · [地图替换说明](docs/map-replacement.md)

OpenAI Codex assisted with implementation, synthetic fixtures, tests and documentation. No human trials, reviewed campus maps or production deployment are claimed.

---

# Campus check-in · 5F / 6F offline experiment

Open [release/Library-5F-6F.html](release/Library-5F-6F.html) directly in Chrome after saving it locally. Use invented answers only. The eight unverified reference pins and the floor drawings come from the existing library demo. This separate experiment has no room, accounts, uploads or recommendation screen.

Start on the campus overview. Choose 5F or 6F to open only the library drawing. Zoom with + and − or pinch, drag to move, and use Fit map to reset. Keyboard users can use +, − and 0 while focusing the map. Tap a study area or select a pin or list item. Only the selected spot is marked in the close-up.

Add a pin shows temporary group boundaries. Taps in an existing group share its ID. The + areas demonstrate proposed pins, one per floor. Repeated submissions in the same area share a single pending place in Places.csv. Each observation remains separate. The export stores the group center and never the exact seat. Only submitted pending areas are included. They stay out of the public list.

For the next drawing pass, edit [demo-groups.json](src/collection/demo-groups.json) alongside [the manifest](src/data/campus.demo.json). Each group refers to a zero-based libraryZones index with optional normalized edges inside that zone. Use an existing place ID or a distinct pending ID. Verify groups on the new drawing and bump the map revision when replacing the schematic. These demo boundaries are approximate.

Choose Now for the current Shanghai time or Typical and one explicit time block. Answer both questions. One “Not sure” is allowed and exports as a blank. Changing the visit or time block clears ratings. Submit, then choose Add another spot or Done.

After each save, try another area, add another time or choose Done. After Done, expand Demo CSV exports. Feedback is kept separate from ratings. To reopen the export screen without another entry, open the same file with `#export` appended to its URL and reload. Join the files by `place_id`, `floor_id` and `map_revision`. Only Now rows include an observation timestamp. Both timestamps are UTC. Time blocks use Asia/Shanghai. No student identity is collected. A separate local storage namespace isolates these simulated entries. Anyone with access to that browser profile can read them. Moving the file or clearing browser data may make the records inaccessible.

Rebuild with `npm ci` then `npm run build:library`. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:library` (installed Chrome). The last command opens the bundled file offline using temporary browser profiles. OpenAI Codex assisted with this experimental entry and its tests.

---

# Hush · Find the right space for your day

Cosmo Hacks 2026 · College+ · NYU Shanghai study-space demo

**[中文版修改说明与界面标注](docs/changes-zh.md)** · [离线演示与同网试填](使用说明.md) · [上海校区地图接入清单](docs/changes-zh.md#上海校区地图接入清单)

This branch is for team review while the Shanghai campus maps are being prepared. It builds on [the annotation prototype](https://github.com/SeattleMarmot/hush-map/tree/d3a3015cf1d76ec315e1febb6ee8bbb1a78c9f99). It preserves the campus model, six floor levels, library schematics, 20 spots and local suggestion flow. It adds activity-specific matching, quick reports, a blind survey and a separate room for small-group demos.

**Demo assumptions.** Locations are illustrative. Outlet access, conversation policies, seating, example observations and weights are invented for testing. The campus inventory has not been verified. The Hush Index measures fit on a 0–100 scale. It cannot guarantee a seat or predict the probability of success. Use fictional input only.

## Open the packaged site

- Download this branch with **Code → Download ZIP**, extract it, and open [`release/Hush.html`](release/Hush.html) in Chrome for a self-contained demo. It needs no network or server. Data stays in this browser. The reset icon restores the examples after confirmation.
- To try shared updates, use the room instructions below. The two modes never import each other’s observations.
- [中文使用说明](使用说明.md) includes a short judging demo. The [data contract](docs/data-contract.md) records the scoring and aggregation decisions.

## Walk through the product

1. **Find a space** starts on Deep Focus. Switch to Individual Work, Group Discussion, Online Meeting or Take a Break to compare the top three. The campus highlights a match on hover or focus. Open a result to see a floor plan, supporting evidence, drawbacks and each factor’s value, source and weight. Use the Hush Index button for the method.
2. **Explore map** lets you select a wing or floor, use arrow keys on the floor rail or switch between the model and floor plan. Ratings for Now and Typical stay separate. Pick a marker or list row to report noise, crowding and seat availability. In the local demo, Suggest a spot accepts a pin in a study region. Press Enter on the pin prompt, Home to cycle zones and arrows to adjust. Suggestions stay pending locally.
3. **Campus survey** hides peer scores, pin meters, rating labels and distributions through submission. It also asks about light, multiple activities and optional distractions. The confirmation separates your rating from the distribution of other responses. Send participants to the survey directly to reduce prior exposure to ratings.

The fragments `#find`, `#map`, `#survey`, `#map/n6-f` and `#survey/n6-f` also work in the standalone file. To use a spot-specific link in a room, append its fragment to the current room URL.

## Optional shared demo

The bundled host needs Node 22.13 or newer. It has no runtime package installation step. From the project root run one of the following.

```sh
node release/Hush-room.mjs
node release/Hush-room.mjs --lan
```

The first command is loopback-only. The second enables same-network access on a trusted private IPv4 network. On macOS `release/同网扫码试填.command` starts the latter and opens a local host page with two QR codes. Keep the terminal open. Use the campus survey QR for first impressions and the quick-report QR for updates. Check shared rankings through the link on the host page. The default port is 4329. Set HUSH_PORT to change it. Stop with Control+C.

Rooms begin without fictional observations and use the same illustrative facilities. The host saves reports in `release/room-data/`. Restarting reuses this file and rotates the link. To start another demo, stop the host and move that folder aside. Keep room data out of shared packages. Run only one host per data folder.

This prototype uses HTTP, a random room link and per-place browser aliases. Anyone with the link and network access can read the room’s responses and submit. Clearing browser storage or using another browser can create a new alias. Neither the device count nor the confidence label establishes a count of distinct people. No public hosting, identity system, campus data import, microphone, GPS, third-party font calls or analytics are enabled. Do not use this setup for a real study.

## Developer setup

Use Node 22.13+ and npm 11. The browser tests use an installed Google Chrome.

```sh
npm ci
npm run dev
```

Vite prints its loopback URL. Production checks and packaging follow.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

The build produces a normal root-hosted Vite site in `dist/` and a self-contained file and room host in `release/`. Browser tests use a temporary preview on 127.0.0.1 port 4173 and disposable host data. HUSH_URL selects an existing preview and HUSH_RELEASE can select another extracted release folder.

## Rebuild the annotated walkthrough

After `npm run build`, run `node scripts/review.mjs` with Chrome installed. It creates ten annotated figures in `docs/review/` from disposable browser sessions and a temporary loopback host. Room codes and links are removed before capture. The overlays never appear in the app.

## Project map

- `src/data/campus.demo.json` owns floor coordinates and example facilities. `src/data/fixtures.ts` contains the fictional initial observations.
- `src/domain/validation.ts`, `aggregation.ts` and `matching.ts` define the write checks, effective samples, fallbacks and weights.
- `src/features/matching/Find.tsx`, `annotation/Report.tsx` and `campus/` implement recommendation, collection and exploration.
- `scripts/package.mjs` embeds the local assets and bundles the optional host in `scripts/room.ts`. The room uses a separate adapter in `src/services/sharedRepository.ts`.

The original [library maps](https://library.shanghai.nyu.edu/floor-map) and [coverage statement](https://library.shanghai.nyu.edu/filming-and-photography-guideline) informed the team’s approximate 5F and 6F diagrams. No official images are bundled. See [map replacement](docs/map-replacement.md). A quiet designation never supplies an observation. The project builds on the team's earlier campus visualization. OpenAI Codex assisted with interface, fixtures, scoring, shared demo, tests and documentation. The team should review the implementation and disclose AI assistance as applicable.
