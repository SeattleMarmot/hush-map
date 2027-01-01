import type { Campus, Floor, Point } from "../domain/types";
import { campusLevels, wingAt } from "../domain/layout";
import groupData from "./demo-groups.json";
import approved from "./reviewed-pins.json";

type Zone = NonNullable<Floor["libraryZones"]>[number];
type Group = Partial<Omit<Zone, "buildingId">> & {
  zone: number;
  place?: string;
  restricted?: boolean;
  legacyPending?: string;
};
const groups: Record<string, Group[]> = groupData;
export type LibrarySpot = Point & {
  placeId: string;
  floorId: string;
  floor: string;
  wing: string;
  direction: string;
  label: string;
  markerLabel: string;
  mapRevision: string;
  status: "reference" | "restricted" | "pending";
};
export type Review = { mapRevision: string; merges: Record<string, string> };

function contains(zone: Zone, p: Point) {
  return (
    zone.left <= p.xNorm &&
    p.xNorm <= zone.right &&
    zone.top <= p.yNorm &&
    p.yNorm <= zone.bottom
  );
}

// Coordinates are normalized to the original drawing, independent of pan/zoom.
// A 75-unit grid approximates table groups. Neither the tap nor the seat is stored.
function makeZone(
  floor: Floor,
  zone: Zone,
  index: number,
  direction: string,
  known: LibrarySpot[],
) {
  const { left, top, right, bottom } = zone;
  const w = (right - left) * floor.viewBox[2],
    h = (bottom - top) * floor.viewBox[3];
  const cols = Math.max(1, Math.round(w / 75)),
    rows = Math.max(1, Math.round(h / 75));
  const dx = (right - left) / cols,
    dy = (bottom - top) / rows;
  const col = (x: number) => Math.min(cols - 1, Math.floor((x - left) / dx));
  const row = (y: number) => Math.min(rows - 1, Math.floor((y - top) / dy));
  const cells: LibrarySpot[] = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const xNorm = left + (x + 0.5) * dx,
        yNorm = top + (y + 0.5) * dy;
      const nearby = known.find(
        (p) =>
          (col(p.xNorm) === x && row(p.yNorm) === y) ||
          Math.hypot(
            (p.xNorm - xNorm) * floor.viewBox[2],
            (p.yNorm - yNorm) * floor.viewBox[3],
          ) < 48,
      );
      cells.push(
        nearby ?? {
          placeId: ["pending", floor.floorId, index, x, y].join("-"),
          markerLabel:
            direction +
            floor.sortOrder +
            " · " +
            (index + 1) +
            String.fromCharCode(65 + x) +
            (y + 1),
          label: "Suggested study area",
          floorId: floor.floorId,
          floor: floor.label,
          direction,
          wing: zone.buildingId,
          status: "pending",
          mapRevision: floor.mapRevision,
          xNorm: Number(xNorm.toFixed(6)),
          yNorm: Number(yNorm.toFixed(6)),
        },
      );
    }
  return {
    zone,
    floorId: floor.floorId,
    direction,
    index,
    cols,
    rows,
    cells,
    locate(p: Point) {
      if (!contains(zone, p)) return;
      return row(p.yNorm) * cols + col(p.xNorm);
    },
  };
}

export function libraryAreas(campus: Campus, reviews: Review = approved) {
  const levels = campusLevels(campus)
    .filter(
      (l) => [5, 6].includes(l.order) && l.plans.every((f) => f.libraryZones),
    )
    .reverse();
  if (levels.length !== 2) throw Error("Missing library level");
  const spots: LibrarySpot[] = [];
  const areas: { zone: Zone; spot: LibrarySpot }[] = [];
  const legacy: LibrarySpot[] = [];
  const zones: ReturnType<typeof makeZone>[] = [];
  for (const floor of levels.flatMap((l) => l.plans)) {
    const direction = (wing: string) =>
      campus.buildings.find((b) => b.buildingId === wing)!.direction;
    const refs = campus.places.filter((p) => p.floorId === floor.floorId);
    const blocked = new Set<number>();
    for (const {
      zone: index,
      place,
      restricted,
      legacyPending,
      ...edges
    } of groups[floor.floorId]) {
      const bounds = floor.libraryZones![index];
      if (!bounds) throw Error("Missing library zone");
      const zone = { ...bounds, ...edges };
      const { left, top, right, bottom, buildingId } = zone;
      if (
        left < bounds.left ||
        right > bounds.right ||
        top < bounds.top ||
        bottom > bounds.bottom ||
        left >= right ||
        top >= bottom
      )
        throw Error("Invalid study area");
      const original = refs.find((p) => p.placeId === place);
      if (!original && !legacyPending) throw Error("Unknown library place");
      const spot: LibrarySpot = {
        floorId: floor.floorId,
        floor: floor.label,
        wing: buildingId,
        direction: direction(buildingId),
        placeId: original?.placeId ?? "pending-" + legacyPending,
        label: original?.label ?? "Suggested study area",
        markerLabel:
          original?.markerLabel ??
          legacyPending?.toUpperCase() ??
          original!.label,
        xNorm: original?.xNorm ?? (left + right) / 2,
        yNorm: original?.yNorm ?? (top + bottom) / 2,
        mapRevision: floor.mapRevision,
        status: restricted ? "restricted" : original ? "reference" : "pending",
      };
      if (wingAt(floor, spot) !== buildingId || !contains(zone, spot))
        throw Error("Check demo study groups");
      if (restricted) blocked.add(index);
      if (original) {
        spots.push(spot);
        if (!restricted) areas.push({ zone, spot });
      } else legacy.push(spot);
    }
    if (refs.some((p) => !spots.some((s) => s.placeId === p.placeId)))
      throw Error("Missing library group");
    // Restricted rooms have no proposal surface, including their unmarked edges.
    floor.libraryZones!.forEach((zone, i) => {
      if (blocked.has(i)) return;
      const known = spots.filter(
        (p) => p.floorId === floor.floorId && contains(zone, p),
      );
      zones.push(makeZone(floor, zone, i, direction(zone.buildingId), known));
    });
  }
  const suggestions = zones.flatMap((z) =>
    z.cells.filter((c) => c.status === "pending"),
  );
  const catalog = [...spots, ...suggestions, ...legacy];
  const byId = new Map(catalog.map((p) => [p.placeId, p]));
  if (byId.size !== catalog.length) throw Error("Duplicate library ID");
  // A review is an explicit, versioned team decision. Never merge across floors, wings
  // or into a restricted place. Original observations keep their submitted IDs.
  const merges = new Map<string, LibrarySpot>();
  for (const [candidate, target] of Object.entries(reviews.merges)) {
    const from = byId.get(candidate),
      to = byId.get(target);
    if (
      reviews.mapRevision !== campus.mapRevision ||
      from?.status !== "pending" ||
      to?.status !== "reference" ||
      from.floorId !== to.floorId ||
      from.wing !== to.wing
    )
      throw Error("Invalid pin review");
    merges.set(candidate, to);
  }
  for (const z of zones)
    z.cells = z.cells.map((c) => merges.get(c.placeId) ?? c);
  return { levels, spots, areas, zones, catalog, byId, merges, legacy };
}
