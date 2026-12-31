import { liveWindowMs, observedTime, summarize } from "./aggregation";
import { wingAt } from "./layout";
import type { Block, Campus, Observation, Place, Summary } from "./types";

export const intents = [
  "Deep Focus",
  "Individual Work",
  "Group Discussion",
  "Online Meeting",
  "Take a Break",
] as const;
export type Intent = (typeof intents)[number];
export const factors = [
  "Quiet",
  "Seats",
  "Light",
  "Outlets",
  "Group seating",
  "Privacy",
] as const;
// Product hypotheses, in percentages. Speech permission is a hard constraint.
export const weights: Record<Intent, number[]> = {
  "Deep Focus": [55, 25, 15, 5, 0, 0],
  "Individual Work": [30, 20, 10, 40, 0, 0],
  "Group Discussion": [10, 35, 10, 10, 35, 0],
  "Online Meeting": [35, 15, 5, 15, 0, 30],
  "Take a Break": [15, 40, 35, 10, 0, 0],
};
export type Source =
  "Recent reports" | "Limited data" | "Historical pattern" | "Unknown";
const clocks = new Map<string, Intl.DateTimeFormat>();
export function blockAt(timestamp: number, timezone: string): Block {
  if (!clocks.has(timezone))
    clocks.set(
      timezone,
      new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        hourCycle: "h23",
        timeZone: timezone,
      }),
    );
  const hour = Number(clocks.get(timezone)!.format(timestamp));
  if (hour < 5 || hour >= 18) return "evening";
  return hour < 11 ? "morning" : hour < 14 ? "midday" : "afternoon";
}

// Only in matching. The explorer's Now and Typical tabs remain isolated.
function historyAt(
  reports: Observation[],
  now: number,
  timezone: string,
  block: Block,
) {
  const month = 28 * 24 * 60 * 60 * 1000;
  const history: Observation[] = [];
  for (const r of reports) {
    const time = observedTime(r);
    if (now - time > month || time > now) continue;
    if (r.reportType === "typical") {
      if (r.timeBlock === block) history.push(r);
    } else if (now - time > liveWindowMs && blockAt(time, timezone) === block) {
      const { observedAt, ...fields } = r;
      history.push({
        ...fields,
        reportType: "typical",
        timeBlock: block,
        submittedAt: observedAt,
      });
    }
  }
  return history;
}
export function sourceOf(live: Summary, history: Summary): Source {
  if (live.sampleCount)
    return live.freshness === "fresh" ? "Recent reports" : "Limited data";
  return history.sampleCount ? "Historical pattern" : "Unknown";
}
export function eligible(place: Place, intent: Intent) {
  const speech = place.amenities?.speech;
  if (intent === "Online Meeting") return speech === "calls";
  if (intent === "Group Discussion")
    return speech === "calls" || speech === "talk";
  return true;
}
export function scorePlace(
  place: Place,
  live: Summary,
  history: Summary,
  intent: Intent,
) {
  const source = sourceOf(live, history);
  const summary = live.sampleCount ? live : history;
  const a = place.amenities;
  const noise = summary.noiseMedian;
  const seat = live.seatScore ?? history.seatScore;
  const light = live.lightScore ?? history.lightScore;
  const group = a?.seating === "group room" || a?.seating === "group table";
  const booth = a?.seating === "booth";
  const values = [
    noise ? (5 - noise) * 25 : undefined,
    seat,
    light,
    a?.power,
    !a ? undefined : group ? 100 : booth ? 0 : 25,
    !a ? undefined : booth ? 100 : a.seating === "group room" ? 65 : 10,
  ];
  const measured = [live.noiseMedian, live.seatScore, live.lightScore];
  const details = factors
    .map((name, i) => {
      const value = values[i];
      const from =
        value == null
          ? "Unknown"
          : i >= 3
            ? "Facilities"
            : measured[i] != null
              ? "Recent"
              : "History";
      return { name, weight: weights[intent][i], value: value ?? 50, from };
    })
    .filter((d) => d.weight > 0);
  const score = Math.round(
    details.reduce((total, d) => total + d.value * d.weight, 0) / 100,
  );
  const signals = [
    noise
      ? ["Very quiet", "Quiet", "Low conversation", "Loud", "Very loud"][
          noise - 1
        ]
      : "",
    seat == null
      ? ""
      : seat >= 75
        ? "Seats likely"
        : seat > 20
          ? "Limited seats"
          : "Few or no seats",
    light == null
      ? ""
      : light >= 80
        ? "Bright"
        : light >= 45
          ? "Moderate light"
          : "Dim lighting",
    !a
      ? ""
      : a.power >= 80
        ? "Plenty of outlets"
        : a.power <= 40
          ? "Few outlets"
          : "Some outlets",
    group ? (a?.seating === "group room" ? "Group room" : "Group table") : "",
    booth ? "Private booth" : a?.seating === "group room" ? "Shared room" : "",
  ];
  const ranked = details.slice().sort((a, b) => b.weight - a.weight);
  const reasons = ranked
    .filter((d) => d.value >= (d.name === "Seats" ? 75 : 60))
    .map((d) => signals[factors.indexOf(d.name)])
    .filter(Boolean);
  const concerns = ranked
    .filter(
      (d) =>
        d.from !== "Unknown" &&
        (d.value < 50 || (d.name === "Seats" && d.value < 75)),
    )
    .map((d) => signals[factors.indexOf(d.name)])
    .filter(Boolean);
  if (intent === "Online Meeting") reasons.unshift("Calls allowed");
  if (intent === "Group Discussion") reasons.unshift("Talking allowed");
  if (source === "Unknown") concerns.unshift("No recent or same-time reports");
  if (summary.mixed) concerns.unshift("Reports disagree");
  return { place, score, details, summary, history, source, reasons, concerns };
}
export function rankSpaces(
  campus: Campus,
  reports: Observation[],
  intent: Intent,
  now: number,
) {
  const block = blockAt(now, campus.timezone);
  const history = historyAt(reports, now, campus.timezone, block);
  return campus.places
    .filter((p) => eligible(p, intent))
    .map((place) => {
      const floor = campus.floors.find((f) => f.floorId === place.floorId)!;
      const wing = wingAt(floor, place)!;
      const building = campus.buildings.find((b) => b.buildingId === wing)!;
      const live = summarize(reports, place.placeId, "live", now);
      const past = summarize(history, place.placeId, block, now);
      return {
        ...scorePlace(place, live, past, intent),
        floor,
        wing,
        building,
        block,
        now,
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.summary.sampleCount - a.summary.sampleCount ||
        a.place.label.localeCompare(b.place.label),
    );
}
export type Match = ReturnType<typeof rankSpaces>[number];
