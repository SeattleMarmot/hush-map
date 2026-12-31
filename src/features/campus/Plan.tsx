import { mapUrl } from "../../services/assets";
import { useState } from "react";
import {
  footprint,
  labelPoints,
  westBeyondLibrary,
  type Wing,
} from "./footprint";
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
const position = ([x, y]: [number, number]) => ({
  left: (x + 62) / 10.24 + "%",
  top: (y + 50) / 9.6 + "%",
});
const box = ([x, y, w, h]: Rect) => ({
  ...position([x, y]),
  width: w / 10.24 + "%",
  height: h / 9.6 + "%",
});
function fit([x, y, w, h]: Rect, ratio: number): Rect {
  const width = Math.min(w, h * ratio),
    height = width / ratio;
  return [x + (w - width) / 2, y + (h - height) / 2, width, height];
}
export function Plan({
  blind = false,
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
  blind?: boolean;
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
  const outline = footprint(...level.plans.map((f) => f.floorId));
  // Content frames are independent of the silhouette and its focus overlay.
  const bounds: Record<Wing, Rect> = {
    N: [183, 41, 490, 138],
    W: [46, 295, 138, 230],
    E: [710, 215, 161, 295],
    S: [385, 609, 230, 100],
  };
  const wings = campus.buildings.map((b) => ({
    ...b,
    points: outline[b.direction].join(" "),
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
        <svg
          className="siteOutline"
          viewBox="-62 -50 1024 960"
          aria-hidden="true"
        >
          <defs>
            <pattern
              id="lawn"
              width="96"
              height="10"
              patternUnits="userSpaceOnUse"
            >
              <rect width="96" height="10" fill="#e6efe7" />
              <rect width="48" height="10" fill="#eef5ee" />
            </pattern>
          </defs>
          <polygon points="153,144 730,144 730,539 153,682" fill="url(#lawn)" />
          <polygon
            points="204,214 686,214 686,510 204,628"
            fill="none"
            stroke="#fafbf8"
            strokeWidth="12"
          />
          {wings.map((b) => (
            <polygon
              key={b.direction}
              className={"wingBase " + (!b.plan ? "unmapped" : "")}
              points={b.points}
            />
          ))}
          {library?.floorId === "library-5" && (
            <polygon points={westBeyondLibrary.join(" ")} fill="#d5d9e5" />
          )}
        </svg>
        <span className="court">Courtyard</span>
        {level.plans.map((f) => {
          const [minX, minY, w, h] = f.viewBox;
          const direction = directionOf(f);
          const turn = turned(f);
          const frame = f.libraryZones
            ? fit([26, 10, 684, (shared ? 580 : 370) * 0.76], w / h)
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
                    href={mapUrl(f.mapAssetPath)}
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
                        data-left-label={
                          (f.libraryZones &&
                            p.xNorm < 0.2 &&
                            p.wing === f.buildingId) ||
                          undefined
                        }
                        data-spot-wing={p.wing}
                        style={pos(p, turn)}
                        aria-label={
                          blind
                            ? p.label
                            : p.label + ", " + nameOf(summaries[i])
                        }
                        aria-pressed={selected === p.placeId}
                        onClick={() => pick(p.placeId)}
                      >
                        {blind ? (
                          <span className="neutralPin">
                            <MapPin size={16} />
                          </span>
                        ) : (
                          <Meter value={summaries[i].noiseMedian} />
                        )}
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
        <svg
          className="siteOverlay"
          viewBox="-62 -50 1024 960"
          aria-hidden="true"
        >
          {wings.map((b) => (
            <polygon
              key={b.direction}
              className={"wingZone " + (!b.plan ? "unknown" : "")}
              points={b.points}
              data-direction={b.direction}
              data-active={wing === b.buildingId}
              data-dim={!!wing && wing !== b.buildingId}
              onClick={suggesting ? undefined : () => choose(b.buildingId)}
            />
          ))}
        </svg>
        {wings.map((b) => (
          <button
            key={b.direction}
            className="wingKey"
            style={position(labelPoints[b.direction])}
            aria-label={b.label}
            aria-pressed={wing === b.buildingId}
            disabled={suggesting}
            onClick={() => choose(b.buildingId)}
          >
            {b.direction}
          </button>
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
