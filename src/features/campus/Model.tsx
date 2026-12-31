import type { Campus } from "../../domain/types";
import { floorsFor, type Level } from "../../domain/layout";

import { footprint, type Outline, type Vertex, type Wing } from "./footprint";

// Project the same north-up vertices as the floor view. East recedes to
// the right, and the sloping south edge faces the viewer.
type Pt = [number, number, number];
const xy = ([x, y, z]: Pt) => [
  28 + (x + y) * 0.55,
  341 + (y - x) * 0.282 - z * 0.6,
];
function surface(outline: Outline, z: number) {
  return outline.map(([x, y]) => xy([x, y, z]).join(",")).join(" ");
}
function rect(x: number, y: number, w: number, h: number, slope = 0): Outline {
  return [
    [x, y],
    [x + w, y + slope * w],
    [x + w, y + h + slope * w],
    [x, y + h],
  ];
}

function Slab({
  outline,
  z,
  h,
  colors,
  frames,
}: {
  outline: Outline;
  z: number;
  h: number;
  colors: string[];
  frames?: string;
}) {
  return (
    <>
      {outline.map(([x, y], i) => {
        const [u, v] = outline[(i + 1) % outline.length];
        const dx = u - x,
          dy = v - y;
        if (dx + dy >= 0) return null;
        const n = Math.ceil(Math.hypot(dx, dy) / 28);
        const side = [
          xy([x, y, z]),
          xy([u, v, z]),
          xy([u, v, z + h]),
          xy([x, y, z + h]),
        ];
        return (
          <g key={i}>
            <polygon
              points={side.join(" ")}
              fill={colors[Math.abs(dx) > Math.abs(dy) ? 1 : 2]}
            />
            {frames &&
              range(n).map((k) => {
                const [a, b] = xy([x + (k * dx) / n, y + (k * dy) / n, z]);
                return (
                  <line
                    key={k}
                    x1={a}
                    y1={b}
                    x2={a}
                    y2={b - 0.6 * h}
                    stroke={frames}
                    strokeWidth={k % 4 === 0 ? 3.2 : 1.45}
                  />
                );
              })}
          </g>
        );
      })}
      <polygon points={surface(outline, z + h)} fill={colors[0]} />
    </>
  );
}
const white = ["#fffefa", "#e4e5ed", "#b4bbd0"];
const violet = ["#b8a5ff", "#7555ed", "#5335c2"];
const turf = ["#c6dcc2", "#a0beb1", "#82a69d"];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
function Tree({ p, i }: { p: Pt; i: number }) {
  const [x, y] = xy(p);
  const palette =
    i % 4 === 0
      ? ["#aa9ed8", "#c7bbec"]
      : i % 3
        ? ["#6f9e93", "#a6cbb1"]
        : ["#8fb091", "#c1d49e"];
  return (
    <g transform={`translate(${x} ${y}) scale(${0.64 + (i % 5) * 0.09})`}>
      <ellipse cx="5" cy="-1" rx="16" ry="6" fill="#545781" opacity=".15" />
      <path stroke="#747878" strokeWidth="3" d="M0 0V-24" />
      <ellipse cy="-24" rx="13" ry="19" fill={palette[0]} />
      <ellipse cy="-27" cx="-3" rx="10" ry="15" fill={palette[1]} />
      <ellipse cy="-32" cx="-6" rx="6" ry="8" fill="white" opacity=".18" />
    </g>
  );
}

// Roof strips follow the long axis of each wing, including the angled south.
const roofAxes: Record<Wing, [number, number, number, number]> = {
  N: [189, 93, 384, 0],
  E: [739, 216, 275, 0],
  S: [253, 660, 541, -0.245],
  W: [76, 236, 473, 0],
};
function Roof({ direction, z }: { direction: Wing; z: number }) {
  const [x, y, length, slope] = roofAxes[direction];
  const along = (a: number, b: number): Vertex =>
    direction === "W" || direction === "E"
      ? [x + b, y + a]
      : [x + a, y + b + slope * a];
  const strip = (a: number, b: number, w: number, h: number): Outline => {
    const pts = [
      along(a, b),
      along(a + w, b),
      along(a + w, b + h),
      along(a, b + h),
    ];
    return direction === "W" || direction === "E" ? pts.reverse() : pts;
  };
  return (
    <g pointerEvents="none">
      <Slab
        outline={strip(0, 0, length * 0.57, 49)}
        z={z}
        h={7}
        colors={["#e2e7f1", "#adb4c6", "#92a0b6"]}
      />
      {range(7).map((i) => (
        <polygon
          key={i}
          points={surface(
            strip(length * (0.012 + i * 0.079), 6, length * 0.065, 37),
            z + 8,
          )}
          fill="#a0b8d0"
          stroke="#fff"
          strokeWidth="2"
        />
      ))}
      <Slab
        outline={strip(length * 0.61, 0, length * 0.39, 55)}
        z={z}
        h={5}
        colors={turf}
      />
      {range(4).map((i) => (
        <Tree
          key={i}
          p={[...along(length * (0.66 + i * 0.095), 27), z + 5]}
          i={i}
        />
      ))}
    </g>
  );
}
function Storey({
  outline,
  z,
  selected,
  direction,
  top,
}: {
  outline: Outline;
  z: number;
  selected: boolean;
  direction: Wing;
  top: boolean;
}) {
  const slab = selected ? violet : white;
  const glass = selected
    ? ["#9680f7", "#a99af7", "#7962d9"]
    : ["#8798b0", "url(#sky)", "url(#shade)"];
  return (
    <>
      <Slab outline={outline} z={z} h={6} colors={slab} />
      <Slab
        outline={outline}
        z={z + 6}
        h={20}
        colors={glass}
        frames={slab[0]}
      />
      <Slab outline={outline} z={z + 26} h={5} colors={slab} />
      {top && <Roof direction={direction} z={z + 31} />}
    </>
  );
}

const base: Outline = [
  [0, 0],
  [915, 0],
  [915, 690],
  [0, 915],
];
const garden: Outline = [
  [216, 213],
  [669, 213],
  [669, 491],
  [216, 602],
];
const trees: Vertex[] = [
  [211, 300],
  [210, 391],
  [219, 465],
  [310, 229],
  [352, 231],
  [493, 236],
  [611, 234],
  [676, 303],
  [672, 380],
  [637, 487],
  [492, 528],
  [420, 556],
  [287, 582],
];
const label: Record<Wing, Vertex> = {
  N: [324, 120],
  E: [796, 300],
  S: [583, 631],
  W: [104, 492],
};
export function Model({
  preview,
  featured,
  campus,
  current,
  wing,
  choose,
}: {
  preview?: number;
  featured?: { label: string; floor: string; open: () => void };
  campus: Campus;
  current?: Level;
  wing?: string;
  choose: (id: string) => void;
}) {
  const buildings = campus.buildings.map((b) => {
    const index = ["N", "E", "S", "W"].indexOf(b.direction);

    const floors = floorsFor(campus, b.buildingId).reverse();
    const [left, top] = xy([...label[b.direction], floors.length * 31 + 32]);
    return { ...b, index, floors, left, top, active: b.buildingId === wing };
  });
  return (
    <div className="model">
      <svg viewBox="0 0 940 610" aria-hidden="true">
        <defs>
          {["sky", "shade"].map((id, i) => (
            <linearGradient id={id} key={id} x2="0" y2="1">
              <stop stopColor={i ? "#586889" : "#8198b5"} />
              <stop offset="1" stopColor={i ? "#9eafc5" : "#d6e8ed"} />
            </linearGradient>
          ))}
          <filter id="blur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="12" />
          </filter>
        </defs>

        <polygon
          points={surface(base, -23)}
          fill="#4f518f"
          opacity=".24"
          filter="url(#blur)"
        />
        <Slab
          outline={base}
          z={-15}
          h={9}
          colors={["#d1d7eb", "#c6cee7", "#abb5d4"]}
        />
        <Slab
          outline={base}
          z={-6}
          h={17}
          colors={["#fbfaf6", "#e6eaf7", "#cdd3eb"]}
        />
        <Slab outline={garden} z={11} h={3} colors={turf} />
        {range(6).map((i) => (
          <polygon
            key={i}
            points={surface(rect(220 + i * 74, 219, 37, 375 - i * 18), 14)}
            fill="#b6d3b1"
          />
        ))}
        {trees.map(([x, y], i) => (
          <Tree key={i} p={[x, y, 14]} i={i} />
        ))}
        {[1, 0, 2, 3].map((id) => {
          const { direction, floors, active, buildingId } = buildings.find(
            (b) => b.index === id,
          )!;
          const at = floors.findIndex((f) => f.sortOrder === current?.order);
          return (
            <g
              key={buildingId}
              data-direction={direction}
              className={active ? "focusedWing" : wing ? "mutedWing" : ""}
            >
              {floors.map((f, i) => {
                const selected = i === at && (!wing || active);
                const lift = at < 0 ? 0 : i > at ? 32 : i === at ? 11 : 0;
                const outline = footprint(f.floorId)[direction];
                return (
                  <g
                    className={
                      "slice " +
                      (selected ? "chosen" : "") +
                      (preview === f.sortOrder ? " preview" : "")
                    }
                    style={{ translate: "0 " + -lift + "px" }}
                    key={f.floorId}
                    data-floor={f.floorId}
                    onClick={() => choose(buildingId)}
                  >
                    <Storey
                      outline={outline}
                      direction={direction}
                      z={11 + i * 31}
                      selected={selected}
                      top={i === floors.length - 1}
                    />
                  </g>
                );
              })}
              {current && active && at < 0 && (
                <polygon
                  pointerEvents="none"
                  points={surface(
                    footprint(floors[floors.length - 1].floorId)[direction],
                    11 + 31 * floors.length + 3,
                  )}
                  fill="#7450db28"
                  stroke="#6842df"
                  strokeWidth="4"
                />
              )}
            </g>
          );
        })}
        <g pointerEvents="none">
          {range(14).map((i) => (
            <Tree key={i} p={[64 + i * 60, 879 - i * 14.7, 11]} i={i} />
          ))}
          {range(7).map((i) => (
            <Tree key={i} p={[12, 109 + i * 93, 11]} i={i + 2} />
          ))}
        </g>
      </svg>
      {buildings.map((b) => (
        <button
          key={b.buildingId}
          className={b.active && featured ? "pinLabel featured" : "pinLabel"}
          data-pad={b.index}
          style={{
            left: b.left / 9.4 + "%",
            top:
              (b.top -
                (b.floors.some((f) => f.sortOrder === current?.order)
                  ? 22
                  : 0)) /
                6.1 +
              "%",
          }}
          aria-label={b.active && featured ? "View " + featured.label : b.label}
          aria-pressed={b.active}
          onClick={() =>
            b.active && featured ? featured.open() : choose(b.buildingId)
          }
        >
          {b.active && featured ? (
            <>
              <strong>{featured.floor}</strong>
              {featured.label}
            </>
          ) : (
            <>
              <strong>{b.direction}</strong> {b.label.replace(" Hall", "")}
            </>
          )}
        </button>
      ))}
    </div>
  );
}
