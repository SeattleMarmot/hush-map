# Issue 5 · 5F / 6F 本机集中问卷

本分支从集中问卷 `1d08b66` 继续，保留 `86ac78f` 的地图和两道题。仅使用虚构答案和待核实示意分区。保留校园总览、放大选点、两道题与独立离线文件。下面的旧版 Hush、同网房间及其说明与本服务相互独立，不用于采集。

## 连续填写与团队审核

- 每条先保存再显示本次没有填写的其他区域。点名称继续，点 Another time here 补同一地点的另一个 Typical 时段，点 Done 直接结束。不要求填满。填过的区域只在当前标签页内记忆，刷新或结束后清空提示记录，不影响已保存的答案。
- 重点区域由方舟和 Sarah 共同确定。当前 [priority.json](src/collection/priority.json) 留空，确认后按地图版本配置地点 ID 数组并重新构建。例如 `{"library-demo-1":["n505"]}` 仅示范语法。重点区优先，其次同层，不使用其他人的填写记录排序。
- Feedback / Report an issue 独立于两道题，可跳过。仅用虚构内容。离线反馈仅保存在当前浏览器，Done 后可单独导出。要在团队端看到反馈，请使用下方集中版。
- 启动服务后，在同目录第二个终端执行 `npm run review`，在[本机审核页](http://127.0.0.1:4195/review)输入生成的临时码。30 分钟有效，重新生成或重启服务会令旧码失效。不要复制到聊天、截图、仓库或网址中。使用后退出。此码仅供可信本机测试。
- 逐区查看候选区、异常提示和反馈，登记保留、建议并入同层参考区域、建议独立成区、无效或重新复核。审核历史保留原意见，不更改原始记录或当前统计。正式地图编辑与发布另行处理。未加入覆盖地图、自动补采任务或周末问题。

## 两分钟本机验收

使用 Node.js 24 和 npm，在仓库根目录运行。首次安装用 `npm ci`。无需外部账号或云资源。

```sh
npm run collection
```

1. 打开 [本机问卷](http://127.0.0.1:4195/)，保持终端运行。仅绑定 IPv4 回环地址。端口被占用时可用 `COLLECTION_PORT=4196 npm run collection`。不要用文件方式打开服务版构建产物。
2. 在两个独立浏览器窗口或配置文件中分别填写虚构内容。试用 5F → Group study rooms → Now 和 6F → Library F → Typical → Morning。每次回答噪声和拥挤两题，可有一项 Not sure。可另试 Add a pin，点同一虚线分区会使用同一地点编号。
3. 另开终端，进入同一仓库后执行 `npm run team`。它用当前本机操作员的临时密钥取得同一个事务快照，刷新 `.local/collection-demo/exports/` 的 Places、Observations、Coverage、Summary、Feedback、AreaHistory 六份 CSV。参与者不能获取这些文件。不要分享密钥、数据库或导出目录。
4. 在服务终端按 Control+C 停止，再运行 `npm run collection`，重新导出确认数据仍在。测试和模拟命令不会写入这份库。若提示保存未确认，请保留当前标签页，不改答案，点 Retry。
5. 测试排除可用 `npm run team -- exclude RECEIPT`，删除单条模拟记录用 `npm run team -- remove RECEIPT`。将 RECEIPT 替换为成功页的 32 位回执。删除不可撤销。操作后重新导出并清理旧副本。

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
