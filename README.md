# Campus check-in · Library 5F / 6F

**[中文图解、修改理由与验收清单](docs/library-checkin-zh.md)** · [Open the offline demo after extracting the ZIP](release/Library-5F-6F.html)

This is the standalone library survey based on [the 5F / 6F experiment](https://github.com/SeattleMarmot/hush-map/tree/86ac78f2bf002bc1cca201c51bb4ecb78cf03117). Open `release/Library-5F-6F.html` in Chrome. Use fictional responses only. The floor plans and study-area boundaries are illustrative. The survey stores entries in this browser. It does not connect to the ranking demo, a shared room or a review server.

1. Select a floor, then a pin or listed spot. Seven spots accept check-ins. N606 remains visible as restricted under the [NYU Shanghai Library policy](https://library.shanghai.nyu.edu/scholars-space-policy). The check-in, suggestion and merge paths exclude that room.
2. Use **Now** for a current visit. **Typical** requires weekday or weekend, a time block and the age of the memory. Changing the visit context clears the ratings. Noise and crowding have examples. You can answer “Not sure” to one of those two questions. Seat availability is optional and can be cleared.
3. To suggest an unlisted area, use **Add a pin** and tap inside a dashed study zone. Zoom or drag for detail. Keyboard users can focus a zone, use arrows to adjust the selection and Enter to confirm. The preview groups nearby taps and can reuse a known spot. Only the coarse area ID is saved with each submitted observation.
4. After **Done**, open **Demo CSV exports**. To reopen it later, append `#export` to the same file URL and reload. The export reads both v1 and v2 entries for this map revision, including historical v1 room references. Missing responses are empty. Clearing browser data or changing the file path may affect access to earlier records.

Join the two files by `place_id`, `floor_id` and `map_revision`. Keep the original IDs. Use `resolved_place_id` for reviewed grouping, ignoring blank values. In [reviewed-pins.json](src/collection/reviewed-pins.json) the team can map a submitted pending ID to a reference on the same floor and wing, then rebuild. Never edit this file from the student form. [Group boundaries](src/collection/demo-groups.json) and the [map manifest](src/data/campus.demo.json) must be reviewed together. Change the map revision when changing geometry or the grouping grid.

For development use Node 22.13+ and installed Chrome. Run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build:library` and `npm run test:library`. The separate Hush build below targets a different entry point. OpenAI Codex assisted with this experiment, tests and documentation.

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
