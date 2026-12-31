import { z } from "zod";
import { campusSchema, noise, crowds, blocks } from "../domain/validation";
import { campusLevels, wingAt } from "../domain/layout";
import { blockAt } from "../domain/matching";
import { newId } from "../services/assets";

export const periods = blocks.filter((b) => b !== "all day");
export type Slot = (typeof periods)[number];
const slot = z.enum(periods);
const version = "library-checkin-1";
const utc = z.iso.datetime({ offset: false });
const recordSchema = z
  .strictObject({
    version: z.literal(version),
    source: z.literal("demo"),
    reportId: z.string().regex(/^[a-f0-9]{32}$/),
    placeId: z.string(),
    floorId: z.string(),
    mapRevision: z.string(),
    noiseLevel: noise.nullable(),
    crowd: z.enum(crowds).nullable(),
    reportType: z.enum(["live", "typical"]),
    timeBlock: slot,
    submittedAt: utc,
    observedAt: utc.optional(),
  })
  .refine((r) => r.noiseLevel !== null || r.crowd !== null)
  .refine((r) =>
    r.reportType === "live"
      ? r.observedAt === r.submittedAt
      : r.observedAt === undefined,
  );
type Row = z.infer<typeof recordSchema>;
export type Answers = Pick<Row, "reportType" | "noiseLevel" | "crowd"> & {
  timeBlock?: Slot;
};

export function libraryData(raw: unknown) {
  const campus = campusSchema.parse(raw);
  const levels = campusLevels(campus)
    .filter(
      (l) => [5, 6].includes(l.order) && l.plans.every((f) => f.libraryZones),
    )
    .reverse();
  if (levels.length !== 2) throw Error("Missing library level");
  const spots = levels.flatMap((level) =>
    level.plans.flatMap((floor) =>
      campus.places
        .filter((p) => p.floorId === floor.floorId)
        .map((p) => {
          const wing = wingAt(floor, p)!;
          return {
            ...p,
            wing,
            floor: floor.label,
            direction: campus.buildings.find((b) => b.buildingId === wing)!
              .direction,
          };
        }),
    ),
  );
  const prefix =
    "hush:experiment:" +
    version +
    ":" +
    campus.campusId +
    ":" +
    campus.mapRevision +
    ":";
  const schema = recordSchema
    .refine((r) =>
      spots.some(
        (p) =>
          p.placeId === r.placeId &&
          p.floorId === r.floorId &&
          p.mapRevision === r.mapRevision,
      ),
    )
    .refine(
      (r) =>
        r.reportType !== "live" ||
        r.timeBlock === blockAt(Date.parse(r.observedAt!), campus.timezone),
    );
  function makeRow(id: string, answers: Answers, now = Date.now()) {
    const spot = spots.find((p) => p.placeId === id);
    const stamp = new Date(now).toISOString();
    return schema.parse({
      ...answers,
      placeId: id,
      floorId: spot?.floorId,
      mapRevision: campus.mapRevision,
      reportId: newId(),
      version,
      source: "demo",
      submittedAt: stamp,
      ...(answers.reportType === "live"
        ? { observedAt: stamp, timeBlock: blockAt(now, campus.timezone) }
        : {}),
    });
  }
  // One key per submission keeps unrelated demos and simultaneous tabs separate.
  function save(row: Row, storage = localStorage) {
    const key = prefix + row.reportId;
    const value = JSON.stringify(schema.parse(row));
    const previous = storage.getItem(key);
    if (previous === value) return;
    if (previous !== null) throw Error("Conflicting retry");
    storage.setItem(key, value);
  }
  function stored(storage = localStorage) {
    const rows: Row[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const row = schema.parse(JSON.parse(storage.getItem(key)!));
      if (key !== prefix + row.reportId) throw Error("Mismatched ID");
      rows.push(row);
    }
    return rows.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  }
  function placesCsv() {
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
      ],
      spots.map((p) => [
        p.placeId,
        p.floorId,
        p.floor,
        p.direction,
        p.label,
        p.xNorm,
        p.yNorm,
        p.mapRevision,
        p.status,
        "demo",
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
      ],
      stored(storage).map((r) => [
        r.reportId,
        r.placeId,
        r.floorId,
        r.reportType,
        r.observedAt,
        r.submittedAt,
        r.timeBlock,
        campus.timezone,
        r.noiseLevel,
        r.crowd,
        r.mapRevision,
        r.version,
        r.source,
      ]),
    );
  }
  return { campus, levels, spots, makeRow, save, placesCsv, observationsCsv };
}
function csv(headers: string[], rows: unknown[][]) {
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
