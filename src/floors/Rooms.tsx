import { project } from "./levels";
import type { Drawing, Details } from "./geometry";

const keys = {
  room: ["房间", "#fae8d4"],
  partition: ["未标号分区", "#e9e8e5"],
  area: ["开放或未细分", "#e5f1ed"],
  stairs: ["楼梯", "#a8dcca"],
  lift: ["电梯", "#d9cefa"],
  wc: ["卫生间", "#a9ddf6"],
  blue: ["用途待核实", "#c4e6f9"],
  unknown: ["蓝块待核实", "#dcebf6"],
};
export const openAreaFill = keys.area[1];
type Kind = keyof typeof keys;
function mark(kind: Kind) {
  if (kind === "stairs")
    return (
      <path
        d="M-8 6H-3V1H2V-4H7"
        fill="none"
        stroke="#165d4e"
        strokeWidth="2.1"
      />
    );
  if (kind === "lift")
    return (
      <path
        d="M-4 6V-6m-3 4 3-4 3 4M4 -6V6M1 2l3 4 3-4"
        fill="none"
        stroke="#523987"
        strokeWidth="1.8"
      />
    );
  if (kind === "wc" || kind === "blue" || kind === "unknown")
    return (
      <text fontSize={kind === "unknown" ? 14 : 9.8} y="3.4" fill="#17486d">
        {kind === "wc" ? "WC" : "?"}
      </text>
    );
}
const font = {
  fontFamily: "Arial, sans-serif",
  textAnchor: "middle",
  fontWeight: 600,
} as const;
export function Legend({ data }: { data: Details }) {
  return (
    <div className="roomLegend">
      <h2>
        图例 <small>{data.items.filter((x) => x.label).length} 处编号</small>
      </h2>
      <ul>
        {(Object.keys(keys) as Kind[]).map(
          (k) =>
            (k === "area" || data.items.some((p) => p.kind === k)) && (
              <li key={k}>
                <svg aria-hidden="true" viewBox="-13 -10 26 20" {...font}>
                  <rect
                    x="-12"
                    y="-9"
                    width="24"
                    height="18"
                    rx="4"
                    fill={keys[k][1]}
                    stroke="#585362"
                    strokeDasharray={
                      k === "blue" || k === "unknown" ? "3 2" : undefined
                    }
                  />
                  {mark(k)}
                </svg>
                {keys[k][0]}
              </li>
            ),
        )}
      </ul>
    </div>
  );
}
export function Rooms({
  drawing: d,
  data,
  body,
  standalone,
}: {
  drawing: Drawing;
  data: Details;
  body: string;
  standalone: boolean;
}) {
  const entries = data.items.map((item, index) => {
    const points = item.outline.map((p) =>
      project(p, d.width, d.height).map((n) => +n.toFixed(3)),
    );
    const span = (i: number) => {
      const arr = points.map((p) => p[i]);
      return Math.max(...arr) - Math.min(...arr);
    };
    const [x, y] = item.at
      ? project(item.at, d.width, d.height)
      : [0, 1].map((i) => points.reduce((s, p) => s + p[i], 0) / points.length);
    const width = span(0),
      height = span(1);
    // Fit the label to the section through its anchor, including oblique walls
    // and concave rooms whose bounding box is much wider than the label area.
    const clearance = (row: number) =>
      Math.min(
        width / 2,
        ...points.flatMap(([a, b], index) => {
          const [c, e] = points[(index + 1) % points.length];
          return b > row !== e > row
            ? [Math.abs(x - (a + ((c - a) * (row - b)) / (e - b)))]
            : [];
        }),
      );
    const factor = Math.max(4, item.label?.length ?? 4) * 0.69;
    const initial = Math.min(15, height * 0.49, (2 * clearance(y)) / factor);
    const size = Math.min(
      initial,
      (2 * clearance(y - initial * 0.38)) / factor,
      (2 * clearance(y + initial * 0.38)) / factor,
      15,
      Math.max(
        4,
        (width - 0.17 * height) / (Math.max(4, item.label?.length ?? 4) * 0.69),
      ),
      height * 0.49,
    );
    const m = Math.min(1.6, width / 24, height / 21);
    return { ...item, index, points: points.join(" "), x, y, size, m };
  });
  return (
    <g data-rooms={data.floorId} {...font}>
      <defs>
        <clipPath id="floor-body">
          <path d={body} clipRule="evenodd" />
        </clipPath>
      </defs>
      {[false, true].map((stairs) => {
        const group = entries.filter((p) => (p.kind === "stairs") === stairs);
        return (
          <g
            key={String(stairs)}
            clipPath={stairs ? undefined : "url(#floor-body)"}
          >
            {group.map(({ kind, label, points, index }, i) => (
              <polygon
                key={i}
                data-space={kind}
                data-item={standalone ? undefined : index}
                points={points}
                fill={keys[kind][1]}
                stroke={kind === "area" ? "none" : "#585362"}
                strokeWidth={standalone ? 1.55 : 0.8}
                vectorEffect={standalone ? undefined : "non-scaling-stroke"}
                strokeDasharray={
                  kind === "blue" || kind === "unknown" ? "3 2" : undefined
                }
              >
                <title>{label ?? keys[kind][0]}</title>
              </polygon>
            ))}
            {group.map(({ kind, x, y, m, size, label }, i) =>
              label ? (
                <text
                  key={i}
                  data-room={label}
                  pointerEvents="none"
                  x={x}
                  y={y + size * 0.34}
                  fill="#24222a"
                  fontSize={size}
                >
                  {label}
                </text>
              ) : (
                mark(kind) && (
                  <g
                    key={i}
                    data-symbol=""
                    pointerEvents="none"
                    transform={`translate(${x} ${y}) scale(${m})`}
                  >
                    {mark(kind)}
                  </g>
                )
              ),
            )}
          </g>
        );
      })}
    </g>
  );
}
