import type { Campus, Floor, Point } from "./types";

// A shared plan has one canonical floor ID, regardless of the wing used to open it.
export function floorsFor(campus: Campus, buildingId: string) {
  return campus.floors.filter(
    (f) =>
      f.buildingId === buildingId ||
      f.libraryZones?.some((z) => z.buildingId === buildingId),
  );
}
export function wingAt(
  floor: Pick<Floor, "buildingId" | "libraryZones">,
  point: Point,
) {
  if (!floor.libraryZones) return floor.buildingId;
  return floor.libraryZones.find(
    (z) =>
      point.xNorm >= z.left &&
      point.xNorm <= z.right &&
      point.yNorm >= z.top &&
      point.yNorm <= z.bottom,
  )?.buildingId;
}
