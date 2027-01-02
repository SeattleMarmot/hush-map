import { z } from "zod";
import { directions, northUp, type Floor, type Point } from "./levels";
const unit = z.number().min(0).max(1);
const ring = z
  .array(z.tuple([unit, unit]))
  .min(3)
  .max(2048)
  .refine((points) => {
    const area = points.reduce((sum, [x, y], i) => {
      const [a, b] = points[(i + 1) % points.length];
      return sum + x * b - a * y;
    }, 0);
    return Math.abs(area) > 1e-10;
  }, "Outline must enclose area");
const dimension = z.number().positive().max(100000);
const geometry = z.strictObject({
  floorId: z.string(),
  revision: z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/),
  drawnUp: z.enum(directions),
  width: dimension,
  height: dimension,
  // Each piece is explicit. Never interpolate between pieces, floors or wings.
  pieces: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/),
        direction: z.enum(directions).nullable(),
        kind: z.enum(["body", "outline", "link", "terrace"]).default("body"),
        outline: ring,
        voids: z.array(ring).max(32).default([]),
      }),
    )
    .min(1)
    .max(128),
});
export function prepare(floor: Floor, raw: unknown) {
  const g = geometry.parse(raw);
  if (g.floorId !== floor.floorId) throw Error("Mismatched floor ID");
  if (g.drawnUp !== "N" && g.drawnUp !== floor.sourceUp)
    throw Error("Unexpected drawing direction");
  if (new Set(g.pieces.map((s) => s.id)).size !== g.pieces.length)
    throw Error("Repeated piece ID");
  const swap = g.drawnUp === "W" || g.drawnUp === "E";
  const orient = (p: Point) => northUp(p, g.drawnUp);
  return {
    floorId: g.floorId,
    revision: g.revision,
    width: swap ? g.height : g.width,
    height: swap ? g.width : g.height,
    pieces: g.pieces.map((p) => ({
      id: p.id,
      direction: p.direction,
      kind: p.kind,
      rings: [p.outline, ...p.voids].map((r) => r.map(orient)),
    })),
  };
}
export type Drawing = ReturnType<typeof prepare>;
export type Sheet = Floor & {
  drawing: Drawing | null;
  details?: Details;
  note?: string;
};

export function prepareNote(d: Drawing, raw: unknown) {
  const note = z
    .strictObject({
      floorId: z.literal(d.floorId),
      revision: z.literal(d.revision),
      text: z.string().trim().min(1).max(160),
    })
    .parse(raw);
  return note.text;
}

// A local, north-up overlay is valid only against its original floor revision.
// Printed labels can repeat, so each polygon has its own identity.
const details = z.strictObject({
  floorId: z.string(),
  revision: z.string(),
  items: z
    .array(
      z.strictObject({
        kind: z.enum([
          "room",
          "partition",
          "stairs",
          "lift",
          "area",
          "blue",
          "wc",
          "unknown",
        ]),
        outline: ring,
        label: z
          .string()
          .regex(/^[NESW]B?[0-9][0-9._-]{1,8}[A-Z]?$/)
          .optional(),
        at: z.tuple([unit, unit]).optional(),
      }),
    )
    .min(1)
    .max(1000),
});
export type Details = z.infer<typeof details> & { use?: FloorUse };
export function prepareDetails(d: Drawing, raw: unknown): Details {
  const data = details.parse(raw);
  if (data.floorId !== d.floorId || data.revision !== d.revision)
    throw Error("Room overlay does not match floor and revision");
  return data;
}

// Private, revision-bound review metadata. Never change the original room files.
const roomNumber = z.string().regex(/^[NEWS][A-Z0-9._-]{2,10}$/);
const useSchema = z.strictObject({
  reviewOnly: z.boolean().optional(),
  meetingRooms: z.array(roomNumber).optional(),
  restricted: z.array(roomNumber).optional(),
  westEnd: dimension.optional(),
  anchors: z
    .record(
      z.string().regex(/^[a-z0-9-]+$/),
      z.tuple([z.number().nonnegative(), z.number().nonnegative()]),
    )
    .optional(),
});
export const accessSchema = z.strictObject({
  revision: z.string(),
  mapRevision: z.string().regex(/^[a-z0-9-]{1,64}$/),
  floors: z.record(z.string(), useSchema),
});
export type FloorUse = z.infer<typeof useSchema>;
export function reviewDetails(
  d: Drawing,
  data: Details,
  use: FloorUse,
  revision: string,
): Details {
  if (d.revision !== revision)
    throw Error("Check floor-use revision before applying local review notes");
  const names = [...(use.meetingRooms ?? []), ...(use.restricted ?? [])];
  if (
    new Set(names).size !== names.length ||
    names.some(
      (label) => data.items.filter((item) => item.label === label).length !== 1,
    )
  )
    throw Error(
      "Missing, repeated, or ambiguous review number on " + d.floorId,
    );
  if (
    use.meetingRooms?.some(
      (label) =>
        !data.items.some((i) => i.label === label && i.kind === "room"),
    )
  ) {
    throw Error("Meeting room must reference an actual room on " + d.floorId);
  }
  if (
    Object.values(use.anchors ?? {}).some(
      ([x, y]) => x > d.width || y > d.height,
    )
  )
    throw Error("Pilot anchor outside drawing");
  return {
    ...data,
    use,
    items: data.items.map((item) => {
      if (!use.reviewOnly || !item.label || names.includes(item.label))
        return item;
      const copy = { ...item };
      delete copy.label;
      return copy;
    }),
  };
}
