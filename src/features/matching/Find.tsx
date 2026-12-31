import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Box,
  BookOpen,
  Check,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Coffee,
  Headphones,
  Laptop,
  Map,
  MapPin,
  Plus,
  Users,
  X,
  TriangleAlert,
  Armchair,
  Sun,
  Volume1,
  Plug,
  ShieldCheck,
  MessageCircle,
  type LucideIcon,
} from "lucide-react";
import { Header } from "../Header";
import { Model } from "../campus/Model";
import { Compass } from "../campus/Compass";
import { Plan } from "../campus/Plan";
import { age, capital, count } from "../summary/Noise";
import { Distribution } from "../annotation/Report";
import { campusLevels, wingAt } from "../../domain/layout";
import { summarize } from "../../domain/aggregation";
import {
  factors,
  intents,
  rankSpaces,
  weights,
  type Intent,
  type Match,
} from "../../domain/matching";
import type { Observation } from "../../domain/types";
import type { ReportRepository } from "../../services/reportRepository";

const iconList = [BookOpen, Laptop, Users, Headphones, Coffee];
const factorIcons = [Volume1, Armchair, Sun, Plug, Users, ShieldCheck];
function Evidence({ match: m }: { match: Match }) {
  const s = m.summary;
  return (
    <span className="evidence" data-source={m.source}>
      <i />
      {m.source === "Recent reports"
        ? s.sampleCount + " recent reports"
        : m.source}
      {m.source === "Unknown"
        ? " · Facilities only"
        : m.source === "Historical pattern"
          ? " · " + capital(m.block) + " · " + count(s)
          : (m.source === "Recent reports" ? "" : " · " + count(s)) +
            " · " +
            age(s.latestObservedAt!, m.now)}
      {s.mixed && " · Mixed ratings"}
    </span>
  );
}

function IndexGuide({ intent }: { intent: Intent }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="explain" onClick={() => dialog.current?.showModal()}>
        <CircleHelp size={16} />
        Hush Index
      </button>
      <dialog ref={dialog} className="guide" aria-labelledby="guide-title">
        <div className="editHead">
          <h2 id="guide-title">How the Hush Index works</h2>
          <button
            aria-label="Close guide"
            onClick={() => dialog.current?.close()}
          >
            <X size={19} />
          </button>
        </div>
        <p>
          Each factor gets a score from 0 to 100. We multiply it by the weight
          for your activity and add the results. The percentage measures fit. It
          can’t predict whether a seat will be free.
        </p>
        <h3>{intent} weights</h3>
        {factors.map(
          (label, i) =>
            weights[intent][i] > 0 && (
              <div className="weight" key={label}>
                {label}
                <span className="track">
                  <i style={{ width: weights[intent][i] + "%" }} />
                </span>
                <b>{weights[intent][i]}%</b>
              </div>
            ),
        )}
        <p>
          Group discussion requires permission to talk. Meetings require
          permission to take calls. Facilities, rules and weights are demo
          assumptions.
        </p>
        <h3>Where the data comes from</h3>
        <p>
          <b>Recent reports</b> use the past two hours. One or two responses, or
          conflicting answers, show as limited data. We count the latest answer
          per browser for each spot and time window.
        </p>
        <p>
          <b>Historical patterns</b> fill missing details from the same Shanghai
          time block over the last 28 days. We use 50 for unknown factors.
          Static facilities stay available even if nobody reports.
        </p>
        <p>
          Noise uses the median. Seat availability combines ease of finding a
          seat (80%) and crowding (20%). A report of no seats scores zero for
          seating.
        </p>
      </dialog>
    </>
  );
}

function MatchRow({
  match: m,
  rank,
  active,
  select,
  preview,
}: {
  match: Match;
  rank: number;
  active: boolean;
  select: () => void;
  preview: () => void;
}) {
  const positives = m.reasons.slice(0, 2);
  const warning = m.concerns[0];
  return (
    <button
      className="matchRow"
      data-active={active}
      id={"match-" + m.place.placeId}
      onClick={select}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") preview();
      }}
      onFocus={preview}
    >
      <span className="rank">{rank}</span>
      <span className="rowBody">
        <strong>{m.place.label}</strong>
        <span className="where">
          {m.building.label} · {m.floor.label}
        </span>
        <span className="reason">
          {positives.length
            ? positives.join(" · ")
            : capital(m.place.amenities?.seating ?? "Study space")}
          {warning && m.source !== "Unknown" && !m.summary.mixed && (
            <span className="caution">
              {" "}
              · <span className="warnText">{warning}</span>
            </span>
          )}
        </span>
        <Evidence match={m} />
      </span>
      <span className="matchScore">
        {m.score}%<small>match</small>
      </span>
      <ChevronRight size={17} />
    </button>
  );
}

function MatchDetail({ match: m, back }: { match: Match; back: () => void }) {
  const a = m.place.amenities;
  const results = m.summary;
  return (
    <div className="matchDetail" key={m.place.placeId}>
      <button className="goBack" onClick={back}>
        <ArrowLeft size={16} />
        All matches
      </button>
      <div className="detailTitle">
        <div>
          <h2>{m.place.label}</h2>
          <span className="where">
            {m.building.label} · {m.floor.label}
          </span>
        </div>
        <div className="matchScore">
          {m.score}%<small>match</small>
        </div>
      </div>
      <Evidence match={m} />
      <div className="reasons">
        {m.reasons.slice(0, 3).map((r) => (
          <span key={r}>
            <Check size={16} />
            {r}
          </span>
        ))}
        {m.concerns.map((r) => (
          <span key={r} className="caution">
            <TriangleAlert size={15} />
            {r}
          </span>
        ))}
      </div>
      <div className="detailActions">
        <button
          className="outline locate"
          onClick={() =>
            document
              .getElementById("match-map")
              ?.scrollIntoView({ block: "start" })
          }
        >
          <MapPin size={16} />
          Show map
        </button>
        <button
          className="primary"
          onClick={() => (location.hash = "map/" + m.place.placeId)}
        >
          <Plus size={17} />
          Quick report
        </button>
      </div>
      <h3>Why this score?</h3>
      {m.details.map((d) => {
        const Icon = factorIcons[factors.indexOf(d.name)];
        const sample =
          d.name === "Light"
            ? "lightCount"
            : d.name === "Seats"
              ? "seatCount"
              : "sampleCount";
        const value =
          d.from === "History" ? m.history[sample] : results[sample];
        return (
          <div className="factor" key={d.name}>
            <Icon size={16} />
            <span>
              {d.name}
              <small>
                {d.from}
                {["Recent", "History"].includes(d.from) && " · " + value}
              </small>
            </span>
            <span className="track">
              <i style={{ width: d.value + "%" }} />
            </span>
            <b>
              {d.value} × {d.weight}%
            </b>
          </div>
        );
      })}
      {m.details.some((d) => d.from === "Unknown") && (
        <p>Missing scores use a neutral 50.</p>
      )}
      <p>
        {a && (
          <>
            Demo facilities · {capital(a.seating)} ·{" "}
            {a.speech === "silent"
              ? "Silent zone"
              : a.speech === "calls"
                ? "Calls allowed"
                : "Conversation allowed"}
          </>
        )}
      </p>
      {results.sampleCount > 0 && (
        <details>
          <summary>Noise distribution · {count(results)}</summary>
          <Distribution summary={results} />
          {results.activities.length > 0 && (
            <p>Activities · {results.activities.join(", ")}</p>
          )}
          {results.distractions.length > 0 && (
            <p>Distractions · {results.distractions.join(", ")}</p>
          )}
        </details>
      )}
    </div>
  );
}

type FindProps = {
  repo: ReportRepository;
  clock: number;
  reports: Observation[];
  route: string;
  failed: () => void;
};
export function Find({ repo, clock, reports, route, failed }: FindProps) {
  const campus = repo.listCampus();
  const levels = useMemo(() => campusLevels(campus), [campus]);
  const [, index, id] = route.split("/");
  const intent = intents[Number(index)] ?? intents[0];
  const [hover, highlight] = useState<string>();
  const [plan, setPlan] = useState(!!id);
  const panel = useRef<HTMLElement>(null);
  const matches = useMemo(
    () => rankSpaces(campus, reports, intent, clock),
    [campus, reports, intent, clock],
  );
  const selected = matches.find((m) => m.place.placeId === id);
  const [expanded, expand] = useState(false);
  const top = expanded ? matches : matches.slice(0, 3);
  const current =
    selected ?? top.find((m) => m.place.placeId === hover) ?? top[0];
  const listPath = "find/" + intents.indexOf(intent);
  const open = (key: string) => {
    location.hash = listPath + "/" + key;
  };
  const restore = useRef<string | undefined>(undefined);
  const back = () => {
    restore.current = id;
    location.hash = listPath;
  };
  useEffect(() => {
    setPlan(!!id);
    if (panel.current) panel.current.scrollTop = 0;
    if (id)
      panel.current?.querySelector("button")?.focus({ preventScroll: true });
    else if (restore.current) {
      const row = document.getElementById("match-" + restore.current);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
      restore.current = undefined;
    }
  }, [id, intent]);
  const action = (value: Intent) => {
    expand(false);
    highlight(undefined);
    setPlan(false);
    location.hash = "find/" + intents.indexOf(value);
  };
  const level =
    levels.find((l) => l.order === current?.floor.sortOrder) ?? levels[0];
  const places = level.plans.flatMap((f) =>
    repo.listPlaces(f.floorId).map((p) => ({ ...p, wing: wingAt(f, p)! })),
  );
  const onWing = (wing: string) => {
    location.hash = "map/" + level.label + "/" + wing;
  };
  return (
    <div
      className="app finder"
      onKeyDown={(e) => {
        if (
          e.key === "Escape" &&
          selected &&
          !document.querySelector("dialog[open]")
        )
          back();
      }}
    >
      <Header repo={repo} current="find" clock={clock} failed={failed} />
      <main className="wrap">
        <div className="question">
          <h1>
            What are you here for <em>today?</em>
          </h1>
          {selected ? (
            <IndexGuide intent={intent} />
          ) : (
            <button
              className="outline quickLink"
              onClick={() => (location.hash = "map")}
            >
              <Plus size={17} />
              Quick report
            </button>
          )}
        </div>
        <div role="group" aria-label="Activity" className="intents">
          {intents.map((label, i) => {
            const Icon: LucideIcon = iconList[i];
            return (
              <button
                key={label}
                aria-pressed={intent === label}
                onClick={() => action(label)}
              >
                <Icon size={21} />
                {label}
              </button>
            );
          })}
        </div>
        <div className="layout matches">
          <section aria-label="Match map" id="match-map" className="scene">
            <div className="toolbar">
              <div className="tabs views">
                <button aria-pressed={!plan} onClick={() => setPlan(false)}>
                  <Box size={17} />
                  Campus
                </button>
                <button aria-pressed={plan} onClick={() => setPlan(true)}>
                  <Map size={17} />
                  Floor plan
                </button>
              </div>
              <div className="location">
                <MapPin size={15} />
                NYU Shanghai
              </div>
            </div>
            <Compass
              plan={plan}
              active={current ? [current.building.direction] : []}
            />
            <div className="art" key={plan ? "plan" : "model"}>
              {plan ? (
                <Plan
                  campus={campus}
                  level={level}
                  wing={current?.wing}
                  choose={onWing}
                  locked={false}
                  places={places}
                  summaries={places.map((p) =>
                    summarize(reports, p.placeId, "live", clock),
                  )}
                  selected={current?.place.placeId}
                  pick={(key) => {
                    if (matches.some((m) => m.place.placeId === key)) open(key);
                    else location.hash = "map/" + key;
                  }}
                  suggesting={false}
                  setPoint={() => {}}
                />
              ) : (
                <Model
                  campus={campus}
                  current={level}
                  wing={current?.wing}
                  choose={onWing}
                  featured={
                    current
                      ? {
                          label: current.place.label,
                          floor: current.floor.label,
                          open: () => open(current.place.placeId),
                        }
                      : undefined
                  }
                />
              )}
            </div>
            <div className="mapFoot">
              <span>
                {current
                  ? current.building.label + " · " + current.floor.label
                  : "Campus"}{" "}
                <span>· Illustrative map</span>
              </span>
              <button
                onClick={() =>
                  (location.hash =
                    "map/" + level.label + "/" + (current?.wing ?? ""))
                }
              >
                Explore map <ArrowUpRight size={16} />
              </button>
            </div>
          </section>
          <aside
            ref={panel}
            aria-label="Space matches"
            className={
              "matchPanel" + (expanded && !selected ? " expanded" : "")
            }
          >
            {!selected ? (
              <>
                <div className="matchHead">
                  <h2>{expanded ? "All matches" : "Top matches"}</h2>
                  <IndexGuide intent={intent} />
                </div>
                <span className="sr-only" role="status">
                  {intent} ·{" "}
                  {top
                    .map((m) => m.place.label + " " + m.score + "%")
                    .join(", ")}
                </span>
                <div className="results">
                  {top.map((m, i) => (
                    <MatchRow
                      key={m.place.placeId}
                      match={m}
                      rank={i + 1}
                      active={current === m}
                      select={() => open(m.place.placeId)}
                      preview={() => highlight(m.place.placeId)}
                    />
                  ))}
                </div>
                {top.length === 0 && (
                  <div className="empty">
                    <MessageCircle />
                    <h3>No eligible spaces</h3>
                    <p>Try another activity or explore the map.</p>
                  </div>
                )}
                {matches.length > 3 ? (
                  <button
                    className="scoreNote"
                    aria-expanded={expanded}
                    onClick={() => {
                      if (!expanded) {
                        expand(true);
                        requestAnimationFrame(() =>
                          document
                            .querySelector<HTMLElement>(
                              ".matchRow:nth-child(4)",
                            )
                            ?.focus(),
                        );
                      } else {
                        expand(false);
                        highlight(undefined);
                        panel.current?.scrollTo(0, 0);
                        panel.current?.scrollIntoView({ block: "nearest" });
                      }
                    }}
                  >
                    {expanded ? (
                      <>
                        Show top three <ChevronUp size={16} />
                      </>
                    ) : (
                      <>
                        View all {matches.length} spaces{" "}
                        <ChevronDown size={16} />
                      </>
                    )}
                  </button>
                ) : (
                  top.length > 0 && (
                    <div className="scoreNote">
                      {intent === "Online Meeting"
                        ? "Only spaces that allow calls are included."
                        : intent === "Group Discussion"
                          ? "Only spaces that allow talking are included."
                          : "Select a space to see how it scored."}
                    </div>
                  )
                )}
              </>
            ) : (
              <MatchDetail match={selected} back={back} />
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
