# Hush · Find your quiet

Cosmo Hacks 2026 · College+ · [Issue #3](https://github.com/SeattleMarmot/hush-map/issues/3)

Explore fictional study spots, compare recent noise reports and add a local observation. **Demo / Fictional data.** Every building, plan, spot and seeded observation is invented. The original project proposal included crowd and lighting information. This prototype implements only noise.

## Run locally

Use Node 22.13+ (tested with 24.24) and npm 11. Use a browser with local storage enabled.

```sh
npm ci
npm run dev
```

Open the printed loopback URL, normally http://127.0.0.1:5173/. Use the same browser and port to see your saved demo. Reset demo in the header restores fixtures for the active revision after confirmation. A reload keeps reports. No account, location, recording, telemetry, external font request or remote database is needed.

1. Select a building on Campus. Choose a floor with the rail, arrow keys or dropdown. Use Floor plan to reopen the selected floor.
2. On Alder Hall 2F, select Study booths, leave Now selected, choose a level and submit. Two initial reports become three. Repeat with another level to add an independent observation. The median may stay unchanged.
3. Choose Typical and a time block to explore a separate history. Alder Hall 1F has an expired example, 3F an unknown example and 4F an empty example after reset.
4. Suggest a spot accepts a pin on a fictional plan and a short description. Keyboard users can focus the pin prompt, press Enter and adjust with arrows. Leave personal details out. Pending suggestions stay local and never appear as verified markers.

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Browser tests use installed Google Chrome, start a temporary build preview at 127.0.0.1:4173 and save desktop and mobile captures in .local/evidence/. To check an existing local preview, set HUSH_URL to its loopback URL. Use npm run preview to serve a completed build.

## Architecture and scope

React + TypeScript, Vite, SVG and CSS. The campus JSON defines stable IDs, per-floor assets, SVG viewBoxes and normalized points. The demo adapter validates writes and stored data with Zod. Each request appends at most one observation. Recent two-hour medians and typical time blocks are computed separately. See [data contract](docs/data-contract.md) and [map replacement](docs/map-replacement.md).

An earlier team visualization informed the interaction design only. The models, drawings, annotations and code here were made for this prototype. OpenAI Codex assisted in implementing the interface, fixtures, data pipeline, tests and documentation. The team still needs to review the code and design assumptions, verify terminology and usability with students, and disclose AI assistance in any later submission. There is no pilot or publication in this branch.
