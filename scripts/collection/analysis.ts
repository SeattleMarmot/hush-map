import { csv, periods } from "../../src/collection/data";
import { crowds } from "../../src/domain/validation";
import { liveWindowMs } from "../../src/domain/aggregation";
import type { Snapshot, Observation, PlaceRow } from "./store";
const types = ["live", "typical"] as const;
const target = 3;
const metricHeaders = [
  "n",
  "missing",
  "missing_fraction",
  "distribution",
  "median",
  "flag",
];
function metric(values: (number | null)[], bins: number[]) {
  const valid = values.filter((v) => v !== null).sort((a, b) => a - b);
  const n = valid.length,
    missing = values.length - n;
  const median = n
    ? (valid[Math.floor((n - 1) / 2)] + valid[Math.floor(n / 2)]) / 2
    : null;
  const distribution = bins
    .map((bin) => valid.filter((v) => v === bin).length)
    .join("|");
  const flag = [
    !n ? "no_data" : n < target ? "low_n" : "",
    n > 1 && valid[n - 1] - valid[0] >= bins.length - 2 ? "disagreement" : "",
  ]
    .filter(Boolean)
    .join("|");
  return {
    n,
    missing,
    fraction: values.length ? missing / values.length : null,
    distribution,
    median,
    flag,
  };
}
const key = (p: PlaceRow | Observation, period: string, type: string) =>
  JSON.stringify([
    p.source,
    p.place_id,
    p.floor_id,
    p.map_revision,
    period,
    type,
  ]);
export function analyze(s: Snapshot) {
  const groups = new Map<string, Observation[]>();
  const seen = new Set<string>();
  for (const row of s.observations) {
    if (row.status !== "included" || seen.has(row.request_id)) continue;
    seen.add(row.request_id);
    const k = key(row, row.time_block, row.report_type);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(row);
  }
  return s.places.map((p) => {
    const identity = [
      p.place_id,
      p.floor_id,
      p.map_revision,
      p.verification_status,
      p.source,
      s.asOf,
    ];
    const cells = periods.flatMap((period) =>
      types.map((type) => {
        const rows = groups.get(key(p, period, type)) ?? [];
        const noise = metric(
          rows.map((r) => r.noise_level),
          [1, 2, 3, 4, 5],
        );
        const crowd = metric(
          rows.map((r) =>
            r.crowd_level === null ? null : crowds.indexOf(r.crowd_level) + 1,
          ),
          [1, 2, 3, 4],
        );
        const complete = rows.filter(
          (r) => r.noise_level !== null && r.crowd_level !== null,
        ).length;
        const stale = rows.filter(
          (r) =>
            r.observed_at !== null &&
            Date.parse(s.asOf) - Date.parse(r.observed_at) > liveWindowMs,
        ).length;
        const freshness =
          type === "typical"
            ? "not_applicable"
            : !rows.length
              ? "no_data"
              : stale === rows.length
                ? "expired"
                : stale
                  ? "mixed"
                  : "recent";
        const needed = Math.max(0, target - complete);
        return {
          period,
          type,
          total: rows.length,
          complete,
          partial: rows.length - complete,
          needed,
          action:
            p.verification_status === "pending"
              ? "review"
              : needed
                ? "collect"
                : "met",
          stale,
          freshness,
          noise,
          crowd,
        };
      }),
    );
    return { identity, cells };
  });
}
export function analysisFiles(s: Snapshot) {
  const base = [
    "place_id",
    "floor_id",
    "map_revision",
    "verification_status",
    "source",
    "as_of",
  ];
  const list = analyze(s);
  const Coverage = csv(
    [...base, ...periods],
    list.map(({ identity, cells }) => [
      ...identity,
      ...periods.map((period) =>
        cells
          .filter((c) => c.period === period)
          .map(
            (c) =>
              (c.type === "live" ? "Now" : "Typical") +
              " " +
              c.complete +
              " complete / " +
              c.partial +
              " partial / " +
              (c.action === "collect" ? "need " + c.needed : c.action),
          )
          .join(" · "),
      ),
    ]),
  );
  const Summary = csv(
    [
      ...base,
      "time_block",
      "report_type",
      "included_n",
      "complete",
      "partial",
      "needed",
      "action",
      "expired_n",
      "freshness",
      ...["noise", "crowd"].flatMap((m) =>
        metricHeaders.map((h) => m + "_" + h),
      ),
    ],
    list.flatMap(({ identity, cells }) =>
      cells.map((c) => [
        ...identity,
        c.period,
        c.type,
        c.total,
        c.complete,
        c.partial,
        c.needed,
        c.action,
        c.stale,
        c.freshness,
        ...Object.values(c.noise),
        ...Object.values(c.crowd),
      ]),
    ),
  );
  return { Coverage, Summary };
}
