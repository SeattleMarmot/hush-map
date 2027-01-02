import { footprint, type Wing } from "../features/campus/footprint";
import { floors, type Point } from "../floors/levels";
import type { CampusPack } from "../collection/campus";

// A public, intentionally schematic fixture. No private building data in this module.
export function samplePack(): CampusPack {
  const revision = "illustration-1";
  return {
    revision,
    sheets: floors.map(({ floorId, label }, i) => {
      const outline = footprint(label === "6F" ? "library-6" : "");
      const pieces = (Object.keys(outline) as Wing[]).map((direction) => ({
        id: direction.toLowerCase(),
        kind: "body" as const,
        direction,
        rings: [outline[direction].map(([x, y]): Point => [x / 900, y / 900])],
      }));
      const anchors: Record<string, Point> | undefined =
        label === "5F"
          ? {
              "n5-c": [104, 127],
              n505: [290, 112],
              "n5-a": [550, 113],
              "w5-groups": [101, 330],
            }
          : label === "6F"
            ? { "n6-f": [91, 120], "n6-e": [305, 115], "n6-d": [548, 114] }
            : undefined;
      return {
        floorId,
        label,
        drawing: { floorId, revision, width: 900, height: 900, pieces },
        details: {
          floorId,
          revision,
          items: [],
          use: {
            anchors,
            westEnd: label === "5F" ? 428 : undefined,
            reviewOnly: i >= 8,
          },
        },
      };
    }),
  };
}
