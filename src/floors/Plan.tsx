import { project, type Direction, type Point } from "./levels";
import { Rooms, openAreaFill } from "./Rooms";
import type { Drawing, Details } from "./geometry";

export type Focus = Direction | "all";
type Piece = Drawing["pieces"][number];
export const continuous = (d: Drawing) => d.pieces.every((p) => !p.direction);

// Shared edges exist only to target the compass highlights. Stroke each
// exposed edge, cancelling exact pairs without snapping nearby vertices.
export function paths(d: Drawing) {
  const xy = (p: Point) =>
    project(p, d.width, d.height)
      .map((n) => +n.toFixed(6))
      .join(",");
  const edges = new Map<string, string>();
  const parts = d.pieces.map((piece) => {
    const shape = piece.rings
      .map((ring) => {
        if (piece.kind === "body")
          ring.forEach((a, i) => {
            const b = ring[(i + 1) % ring.length];
            const key = [a.join(","), b.join(",")].sort().join("/");
            if (!edges.delete(key)) edges.set(key, "M" + xy(a) + "L" + xy(b));
          });
        return "M" + ring.map(xy).join("L") + "Z";
      })
      .join(" ");
    return { ...piece, shape };
  });
  return { parts, perimeter: [...edges.values()].join(" ") };
}

const start = {
  N: ["50%", "0%"],
  S: ["50%", "100%"],
  E: ["100%", "50%"],
  W: ["0%", "50%"],
};
const ink = "#38344f";
export function Plan({
  drawing: d,
  focus = "all",
  standalone = false,
  details,
  selected,
  survey,
}: {
  drawing: Drawing;
  focus?: Focus;
  standalone?: boolean;
  details?: Details;
  selected?: number;
  survey?: boolean;
}) {
  const { parts, perimeter } = paths(d);
  const bodies = parts.filter((p) => p.kind === "body");
  const gradient = continuous(d) && focus !== "all";
  const active = parts.some((p) => p.direction === focus);
  const tone = (p: Piece) =>
    focus === "all" ? "normal" : focus === p.direction ? "focus" : "dim";
  // Printed SVGs scale in drawing units. On screen keep wall weights independent of zoom.
  const library =
    survey && details?.use?.anchors && !bodies.some((p) => p.direction === "E");
  const frame = {
    stroke: survey ? "#72809f" : ink,
    strokeWidth: standalone ? 3.4 : library ? 2.5 : 1.75,
    vectorEffect: standalone ? undefined : "non-scaling-stroke",
    "data-frame": "",
  };
  const body = bodies.map((p) => p.shape).join(" ");
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      data-plan={d.floorId}
      width={d.width}
      height={d.height}
      viewBox={`0 0 ${d.width} ${d.height}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={
        survey ? "North up · schematic floor plan" : "北朝上简化轮廓，待核对"
      }
      fillRule="evenodd"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <title>{`${d.floorId} · ${d.revision} · 北朝上 · 本地核对草图`}</title>
      {gradient && (
        <defs>
          <linearGradient
            id="side"
            x1={start[focus][0]}
            y1={start[focus][1]}
            x2="50%"
            y2="50%"
          >
            <stop stopColor="#a18ae9" />
            <stop offset="1" stopColor="#ebeaf4" />
          </linearGradient>
        </defs>
      )}
      {parts.map(
        (p) =>
          p.kind !== "body" && (
            <path
              key={p.id}
              data-piece={p.id}
              data-kind={p.kind}
              data-tone={tone(p)}
              d={p.shape}
              fill={
                details?.use?.reviewOnly
                  ? "#e2e6ed"
                  : p.kind === "outline"
                    ? "#ffffff"
                    : p.kind === "terrace"
                      ? "#cce6e1"
                      : "#e5e5ee"
              }
              {...frame}
              stroke={p.kind === "outline" ? "#79798e" : ink}
              strokeWidth={
                p.kind === "outline"
                  ? standalone
                    ? 2.2
                    : 1.2
                  : frame.strokeWidth
              }
              strokeDasharray={
                p.kind === "outline" ? (standalone ? "8 7" : "4 4") : undefined
              }
            />
          ),
      )}
      <path
        d={body}
        fill={
          details
            ? details.use?.reviewOnly
              ? "#eef0f4"
              : survey
                ? "#ffffff"
                : openAreaFill
            : gradient
              ? "url(#side)"
              : active
                ? "#e1e1ee"
                : "#dcd6fa"
        }
      />
      {library && (
        <g pointerEvents="none">
          <defs>
            <pattern
              id="north-texture"
              patternUnits="userSpaceOnUse"
              width="34"
              height="26"
            >
              <rect
                width="34"
                height="26"
                fill={details?.use?.westEnd ? "#e2eefb" : "#ebe7fb"}
              />
              <path d="M7 11h20" stroke="#ffffff" strokeWidth="7" />
              <path
                d="M14 18h6"
                stroke={details?.use?.westEnd ? "#bdd2e9" : "#cec6ee"}
                strokeWidth="3"
              />
            </pattern>
          </defs>
          {bodies.map((p) => (
            <path
              key={p.id}
              d={p.shape}
              fill={p.direction === "N" ? "url(#north-texture)" : "#ffeddc"}
            />
          ))}
          <g
            fontFamily="Arial,sans-serif"
            fontSize={24}
            fontWeight={700}
            fill="#6a6089"
            letterSpacing={3}
          >
            {details?.use?.westEnd ? (
              <>
                <text x="29%" y="57%">
                  NORTH
                </text>
                <text
                  transform={`translate(${d.width * 0.28} ${d.height * 0.77}) rotate(-90)`}
                >
                  WEST
                </text>
              </>
            ) : (
              <text x="50%" y="97%" textAnchor="middle">
                NORTH
              </text>
            )}
          </g>
        </g>
      )}
      {details && (
        <Rooms
          drawing={d}
          data={details}
          body={body}
          standalone={standalone}
          survey={survey}
        />
      )}
      {details && gradient && (
        <path
          d={body}
          fill="url(#side)"
          pointerEvents="none"
          opacity={0.39}
          style={{ mixBlendMode: "multiply" }}
        />
      )}
      {!standalone &&
        bodies.map((p) => (
          <path
            key={p.id}
            data-piece={p.id}
            data-kind={p.kind}
            data-tone={tone(p)}
            d={p.shape}
            pointerEvents="none"
            opacity={details && active ? 0.4 : 1}
            style={details && active ? { mixBlendMode: "multiply" } : undefined}
            fill={
              tone(p) === "focus"
                ? "#a78df7"
                : details && active
                  ? "#ececf5"
                  : "none"
            }
          />
        ))}
      <path d={perimeter} fill="none" {...frame} />
      {details && selected !== undefined && details.items[selected] && (
        <polygon
          data-selected={selected}
          points={details.items[selected].outline
            .map((p) => project(p, d.width, d.height).join(","))
            .join(" ")}
          fill="#6d42ef"
          fillOpacity={0.14}
          stroke="#5c31cc"
          strokeWidth={3}
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      )}
    </svg>
  );
}
