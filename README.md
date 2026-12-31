# Hush · Find your quiet

Cosmo Hacks 2026 · College+ · [Issue #3](https://github.com/SeattleMarmot/hush-map/issues/3)

Explore the NYU Shanghai library pilot with fictional noise reports. This prototype is local only. Every displayed noise level is simulated, including examples tagged Now. Other floors, building heights and connections are illustrative.

## Library pilot

Select Library 5F or 6F above the map. On Campus the compass and model place North at upper left and West at lower left. Floor plans keep north up, with N near the upper left and W near the lower left. The shared 5F library plan spans North and West. Its group study marker belongs to West. 6F covers the North study areas only. Select a pin or list row, choose a noise level and submit a demo report. Switch floors and return to check the saved count.

The [library maps](https://library.shanghai.nyu.edu/floor-map) and [library coverage statement](https://library.shanghai.nyu.edu/filming-and-photography-guideline) inform the orientation, zone names and relative placement. These original schematics omit private spaces and routing details. Pin positions, furniture and proportions are approximate and await on-site verification. No official images are bundled. A library quiet designation is never used to infer an observation. Only use invented data. The new library-demo-1 revision preserves prior local demo storage separately.

## Run locally

Use Node 22.13+ (tested with 24.24) and npm 11. Use a browser with local storage enabled.

```sh
npm ci
npm run dev
```

Open the printed loopback URL, normally http://127.0.0.1:5173/. Use the same browser and port to see your saved demo. Reset demo in the header restores fixtures for the active revision after confirmation. A reload keeps reports. No account, location, recording, telemetry, external font request or remote database is needed.

1. Choose a floor with the rail, arrow keys or dropdown. Tap N, E, S or W on the map or beside the floor selector to highlight one wing. All four outlines and the full list stay in place. Tap the same wing again or choose All to clear focus. Switching between Campus and Floor plan keeps the focus. Changing floors resets it. Gray wings give orientation only. Select one to see its coverage note. Pins require a mapped study area.
2. On West Hall 2F, select Study booths, leave Now selected, choose a level and submit. Two initial reports become three. Repeat with another level to add an independent observation. The median may stay unchanged.
3. Choose Typical and a time block to explore a separate history. West Hall 1F has an expired example, 3F an unknown example and 4F an empty example after reset.
4. Suggest a spot accepts a demo pin and short description. The library plans limit pins to selected public study regions. Home cycles through those regions while the pin prompt is focused. Keyboard users can focus the pin prompt, press Enter and adjust with arrows. Leave personal details out. Pending suggestions stay local and never appear as verified markers.

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Browser tests use installed Google Chrome, start a temporary build preview at 127.0.0.1:4173 and save desktop and mobile captures in .local/evidence/. To check an existing local preview, set HUSH_URL to its loopback URL. Use npm run preview to serve a completed build.

## Independent edits for a second contributor

Start from the same prototype revision on a separate local branch. Run the checks above before handing changes back.

- `src/features/summary/Noise.tsx` contains the meter, freshness labels and summary presentation. Keep the five noise levels, time windows and sample counts intact.
- `src/features/annotation/Report.tsx` contains report controls and confirmation copy. Keep callbacks, keyboard access and the existing saving and retry states intact.
- `src/features/campus/Compass.tsx` contains the compass artwork. Keep the direction order and both orientations aligned with the map.
- `docs/` contains the data and drawing guides. Keep examples fictional and leave source photos, campus plans and personal information out of the repository.

Coordinate changes to shared styling, IDs, map revisions, normalized coordinates, storage or data contracts before editing them. No external services are required.

## Architecture and scope

React + TypeScript, Vite, SVG and CSS. The campus JSON defines stable IDs, per-floor assets, SVG viewBoxes and normalized points. The demo adapter validates writes and stored data with Zod. Each request appends at most one observation. Recent two-hour medians and typical time blocks are computed separately. See [data contract](docs/data-contract.md) and [map replacement](docs/map-replacement.md).

An earlier team visualization informed the interaction design and general massing. The 2D map and stacked slices share an approximate outline in `src/features/campus/footprint.ts`. The stepped edges and slanted south wing are orientation cues. Individual floor boundaries await verification. The models, drawings, annotations and code here were made for this prototype. OpenAI Codex assisted in implementing the interface, fixtures, data pipeline, tests and documentation. The team still needs to review the code and design assumptions, verify terminology and usability with students, and disclose AI assistance in any later submission. The library demonstration is local. No live study or deployment has started.
