import { wingAt } from "../../domain/layout";
import { useState } from "react";
import type { Floor, Place, Point, Summary } from "../../domain/types";
import { Meter, nameOf } from "../summary/Noise";
import { MapPin } from "lucide-react";

export function Plan({
  locked,
  floor,
  places,
  summaries,
  selected,
  pick,
  suggesting,
  point,
  setPoint,
}: {
  locked: boolean;
  floor: Floor;
  places: Place[];
  summaries: Summary[];
  selected?: string;
  pick: (id: string) => void;
  suggesting: boolean;
  point?: Point;
  setPoint: (p: Point) => void;
}) {
  const [status, set] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, retry] = useState(0);
  const [x, y, w, h] = floor.viewBox;
  const [outside, warn] = useState(false);
  const start = floor.libraryZones
    ? {
        xNorm: places[0]?.xNorm ?? floor.libraryZones[0].left,
        yNorm: places[0]?.yNorm ?? floor.libraryZones[0].top,
      }
    : { xNorm: 0.5, yNorm: 0.5 };
  function movePin(next: Point) {
    const valid = !!wingAt(floor, next);
    warn(!valid);
    if (valid) setPoint(next);
  }
  const pos = (p: Point) => ({
    left: p.xNorm * 100 + "%",
    top: p.yNorm * 100 + "%",
  });
  return (
    <div className={"plan " + (suggesting && !locked ? "placing" : "")}>
      <div
        className="paper"
        style={{
          width: `min(100cqw, ${(100 * w) / h}cqh)`,
          aspectRatio: w / h,
        }}
      >
        <svg
          viewBox={floor.viewBox.join(" ")}
          aria-label={
            floor.libraryZones
              ? "Library " + floor.label + " · Simplified plan, north up"
              : "Fictional floor plan"
          }
          role="img"
          onClick={(e) => {
            if (locked || !suggesting || status !== "ready") return;
            const matrix = e.currentTarget.getScreenCTM();
            if (!matrix) return;
            const local = new DOMPoint(e.clientX, e.clientY).matrixTransform(
              matrix.inverse(),
            );
            const px = (local.x - x) / w,
              py = (local.y - y) / h;
            if (px >= 0 && px <= 1 && py >= 0 && py <= 1)
              movePin({ xNorm: px, yNorm: py });
          }}
        >
          <image
            key={attempt}
            href={floor.mapAssetPath}
            x={x}
            y={y}
            width={w}
            height={h}
            onLoad={() => set("ready")}
            onError={() => set("failed")}
          />
        </svg>
        {status === "ready" &&
          !suggesting &&
          places.map((p, i) => (
            <button
              key={p.placeId}
              style={pos(p)}
              className="marker"
              data-across={wingAt(floor, p) !== floor.buildingId || undefined}
              aria-label={p.label + ", " + nameOf(summaries[i])}
              aria-pressed={selected === p.placeId}
              onClick={() => pick(p.placeId)}
            >
              <Meter value={summaries[i].noiseMedian} />
              <span>{p.markerLabel ?? p.label}</span>
            </button>
          ))}
        {suggesting && point && (
          <span className="cross" style={pos(point)}>
            <MapPin size={32} fill="currentColor" stroke="white" />
          </span>
        )}
      </div>
      {status === "loading" && (
        <span className="notice" role="status">
          Loading plan…
        </span>
      )}
      {status === "failed" && (
        <button
          className="notice"
          onClick={() => {
            set("loading");
            retry(attempt + 1);
          }}
        >
          Plan unavailable · Retry
        </button>
      )}
      {suggesting && !locked && status === "ready" && (
        <button
          className="notice"
          aria-live="polite"
          onClick={() => movePin(point ?? start)}
          onKeyDown={(e) => {
            const shifts: Record<string, number[]> = {
              ArrowLeft: [-1, 0],
              ArrowRight: [1, 0],
              ArrowDown: [0, 1],
              ArrowUp: [0, -1],
            };
            if (e.key === "Home" && floor.libraryZones) {
              e.preventDefault();
              const zones = floor.libraryZones;
              const active = zones.findIndex(
                (z) =>
                  point &&
                  point.xNorm >= z.left &&
                  point.xNorm <= z.right &&
                  point.yNorm >= z.top &&
                  point.yNorm <= z.bottom,
              );
              const z = zones[(active + 1) % zones.length];
              movePin({
                xNorm: (z.left + z.right) / 2,
                yNorm: (z.top + z.bottom) / 2,
              });
              return;
            }
            const delta = shifts[e.key];
            if (!delta) return;
            e.preventDefault();
            const move = (v = 0.5, d: number) =>
              Math.min(1, Math.max(0, v + d * 0.02));
            movePin({
              xNorm: move((point ?? start).xNorm, delta[0]),
              yNorm: move((point ?? start).yNorm, delta[1]),
            });
          }}
        >
          {outside
            ? "Outside study area · Try again"
            : floor.libraryZones
              ? "Tap a study area · Home cycles zones · Arrows move"
              : point
                ? "Tap again or use arrow keys to move pin"
                : "Tap the plan or press Enter to place a pin"}
        </button>
      )}
    </div>
  );
}
