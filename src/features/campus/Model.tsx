import type { Campus } from "../../domain/types";
import { floorsFor, type Level } from "../../domain/layout";

type Box = [number, number, number, number];
type Pt = [number, number, number];
const xy = ([x, y, z]: Pt) => [
  470 + (x - y) * 0.935,
  90 + (x + y) * 0.53 - z * 0.6,
];
function face(...points: Pt[]) {
  return points.map((p) => xy(p).join(",")).join(" ");
}
function surface([x, y, w, d]: Box, z: number) {
  return face([x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]);
}
function BoxShape({
  box,
  z,
  h,
  colors,
}: {
  box: Box;
  z: number;
  h: number;
  colors: string[];
}) {
  const [x, y, w, d] = box;
  return (
    <>
      <polygon
        points={face(
          [x, y + d, z],
          [x + w, y + d, z],
          [x + w, y + d, z + h],
          [x, y + d, z + h],
        )}
        fill={colors[1]}
      />
      <polygon
        points={face(
          [x + w, y, z],
          [x + w, y + d, z],
          [x + w, y + d, z + h],
          [x + w, y, z + h],
        )}
        fill={colors[2]}
      />
      <polygon points={surface(box, z + h)} fill={colors[0]} />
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
function Roof({ box, z, index }: { box: Box; z: number; index: number }) {
  const [x, y, w, d] = box;
  // Keep the roof garden and skylights along the length of each wing.
  if (d > w)
    return (
      <g transform="translate(940 0) scale(-1 1)">
        <Roof box={[y, x, d, w]} z={z} index={index} />
      </g>
    );
  return (
    <>
      <BoxShape
        box={[x + 6, y + 6, w - 12, d - 12]}
        z={z}
        h={2}
        colors={["#e2e5ee", "#fff", "#f5f6fc"]}
      />
      <BoxShape
        box={[x + 16, y + 10, w * 0.55, d * 0.37]}
        z={z + 2}
        h={10}
        colors={white}
      />
      {range(6).map((i) => (
        <BoxShape
          key={i}
          box={[x + 21 + i * w * 0.082, y + 13, w * 0.065, d * 0.29]}
          z={z + 12}
          h={2}
          colors={["#a9bdd0", "#91a6bc", "#6a809f"]}
        />
      ))}
      <BoxShape
        box={[x + w * 0.66, y + 19, w * 0.29, d * 0.48]}
        z={z + 2}
        h={4}
        colors={turf}
      />
      {range(4).map((i) => (
        <Tree
          key={i}
          p={[x + w * (0.697 + i * 0.072), y + d * 0.49, z + 6]}
          i={index + i}
        />
      ))}
      {index % 2 === 0 ? (
        <>
          {range(3).map((i) => (
            <BoxShape
              key={i}
              box={[x + 15, y + d - 11 - i * 7, w * 0.48, 5]}
              z={z + 2}
              h={3}
              colors={white}
            />
          ))}
        </>
      ) : (
        <BoxShape
          box={[x + 15, y + d - 26, w * 0.54, 15]}
          z={z + 2}
          h={5}
          colors={turf}
        />
      )}
    </>
  );
}
function Storey({
  box,
  z,
  selected,
  index,
  top,
}: {
  box: Box;
  z: number;
  selected: boolean;
  index: number;
  top: boolean;
}) {
  const [x, y, w, d] = box;
  const slab = selected ? violet : white;
  const glass = selected
    ? ["#9680f7", "#a99af7", "#7962d9"]
    : ["#8798b0", "url(#sky)", "url(#shade)"];
  return (
    <>
      <BoxShape box={box} z={z} h={7} colors={slab} />
      <BoxShape
        box={[x + 4, y + 4, w - 8, d - 8]}
        z={z + 7}
        h={20}
        colors={glass}
      />
      {range(13).map((i) => (
        <g key={i}>
          <BoxShape
            box={[
              x + 4 + (i * (w - 11)) / 12,
              y + d - 5,
              i % 4 === 0 ? 4 : 1.5,
              4,
            ]}
            z={z + 7}
            h={20}
            colors={slab}
          />
          <BoxShape
            box={[
              x + w - 5,
              y + 4 + (i * (d - 11)) / 12,
              4,
              i % 4 === 0 ? 4 : 1.5,
            ]}
            z={z + 7}
            h={20}
            colors={slab}
          />
        </g>
      ))}
      <BoxShape box={box} z={z + 27} h={4} colors={slab} />
      {top && <Roof box={box} z={z + 31} index={index} />}
    </>
  );
}
// Conceptual pinwheel around a shared court. The links imply continuity
// only and carry no floor, entrance or navigation information.
const wings: Box[] = [
  [40, 152, 76, 278],
  [40, 40, 278, 76],
  [354, 40, 76, 278],
  [152, 354, 278, 76],
];
const links: Box[][] = [
  [[48, 116, 60, 36]],
  [],
  [[318, 48, 36, 60]],
  [
    [116, 362, 36, 60],
    [362, 318, 60, 36],
  ],
];
function Link({ box }: { box: Box }) {
  const [x, y, w, d] = box;
  return (
    <g pointerEvents="none">
      <BoxShape box={box} z={11} h={5} colors={white} />
      <BoxShape
        box={box}
        z={16}
        h={51}
        colors={["#b4d1db", "url(#sky)", "url(#shade)"]}
      />
      {range(5).map((i) => (
        <g key={i}>
          <BoxShape
            box={[x + (i * (w - 2)) / 4, y + d - 2, 2, 2]}
            z={16}
            h={51}
            colors={white}
          />
          <BoxShape
            box={[x + w - 2, y + (i * (d - 2)) / 4, 2, 2]}
            z={16}
            h={51}
            colors={white}
          />
        </g>
      ))}
      <BoxShape box={box} z={67} h={6} colors={white} />
      <polygon
        points={surface([x + 4, y + 4, w - 8, d - 8], 73)}
        fill="#ced9e8"
      />
    </g>
  );
}
const garden: Pt[] = [
  [140, 147, 16],
  [167, 141, 16],
  [209, 141, 16],
  [285, 146, 16],
  [321, 159, 16],
  [143, 203, 16],
  [143, 251, 16],
  [151, 285, 16],
  [313, 194, 16],
  [325, 246, 16],
  [197, 289, 16],
  [268, 264, 16],
  [292, 278, 16],
];
const grove: Pt[] = [
  [24, 358, 5],
  [23, 389, 5],
  [37, 449, 5],
  [74, 450, 5],
  [98, 448, 5],
  [171, 450, 5],
  [207, 450, 5],
  [299, 450, 5],
  [329, 449, 5],
  [404, 448, 5],
  [446, 404, 5],
  [446, 379, 5],
  [446, 302, 5],
  [446, 231, 5],
  [448, 207, 5],
  [446, 136, 5],
  [446, 105, 5],
  [448, 63, 5],
];
export function Model({
  preview,
  campus,
  current,
  wing,
  choose,
}: {
  preview?: number;
  campus: Campus;
  current: Level;
  wing?: string;
  choose: (id: string) => void;
}) {
  const buildings = campus.buildings.map((b) => {
    const index = ["N", "E", "S", "W"].indexOf(b.direction);
    const box = wings[index],
      floors = floorsFor(campus, b.buildingId).reverse();
    const [x, y, w, d] = box;
    const [left, top] = xy([
      x + w * [0.5, 0.74, 0.5, 0.34][index],
      y + d * [0.61, 0.5, 0.56, 0.83][index],
      floors.length * 31 + [54, 70, 37, -60][index],
    ]);
    return {
      ...b,
      index,
      box,
      floors,
      left,
      top,
      active: b.buildingId === wing,
    };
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
          points={surface([0, 0, 470, 470], -23)}
          fill="#4f518f"
          opacity=".24"
          filter="url(#blur)"
        />
        <BoxShape
          box={[0, 0, 470, 470]}
          z={-15}
          h={9}
          colors={["#d1d7eb", "#c6cee7", "#abb5d4"]}
        />
        <BoxShape
          box={[0, 0, 470, 470]}
          z={-6}
          h={9}
          colors={["#f9faff", "#e6eaf7", "#cdd3eb"]}
        />
        {range(19).map((i) => (
          <g key={i} stroke="#e7e9f3" strokeWidth="1">
            <polyline points={face([i * 25, 0, 3], [i * 25, 470, 3])} />
            <polyline points={face([0, i * 25, 3], [470, i * 25, 3])} />
          </g>
        ))}
        <BoxShape box={[18, 18, 434, 434]} z={3} h={2} colors={turf} />
        <BoxShape box={[33, 33, 404, 404]} z={5} h={6} colors={white} />
        <BoxShape
          box={[116, 116, 238, 238]}
          z={11}
          h={1}
          colors={["#e4e6ee", "#fff", "#fff"]}
        />
        <BoxShape box={[132, 132, 206, 206]} z={12} h={2} colors={white} />
        <BoxShape box={[153, 153, 159, 159]} z={14} h={2} colors={turf} />
        {range(6).map((i) => (
          <polygon
            key={i}
            points={surface([153 + i * 26.5, 153, 13.25, 159], 16)}
            fill="#b6d3b1"
          />
        ))}
        {garden.map((p, i) => (
          <Tree key={i} p={p} i={i} />
        ))}
        {[1, 2, 0, 3].map((id) => {
          const { index, box, floors, active, buildingId } = buildings.find(
            (b) => b.index === id,
          )!;
          return (
            <g
              key={buildingId}
              data-direction={
                campus.buildings.find((b) => b.buildingId === buildingId)
                  ?.direction
              }
              className={active ? "focusedWing" : ""}
            >
              {links[id].map((bridge, i) => (
                <Link key={i} box={bridge} />
              ))}
              {floors.map((f, i) => {
                const onLevel = f.sortOrder === current.order;
                const selected = onLevel && (!wing || active);
                const at = floors.findIndex(
                  (layer) => layer.sortOrder === current.order,
                );
                const lift = at >= 0 ? (i > at ? 22 : onLevel ? 11 : 0) : 0;
                return (
                  <g
                    className={
                      "slice " +
                      (selected ? "chosen" : "") +
                      (preview === f.sortOrder ? " preview" : "")
                    }
                    style={{ translate: "0 " + -lift + "px" }}
                    key={f.floorId}
                    onClick={() => choose(buildingId)}
                  >
                    <Storey
                      box={box}
                      z={11 + i * 31}
                      selected={selected}
                      index={index}
                      top={i === floors.length - 1}
                    />
                  </g>
                );
              })}
              {active && !floors.some((f) => f.sortOrder === current.order) && (
                <polygon
                  pointerEvents="none"
                  points={surface(box, 11 + 31 * floors.length + 3)}
                  fill="#7450db28"
                  stroke="#6842df"
                  strokeWidth="4"
                  strokeDasharray="9 5"
                />
              )}
            </g>
          );
        })}
        {grove.map((p, i) => (
          <Tree key={i} p={p} i={i} />
        ))}
      </svg>
      {buildings.map((b) => (
        <button
          key={b.buildingId}
          className="pinLabel"
          data-pad={b.index}
          style={{
            left: b.left / 9.4 + "%",
            top:
              (b.top -
                (b.floors.some((f) => f.sortOrder === current.order)
                  ? 22
                  : 0)) /
                6.1 +
              "%",
          }}
          aria-label={b.label}
          aria-pressed={b.active}
          onClick={() => choose(b.buildingId)}
        >
          <strong>{b.direction}</strong> {b.label.replace(" Hall", "")}
        </button>
      ))}
    </div>
  );
}
