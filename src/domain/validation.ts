import { wingAt } from "./layout";
import { z } from "zod";
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
const label = z.string().trim().min(1).max(60);
const utc = z.iso
  .datetime({ offset: false, local: false })
  .refine((v) => Number.isFinite(Date.parse(v)));
const point = {
  xNorm: z.number().min(0).max(1),
  yNorm: z.number().min(0).max(1),
};
const named = { label, sortOrder: z.int() };
const revision = { mapRevision: id };
const building = z.strictObject({
  ...named,
  buildingId: id,
  direction: z.enum(["N", "E", "S", "W"]),
});
const unit = z.number().min(0).max(1);
const zone = z
  .strictObject({
    buildingId: id,
    left: unit,
    top: unit,
    right: unit,
    bottom: unit,
  })
  .refine((r) => r.left < r.right && r.top < r.bottom);
const floor = z.strictObject({
  ...named,
  ...revision,
  floorId: id,
  buildingId: id,
  libraryZones: z.array(zone).min(1).optional(),
  mapAssetPath: z.string().regex(/^\/maps\/demo\/[a-z0-9-]+\.svg$/),
  viewBox: z.tuple([
    z.number(),
    z.number(),
    z.number().positive(),
    z.number().positive(),
  ]),
});
const amenities = z.strictObject({
  power: z.int().min(0).max(100),
  speech: z.enum(["silent", "talk", "calls"]),
  seating: z.enum([
    "desk",
    "group table",
    "sofa",
    "booth",
    "bench",
    "group room",
  ]),
});
const place = z.strictObject({
  amenities: amenities.optional(),
  ...point,
  ...revision,
  placeId: id,
  floorId: id,
  label,
  status: z.enum(["verified", "reference"]),
  markerLabel: label.optional(),
  sourceType: z.enum(["demoFixture", "libraryMap"]),
  sourceRef: label,
  verifiedAt: utc.optional(),
});
export const campusSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    mode: z.literal("demo"),
    campusId: id,
    ...revision,
    timezone: z.string().refine((value) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }),
    buildings: z.array(building).length(4),
    floors: z.array(floor).min(1),
    places: z.array(place),
  })
  .superRefine((data, ctx) => {
    const invalid = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (new Set(data.buildings.map((b) => b.direction)).size !== 4)
      invalid("Duplicate direction");
    const ids = [
      ...data.buildings.map((b) => b.buildingId),
      ...data.floors.map((f) => f.floorId),
      ...data.places.map((p) => p.placeId),
    ];
    if (new Set(ids).size !== ids.length) invalid("Duplicate ID");
    for (const b of data.buildings)
      if (!data.floors.some((f) => f.buildingId === b.buildingId))
        invalid("Building needs a floor");
    for (const f of data.floors)
      if (
        f.mapRevision !== data.mapRevision ||
        (f.libraryZones &&
          (!f.libraryZones.some((z) => z.buildingId === f.buildingId) ||
            f.libraryZones.some(
              (z) => !data.buildings.some((b) => b.buildingId === z.buildingId),
            ))) ||
        !data.buildings.some((b) => b.buildingId === f.buildingId)
      )
        invalid("Invalid floor reference");
    for (const p of data.places)
      if (
        !data.floors.some(
          (f) =>
            f.floorId === p.floorId &&
            f.mapRevision === p.mapRevision &&
            wingAt(f, p) &&
            (f.libraryZones
              ? p.sourceType === "libraryMap" && p.status === "reference"
              : p.sourceType === "demoFixture" && p.status === "verified"),
        )
      )
        invalid("Invalid place reference");
  });
export const blocks = [
  "morning",
  "midday",
  "afternoon",
  "evening",
  "all day",
] as const;
const context = <T extends Record<string, z.ZodType>>(fields: T) =>
  z.discriminatedUnion("reportType", [
    z.strictObject({
      ...fields,
      reportType: z.literal("live"),
      observedAt: utc,
    }),
    z.strictObject({
      ...fields,
      reportType: z.literal("typical"),
      timeBlock: z.enum(blocks),
    }),
  ]);
export const noise = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);
export const crowds = ["Empty", "Some people", "Busy", "Full"] as const;
export const seats = ["Yes", "Limited", "No"] as const;
export const lights = ["Dim", "Moderate", "Bright"] as const;
export const activities = [
  "Reading",
  "Studying",
  "Coding",
  "Discussion",
  "Calls",
  "Resting",
] as const;
export const distractions = [
  "Voices",
  "Foot traffic",
  "Equipment",
  "Music",
  "Glare",
] as const;
const choices = <T extends readonly [string, ...string[]]>(options: T) =>
  z
    .array(z.enum(options))
    .max(options.length)
    .refine((a) => new Set(a).size === a.length);
const observations = {
  ...revision,
  placeId: id,
  noiseLevel: noise,
  mode: z.enum(["quick", "survey"]),
  crowd: z.enum(crowds),
  seats: z.enum(seats),
  lighting: z.enum(lights).optional(),
  activities: choices(activities).optional(),
  distractions: choices(distractions).optional(),
};
function validFields(r: {
  mode?: string;
  crowd?: string;
  seats?: string;
  lighting?: string;
  activities?: string[];
  distractions?: string[];
}) {
  const extended = r.lighting || r.activities || r.distractions;
  if (!r.mode) return !r.crowd && !r.seats && !extended; // legacy, noise only
  if (!r.crowd || !r.seats) return false;
  return r.mode === "survey"
    ? !!r.lighting && !!r.activities?.length
    : !extended;
}
const location = {
  ...point,
  ...revision,
  floorId: id,
  shortDescription: z.string().trim().min(1).max(100),
};
const audit = {
  submittedAt: utc,
  source: z.enum(["demoSession", "demoFixture"]),
};
export const reportSchema = context({
  ...observations,
  mode: observations.mode.optional(),
  crowd: observations.crowd.optional(),
  seats: observations.seats.optional(),
  ...audit,
  reportId: id,
  reporter: id.optional(),
}).refine(validFields);
export const inputSchema = context({
  ...observations,
  floorId: id,
  requestId: id,
}).refine(validFields);
export const suggestionSchema = z.strictObject({
  ...location,
  ...audit,
  suggestionId: id,
  status: z.literal("pending"),
});
export const cornerSchema = z.strictObject({ ...location, requestId: id });
export const storeSchema = z.strictObject({
  reports: z.array(reportSchema),
  suggestions: z.array(suggestionSchema),
});
