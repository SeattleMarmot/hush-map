import type { LibrarySpot as Reference } from "./areas";
import type { Details, Drawing } from "../floors/geometry";
import { floors, normalize, type Point } from "../floors/levels";
import type { Campus } from "../domain/types";
import type { Level } from "../domain/layout";

export type SheetData = {
  floorId: string;
  label: string;
  drawing: Drawing;
  details: Details;
};
export type CampusPack = { revision: string; sheets: SheetData[] };

const divisions = 32;
function contains([x, y]: Point, poly: Point[]) {
  let inShape = false;
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = poly[i],
      [c, d] = poly[(i + 1) % poly.length];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a)
      inShape = !inShape;
  }
  return inShape;
}
function body(s: SheetData, pt: Point) {
  return s.drawing.pieces.find(
    (p) =>
      p.kind === "body" &&
      contains(pt, p.rings[0]) &&
      !p.rings.slice(1).some((h) => contains(pt, h)),
  );
}
function free(s: SheetData, pt: Point) {
  if (
    s.details.use?.reviewOnly ||
    s.details.items.some((i) => contains(pt, i.outline))
  )
    return;
  return body(s, pt);
}
// Only a coarse, unassigned part of the drawing can become a suggestion.
// Both the touch and its cell's centre must be on the same unblocked wing.
// Raw touch coordinates are never stored or sent.
export function cell(s: SheetData, pt: Point) {
  const part = free(s, pt);
  if (!part) return;
  const i = Math.floor(pt[0] * divisions),
    j = Math.floor(pt[1] * divisions);
  const center: Point = [(i + 0.5) / divisions, (j + 0.5) / divisions];
  if (free(s, center) !== part) return;
  return { id: "pending-" + s.floorId + "-" + i + "-" + j, center, part };
}
export function campusCatalog(
  pack: CampusPack,
  base: Reference[],
  campus: Campus,
) {
  if (
    pack.sheets.length !== floors.length ||
    !pack.revision ||
    pack.revision === campus.mapRevision
  )
    throw Error("Expected an independent campus map revision");
  const levels: Level[] = [],
    spots: Reference[] = [];
  const pending = [];
  for (const [index, s] of pack.sheets.entries()) {
    const d = s.drawing,
      use = s.details.use;
    if (
      floors[index].floorId !== d.floorId ||
      s.floorId !== d.floorId ||
      s.details.revision !== d.revision ||
      s.details.floorId !== d.floorId
    )
      throw Error("Mismatched campus floor");
    const order = Number(s.label.replace("B", "-").replace("F", ""));
    levels.push({
      order,
      label: s.label,
      plans: [
        {
          label: s.label,
          buildingId: "campus",
          floorId: s.floorId,
          mapRevision: pack.revision,
          sortOrder: order,
          viewBox: [0, 0, d.width, d.height],
          mapAssetPath: "",
        },
      ],
    });
    if (use?.reviewOnly) continue;
    for (const [id, at] of Object.entries(use?.anchors ?? {})) {
      const spot = base.find((b) => b.placeId === id && b.floor === s.label);
      const p = normalize(at, d.width, d.height);
      const blocked = s.details.items.some(
        (i) =>
          contains(p, i.outline) &&
          (!i.label ||
            i.label.toLowerCase() !== id ||
            use?.meetingRooms?.includes(i.label) ||
            use?.restricted?.includes(i.label)),
      );
      if (
        !spot ||
        blocked ||
        !body(s, p) ||
        use?.restricted?.includes(spot.markerLabel ?? "") ||
        spots.some((o) => o.placeId === id)
      )
        throw Error("Unmatched or blocked library registration: " + id);
      spots.push({
        ...spot,
        floorId: s.floorId,
        mapRevision: pack.revision,
        xNorm: p[0],
        yNorm: p[1],
      });
    }
    // This is the validation grid. No cell is exported or displayed unless used.
    for (let i = 0; i < divisions; i++)
      for (let j = 0; j < divisions; j++) {
        const p: Point = [(i + 0.5) / divisions, (j + 0.5) / divisions];
        const info = cell(s, p);
        if (!info) continue;
        const dir = info.part.direction ?? "";
        pending.push({
          placeId: info.id,
          floorId: s.floorId,
          floor: s.label,
          direction: dir,
          wing:
            campus.buildings.find((b) => b.direction === dir)?.buildingId ?? "",
          label: "Suggested study area",
          markerLabel: s.label + " · " + (i + 1) + "–" + (j + 1),
          xNorm: p[0],
          yNorm: p[1],
          mapRevision: pack.revision,
          status: "pending" as const,
        });
      }
  }
  return { levels, spots, pending };
}

// The pilot uses the north wing and, optionally, part of the west wing.
// This window is for presentation only. Data always uses the full floor.
export function libraryWindow(sheet: SheetData) {
  const { drawing: d, details } = sheet;
  const end = details.use?.westEnd;
  function crop(ring: Point[]) {
    if (!end) return ring;
    const y = end / d.height,
      result: Point[] = [];
    ring.forEach(([x1, y1], i) => {
      const [x2, y2] = ring[(i + 1) % ring.length];
      if (y1 <= y) result.push([x1, y1]);
      if (y1 > y !== y2 > y)
        result.push([x1 + ((x2 - x1) * (y - y1)) / (y2 - y1), y]);
    });
    return result;
  }
  const parts = d.pieces
    .filter(
      (p) =>
        p.kind === "body" &&
        (p.direction === "N" || (end && p.direction === "W")),
    )
    .map((p) => ({
      ...p,
      rings: p.rings.map(crop).filter((r) => r.length >= 3),
    }));
  const points = parts.flatMap((p) => p.rings[0]);
  const xs = points.map((p) => p[0] * d.width),
    ys = points.map((p) => p[1] * d.height);
  const left = Math.min(...xs) - 52,
    top = Math.min(...ys) - 142;
  const width = Math.max(...xs) + 52 - left,
    height = Math.max(...ys) + 55 - top;
  const toView = ([x, y]: Point): Point => [
    (x * d.width - left) / width,
    (y * d.height - top) / height,
  ];
  const toFloor = ([x, y]: Point): Point => [
    (x * width + left) / d.width,
    (y * height + top) / d.height,
  ];
  const drawing = {
    ...d,
    width,
    height,
    pieces: parts.map((p) => ({
      ...p,
      rings: p.rings.map((r) => r.map(toView)),
    })),
  };
  const visible = (p: Point) => !!body({ ...sheet, drawing }, toView(p));
  const items = details.items
    .filter((item) => {
      const at =
        item.at ??
        item.outline.reduce<Point>(
          (acc, pt) => [
            acc[0] + pt[0] / item.outline.length,
            acc[1] + pt[1] / item.outline.length,
          ],
          [0, 0],
        );
      return visible(at);
    })
    .map((item) => ({
      ...item,
      at: item.at && toView(item.at),
      outline: item.outline.map(toView),
    }));
  return { drawing, details: { ...details, items }, toView, toFloor, visible };
}
