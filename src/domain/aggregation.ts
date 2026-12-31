import type { Noise, Observation, Period, Summary } from "./types";
export const liveWindowMs = 2 * 60 * 60 * 1000;

export const observedTime = (r: Observation) =>
  Date.parse(r.reportType === "live" ? r.observedAt : r.submittedAt);

// Call after filtering by place and period. Local observations share a browser.
// Fixture IDs stand for distinct simulated respondents. A retry is never a vote.
export function latestPerSource(reports: Observation[]) {
  const latest = new Map<string, Observation>();
  for (const r of reports) {
    const id =
      r.source === "demoFixture"
        ? "fixture:" + r.reportId
        : (r.reporter ?? "local");
    const prev = latest.get(id);
    if (!prev || observedTime(prev) <= observedTime(r)) latest.set(id, r);
  }
  return [...latest.values()];
}
const free = { Empty: 100, "Some people": 80, Busy: 35, Full: 0 };
const availability = { Yes: 100, Limited: 45, No: 0 };
const brightness = { Dim: 20, Moderate: 65, Bright: 100 };
function mean(values: number[]) {
  if (values.length)
    return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
}
function spread(values: number[]) {
  return values.length ? Math.max(...values) - Math.min(...values) : 0;
}
function frequent(values: string[]) {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!);
}

export function summarize(
  reports: Observation[],
  placeId: string,
  period: Period,
  now: number,
  windowMs = liveWindowMs,
): Summary {
  const live = period === "live";
  const matches = reports.filter(
    (r) =>
      r.placeId === placeId &&
      observedTime(r) <= now &&
      (r.reportType === "live" ? live : r.timeBlock === period),
  );
  const inWindow = matches.filter(
    (r) => !live || now - observedTime(r) <= windowMs,
  );
  const recent = latestPerSource(inWindow);
  // A quick update does not erase the last full survey for that same window.
  const surveys = latestPerSource(inWindow.filter((r) => r.mode === "survey"));
  const levels = recent.map((r) => r.noiseLevel).sort((a, b) => a - b);
  const crowd = recent.flatMap((r) => (r.crowd ? [free[r.crowd]] : []));
  const seats = recent.flatMap((r) =>
    r.seats && r.crowd
      ? [
          r.seats === "No"
            ? 0
            : availability[r.seats] * 0.8 + free[r.crowd] * 0.2,
        ]
      : [],
  );
  const light = surveys.flatMap((r) =>
    r.lighting ? [brightness[r.lighting]] : [],
  );
  const n = levels.length;
  const mixed =
    spread(levels) >= 3 ||
    spread(crowd) >= 80 ||
    spread(seats) >= 75 ||
    spread(light) >= 80;
  const result: Summary = {
    placeId,
    windowType: live ? "live" : "typical",
    ...(!live && { timeBlock: period }),
    sampleCount: n,
    mixed,
    crowdScore: mean(crowd),
    seatScore: mean(seats),
    lightScore: mean(light),
    lightCount: light.length,
    seatCount: seats.length,
    activities: frequent(surveys.flatMap((r) => r.activities ?? [])),
    distractions: frequent(surveys.flatMap((r) => r.distractions ?? [])),
    distribution: [1, 2, 3, 4, 5].map(
      (level) => levels.filter((v) => v === level).length,
    ),
    freshness:
      n >= 3 && !mixed
        ? "fresh"
        : n
          ? "provisional"
          : matches.length
            ? "stale"
            : "unknown",
  };
  if (n)
    result.noiseMedian = Math.ceil(
      (levels[Math.floor((n - 1) / 2)] + levels[Math.floor(n / 2)]) / 2,
    ) as Noise;
  if (matches.length) {
    const last = matches.reduce((a, b) =>
      observedTime(a) > observedTime(b) ? a : b,
    );
    result.latestSubmittedAt = last.submittedAt;
    if (last.reportType === "live") {
      result.latestObservedAt = last.observedAt;
      if (!n) result.lastKnownLevel = last.noiseLevel;
    }
  }
  return result;
}
