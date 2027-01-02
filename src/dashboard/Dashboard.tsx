import { useEffect, useMemo, useRef, useState } from "react";
import {
  Armchair,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Coffee,
  Headphones,
  Layers,
  Laptop,
  MapPin,
  Navigation2,
  PanelTop,
  Plus,
  Search,
  Users,
  Volume1,
  X,
} from "lucide-react";
import { intents, type Intent } from "../domain/matching";
import type { libraryData } from "../collection/data";
import type { LibrarySpot as Spot } from "../collection/areas";
import type { CampusPack, SheetData } from "../collection/campus";
import { MapPanel } from "../floors/MapPanel";
import { FacilityKey } from "../floors/Rooms";
import { aggregate, context, example, matches, type Feed } from "./signals";
import { mapUrl } from "../services/assets";
import "./dashboard.css";

type Library = ReturnType<typeof libraryData>;
export type Preferences = {
  intent: Intent;
  liveOnly: boolean;
  sample: boolean;
};
type Props = {
  prefs: Preferences;
  update: (prefs: Preferences) => void;
  library: Library;
  pack: CampusPack;
  central: boolean;
  initial?: Spot;
  checkIn: (floor: string, spot?: Spot) => void;
};
const symbols = [BookOpen, Laptop, Users, Headphones, Coffee];
const wing: Record<string, string> = {
  N: "North",
  E: "East",
  S: "South",
  W: "West",
};
function useConditions(lib: Library, central: boolean, sample: boolean) {
  const [time, tick] = useState(Date.now);
  const [remote, put] = useState<Feed>();
  const [error, fail] = useState(false);
  useEffect(() => {
    const update = () => tick(Date.now());
    const timer = window.setInterval(update, 30000);
    window.addEventListener("focus", update);
    window.addEventListener("storage", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("storage", update);
    };
  }, []);
  useEffect(() => {
    if (!central || sample) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      put(undefined);
      fail(true);
    }, 8000);
    fetch("/api/conditions", {
      signal: controller.signal,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const feed = await r.json();
        if (feed.revision !== lib.campus.mapRevision) throw Error();
        if (!controller.signal.aborted) {
          put(feed);
          fail(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          put(undefined);
          fail(true);
        }
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [central, sample, time, lib]);
  return useMemo(() => {
    const revision = lib.campus.mapRevision;
    const empty = { revision, ...context(time), areas: {} };
    if (sample)
      return { feed: example(lib.spots, revision, time), error: false };
    if (central) return { feed: remote ?? empty, error };
    try {
      const rows = lib
        .stored()
        .flatMap((r) => (r.version === "library-checkin-2" ? [r] : []));
      return { feed: aggregate(lib.spots, revision, rows, time), error: false };
    } catch {
      return { feed: empty, error: true };
    }
  }, [time, lib, sample, central, remote, error]);
}

function Stack({
  sheets,
  current,
  go,
}: {
  sheets: SheetData[];
  current: SheetData;
  go: (s: SheetData) => void;
}) {
  return (
    <div className="floorStack">
      <svg
        role="group"
        aria-label="Exploded campus floors"
        viewBox="0 0 550 660"
      >
        {sheets.map((s, i) => {
          const y = 560 - i * 46;
          return (
            <g
              key={s.floorId}
              role="button"
              aria-label={"View " + s.label}
              tabIndex={0}
              data-active={s === current}
              onClick={() => go(s)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  go(s);
                }
              }}
            >
              <line
                x1="424"
                x2="483"
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeDasharray="4 4"
              />
              <rect
                x="483"
                y={y - 18}
                width="56"
                height="36"
                rx="12"
                fill="currentColor"
              />
              <text
                x="511"
                y={y + 6}
                fill="white"
                fontWeight="700"
                fontSize="18"
                textAnchor="middle"
              >
                {s.label}
              </text>
              {s.drawing.pieces
                .filter((p) => p.kind === "body")
                .map((p) => (
                  <path
                    key={p.id}
                    d={p.rings
                      .map(
                        (ring) =>
                          "M" +
                          ring
                            .map(([a, b]) =>
                              [235 + (a - b) * 222, y + (a + b - 1) * 87].join(
                                ",",
                              ),
                            )
                            .join("L") +
                          "Z",
                      )
                      .join(" ")}
                    fillRule="evenodd"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function description(r: NonNullable<Feed["areas"][string]["now"]>) {
  const quiet = ["Very quiet", "Quiet", "Soft talk", "Loud", "Very loud"][
    Math.ceil(r.noise) - 1
  ];
  const seats =
    r.seats === undefined
      ? ["Empty", "Some people", "Busy", "Full"][Math.round(r.crowd)]
      : r.seats > 72
        ? "Seats likely"
        : r.seats > 20
          ? "Few seats"
          : "No seats";
  return [quiet, seats];
}
export function Dashboard({
  library: lib,
  pack,
  central,
  initial,
  checkIn,
  prefs,
  update,
}: Props) {
  const { sheets } = pack;
  const [sheet, open] = useState(
    sheets.find((s) => s.floorId === initial?.floorId) ?? sheets[6],
  );
  const [selected, choose] = useState<Spot | undefined>(initial);
  const [locate, room] = useState<{ index: number }>();
  const { intent, liveOnly, sample } = prefs;
  function activity(intent: Intent) {
    update({ ...prefs, intent });
  }
  function recent(liveOnly: boolean) {
    update({ ...prefs, liveOnly });
  }
  function illustrate(sample: boolean) {
    update({ ...prefs, sample });
  }
  const [stack, layers] = useState(false);
  const [query, search] = useState("");
  const [searching, expand] = useState(false);
  const [help, toggle] = useState(false);
  const [notice, say] = useState("");
  const [jump, bump] = useState(0);

  const list = useRef<HTMLDivElement>(null);
  const { feed, error } = useConditions(lib, central, sample);
  const ranking = matches(lib.campus, lib.spots, feed, intent, liveOnly);
  const pins = lib.spots.filter(
    (p) => p.floorId === sheet.floorId && p.status === "reference",
  );
  const score = ranking.find((m) => m.spot === selected);
  const entries = [
    ...lib.spots
      .filter((p) => p.status === "reference")
      .map((p) => ({
        title: p.label,
        code: p.markerLabel,
        sub: wing[p.direction] + " wing",
        floor: p.floor,
        spot: p,
      })),
    ...sheets.flatMap((s) =>
      (s.details.use?.meetingRooms ?? []).map((code) => ({
        title: code,
        code,
        sub: "Meeting room",
        floor: s.label,
        spot: undefined,
      })),
    ),
  ];
  const results = entries.filter((e) =>
    (e.title + " " + e.code + " " + e.sub + " " + e.floor)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const camera = useMemo(
    () =>
      selected
        ? {
            point: [selected.xNorm, selected.yNorm] as [number, number],
            scale: 2.65,
          }
        : undefined,
    [selected],
  );
  function reset() {
    choose(undefined);
    room(undefined);
    say("");
    layers(false);
    expand(false);
    search("");
  }
  function floor(s: SheetData) {
    reset();
    open(s);
    bump((v) => v + 1);
  }
  function focus(p: Spot, fromPin = false) {
    const s = sheets.find((s) => s.floorId === p.floorId);
    if (!s) return;
    floor(s);
    choose(p);
    requestAnimationFrame(() => {
      if (fromPin) {
        const row = list.current?.querySelector<HTMLButtonElement>(
          "[aria-pressed=true]",
        );
        if (row && list.current)
          list.current.scrollTop = Math.max(
            0,
            row.offsetTop -
              list.current.clientHeight / 2 +
              row.clientHeight / 2,
          );
      }
      if (window.innerWidth <= 820)
        window.scrollTo({ top: 0, behavior: "instant" });
    });
  }
  function meeting(s: SheetData, code: string) {
    const index = s.details.items.findIndex((i) => i.label === code);
    if (index < 0) return;
    floor(s);
    room({ index });
    say(code + " · Meeting room · Access unverified");
  }
  function hit(e: (typeof results)[number]) {
    if (e.spot) focus(e.spot);
    else
      meeting(
        sheets.find((s) => s.label === e.floor)!,
        e.code,
      );
  }
  const Icon = symbols[intents.indexOf(intent)];
  const top = ranking[0];
  const sampleMap = pack.revision === "illustration-1";
  const viewOnly = sheet.details.use?.reviewOnly;
  const has = (kind: string) =>
    sheet.details.items.some((i) => i.kind === kind);
  const rankOf = (p: Spot) => ranking.findIndex((m) => m.spot === p) + 1;
  return (
    <main
      className="dash integrated"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (searching) expand(false);
          else if (help) toggle(false);
          else floor(sheet);
        }
      }}
    >
      <header className="dashTop">
        <div className="wordmark">
          <img src={mapUrl("/mark.svg")} alt="" width="37" height="37" />
          Hush
        </div>
        <span className="whereCampus">
          <MapPin size={16} />
          NYU Shanghai
        </span>
        <div className="dashTopRight">
          <span className="testTag">
            {sample ? "Sample data · " : null}
            {central ? "Local test" : "Offline demo"}
          </span>
          <a href="#survey" className="shareVisit">
            <Plus size={18} />
            Check in
          </a>
        </div>
      </header>
      <div className="dashGrid">
        <section className="mapDesk" aria-label="Campus map">
          <div className="mapTop">
            <div
              className="placeSearch"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) expand(false);
              }}
            >
              <Search size={18} />
              <input
                aria-label="Search campus"
                placeholder="Search spaces or rooms"
                value={query}
                onFocus={() => expand(true)}
                onClick={() => expand(true)}
                onChange={(e) => {
                  search(e.target.value);
                  expand(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && results[0]) hit(results[0]);
                }}
              />
              {searching && (
                <div className="searchList">
                  {results.length ? (
                    results.map((e) => (
                      <button key={e.code} onClick={() => hit(e)}>
                        <b>{e.floor}</b>
                        <span>
                          {e.title}
                          <small>{e.sub}</small>
                        </span>
                      </button>
                    ))
                  ) : (
                    <p>No matching spaces</p>
                  )}
                </div>
              )}
            </div>
            <button
              className="stackSwitch"
              aria-pressed={stack}
              onClick={() => {
                reset();
                layers(!stack);
              }}
            >
              {stack ? <PanelTop size={18} /> : <Layers size={18} />}
              <span>{stack ? "Floor plan" : "Layers"}</span>
            </button>
          </div>
          <div className="mapBody">
            <nav className="floorRail" aria-label="Campus floors">
              {[...sheets].reverse().map((s) => (
                <button
                  key={s.label}
                  onClick={() => floor(s)}
                  aria-pressed={sheet === s && !stack}
                >
                  {s.label}
                </button>
              ))}
            </nav>
            {stack ? (
              <Stack current={sheet} sheets={sheets} go={floor} />
            ) : (
              <div className="dashBoard">
                <MapPanel
                  key={sheet.floorId + "-" + jump}
                  drawing={sheet.drawing}
                  level={sheet.label}
                  details={sheet.details}
                  locate={locate}
                  focus="all"
                  survey={{
                    focus: camera,
                    onReset: reset,
                    onTap: (_, index) => {
                      const name =
                        index !== undefined
                          ? sheet.details.items[index]?.label
                          : undefined;
                      const spot = pins.find(
                        (p) => p.placeId === name?.toLowerCase(),
                      );
                      if (spot) {
                        focus(spot, true);
                        return true;
                      }
                      if (
                        name &&
                        sheet.details.use?.meetingRooms?.includes(name)
                      ) {
                        meeting(sheet, name);
                        return true;
                      }
                      if (
                        name &&
                        sheet.details.use?.restricted?.includes(name)
                      ) {
                        reset();
                        say(name + " · Restricted");
                        return true;
                      }
                      return false;
                    },
                    content: (
                      <>
                        <div className="quadLabel" aria-hidden="true">
                          {sheet.label}
                          <small>
                            {viewOnly
                              ? "View only"
                              : pins.length
                                ? "Library"
                                : "Campus"}
                          </small>
                        </div>
                        {pins.map((p) => {
                          const rank = rankOf(p);
                          return (
                            <button
                              className="rankPin"
                              key={p.placeId}
                              data-pin={p.placeId}
                              aria-label={"Locate " + p.label}
                              aria-pressed={selected === p}
                              style={{
                                left: p.xNorm * 100 + "%",
                                top: p.yNorm * 100 + "%",
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                focus(p, true);
                              }}
                            >
                              {rank || <MapPin size={15} />}
                              <span>{p.label}</span>
                            </button>
                          );
                        })}
                      </>
                    ),
                  }}
                />
                <span className="north">
                  <Navigation2 size={17} fill="currentColor" />N
                </span>
                {(selected || notice) && (
                  <div className="mapFocus" role="status">
                    <span>
                      <strong>{selected?.label ?? notice}</strong>
                      {selected && (
                        <small>
                          {selected.floor} · {wing[selected.direction]} ·{" "}
                          {score
                            ? (sample ? "Sample · " : "") +
                              score.score +
                              "% match · " +
                              score.source
                            : "No rank for this filter"}
                        </small>
                      )}
                    </span>
                    {selected && (
                      <button
                        className="atSpot"
                        onClick={() => checkIn(sheet.floorId, selected)}
                      >
                        Check in <ArrowUpRight size={15} />
                      </button>
                    )}
                    <button
                      className="closeFocus"
                      aria-label="Clear location"
                      onClick={() => floor(sheet)}
                    >
                      <X size={17} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="mapFoot">
            <span>
              {stack
                ? "Choose a layer"
                : sheet.label +
                  " · " +
                  (viewOnly
                    ? "View only"
                    : sampleMap
                      ? "Schematic"
                      : "Draft map")}
            </span>
            {!stack && (
              <div className="mapKey">
                {has("stairs") && (
                  <span>
                    <FacilityKey kind="stairs" />
                    Stairs
                  </span>
                )}
                {has("lift") && (
                  <span>
                    <FacilityKey kind="lift" />
                    Lift
                  </span>
                )}
                {has("wc") && (
                  <span>
                    <FacilityKey kind="wc" />
                    WC
                  </span>
                )}
                {sheet.details.use?.meetingRooms?.length ? (
                  <span>
                    <b>M</b>Meeting
                  </span>
                ) : null}
              </div>
            )}
            {!viewOnly && !stack && (
              <button onClick={() => checkIn(sheet.floorId)}>
                Check in here <ChevronRight size={15} />
              </button>
            )}
          </div>
        </section>
        <aside className="indexDesk" aria-label="Hush Index rankings">
          {top && (
            <button className="mobileBest" onClick={() => focus(top.spot)}>
              <span>Top match</span>
              <b>
                {top.spot.floor} · {top.spot.label}
              </b>
              <strong>{top.score}%</strong>
              <ArrowUpRight size={16} />
            </button>
          )}
          <div className="indexHead">
            <div className="indexTitle">
              <h1>Hush Index</h1>
              <button
                aria-label="How scores work"
                aria-expanded={help}
                onClick={() => toggle(!help)}
              >
                <CircleHelp size={18} />
              </button>
            </div>
            <p>
              Find a space <span>·</span>{" "}
              {feed.day === "weekday" ? "Weekday" : "Weekend"} {feed.block}
            </p>
            {help && (
              <div className="explainFit">
                Match scores use quietness and comfort for your activity.
                Crowding is separate from reported seats. At least three
                complete reports are required per source. Now covers this time
                block in the last two hours. Typical uses the same time and day
                type, preferring the past week. Speech rules are illustrative.
              </div>
            )}
            <label className="purpose">
              <Icon size={19} />
              <select
                aria-label="Find a space by activity"
                value={intent}
                onChange={(e) => {
                  activity(e.target.value as Intent);
                  if (list.current) list.current.scrollTop = 0;
                }}
              >
                {intents.map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
              <ChevronDown size={17} />
            </label>
            <div className="sourceSwitch">
              <button onClick={() => recent(false)} aria-pressed={!liveOnly}>
                Best match
              </button>
              <button onClick={() => recent(true)} aria-pressed={liveOnly}>
                Now only
              </button>
            </div>
          </div>
          <div className="rankTitle">
            <span aria-live="polite">
              {ranking.length} {ranking.length === 1 ? "space" : "spaces"}
            </span>
            <span>Match</span>
          </div>
          <div className="rankList" ref={list}>
            {ranking.map(({ spot: p, score: fit, r, source, info }, i) => {
              const [noise, seats] = description(r);
              return (
                <button
                  key={p.placeId}
                  data-result={p.placeId}
                  className="rankRow"
                  aria-pressed={selected === p}
                  onClick={() => focus(p)}
                >
                  <b className="rankNumber">{i + 1}</b>
                  <span className="rankCopy">
                    <strong>{p.label}</strong>
                    <small>
                      {p.floor} · {wing[p.direction]}{" "}
                      <em data-now={source === "Now"}>{source}</em>
                    </small>
                    <small>
                      <Volume1 size={13} />
                      {noise}
                      <Armchair size={13} />
                      {seats}
                    </small>
                    <small>
                      {r.count} reports{r.mixed ? " · Mixed ratings" : ""}
                      {r.older ? " · Older visits included" : ""}
                    </small>
                    {selected === p && source === "Now" && info.typical && (
                      <small>
                        Typical · {description(info.typical).join(" · ")}
                      </small>
                    )}
                  </span>
                  <span className="rankValue">
                    {fit}
                    <small>%</small>
                  </span>
                </button>
              );
            })}
            {!ranking.length && (
              <div className="rankEmpty">
                <BookOpen size={24} />
                <h2>{error ? "Can’t read reports" : "No matches yet"}</h2>
                <p>
                  {error
                    ? "Check the local service or browser storage."
                    : liveOnly
                      ? "No recent reports meet this filter. Try Best match."
                      : "A match needs three complete ratings for the same time period and day type. Choose a pin to check in."}
                </p>
                {!sample && (
                  <button onClick={() => illustrate(true)}>
                    Preview sample rankings <ArrowUpRight size={16} />
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="modeNote">
            <label>
              <input
                type="checkbox"
                checked={sample}
                onChange={(e) => illustrate(e.target.checked)}
              />
              <span className="box">{sample && <Check size={13} />}</span>Sample
              data
            </label>
            <span>
              {sample
                ? "Fictional ratings"
                : central
                  ? "Reviewed only"
                  : "This browser only"}
            </span>
          </div>
        </aside>
      </div>
    </main>
  );
}
