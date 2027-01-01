// A level is independent of any survey catalog, including the old library pilot.
export const directions = ["N", "E", "S", "W"] as const;
export type Direction = (typeof directions)[number];
export const labels = [
  "B2",
  "B1",
  "1F",
  "2F",
  "3F",
  "4F",
  "5F",
  "6F",
  "7F",
  "8F",
  "9F",
] as const;
export const floors = labels.map((label) => ({
  label,
  floorId: "nyush-" + label.toLowerCase(),
  sourceUp: (label === "1F"
    ? "W"
    : label === "6F" || label === "B2"
      ? "S"
      : "N") as Direction,
}));
export type Floor = (typeof floors)[number];
export type Point = [number, number];
export const correction = {
  N: "无需旋转",
  W: "逆时针 90°",
  S: "旋转 180°",
  E: "顺时针 90°",
};
// x increases rightwards, y downwards. Coordinates always refer to the drawing
// itself, excluding any surrounding margins in the preview.
export function northUp([x, y]: Point, up: Direction): Point {
  switch (up) {
    case "N":
      return [x, y];
    case "W":
      return [y, 1 - x];
    case "S":
      return [1 - x, 1 - y];
    case "E":
      return [1 - y, x];
  }
}
export function project([x, y]: Point, width: number, height: number): Point {
  return [x * width, y * height];
}
export function normalize([x, y]: Point, width: number, height: number): Point {
  if (
    ![x, y, width, height].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    x < 0 ||
    y < 0 ||
    x > width ||
    y > height
  )
    throw Error("Point outside drawing");
  return [x / width, y / height];
}
