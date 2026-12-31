import type { Campus } from "../../domain/types";

export type Wing = Campus["buildings"][number]["direction"];
export type Vertex = [number, number];
export type Outline = Vertex[];

// North-up drawing units. These original silhouettes convey the campus shape
// only. They never define eligible locations or coordinates for observations.
type Footprint = Record<Wing, Outline>;
const common: Footprint = {
  N: [
    [46, 78],
    [142, 78],
    [142, 67],
    [176, 67],
    [176, 37],
    [468, 37],
    [468, 60],
    [509, 60],
    [509, 37],
    [690, 37],
    [690, 180],
    [625, 180],
    [625, 198],
    [502, 198],
    [502, 180],
    [449, 180],
    [449, 198],
    [322, 198],
    [322, 180],
    [46, 180],
  ],
  E: [
    [690, 37],
    [807, 37],
    [807, 178],
    [856, 178],
    [856, 205],
    [877, 205],
    [877, 525],
    [706, 525],
    [706, 180],
    [690, 180],
  ],
  S: [
    [184, 653],
    [706, 525],
    [877, 525],
    [877, 657],
    [228, 816],
    [228, 801],
    [184, 812],
  ],
  W: [
    [46, 180],
    [184, 180],
    [184, 834],
    [45, 868],
    [45, 846],
    [24, 851],
    [24, 427],
    [46, 427],
  ],
};
// The deeper north drawing on the upper library level has a different return.
// More surveyed outlines can be supplied independently, keyed by floorId.
const variants: Record<string, Partial<Footprint>> = {
  "library-6": {
    N: [
      [41, 79],
      [152, 79],
      [152, 38],
      [366, 38],
      [366, 72],
      [389, 72],
      [389, 38],
      [693, 38],
      [693, 132],
      [603, 132],
      [603, 230],
      [517, 230],
      [517, 256],
      [432, 256],
      [432, 230],
      [353, 230],
      [353, 256],
      [262, 256],
      [262, 230],
      [41, 230],
    ],
    W: [[41, 230], [184, 230], ...common.W.slice(2)],
    E: [[693, 38], [807, 38], ...common.E.slice(2, -1), [693, 180]],
  },
};
export function footprint(...ids: string[]): Footprint {
  return ids.reduce<Footprint>(
    (outline, id) => (variants[id] ? { ...outline, ...variants[id] } : outline),
    common,
  );
}
// The library drawing covers only the northern part of West on 5F.
export const westBeyondLibrary: Outline = [[184, 427], ...common.W.slice(2, 7)];
export const labelPoints: Record<Wing, Vertex> = {
  N: [56, 21],
  E: [899, 296],
  S: [728, 725],
  W: [-1, 704],
};
