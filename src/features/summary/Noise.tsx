import type { Noise, Summary, Period } from "../../domain/types";
import { blocks } from "../../domain/validation";
import { ChevronDown, Clock3 } from "lucide-react";

export const anchors = [
  ["Very quiet", "Little or no conversation"],
  ["Quiet", "Occasional whispers or brief sounds"],
  ["Low conversation", "Soft conversation nearby"],
  ["Loud", "Frequent conversation or activity"],
  ["Very loud", "Sustained loud activity"],
] as const;
export function Meter({ value }: { value?: Noise }) {
  return (
    <span aria-hidden="true" className={"meter n" + (value || 0)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i
          key={i}
          style={{
            height: 5 + i * 3 + "px",
            opacity: i <= (value ?? 0) ? 1 : 0.22,
          }}
        />
      ))}
    </span>
  );
}
export const nameOf = (s: Summary) =>
  s.noiseMedian
    ? anchors[s.noiseMedian - 1][0]
    : s.freshness === "stale"
      ? "Stale"
      : "Unknown";
export const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
export const count = (s: Summary) =>
  s.sampleCount + " report" + (s.sampleCount === 1 ? "" : "s");
export function timeIn(date: string | number, zone: string, full = false) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    ...(full && { month: "short", day: "numeric" }),
  }).format(new Date(date));
}
function age(time: string) {
  const mins = Math.max(0, Math.floor((Date.now() - Date.parse(time)) / 60000));
  return mins < 1
    ? "Just now"
    : mins < 60
      ? mins + "m ago"
      : mins < 1440
        ? Math.floor(mins / 60) + "h ago"
        : Math.floor(mins / 1440) + "d ago";
}
export function Meta({ s }: { s: Summary }) {
  return (
    <span className="meta">
      {count(s)}
      {s.freshness === "provisional" ? " · Provisional" : ""}
      {s.latestObservedAt &&
        " · " +
          (s.freshness === "stale" ? "Last " : "") +
          age(s.latestObservedAt)}
    </span>
  );
}
export function Details({ s, zone }: { s: Summary; zone: string }) {
  const live = s.windowType === "live",
    stamp = live ? s.latestObservedAt : s.latestSubmittedAt;
  return (
    <div className="details">
      <div>
        <Meter value={s.noiseMedian} />
        <b>{nameOf(s)}</b>
        <small>{count(s)}</small>
      </div>
      <div className="fine">
        {s.freshness === "stale"
          ? "Stale · Last reported " +
            anchors[s.lastKnownLevel! - 1][0].toLowerCase()
          : live
            ? capital(s.freshness) + " · Last 2 hours"
            : capital(s.timeBlock!) +
              " · Typical pattern" +
              (s.freshness === "provisional" ? " · Provisional" : "")}
      </div>
      {stamp && (
        <div className="fine">
          {live ? "Observed" : "Submitted"} {timeIn(stamp, zone, true)} · {zone}
        </div>
      )}
    </div>
  );
}
export function PeriodSwitch({
  period,
  set,
}: {
  period: Period;
  set: (p: Period) => void;
}) {
  return (
    <div className="periods">
      <div className="tabs">
        <button aria-pressed={period === "live"} onClick={() => set("live")}>
          <Clock3 size={16} />
          Now
        </button>
        <button
          aria-pressed={period !== "live"}
          onClick={() => set(period === "live" ? "morning" : period)}
        >
          Typical
        </button>
      </div>
      {period !== "live" && (
        <label className="pick">
          {capital(period)}
          <ChevronDown size={16} />
          <select
            aria-label="Typical time block"
            value={period}
            onChange={(e) => set(e.target.value as Period)}
          >
            {blocks.map((v) => (
              <option key={v} value={v}>
                {capital(v)}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
