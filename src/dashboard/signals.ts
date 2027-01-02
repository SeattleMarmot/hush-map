import type { Row, Slot } from "../collection/data";
import type { Campus } from "../domain/types";
import { liveWindowMs } from "../domain/aggregation";
import { blockAt, eligible, weights, type Intent } from "../domain/matching";
import type { LibrarySpot } from "../collection/areas";

export type Reading = Pick<
  Row,
  | "placeId"
  | "floorId"
  | "mapRevision"
  | "reportType"
  | "timeBlock"
  | "dayType"
  | "recency"
  | "observedAt"
  | "noiseLevel"
  | "crowd"
  | "seats"
>;
type Bucket = {
  count: number;
  noise: number;
  crowd: number;
  seats?: number;
  mixed: boolean;
  older: number;
};
export type Conditions = { now?: Bucket; typical?: Bucket };
export type Feed = {
  revision: string;
  block: Slot;
  day: Row["dayType"];
  areas: Record<string, Conditions>;
};
export function context(now: number) {
  const dayName = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: "Asia/Shanghai",
  }).format(now);
  return {
    day: (dayName === "Sat" || dayName === "Sun"
      ? "weekend"
      : "weekday") as Row["dayType"],
    block: blockAt(now, "Asia/Shanghai") as Slot,
  };
}
const seatValues = { Yes: 100, Limited: 45, No: 0 },
  crowdValues = { Empty: 0, "Some people": 1, Busy: 2, Full: 3 };
function bucket(rows: Reading[]): Bucket | undefined {
  // Publish no isolated reports or partial ratings. Missing seat reports stay unknown.
  const complete = rows.filter(
    (r) => r.crowd !== null && r.noiseLevel !== null,
  );
  if (complete.length < 3) return;
  const noise = complete.map((r) => r.noiseLevel!).sort((a, b) => a - b);
  const n = complete.length;
  const seats = complete.flatMap((r) => (r.seats ? [seatValues[r.seats]] : []));
  return {
    count: n,
    noise: (noise[Math.floor((n - 1) / 2)] + noise[Math.floor(n / 2)]) / 2,
    crowd:
      Math.round(
        (complete.reduce((s, r) => s + crowdValues[r.crowd!], 0) / n) * 10,
      ) / 10,
    seats:
      seats.length >= 3
        ? Math.round(seats.reduce((a, b) => a + b, 0) / seats.length)
        : undefined,
    mixed: noise[n - 1] - noise[0] >= 3,
    older: complete.filter((r) => r.recency === "older").length,
  };
}
export function aggregate(
  spots: LibrarySpot[],
  revision: string,
  rows: Reading[],
  now: number,
): Feed {
  const { day, block } = context(now);
  const areas: Feed["areas"] = {};
  for (const spot of spots) {
    if (spot.status !== "reference" || spot.mapRevision !== revision) continue;
    const selected = rows.filter(
      (r) =>
        r.placeId === spot.placeId &&
        r.floorId === spot.floorId &&
        r.mapRevision === revision &&
        r.dayType === day &&
        r.timeBlock === block,
    );
    const recent = bucket(
      selected.filter((r) => {
        if (r.reportType !== "live" || !r.observedAt) return false;
        const age = now - Date.parse(r.observedAt);
        return age >= 0 && age <= liveWindowMs;
      }),
    );
    const history = selected.filter(
      (r) => r.reportType === "typical" && r.recency && !r.observedAt,
    );
    const typical =
      bucket(history.filter((r) => r.recency === "past_7_days")) ??
      bucket(history);
    if (recent || typical) areas[spot.placeId] = { now: recent, typical };
  }
  return { revision, day, block, areas };
}

export function matches(
  campus: Campus,
  spots: LibrarySpot[],
  feed: Feed,
  intent: Intent,
  liveOnly: boolean,
) {
  if (feed.revision !== campus.mapRevision) return [];
  return spots
    .flatMap((spot) => {
      const place = campus.places.find((p) => p.placeId === spot.placeId);
      if (
        spot.mapRevision !== feed.revision ||
        spot.status !== "reference" ||
        !place ||
        !eligible(place, intent)
      )
        return [];
      const info = feed.areas[spot.placeId];
      const source = info?.now ? "Now" : "Typical";
      const r = info?.now ?? (!liveOnly ? info?.typical : undefined);
      if (!r) return [];
      // Reuse the activity weights, normalizing over supported indicators.
      // No light or outlet ratings are inferred from floor geometry.
      const [quiet, seat] = weights[intent];
      const lessCrowded = 100 * (1 - r.crowd / 3);
      const comfort =
        r.seats === undefined ? lessCrowded : r.seats * 0.8 + lessCrowded * 0.2;
      const score = Math.round(
        ((5 - r.noise) * 25 * quiet + comfort * seat) / (quiet + seat),
      );
      return [{ spot, source, r, score, info }];
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.r.count - a.r.count ||
        a.spot.label.localeCompare(b.spot.label),
    );
}

// Explicit opt-in preview. It never touches localStorage, SQLite, CSV or the network.
export function example(spots: LibrarySpot[], revision: string, now: number) {
  const { day, block } = context(now);
  const levels = [1, 2, 4, 3, 2, 2, 1],
    occupancy = [0, 1, 2, 1, 1, 0, 2];
  const rows = spots.flatMap((p, i) =>
    Array.from({ length: 4 + (i % 4) }, (_, j): Reading => {
      const live = i % 3 === 1;
      return {
        placeId: p.placeId,
        floorId: p.floorId,
        mapRevision: revision,
        dayType: day,
        timeBlock: block,
        reportType: live ? "live" : "typical",
        recency: live ? undefined : "past_7_days",
        observedAt: live ? new Date(now).toISOString() : undefined,
        noiseLevel: (levels[i % 7] + Number(j === 0)) as Row["noiseLevel"],
        crowd: (["Empty", "Some people", "Busy"] as const)[occupancy[i % 7]],
        seats: i > 0 && i % 3 === 0 ? "Limited" : j === 1 ? "Limited" : "Yes",
      };
    }),
  );
  return aggregate(spots, revision, rows, now);
}
