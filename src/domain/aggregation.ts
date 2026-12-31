import type { Noise, Observation, Period, Summary } from "./types";
export const liveWindowMs = 2 * 60 * 60 * 1000;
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
      (r.reportType === "live"
        ? live && Date.parse(r.observedAt) <= now
        : r.timeBlock === period),
  );
  const recent = matches.filter(
    (r) =>
      r.reportType === "typical" || now - Date.parse(r.observedAt) <= windowMs,
  );
  const levels = recent.map((r) => r.noiseLevel).sort((a, b) => a - b);
  const n = levels.length;
  const result: Summary = {
    placeId,
    windowType: live ? "live" : "typical",
    ...(!live && { timeBlock: period }),
    sampleCount: n,
    distribution: [1, 2, 3, 4, 5].map(
      (level) => levels.filter((v) => v === level).length,
    ),
    freshness:
      n >= 3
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
    const time = (r: Observation) =>
      Date.parse(r.reportType === "live" ? r.observedAt : r.submittedAt);
    const last = matches.reduce((a, b) => (time(a) > time(b) ? a : b));
    result.latestSubmittedAt = last.submittedAt;
    if (last.reportType === "live") {
      result.latestObservedAt = last.observedAt;
      if (!n) result.lastKnownLevel = last.noiseLevel;
    }
  }
  return result;
}
