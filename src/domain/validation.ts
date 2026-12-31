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
const building = z.strictObject({ ...named, buildingId: id });
const floor = z.strictObject({
  ...named,
  ...revision,
  floorId: id,
  buildingId: id,
  mapAssetPath: z.string().regex(/^\/maps\/demo\/[a-z0-9-]+\.svg$/),
  viewBox: z.tuple([
    z.number(),
    z.number(),
    z.number().positive(),
    z.number().positive(),
  ]),
});
const place = z.strictObject({
  ...point,
  ...revision,
  placeId: id,
  floorId: id,
  label,
  status: z.literal("verified"),
  sourceType: z.literal("demoFixture"),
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
        !data.buildings.some((b) => b.buildingId === f.buildingId)
      )
        invalid("Invalid floor reference");
    for (const p of data.places)
      if (
        !data.floors.some(
          (f) => f.floorId === p.floorId && f.mapRevision === p.mapRevision,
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
const noise = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);
const observation = { ...revision, placeId: id, noiseLevel: noise };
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
export const reportSchema = context({ ...observation, ...audit, reportId: id });
export const inputSchema = context({
  ...observation,
  floorId: id,
  requestId: id,
});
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
