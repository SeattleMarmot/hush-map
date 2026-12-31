import { useState } from "react";
import { MapPin } from "lucide-react";
import {
  wingAt,
  planFor,
  type Level,
  type MapPoint,
} from "../../domain/layout";
import type { Campus, Place, Summary, Point } from "../../domain/types";
import { Meter, nameOf } from "../summary/Noise";

type Rect = [number, number, number, number];
// The outer ring is context, not an assertion about unmapped floor space.
// Library artwork is a single north-up sheet, even where it spans two wings.
const box = ([x, y, w, h]: Rect) => ({
  left: (x + 65) / 10.3 + "%",
  top: (y + 57) / 8.3 + "%",
  width: w / 10.3 + "%",
  height: h / 8.3 + "%",
});
function fit([x, y, w, h]: Rect, ratio: number): Rect {
  const width = Math.min(w, h * ratio),
    height = width / ratio;
  return [x + (w - width) / 2, y + (h - height) / 2, width, height];
}
export function Plan({
  campus,
  level,
  wing,
  choose,
  locked,
  places,
  summaries,
  selected,
  pick,
  suggesting,
  point,
  setPoint,
}: {
  campus: Campus;
  level: Level;
  wing?: string;
  choose: (id: string) => void;
  locked: boolean;
  places: (Place & { wing: string })[];
  summaries: Summary[];
  selected?: string;
  pick: (id: string) => void;
  suggesting: boolean;
  point?: MapPoint;
  setPoint: (p: MapPoint) => void;
}) {
  const [outside, warn] = useState(false);
  const [images, status] = useState<Record<string, "ready" | "failed">>({});
  const [attempt, retry] = useState(0);
  const library = level.plans.find((f) => f.libraryZones);
  const shared =
    library && new Set(library.libraryZones!.map((z) => z.buildingId)).size > 1;
  const northEnd = library && !shared ? 290 : 223;
  const bounds: Record<string, Rect> = {
    N: [26, 36, 848, northEnd - 36],
    W: [26, northEnd, 178, 549 - northEnd],
    E: [696, northEnd, 178, 549 - northEnd],
    S: [26, 549, 848, 133],
  };
  const wings = campus.buildings.map((b) => ({
    ...b,
    rect: bounds[b.direction],
    plan: planFor(level, b.buildingId),
  }));
  function directionOf(f: Level["plans"][number]) {
    return campus.buildings.find((b) => b.buildingId === f.buildingId)!
      .direction;
  }
  function turned(f: Level["plans"][number]) {
    const [, , width, height] = bounds[directionOf(f)];
    return !f.libraryZones && width < height && f.viewBox[2] > f.viewBox[3];
  }
  const pos = (p: Point, turn: boolean) => ({
    left: (turn ? 1 - p.yNorm : p.xNorm) * 100 + "%",
    top: (turn ? p.xNorm : p.yNorm) * 100 + "%",
  });
  const placing = suggesting && !locked;
  const failed = level.plans.some((f) => images[f.floorId] === "failed");
  const loading = level.plans.some((f) => !images[f.floorId]);
  const zones = level.plans.flatMap((f) =>
    (
      f.libraryZones ?? [
        { buildingId: f.buildingId, left: 0, right: 1, top: 0, bottom: 1 },
      ]
    ).map((z) => ({ ...z, floorId: f.floorId })),
  );
  function movePin(p: MapPoint) {
    const plan = level.plans.find((f) => f.floorId === p.floorId)!;
    const valid = !!wingAt(plan, p);
    warn(!valid);
    if (valid) setPoint(p);
  }
  function center(cycle = false) {
    const i = zones.findIndex(
      (z) =>
        point &&
        z.floorId === point.floorId &&
        point.xNorm >= z.left &&
        point.xNorm <= z.right &&
        point.yNorm >= z.top &&
        point.yNorm <= z.bottom,
    );
    const zone = cycle
      ? zones[(i + 1) % zones.length]
      : (zones.find((z) => z.buildingId === wing) ?? zones[0]);
    return {
      floorId: zone.floorId,
      xNorm: (zone.left + zone.right) / 2,
      yNorm: (zone.top + zone.bottom) / 2,
    };
  }
  return (
    <div className={"plan ringPlan " + (placing ? "placing" : "")}>
      <div className="ring" data-level={level.order}>
        <div
          className="court"
          style={box([204, northEnd, 492, 549 - northEnd])}
        >
          <span>Courtyard</span>
        </div>
        {wings.map((b) => (
          <div
            key={b.direction}
            className={"wingBase " + (!b.plan ? "unmapped" : "")}
            style={box(b.rect)}
          >
            {!b.plan && <span>Map unavailable</span>}
          </div>
        ))}
        {level.plans.map((f) => {
          const [minX, minY, w, h] = f.viewBox;
          const direction = directionOf(f);
          const turn = turned(f);
          const frame = f.libraryZones
            ? fit([0, 0, 900, shared ? 580 : 370], w / h)
            : fit(bounds[direction], turn ? h / w : w / h);
          return (
            <div
              key={f.floorId}
              className={
                "paper " + (f.libraryZones ? "librarySheet" : "demoSheet")
              }
              data-floor={f.floorId}
              style={box(frame)}
            >
              <svg
                viewBox={turn ? `0 0 ${h} ${w}` : f.viewBox.join(" ")}
                aria-label={
                  f.libraryZones
                    ? "Library " + f.label + " · Simplified plan, north up"
                    : "Fictional floor plan"
                }
                role="img"
              >
                <g
                  transform={
                    turn
                      ? `translate(${h} 0) rotate(90) translate(${-minX} ${-minY})`
                      : undefined
                  }
                  onClick={(e) => {
                    if (!placing || images[f.floorId] !== "ready") return;
                    const matrix = e.currentTarget.getScreenCTM();
                    if (!matrix) return;
                    const local = new DOMPoint(
                      e.clientX,
                      e.clientY,
                    ).matrixTransform(matrix.inverse());
                    movePin({
                      floorId: f.floorId,
                      xNorm: (local.x - f.viewBox[0]) / w,
                      yNorm: (local.y - f.viewBox[1]) / h,
                    });
                  }}
                >
                  <image
                    key={attempt}
                    href={f.mapAssetPath}
                    x={f.viewBox[0]}
                    y={f.viewBox[1]}
                    width={w}
                    height={h}
                    onLoad={() =>
                      status((old) => ({ ...old, [f.floorId]: "ready" }))
                    }
                    onError={() =>
                      status((old) => ({ ...old, [f.floorId]: "failed" }))
                    }
                  />
                </g>
              </svg>
              {images[f.floorId] === "ready" &&
                !suggesting &&
                places.map(
                  (p, i) =>
                    p.floorId === f.floorId && (
                      <button
                        key={p.placeId}
                        className="marker"
                        data-across={p.wing !== f.buildingId || undefined}
                        data-spot-wing={p.wing}
                        style={pos(p, turn)}
                        aria-label={p.label + ", " + nameOf(summaries[i])}
                        aria-pressed={selected === p.placeId}
                        onClick={() => pick(p.placeId)}
                      >
                        <Meter value={summaries[i].noiseMedian} />
                        <span>{p.markerLabel ?? p.label}</span>
                      </button>
                    ),
                )}
              {suggesting && point?.floorId === f.floorId && (
                <span className="cross" style={pos(point, turn)}>
                  <MapPin size={32} fill="currentColor" stroke="white" />
                </span>
              )}
            </div>
          );
        })}
        {wings.map((b) => (
          <div
            key={b.buildingId}
            className={"wingZone " + (!b.plan ? "unknown" : "")}
            data-direction={b.direction}
            style={box(b.rect)}
            data-active={wing === b.buildingId}
            onClick={suggesting ? undefined : () => choose(b.buildingId)}
          >
            <button
              aria-label={b.label}
              aria-pressed={wing === b.buildingId}
              disabled={suggesting}
            >
              {b.direction}
            </button>
          </div>
        ))}
      </div>
      {failed ? (
        <button
          className="notice"
          onClick={() => {
            status({});
            retry(attempt + 1);
          }}
        >
          Plan unavailable · Retry
        </button>
      ) : loading ? (
        <span className="notice" role="status">
          Loading plan…
        </span>
      ) : (
        placing && (
          <button
            className="notice"
            aria-live="polite"
            onClick={() => movePin(point ?? center())}
            onKeyDown={(e) => {
              if (e.key === "Home") {
                e.preventDefault();
                movePin(center(true));
                return;
              }
              const shifts: Record<string, number[]> = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowDown: [0, 1],
                ArrowUp: [0, -1],
              };
              let delta = shifts[e.key];
              if (!delta) return;
              e.preventDefault();
              const origin = point ?? center();
              const sheet = level.plans.find(
                (f) => f.floorId === origin.floorId,
              )!;
              if (turned(sheet)) delta = [delta[1], -delta[0]];
              const move = (v: number, d: number) =>
                Math.min(1, Math.max(0, v + d * 0.02));
              movePin({
                ...origin,
                xNorm: move(origin.xNorm, delta[0]),
                yNorm: move(origin.yNorm, delta[1]),
              });
            }}
          >
            {outside
              ? "Outside study area · Try again"
              : point
                ? "Home cycles zones · Arrows move"
                : "Tap the plan or press Enter to place a pin"}
          </button>
        )
      )}
    </div>
  );
}
