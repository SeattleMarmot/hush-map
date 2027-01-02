import { campusCatalog, type CampusPack } from "./campus";

import { z } from "zod";
import {
  campusSchema,
  noise,
  crowds,
  seats,
  blocks,
} from "../domain/validation";
import { blockAt } from "../domain/matching";
import { libraryAreas, type Review } from "./areas";
import { newId } from "../services/assets";

export const periods = blocks.filter((b) => b !== "all day");
export type Slot = (typeof periods)[number];
const version = "library-checkin-2";
const legacyVersion = "library-checkin-1";
const utc = z.iso.datetime({ offset: false });
const common = z.strictObject({
  source: z.literal("demo"),
  reportId: z.string().regex(/^[a-f0-9]{32}$/),
  placeId: z.string(),
  floorId: z.string(),
  mapRevision: z.string(),
  noiseLevel: noise.nullable(),
  crowd: z.enum(crowds).nullable(),
  reportType: z.enum(["live", "typical"]),
  timeBlock: z.enum(periods),
  submittedAt: utc,
  observedAt: utc.optional(),
});
const original = common.extend({ version: z.literal(legacyVersion) });
export const recordSchema = common.extend({
  version: z.literal(version),
  seats: z.enum(seats).optional(),
  dayType: z.enum(["weekday", "weekend"]),
  recency: z.enum(["past_7_days", "older"]).optional(),
  observedDate: z.iso.date().optional(),
});
export type Row = z.infer<typeof recordSchema>;
type Saved = Row | z.infer<typeof original>;
export type Answers = Pick<
  Row,
  "reportType" | "noiseLevel" | "crowd" | "seats" | "recency"
> &
  Partial<Pick<Row, "dayType" | "timeBlock">>;

export function libraryData(raw: unknown, config?: Review | CampusPack) {
  const campus = campusSchema.parse(raw);
  campus.floors.sort((a, b) => b.sortOrder - a.sortOrder);
  const pack = config && "sheets" in config ? config : undefined;
  const inventory = libraryAreas(
    campus,
    config && "merges" in config ? config : undefined,
  );
  if (pack) {
    const all = campusCatalog(
      pack,
      inventory.spots.filter((p) => p.status === "reference"),
      campus,
    );
    campus.mapRevision = pack.revision;
    inventory.spots = all.spots;
    inventory.catalog = [...all.spots, ...all.pending];
    inventory.levels = all.levels;
    inventory.byId = new Map(inventory.catalog.map((p) => [p.placeId, p]));
    if (inventory.byId.size !== inventory.catalog.length)
      throw Error("Repeated campus ID");
    inventory.areas = [];
    inventory.zones = [];
    inventory.legacy = [];
    inventory.merges.clear();
  }
  const { catalog, byId, legacy, merges } = inventory;
  const { timezone, mapRevision, campusId } = campus;
  const calendar = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  });
  function localTime(now: number) {
    const parts = Object.fromEntries(
      calendar.formatToParts(now).map((p) => [p.type, p.value]),
    );
    return {
      observedDate: [parts.year, parts.month, parts.day].join("-"),
      dayType:
        parts.weekday === "Sat" || parts.weekday === "Sun"
          ? "weekend"
          : "weekday",
      timeBlock: blockAt(now, timezone),
    };
  }
  function valid(r: Saved) {
    const place = byId.get(r.placeId);
    if (
      !place ||
      place.floorId !== r.floorId ||
      r.mapRevision !== mapRevision ||
      (r.noiseLevel === null && r.crowd === null)
    )
      return false;
    if (
      r.version === version &&
      (place.status === "restricted" || legacy.includes(place))
    )
      return false;
    if (r.reportType === "typical")
      return (
        r.observedAt === undefined &&
        (r.version === legacyVersion ||
          (r.observedDate === undefined && r.recency !== undefined))
      );
    if (r.observedAt !== r.submittedAt) return false;
    const time = localTime(Date.parse(r.observedAt));
    return (
      time.timeBlock === r.timeBlock &&
      (r.version === legacyVersion ||
        (r.recency === undefined &&
          time.observedDate === r.observedDate &&
          time.dayType === r.dayType))
    );
  }
  const schema = recordSchema.refine(valid);
  const readable = z
    .discriminatedUnion("version", [original, recordSchema])
    .refine(valid);
  function makeRow(id: string, answers: Answers, now = Date.now()) {
    const spot = byId.get(id);
    const stamp = new Date(now).toISOString();
    return schema.parse({
      ...answers,
      placeId: id,
      floorId: spot?.floorId,
      mapRevision,
      reportId: newId(),
      version,
      source: "demo",
      submittedAt: stamp,
      ...(answers.reportType === "live"
        ? { observedAt: stamp, ...localTime(now) }
        : {}),
    });
  }
  const prefix = (v: string) =>
    ["hush", "experiment", v, campusId, mapRevision, ""].join(":");
  function save(row: Row, storage = localStorage) {
    const key = prefix(version) + row.reportId;
    const value = JSON.stringify(schema.parse(row));
    const previous = storage.getItem(key);
    if (previous === value) return;
    if (previous !== null) throw Error("Conflicting retry");
    storage.setItem(key, value);
  }
  // v1 is read-only. Missing seat and Typical context stay blank in exports.
  function stored(storage = localStorage) {
    const rows: Saved[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (
        !key ||
        !(
          key.startsWith(prefix(version)) ||
          key.startsWith(prefix(legacyVersion))
        )
      )
        continue;
      const row = readable.parse(JSON.parse(storage.getItem(key)!));
      if (key !== prefix(row.version) + row.reportId)
        throw Error("Mismatched ID");
      rows.push(row);
    }
    return rows.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  }
  function placesCsv(storage: Storage | undefined = globalThis.localStorage) {
    const used = new Set(storage ? stored(storage).map((r) => r.placeId) : []);
    return csv(
      [
        "place_id",
        "floor_id",
        "floor",
        "wing",
        "place_name",
        "x_norm",
        "y_norm",
        "map_revision",
        "status",
        "source",
        "resolved_place_id",
      ],
      catalog
        .filter((p) => p.status !== "pending" || used.has(p.placeId))
        .map((p) => [
          p.placeId,
          p.floorId,
          p.floor,
          p.direction,
          p.label,
          p.xNorm,
          p.yNorm,
          p.mapRevision,
          merges.has(p.placeId) ? "merged" : p.status,
          "demo",
          p.status === "reference" ? p.placeId : merges.get(p.placeId)?.placeId,
        ]),
    );
  }
  function observationsCsv(storage = localStorage) {
    return csv(
      [
        "observation_id",
        "place_id",
        "floor_id",
        "report_type",
        "observed_at_utc",
        "submitted_at_utc",
        "time_block",
        "timezone",
        "noise_level",
        "crowd",
        "map_revision",
        "collection_version",
        "source",
        "seats",
        "day_type",
        "visit_recency",
        "observed_date_local",
        "resolved_place_id",
      ],
      stored(storage).map((r) => {
        const additional = r.version === version ? r : undefined;
        const live = r.observedAt
          ? localTime(Date.parse(r.observedAt))
          : undefined;
        return [
          r.reportId,
          r.placeId,
          r.floorId,
          r.reportType,
          r.observedAt,
          r.submittedAt,
          r.timeBlock,
          timezone,
          r.noiseLevel,
          r.crowd,
          r.mapRevision,
          r.version,
          r.source,
          additional?.seats,
          live?.dayType ?? additional?.dayType,
          additional?.recency,
          live?.observedDate,
          byId.get(r.placeId)?.status === "reference"
            ? r.placeId
            : merges.get(r.placeId)?.placeId,
        ];
      }),
    );
  }
  return {
    campus,
    ...inventory,
    schema,
    stored,
    makeRow,
    save,
    placesCsv,
    observationsCsv,
  };
}
export function csv(headers: string[], rows: unknown[][]) {
  const escape = (v: unknown) => {
    const text = String(v ?? "");
    const safe = /^\s*[=+@-]/.test(text) ? "'" + text : text;
    return /[",\r\n]/.test(safe)
      ? '"' + safe.replaceAll('"', '""') + '"'
      : safe;
  };
  return (
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(escape).join(",")).join("\r\n") +
    "\r\n"
  );
}
