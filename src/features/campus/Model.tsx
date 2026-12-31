import type { Campus, Floor } from "../../domain/types";
import { Check } from "lucide-react";

type Box = [number, number, number, number];
type Pt = [number, number, number];
const xy = ([x, y, z]: Pt) => [470 + (x - y) * 0.935, 126 + (x + y) * 0.43 - z];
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
  return (
    <>
      <BoxShape
        box={[x + 6, y + 6, w - 12, d - 12]}
        z={z}
        h={2}
        colors={["#e2e5ee", "#fff", "#f5f6fc"]}
      />
      <BoxShape
        box={[x + 16, y + 17, w * 0.55, d * 0.37]}
        z={z + 2}
        h={10}
        colors={white}
      />
      {range(6).map((i) => (
        <BoxShape
          key={i}
          box={[x + 21 + i * w * 0.082, y + 21, w * 0.065, d * 0.29]}
          z={z + 12}
          h={2}
          colors={["#a9bdd0", "#91a6bc", "#6a809f"]}
        />
      ))}
      <BoxShape
        box={[x + w * 0.76, y + 16, w * 0.13, d * 0.6]}
        z={z + 2}
        h={4}
        colors={turf}
      />
      {range(4).map((i) => (
        <Tree
          key={i}
          p={[x + w * 0.82, y + 23 + i * d * 0.14, z + 6]}
          i={index + i}
        />
      ))}
      {index % 2 === 0 ? (
        <>
          {range(3).map((i) => (
            <BoxShape
              key={i}
              box={[x + 15, y + d - 24 - i * 9, w * 0.48, 5]}
              z={z + 2}
              h={3}
              colors={white}
            />
          ))}
        </>
      ) : (
        <BoxShape
          box={[x + 15, y + d - 32, w * 0.54, 19]}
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
// Four independent pads around a pocket garden. Geometry is illustrative.
const pads: Box[] = [
  [43, 252, 159, 147],
  [41, 53, 173, 109],
  [273, 50, 139, 160],
  [265, 289, 168, 117],
];
const grove: Pt[] = [
  [28, 204, 4],
  [51, 202, 4],
  [76, 200, 4],
  [102, 191, 4],
  [155, 199, 4],
  [240, 58, 4],
  [237, 81, 4],
  [432, 120, 4],
  [447, 145, 4],
  [437, 167, 4],
  [195, 234, 4],
  [226, 209, 4],
  [258, 222, 4],
  [206, 261, 4],
  [252, 263, 4],
  [308, 246, 4],
  [360, 235, 4],
  [397, 246, 4],
  [423, 236, 4],
  [42, 418, 4],
  [77, 432, 4],
  [127, 421, 4],
  [159, 427, 4],
  [221, 355, 4],
  [231, 385, 4],
  [197, 434, 4],
  [361, 431, 4],
  [392, 439, 4],
  [422, 429, 4],
];
export function Model({
  preview,
  campus,
  current,
  choose,
  open,
}: {
  preview?: string;
  campus: Campus;
  current: Floor;
  choose: (id: string) => void;
  open: (f: Floor) => void;
}) {
  const buildings = campus.buildings.map((b, index) => {
    const box = pads[index],
      floors = campus.floors
        .filter((f) => f.buildingId === b.buildingId)
        .reverse();
    const [x, y, w, d] = box;
    const [left, top] = xy([x + w / 2, y + d / 2, floors.length * 31 + 65]);
    return {
      ...b,
      index,
      box,
      floors,
      left,
      top,
      active: b.buildingId === current.buildingId,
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
        {(
          [
            [14, 18, 206, 151],
            [264, 17, 191, 201],
            [17, 242, 195, 203],
            [257, 277, 194, 164],
            [61, 185, 90, 22],
            [316, 228, 119, 27],
          ] as Box[]
        ).map((b, i) => (
          <BoxShape key={i} box={b} z={3} h={2} colors={turf} />
        ))}
        <ellipse cx="470" cy="324" rx="86" ry="39" fill="#e0e4ef" />
        <ellipse cx="470" cy="321" rx="72" ry="32" fill="white" />
        <ellipse cx="470" cy="320" rx="62" ry="27" fill="#b4d9df" />
        {grove.slice(0, 10).map((p, i) => (
          <Tree key={i} p={p} i={i} />
        ))}
        {[1, 2, 0, 3].map((id) => {
          const { index, box, floors, active, buildingId } = buildings[id];
          const [x, y, w, d] = box;
          return (
            <g key={buildingId}>
              {id === 0 &&
                grove.slice(10, 19).map((p, i) => <Tree key={i} p={p} i={i} />)}
              <polygon
                points={surface([x + 7, y - 5, w + 13, d + 12], 4)}
                fill="#34376f"
                opacity=".23"
                filter="url(#blur)"
              />
              <BoxShape
                box={[x - 7, y - 7, w + 14, d + 14]}
                z={5}
                h={6}
                colors={white}
              />
              {floors.map((f, i) => {
                const selected = f.floorId === current.floorId;
                const lift = active
                  ? i > floors.indexOf(current)
                    ? 28
                    : selected
                      ? 14
                      : 0
                  : 0;
                return (
                  <g
                    className={
                      "slice " +
                      (selected ? "chosen" : "") +
                      (preview === f.floorId ? " preview" : "")
                    }
                    style={{ translate: "0 " + -lift + "px" }}
                    key={f.floorId}
                    onClick={() => (active ? open(f) : choose(buildingId))}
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
            </g>
          );
        })}
        {grove.slice(19).map((p, i) => (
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
            top: (b.top - (b.active ? 26 : 0)) / 6.1 + "%",
          }}
          aria-pressed={b.active}
          onClick={() => choose(b.buildingId)}
        >
          {b.active && <Check size={15} />}
          {b.label}
        </button>
      ))}
    </div>
  );
}
