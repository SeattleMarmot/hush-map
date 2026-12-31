# Campus check-in · 5F / 6F offline experiment

Open [release/Library-5F-6F.html](release/Library-5F-6F.html) directly in Chrome after saving it locally. Use invented answers only. The eight unverified reference pins and the floor drawings come from the existing library demo. This separate experiment has no room, accounts, uploads or recommendation screen.

Start on the campus overview. Choose 5F or 6F to open only the library drawing. Zoom with + and − or pinch, drag to move, and use Fit map to reset. Keyboard users can use +, − and 0 while focusing the map. Tap a study area or select a pin or list item. Only the selected spot is marked in the close-up.

Add a pin shows temporary group boundaries. Taps in an existing group share its ID. The + areas demonstrate proposed pins, one per floor. Repeated submissions in the same area share a single pending place in Places.csv. Each observation remains separate. The export stores the group center and never the exact seat. Only submitted pending areas are included. They stay out of the public list.

For the next drawing pass, edit [demo-groups.json](src/collection/demo-groups.json) alongside [the manifest](src/data/campus.demo.json). Each group refers to a zero-based libraryZones index with optional normalized edges inside that zone. Use an existing place ID or a distinct pending ID. Verify groups on the new drawing and bump the map revision when replacing the schematic. These demo boundaries are approximate.

Choose Now for the current Shanghai time or Typical and one explicit time block. Answer both questions. One “Not sure” is allowed and exports as a blank. Changing the visit or time block clears ratings. Submit, then choose Add another spot or Done.

After Done, expand Demo CSV exports. To reopen the export screen without another entry, open the same file with `#export` appended to its URL and reload. Join the files by `place_id`, `floor_id` and `map_revision`. Only Now rows include an observation timestamp. Both timestamps are UTC. Time blocks use Asia/Shanghai. No student identity is collected. A separate local storage namespace isolates these simulated entries. Anyone with access to that browser profile can read them. Moving the file or clearing browser data may make the records inaccessible.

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
