# Hush data contract and matching assumptions

The runtime definitions live in `src/domain/validation.ts` and types are inferred in `src/domain/types.ts`. All observations are fictional demo data.

## Map and inputs

- Campus schema 1 keeps the original map revision, IANA timezone, four unique directions, shared 5F plan and existing stable IDs. Each floor has a local SVG and positive viewBox. Each normalized point must resolve to its floor and a mapped wing. A library pin is a reference. Other places are verified only within the fictional layout.
- Optional amenities provide a power score from 0 to 100, seating type and speech policy. All of these are sample inputs. Source references on the original pins only cover the schematic.
- Quick reports require noise from 1 to 5, crowd from Empty, Some people, Busy or Full, and seats from Yes, Limited or No. Survey adds Dim, Moderate or Bright lighting and one or more activities. Distractions are optional. Multi-select lists reject duplicates and unrecognized values. Legacy noise-only records remain readable. New writes require all fields for their mode.
- The live variant has observedAt. A typical report has a specific timeBlock and excludes observedAt. UTC observation time cannot be later than submission. The room stamps live time at receipt. All-day responses remain a separate explorer category.
- Pending suggestions are local only. They require an allowed pin, correct revision and a trimmed 1–100 character description. They never create a verified spot.

## Effective reports

**Now** uses the last two hours, including the boundary. **Typical** in the explorer uses only the exact chosen typical block. Each place and window uses the latest observation per browser alias, with the latest full survey supplying light, activities and distractions. A quick update can replace noise and seating without losing these longer answers. Ties use the last appended record. Each sample fixture has its own simulated identity.

The median of noise levels rounds the midpoint up when the count is even. A stale observation is excluded from the live histogram. The last known value can appear as stale. Zero observations gives Unknown. One or two reports give Limited data. Three or more give Recent reports unless the responses disagree. A range of at least 3 noise levels, 80 crowd points, 75 seating points or 80 lighting points flags mixed reports and lowers the evidence label. The interface reports sample size and latest age. Counts are per effective source and do not establish unique students.

In **Find a space**, missing dynamic factors fall back to the same Shanghai block over the previous 28 days. This includes explicit Typical observations and expired live reports whose observation time falls in that block. Morning runs from 05:00 to 11:00, midday to 14:00, afternoon to 18:00 and evening to 05:00. The end of each block belongs to the next block. No cross-block extrapolation is made. If evidence is still missing, the factor uses a neutral 50 and is marked Unknown. Static facilities and declared policies remain usable. A location without reports can appear with an explicit facilities-only label.

## Hush Index

Sum each value multiplied by its percentage weight, divide by 100 and round once. Weights and thresholds are starting hypotheses. The result is a fit score, with separate evidence quality. It is never a probability.

| Activity | Quiet | Seats | Light | Outlets | Group seating | Privacy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Deep Focus | 55 | 25 | 15 | 5 | 0 | 0 |
| Individual Work | 30 | 20 | 10 | 40 | 0 | 0 |
| Group Discussion | 10 | 35 | 10 | 10 | 35 | 0 |
| Online Meeting | 35 | 15 | 5 | 15 | 0 | 30 |
| Take a Break | 15 | 40 | 35 | 10 | 0 | 0 |

- Noise levels 1–5 map to quiet scores 100, 75, 50, 25 and 0. Noise is subjective. There is no decibel conversion.
- The seat score combines seat availability at 80% with crowd headroom at 20%. Yes, Limited and No map to 100, 45 and 0. No seats always yields zero for that response. Empty, Some people, Busy and Full map to 100, 80, 35 and 0. Dim, Moderate and Bright map to 20, 65 and 100. Average effective responses, then round each factor.
- Outlets use the demo power score. Group rooms and group tables score 100 for group seating, booths score 0 and other seating scores 25. Booths score 100 for privacy, group rooms 65 and other seating 10.
- Discussion requires a talk or calls policy. Meetings require calls. Unknown permission fails this check. Rank by descending fit, then effective sample count and finally name. Activities and distractions are descriptive and do not change weights.

## Persistence boundaries

Local storage uses `hush:demo:1:<campusId>:<mapRevision>`. Reset affects only this demo namespace. Web Locks serialize writes where available. Request IDs make retries idempotent. Conflicting reuse is rejected. The local snapshot is validated on read and write. Samples age across reloads. Local updates refresh on write, window focus, storage events and a 30-second timer.

The optional single-process server stores a separate JSON array under `room-data` and never seeds it from the example fixtures. It validates fields and place references, replaces client live timestamps, scopes a browser alias to a place and saves via a temporary file and rename. The host limits writes to 60 attempts per minute per network address, with a 3,000-record room cap. Clients poll every five seconds. A failed acknowledgement can reuse the original request ID. Room responses are accessible to room participants including those who open a survey. Survey masking prevents anchoring in the user interface and offers no confidentiality boundary.

Use fictional feedback on a trusted test network. The room link rotates on restart and historical demo entries persist locally until the host removes them. A link holder with network access can inspect the responses. HTTP, browser identifiers and local files are only suitable for this small demo. A real pilot would need a separate reviewed dataset, consent, retention and deletion policies, authenticated access, transport protection and operational safeguards.
