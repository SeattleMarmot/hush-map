import { campusCatalog, type CampusPack } from "./campus";
import { z } from "zod";
import { campusSchema, noise, crowds, blocks } from "../domain/validation";
import { campusLevels, wingAt } from "../domain/layout";
import { blockAt } from "../domain/matching";
import groupData from "./demo-groups.json";
import { newId } from "../services/assets";

export const periods = blocks.filter((b) => b !== "all day");
export type Slot = (typeof periods)[number];
const slot = z.enum(periods);
const version = "library-checkin-1";
const utc = z.iso.datetime({ offset: false });
export const recordSchema = z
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
export type Row = z.infer<typeof recordSchema>;
export type Answers = Pick<Row, "reportType" | "noiseLevel" | "crowd"> & {
  timeBlock?: Slot;
};

// Temporary divisions of the existing demo study zones. Replace with
// reviewed groups when a new map revision is ready. Never store a seat tap.
const groups: Record<
  string,
  {
    zone: number;
    left?: number;
    right?: number;
    top?: number;
    bottom?: number;
    place?: string;
    pending?: string;
  }[]
> = groupData;

export function libraryData(raw: unknown, pack?: CampusPack) {
  const campus = campusSchema.parse(raw);
  campus.floors.sort((a, b) => b.sortOrder - a.sortOrder);
  const demoLevels = campusLevels(campus)
    .filter(
      (l) => [5, 6].includes(l.order) && l.plans.every((f) => f.libraryZones),
    )
    .reverse();
  if (demoLevels.length !== 2) throw Error("Missing library level");
  const references = demoLevels.flatMap((level) =>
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
  const areas = pack
    ? []
    : demoLevels.flatMap((level) =>
        level.plans.flatMap((floor) =>
          groups[floor.floorId].map(
            ({ zone: index, place, pending, ...edges }) => {
              const bounds = floor.libraryZones![index];
              const zone = { ...bounds, ...edges };
              const { left, right, top, bottom, buildingId } = zone;
              const known = references.find(
                (p) => p.floorId === floor.floorId && p.placeId === place,
              );
              if (
                !bounds ||
                (!known && !pending) ||
                left < bounds.left ||
                right > bounds.right ||
                top < bounds.top ||
                bottom > bounds.bottom
              )
                throw Error("Invalid study area");
              const direction = campus.buildings.find(
                (b) => b.buildingId === buildingId,
              )!.direction;
              const spot = known ?? {
                placeId: "pending-" + pending,
                floorId: floor.floorId,
                floor: floor.label,
                wing: buildingId,
                direction,
                label: "Suggested study area",
                markerLabel: pending!.toUpperCase(),
                xNorm: (left + right) / 2,
                yNorm: (top + bottom) / 2,
                mapRevision: floor.mapRevision,
                status: "pending" as const,
              };
              if (
                wingAt(floor, spot) !== buildingId ||
                spot.xNorm < left ||
                spot.xNorm > right ||
                spot.yNorm < top ||
                spot.yNorm > bottom ||
                left >= right ||
                top >= bottom
              )
                throw Error("Check demo study groups");
              return { zone, spot };
            },
          ),
        ),
      );
  const all = pack ? campusCatalog(pack, references, campus) : undefined;
  const levels = all?.levels ?? demoLevels;
  const spots = all?.spots ?? references;
  if (pack) campus.mapRevision = pack.revision;
  const catalog = [
    ...(all?.pending ?? []),
    ...spots,
    ...areas.map((a) => a.spot).filter((p) => p.status === "pending"),
  ];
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
      catalog.some(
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
    const spot = catalog.find((p) => p.placeId === id);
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
  return {
    campus,
    levels,
    spots,
    areas,
    catalog,
    schema,
    makeRow,
    save,
    placesCsv,
    observationsCsv,
    stored,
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
