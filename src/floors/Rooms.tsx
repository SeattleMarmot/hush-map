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
const inactive = "#d7dbe3";
const confirmedRoom = "#b8d5ff";
const colors = { stairs: "#16795f", lift: "#6746bd", wc: "#176d9e" };
export const restrictedFill = inactive;
export const meetingFill = confirmedRoom;
function Badge({ kind }: { kind: keyof typeof colors }) {
  return (
    <g
      className="facilityBadge"
      fill="none"
      stroke="white"
      strokeWidth="1.9"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <rect
        x="-10"
        y="-10"
        width="20"
        height="20"
        rx="5"
        fill={colors[kind]}
        strokeWidth="1.4"
      />
      {kind === "stairs" ? (
        <path d="M-6 5H-2V1H2V-3H6" />
      ) : kind === "lift" ? (
        <path d="M-3.5 5V-5m-2.5 3 2.5-3 2.5 3M3.5 -5V5m-2.5-3 2.5 3 2.5-3" />
      ) : (
        <text
          y="3.1"
          stroke="none"
          fill="white"
          fontWeight="800"
          fontSize="8.2"
        >
          WC
        </text>
      )}
    </g>
  );
}
export function FacilityKey({ kind }: { kind: keyof typeof colors }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="-11 -11 22 22"
      {...font}
    >
      <Badge kind={kind} />
    </svg>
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
            (!data.use?.reviewOnly ||
              !["partition", "area", "blue", "unknown"].includes(k)) &&
            (k === "area" || data.items.some((p) => p.kind === k)) && (
              <li key={k}>
                <svg aria-hidden="true" viewBox="-13 -10 26 20" {...font}>
                  <rect
                    x="-12"
                    y="-9"
                    width="24"
                    height="18"
                    rx="4"
                    fill={
                      data.use?.reviewOnly && k === "room"
                        ? inactive
                        : keys[k][1]
                    }
                    stroke="#585362"
                    strokeDasharray={
                      k === "blue" || k === "unknown" ? "3 2" : undefined
                    }
                  />
                  {k === "stairs" || k === "lift" || k === "wc" ? (
                    <Badge kind={k} />
                  ) : (
                    mark(k)
                  )}
                </svg>
                {data.use?.reviewOnly && k === "room" ? "暂不填报" : keys[k][0]}
              </li>
            ),
        )}
        {data.use?.meetingRooms?.length ? (
          <li>
            <i aria-hidden="true" className="meetingKey">
              M
            </i>
            会议室
          </li>
        ) : null}
        {data.use?.restricted?.length ? (
          <li>
            <i className="restKey" />
            受限空间
          </li>
        ) : null}
      </ul>
    </div>
  );
}
export function Rooms({
  drawing: d,
  data,
  body,
  standalone,
  survey,
}: {
  drawing: Drawing;
  data: Details;
  body: string;
  standalone: boolean;
  survey?: boolean;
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
    const meeting = item.label && data.use?.meetingRooms?.includes(item.label);
    const restricted = item.label && data.use?.restricted?.includes(item.label);
    const muted = restricted || data.use?.reviewOnly;
    const library =
      survey && data.use?.anchors && !d.pieces.some((p) => p.direction === "E");
    const pilotRoom =
      item.label && data.use?.anchors?.[item.label.toLowerCase()];
    const fill = meeting
      ? confirmedRoom
      : muted
        ? inactive
        : survey && item.kind === "room"
          ? library && item.label?.startsWith("W")
            ? "#fce4cc"
            : library && pilotRoom
              ? "#c5def6"
              : "#f1f3f9"
          : keys[item.kind][1];
    return {
      ...item,
      index,
      points: points.join(" "),
      x,
      y,
      size,
      m,
      meeting,
      restricted,
      muted,
      fill,
    };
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
            {group.map(
              (
                {
                  kind,
                  label,
                  points,
                  index,
                  meeting,
                  restricted,
                  muted,
                  fill,
                },
                i,
              ) => (
                <polygon
                  key={i}
                  data-space={kind}
                  data-item={standalone ? undefined : index}
                  points={points}
                  data-meeting={meeting || undefined}
                  data-muted={(muted && !meeting) || undefined}
                  data-restricted={restricted || undefined}
                  fill={fill}
                  stroke={
                    meeting
                      ? "#2452a3"
                      : muted
                        ? "#959cac"
                        : kind === "area"
                          ? "none"
                          : survey
                            ? "#9ba7bd"
                            : "#6f6b7e"
                  }
                  strokeWidth={standalone ? 1.55 : 0.8}
                  vectorEffect={standalone ? undefined : "non-scaling-stroke"}
                  strokeDasharray={
                    !muted && (kind === "blue" || kind === "unknown")
                      ? "3 2"
                      : undefined
                  }
                >
                  <title>
                    {meeting
                      ? label +
                        (survey
                          ? " · Meeting room · Student access unverified"
                          : " · 会议室 · 学生使用权限待核实")
                      : restricted
                        ? label + (survey ? " · Restricted" : " · 受限")
                        : muted && kind !== "stairs" && kind !== "lift"
                          ? survey
                            ? "Unavailable"
                            : "暂不开放"
                          : (label ?? keys[kind][0])}
                  </title>
                </polygon>
              ),
            )}
            {group.map(({ kind, x, y, m, size, label, meeting, muted }, i) =>
              label ? (
                <text
                  key={i}
                  data-room={label}
                  data-meeting={meeting || undefined}
                  pointerEvents="none"
                  x={x}
                  y={y + size * 0.34}
                  fill={meeting ? "#102f66" : "#24222a"}
                  fontSize={size}
                >
                  {label}
                </text>
              ) : (
                !muted &&
                (kind === "blue" || kind === "unknown") && (
                  <g
                    key={i}
                    data-uncertain=""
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
      {!standalone &&
        entries.map(({ meeting, x, y, index }) =>
          meeting ? (
            <g
              key={index}
              data-symbol="meeting"
              transform={`translate(${x} ${y})`}
              data-item={index}
            >
              <g className="facilityBadge">
                <rect
                  x="-10"
                  y="-10"
                  width="20"
                  height="20"
                  rx="6"
                  fill="#2452a3"
                  stroke="#fff"
                  strokeWidth="1.25"
                />
                <text
                  pointerEvents="none"
                  fontSize="14"
                  fontWeight="800"
                  y="5"
                  fill="#fff"
                >
                  M
                </text>
              </g>
            </g>
          ) : null,
        )}
      {entries.map(({ kind, x, y, m, index }) =>
        kind === "stairs" || kind === "lift" || kind === "wc" ? (
          <g
            key={index}
            data-symbol={kind}
            pointerEvents="none"
            transform={`translate(${x} ${y})${standalone ? " scale(" + m + ")" : ""}`}
          >
            <Badge kind={kind} />
          </g>
        ) : null,
      )}
    </g>
  );
}
