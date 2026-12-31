import type { Campus, Floor, Point } from "./types";

// A shared plan has one canonical floor ID, regardless of the wing used to open it.
function covers(f: Floor, wing: string) {
  return (
    f.buildingId === wing || f.libraryZones?.some((z) => z.buildingId === wing)
  );
}
export function floorsFor(campus: Campus, buildingId: string) {
  return campus.floors.filter((f) => covers(f, buildingId));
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

// A level groups plans across all wings. A shared plan is present exactly once.
export type Level = { label: string; order: number; plans: Floor[] };
export type MapPoint = Point & { floorId: string };
export function campusLevels(campus: Campus): Level[] {
  const groups = new Map<number, Level>();
  for (const plan of campus.floors) {
    const level = groups.get(plan.sortOrder) ?? {
      label: plan.label,
      order: plan.sortOrder,
      plans: [] as Floor[],
    };
    level.plans.push(plan);
    groups.set(level.order, level);
  }
  return [...groups.values()].sort((a, b) => b.order - a.order);
}
export function planFor(level: Level, wing: string) {
  return level.plans.find((f) => covers(f, wing));
}
