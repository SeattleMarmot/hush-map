# Demo data contract · v1

The runtime schema lives in `src/domain/validation.ts`. Types are inferred in `src/domain/types.ts`. `src/data/campus.demo.json` is loaded at startup. Reject malformed files before rendering records.

| Object | Fields and invariants |
| --- | --- |
| Campus | schemaVersion 1, mode demo, campusId, mapRevision, IANA timezone, buildings, floors, places |
| Building | buildingId, label, integer sortOrder and a unique direction N, E, S or W. Each needs at least one floor. |
| Floor | floorId, buildingId, label, sortOrder, mapAssetPath, viewBox [minX, minY, width, height], mapRevision. Width and height are positive. Optional libraryZones contains normalized rectangular study areas tagged with buildingId. The same floorId backs both 5F wings. |
| Place | placeId, floorId, label, xNorm, yNorm in [0,1], mapRevision, sourceRef, optional markerLabel and optional UTC verifiedAt. Library places use status reference and sourceType libraryMap. Other places use status verified and sourceType demoFixture within the fiction only. No pin has been field-verified. |
| Observation | reportId, placeId, noiseLevel, reportType, submittedAt, source, mapRevision. Live requires observedAt no later than submission. Typical requires timeBlock and excludes observedAt. |
| Suggestion | suggestionId, floorId, xNorm, yNorm, mapRevision, shortDescription trimmed to 1–100 UTF-16 units, status pending, submittedAt, source |
| Summary | placeId, windowType, optional timeBlock, sampleCount, distribution in levels 1–5, optional noiseMedian, latestObservedAt or latestSubmittedAt when available, freshness and optional stale lastKnownLevel |

IDs use lowercase ASCII letters, digits and hyphens. Campus entity IDs are unique across all three collections. References must resolve and revisions must agree. All times are UTC ISO strings ending in Z. Display uses the dataset timezone. The fixture generator seeds offsets relative to a supplied clock on first use and reset. Aging continues across reloads.

## Interpretation

| Level | Meaning |
| --- | --- |
| 1 · Very quiet | Little or no conversation |
| 2 · Quiet | Occasional whispers or brief sounds |
| 3 · Low conversation | Soft conversation nearby |
| 4 · Loud | Frequent conversation or activity |
| 5 · Very loud | Sustained loud activity |

These are subjective, proposed anchors. No measured decibels, occupancy, comfort, lighting or predictions are implied.

Live includes observations from the previous two hours through now, inclusive. The window is configurable in aggregation and remains a hypothesis. Sort levels and take the middle value, rounding the mean of two middle values up. Exclude expired records from counts and distributions. Show the last observation separately as stale if all have expired. No observations means unknown. One or two in-window reports are provisional. Three or more are fresh, which conveys recency and sample size only. The UI checks expiration every 30 seconds.

Typical uses separate morning, midday, afternoon, evening and all day groups. No block contributes to another block. A typical timestamp describes submission only. The same count boundaries are applied internally, and the UI labels these as typical patterns.

## Local boundary

`ReportRepository` exposes listCampus, listPlaces, submitReport, submitSuggestion, getSummaries and reset. Reads are synchronous for this local prototype. The adapter accepts only demoFixture and demoSession sources, never verifiedPilot. It stores a JSON snapshot under `hush:demo:1:<campusId>:<mapRevision>` on this origin. A write checks the referenced floor and place, appends an entry and refreshes that place in the selected context. A repeated requestId returns the existing result for identical content. Conflicting reuse fails. Browser Web Locks serialize writes where available. A failed confirmation can be retried with the same request ID while the draft is open. Another deliberate submission gets a new ID.

Only the active namespace is reset. Other revisions remain separate until their local storage keys are removed. Browser storage can be cleared, modified or exhausted. This adapter has no accounts, shared review queue, access controls or abuse prevention. Never enter real observations or private details.
