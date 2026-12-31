import type { Campus } from "../../domain/types";

export function Compass({
  plan,
  active,
}: {
  plan: boolean;
  active: Campus["buildings"][number]["direction"][];
}) {
  const directions = ["N", "E", "S", "W"] as const;
  // Project the cardinal axes with the same screen vectors as the model.
  const points = plan
    ? [
        [44, 10],
        [78, 44],
        [44, 78],
        [10, 44],
      ]
    : [
        [14, 25],
        [74, 25],
        [74, 63],
        [14, 63],
      ];
  return (
    <svg
      className="compass"
      viewBox="0 0 88 88"
      role="img"
      aria-label={plan ? "North up" : "North points to the upper left"}
    >
      <circle
        cx="44"
        cy="44"
        r="23"
        fill="white"
        stroke="#cac9e1"
        strokeWidth="1.5"
      />
      {directions.map((d, i) => (
        <text
          key={d}
          x={points[i][0]}
          y={points[i][1]}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="16"
          fontWeight="800"
          fill={active.includes(d) ? "#5936d2" : "#585e75"}
        >
          {d}
        </text>
      ))}
      <g transform={plan ? undefined : "rotate(-60.45 44 44)"}>
        <path d="M44 24L51 46L44 42L37 46Z" fill="#6842e1" />
        <path d="M44 64L51 46L44 42L37 46Z" fill="#bcc0d3" />
      </g>
    </svg>
  );
}
