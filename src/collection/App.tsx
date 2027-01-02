import { Dashboard, type Preferences } from "../dashboard/Dashboard";
import { CampusMap, AreaList, FloorMenu, FloorTabs } from "./CampusSurvey";
import { FeedbackButton } from "./FeedbackButton";
import { remaining } from "./followup";
import { createRoot } from "react-dom/client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Check,
  LockKeyhole,
  ChevronRight,
  ArrowLeft,
  Download,
  School,
  MapPin,
  CheckCircle2,
} from "lucide-react";
import { Model } from "../features/campus/Model";
import { Compass } from "../features/campus/Compass";
import { DetailMap } from "./DetailMap";

import { crowds } from "../domain/validation";
import { libraryData, periods, type Answers, type Slot } from "./data";
import "@fontsource-variable/dm-sans/wght.css";
import "../theme.css";
import "./library.css";

import { offlineAdapter, serviceAdapter, RejectedEntry } from "./adapter";
const central = import.meta.env.CENTRAL;
const full = window.hushOffline?.localMap;
const library = libraryData(window.hushOffline?.campus, full);
const adapter = central ? serviceAdapter() : offlineAdapter(library);
type Spot = (typeof library.catalog)[number];
const times: Record<Slot, string> = {
  morning: "05–11",
  midday: "11–14",
  afternoon: "14–18",
  evening: "18–05",
};
const soundScale = [
  [1, "Very quiet", "Just pages turning or keys tapping"],
  [2, "Quiet", "An occasional whisper"],
  [3, "Soft talk", "One quiet conversation nearby"],
  [4, "Loud", "Several groups talking at once"],
  [5, "Very loud", "Raised voices across the room"],
  [null, "Not sure"],
] as const;
const crowdHints: Record<(typeof crowds)[number], string> = {
  Empty: "No one else here",
  "Some people": "Less than half the seats in use",
  Busy: "50–89% of seats in use",
  Full: "90% or more in use",
};

function Options<T extends string | number | null>({
  title,
  name,
  optional = false,
  values,
  value,
  onSelect,
}: {
  title: string;
  optional?: boolean;
  name: string;
  values: readonly (readonly [T, string, string?])[];
  value: T | undefined;
  onSelect: (v: T) => void;
}) {
  return (
    <fieldset className={"options " + name}>
      <legend>
        {title}
        {optional && <small>Optional</small>}
      </legend>
      <div>
        {values.map(([id, label, hint]) => (
          <label key={String(id)} className={id === null ? "unsure" : ""}>
            <input
              type="radio"
              name={name}
              value={id ?? "unsure"}
              checked={value === id}
              onChange={() => onSelect(id)}
            />
            {name === "noise" && id !== null && <b>{id}</b>}
            <span>{label}</span>
            {hint && <small>{hint}</small>}
            {id === null && value === null && <Check size={14} />}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CheckIn({
  anotherTime,
  place,
  back,
  complete,
}: {
  anotherTime: boolean;
  place: Spot;
  back: () => void;
  complete: (id: string) => void;
}) {
  const [fields, set] = useState<Partial<Answers>>(
    anotherTime ? { reportType: "typical" } : {},
  );
  const { reportType, timeBlock, dayType, recency, seats, noiseLevel, crowd } =
    fields;
  const [error, fail] = useState("");
  const [sending, setSending] = useState(false);
  const active = useRef(false);
  const pending = useRef<ReturnType<typeof library.makeRow> | undefined>(
    undefined,
  );
  function change(next: Partial<Answers>) {
    pending.current = undefined;
    fail("");
    set(next);
  }
  const empty = noiseLevel === null && crowd === null;
  const ready =
    reportType &&
    (reportType === "live" || (timeBlock && dayType && recency)) &&
    noiseLevel !== undefined &&
    crowd !== undefined &&
    !empty;
  return (
    <form
      aria-busy={sending}
      onKeyDown={(e) => {
        if (sending && e.key === "Escape") e.stopPropagation();
      }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ready || active.current) return;
        active.current = true;
        setSending(true);
        try {
          pending.current ??= library.makeRow(place.placeId, {
            reportType,
            noiseLevel,
            crowd,
            timeBlock,
            dayType,
            recency,
            seats,
          });
          await adapter.submit(pending.current);
          complete(pending.current.reportId);
        } catch (err) {
          if (err instanceof RejectedEntry) {
            pending.current = undefined;
            fail(
              "Entry rejected. Check your clock and map, then submit again.",
            );
          } else
            fail(
              central
                ? "Save not confirmed. Keep this tab open and retry the same entry."
                : "Couldn’t save locally. Allow browser storage and retry.",
            );
        } finally {
          active.current = false;
          setSending(false);
        }
      }}
    >
      <div inert={sending}>
        <button type="button" className="back" onClick={back}>
          <ArrowLeft size={16} />
          Change spot
        </button>
        <h2>{place.label}</h2>
        <p className="where">
          {place.floor} · {place.direction ? place.direction + " · " : ""}
          {place.markerLabel}
        </p>
        {place.status === "pending" && (
          <p className="tip">
            {full
              ? "Approximate area · Pending review."
              : "Pending review · Grouped with nearby tables."}
          </p>
        )}
        <Options
          title="Which visit?"
          name="visit"
          values={[
            ["live", "Now", "Here at the moment"],
            ["typical", "Typical", "From memory"],
          ]}
          value={reportType}
          onSelect={(v) => change({ reportType: v })}
        />
        {reportType === "typical" && (
          <div className="visitDetails">
            <p className="tip">
              Think of one past visit. It won’t count as a live report.
            </p>
            <Options
              title="What kind of day?"
              name="day"
              values={
                [
                  ["weekday", "Weekday", "Mon–Fri"],
                  ["weekend", "Weekend", "Sat–Sun"],
                ] as const
              }
              value={dayType}
              onSelect={(v) =>
                change({ reportType, dayType: v, timeBlock, recency })
              }
            />
            <Options
              title="What time of day?"
              name="slot"
              values={periods.map((p) => [p, p, times[p]] as const)}
              value={timeBlock}
              onSelect={(v) =>
                change({ reportType, timeBlock: v, dayType, recency })
              }
            />
            <Options
              title="How long ago?"
              name="recency"
              values={
                [
                  ["past_7_days", "Past 7 days"],
                  ["older", "More than 7 days ago"],
                ] as const
              }
              value={recency}
              onSelect={(v) =>
                change({ reportType, recency: v, timeBlock, dayType })
              }
            />
          </div>
        )}
        {reportType === "live" && (
          <p className="tip">
            Shanghai date and time are recorded when you submit.
          </p>
        )}
        <Options
          title={
            reportType === "typical" ? "How noisy was it?" : "How noisy is it?"
          }
          name="noise"
          values={soundScale}
          value={noiseLevel}
          onSelect={(v) => change({ ...fields, noiseLevel: v })}
        />
        <Options
          title={
            reportType === "typical"
              ? "How crowded was it?"
              : "How crowded is it?"
          }
          name="crowd"
          values={[
            ...crowds.map((c) => [c, c, crowdHints[c]] as const),
            [null, "Not sure"],
          ]}
          value={crowd}
          onSelect={(v) => change({ ...fields, crowd: v })}
        />
        <Options
          title={
            reportType === "typical"
              ? "Any free seats then?"
              : "Any free seats?"
          }
          name="seats"
          optional
          values={
            [
              ["Yes", "Easy to find"],
              ["Limited", "A few left"],
              ["No", "None free"],
            ] as const
          }
          value={seats}
          onSelect={(v) => change({ ...fields, seats: v })}
        />
        {seats && (
          <button
            type="button"
            className="clearSeat"
            onClick={() => change({ ...fields, seats: undefined })}
          >
            Clear seat answer
          </button>
        )}
        {empty && (
          <p role="status">Choose at least one rating, or try another spot.</p>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="action" type="submit" disabled={!ready || sending}>
        {sending ? "Saving…" : error ? "Retry" : "Submit demo"}
      </button>
    </form>
  );
}
function Exports() {
  const [failed, fail] = useState(false);
  function download(kind: "Places" | "Observations" | "Feedback") {
    try {
      const csv = adapter.exportCsv!(kind);
      const link = document.createElement("a");
      link.download = kind + "-demo.csv";
      link.href = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
      );
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      fail(false);
    } catch {
      fail(true);
    }
  }
  return (
    <details>
      <summary>Demo CSV exports</summary>
      <p>
        Local test files only. This browser’s simulated entries are included.
      </p>
      {(["Places", "Observations", "Feedback"] as const).map((kind) => (
        <button key={kind} onClick={() => download(kind)}>
          <Download size={15} />
          {kind}.csv
        </button>
      ))}
      {failed && (
        <p role="alert">
          Export failed. Check browser storage and the saved demo data.
        </p>
      )}
    </details>
  );
}

function App({
  initial,
  onMap,
}: {
  initial?: { floorId: string; place?: Spot };
  onMap?: () => void;
}) {
  const { campus, levels, spots, catalog, areas, zones } = library;
  const [preview, hover] = useState<number>();
  const [level, setLevel] = useState(
    levels.find((l) => l.plans[0].floorId === initial?.floorId) ?? levels[0],
  );
  const [wing, focusWing] = useState<string>();
  const [saved, setSaved] = useState(new Set<string>());
  const [anotherTime, repeat] = useState(false);
  const [expanded, expand] = useState(false);
  const [receipt, setReceipt] = useState("");
  const [place, select] = useState<Spot | undefined>(initial?.place);
  const [view, show] = useState<"campus" | "pick" | "form" | "thanks" | "done">(
    initial?.place
      ? "form"
      : initial
        ? "pick"
        : adapter.exportCsv && location.hash === "#export"
          ? "done"
          : "campus",
  );
  const panel = useRef<HTMLDivElement>(null);
  const [locate, setLocate] = useState<{ index: number }>();
  const [adding, add] = useState(false);
  const [libraryView, showLibrary] = useState(true);
  const sheet = full?.sheets.find((s) => s.floorId === level.plans[0].floorId);
  const [prior, remember] = useState(() => {
    try {
      return new Set(
        full && !central ? library.stored().map((row) => row.placeId) : [],
      );
    } catch {
      return new Set<string>();
    }
  });

  function openFloor(next: typeof level) {
    showLibrary(true);
    setLocate(undefined);
    add(false);
    setLevel(next);
    focusWing(undefined);
    hover(undefined);
    show("pick");
  }
  function focusRoom(index: number) {
    if (index < 0) return;
    add(false);
    showLibrary(false);
    setLocate({ index });
  }
  function overview() {
    select(undefined);
    focusWing(undefined);
    hover(undefined);
    show("campus");
  }
  useLayoutEffect(() => {
    panel.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [view]);
  const available = (
    full
      ? catalog.filter(
          (s) =>
            s.status !== "pending" ||
            prior.has(s.placeId) ||
            saved.has(s.placeId),
        )
      : spots
  ).filter((p) => level.plans.some((f) => f.floorId === p.floorId));
  const restricted = available.filter((p) => p.status === "restricted");
  const options = place ? remaining(spots, saved, place) : [];
  function suggest(next: Spot) {
    showLibrary(true);
    setLocate(undefined);
    add(false);
    setLevel(
      levels.find((l) => l.plans.some((f) => f.floorId === next.floorId))!,
    );
    repeat(false);
    select(next);
    show("form");
  }
  function pick(id: string) {
    repeat(false);
    const spot = catalog.find(
      (p) =>
        p.placeId === id && level.plans.some((f) => f.floorId === p.floorId),
    );
    if (!spot || spot.status === "restricted") return;
    setLocate(undefined);
    add(false);

    select(spot);

    show("form");
  }
  function back() {
    select(undefined);
    focusWing(undefined);
    show("pick");
  }
  return (
    <div
      className={"libraryApp step-" + view + (full ? " integrated" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape" && view === "form") back();
        else if (e.key === "Escape" && view === "pick") overview();
      }}
    >
      {onMap && (
        <button className="returnMap" onClick={onMap}>
          <ArrowLeft size={17} />
          Back to map
        </button>
      )}
      <div className="mast">
        <School size={21} /> Campus check-in{" "}
        <span>{central ? "Local server demo" : "Offline demo"}</span>
      </div>
      <p className="demoHint">
        {central
          ? "Fictional answers only · Sent to the team’s local test server."
          : "Use fictional answers only. Saved in this browser."}
      </p>
      {central && (view === "campus" || !!onMap) && (
        <details className="collectionNotice">
          <summary>How this demo uses your entry</summary>
          <p>
            Optional test of study-area coverage. The team sees the area, map
            version, visit type, time, noise, crowd, optional seat answer and
            time context. Approved summaries may appear on the test dashboard.
            No names or exact seats. The test database expires entries after 7
            days. The team clears exports manually. Ask the operator to remove
            yours using the receipt. Close this tab to skip.
          </p>
        </details>
      )}
      {full && view === "pick" && (
        <FloorTabs levels={levels} open={openFloor} current={level} />
      )}
      <div className="workspace">
        {view === "campus" && (
          <section className="atlas overview" aria-label="Campus overview">
            <h1>Where did you study?</h1>
            <div className="blueprint">
              <Compass
                plan={false}
                active={campus.buildings
                  .filter((b) => b.buildingId === wing)
                  .map((b) => b.direction)}
              />
              <Model
                campus={campus}
                wing={wing}
                preview={preview}
                choose={(id) => focusWing(wing === id ? undefined : id)}
              />
            </div>
            <p>Campus schematic · Locations pending verification</p>
          </section>
        )}
        {(view === "pick" ||
          view === "form" ||
          (!full && view === "thanks")) && (
          <section
            className="atlas detail"
            aria-label={full ? "Campus floor plan" : "Library floor plan"}
            hidden={view === "thanks"}
            inert={view !== "pick"}
          >
            {view === "pick" && (
              <button className="back" onClick={overview}>
                <ArrowLeft size={16} />
                Campus overview
              </button>
            )}
            {sheet ? (
              <CampusMap
                key={sheet.floorId}
                sheet={sheet}
                spots={available}
                selected={place}
                pick={pick}
                locate={locate}
                focusRoom={focusRoom}
                showLibrary={libraryView}
                setLibrary={showLibrary}
                clearRoom={() => setLocate(undefined)}
                adding={adding}
                add={(enabled) => {
                  if (enabled) setLocate(undefined);
                  add(enabled);
                }}
                lookup={(id) => catalog.find((p) => p.placeId === id)}
              />
            ) : (
              <>
                <div className="floorLine">
                  <h1>Library · {level.label}</h1>
                  {view === "pick" && (
                    <div>
                      {levels.map((l) => (
                        <button
                          key={l.order}
                          aria-pressed={level === l}
                          onClick={() => openFloor(l)}
                        >
                          {l.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <DetailMap
                  key={level.order}
                  floor={level.plans[0]}
                  spots={available}
                  zones={zones.filter(
                    (z) => z.floorId === level.plans[0].floorId,
                  )}
                  areas={areas.filter(
                    (a) => a.spot.floorId === level.plans[0].floorId,
                  )}
                  selected={place}
                  pick={pick}
                />
              </>
            )}
          </section>
        )}
        <div className="entry" ref={panel} tabIndex={-1}>
          {full && view === "campus" ? (
            <FloorMenu levels={levels} open={openFloor} hover={hover} />
          ) : sheet && view === "pick" ? (
            <AreaList
              sheet={sheet}
              spots={available}
              choose={pick}
              adding={adding}
              add={() => {
                add(true);
                document
                  .querySelector(".surveyBoard")
                  ?.scrollIntoView({ block: "nearest" });
              }}
              locate={focusRoom}
              active={locate?.index}
            />
          ) : view === "campus" ? (
            <>
              <h2>Choose a floor</h2>
              <p>Library pilot · 5F and 6F only</p>
              <div className="floorCards">
                {levels.map((l) => {
                  const covered = campus.buildings
                    .filter((b) =>
                      spots.some(
                        (p) =>
                          p.wing === b.buildingId &&
                          l.plans.some((f) => f.floorId === p.floorId),
                      ),
                    )
                    .reverse();
                  return (
                    <button
                      key={l.order}
                      aria-label={l.label}
                      data-match={
                        !!wing && covered.some((b) => b.buildingId === wing)
                      }
                      onMouseEnter={() => hover(l.order)}
                      onMouseLeave={() => hover(undefined)}
                      onFocus={() => hover(l.order)}
                      onBlur={() => hover(undefined)}
                      onClick={() => openFloor(l)}
                    >
                      <b>{l.label}</b>
                      <span>
                        Library
                        <small>
                          {covered
                            .map((b) => b.label.replace(" Hall", ""))
                            .join(" + ")}
                        </small>
                      </span>
                      <ChevronRight size={18} />
                    </button>
                  );
                })}
              </div>
              <p role="status">
                {wing && !spots.some((p) => p.wing === wing)
                  ? "This wing has no demo spots yet. Choose a library floor to continue."
                  : "Choose a floor, then tap a study area to share noise and crowd levels."}
              </p>
            </>
          ) : view === "pick" ? (
            <>
              <h2>Pick a spot</h2>
              <p>
                {level.label} · {level.order === 5 ? "North + West" : "North"}
              </p>
              <div className="spots">
                {available
                  .filter((p) => p.status === "reference")
                  .map((p) => (
                    <button
                      key={p.placeId}
                      data-place={p.placeId}
                      onClick={() => pick(p.placeId)}
                    >
                      <MapPin size={19} />
                      <span>
                        {p.label}
                        <small>{p.markerLabel}</small>
                      </span>
                      <ChevronRight size={18} />
                    </button>
                  ))}
              </div>
              {restricted.map((p) => (
                <div className="accessNote" key={p.placeId}>
                  <LockKeyhole size={18} aria-hidden="true" />
                  <div>
                    <strong>
                      {p.markerLabel} · {p.label}
                    </strong>
                    <span>Restricted</span>
                    <p>
                      Graduate students and approved undergraduates only.
                      Check-ins are closed for this room.
                    </p>
                    <a
                      href="https://library.shanghai.nyu.edu/scholars-space-policy"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Library access policy ↗
                    </a>
                  </div>
                </div>
              ))}
              <p className="hint">Demo map · Locations pending verification.</p>
            </>
          ) : view === "form" && place ? (
            <CheckIn
              anotherTime={anotherTime}
              place={place}
              back={back}
              complete={(id) => {
                if (full && place.status === "pending")
                  remember((previous) => new Set(previous).add(place.placeId));
                setSaved((prev) => new Set(prev).add(place.placeId));
                expand(false);
                setReceipt(id);
                show("thanks");
              }}
            />
          ) : (
            <div className="finish">
              <CheckCircle2 size={40} />
              {view === "thanks" && place ? (
                <>
                  <h2>Thanks for sharing!</h2>
                  <p className="lastSpot">
                    {place.floor} · {place.label} · {place.markerLabel}
                  </p>
                  <p className="savedLine">
                    {central
                      ? "Saved on the local test server."
                      : "Your demo entry was saved in this browser."}
                  </p>
                  {central && (
                    <p className="receipt">
                      Receipt <code>{receipt}</code>
                    </p>
                  )}
                  {options.length > 0 && (
                    <section className="optionalSpots" aria-label="Other areas">
                      <h3>Know any of these areas?</h3>
                      <p>Optional · Only add places you’ve used.</p>
                      <div className="spots">
                        {options
                          .slice(0, expanded ? options.length : 3)
                          .map((p) => (
                            <button
                              key={p.placeId}
                              data-suggest={p.placeId}
                              onClick={() => suggest(p)}
                            >
                              <b>
                                {p.floor} · {p.direction}
                              </b>
                              <span>{p.label}</span>
                              <ChevronRight size={16} />
                            </button>
                          ))}
                      </div>
                      {options.length > 3 && (
                        <button
                          className="showAreas"
                          aria-expanded={expanded}
                          onClick={() => expand(!expanded)}
                        >
                          {expanded
                            ? "Show fewer"
                            : "See all " + options.length + " other areas"}
                        </button>
                      )}
                    </section>
                  )}
                  <div className="continueOptions">
                    <button onClick={back}>Add another spot</button>
                    <button
                      onClick={() => {
                        repeat(true);
                        show("form");
                      }}
                    >
                      Another time here
                    </button>
                  </div>
                  <button
                    className="action"
                    onClick={() => {
                      select(undefined);
                      setSaved(new Set());
                      show("done");
                    }}
                  >
                    Done
                  </button>
                </>
              ) : (
                <>
                  <h2>All done</h2>
                  {onMap ? (
                    <button className="action" onClick={onMap}>
                      Explore map
                    </button>
                  ) : (
                    <p>You can close this tab.</p>
                  )}
                  <button className="doneButton" onClick={overview}>
                    Start again
                  </button>
                  {adapter.exportCsv && <Exports />}
                </>
              )}
            </div>
          )}
        </div>
      </div>
      <FeedbackButton
        key={view}
        place={place}
        revision={campus.mapRevision}
        adapter={adapter}
      />
    </div>
  );
}
function Root() {
  const [hash, setHash] = useState(location.hash);
  const [focus, setFocus] = useState<Spot>();
  const [prefs, update] = useState<Preferences>({
    sample: !central,
    intent: "Deep Focus",
    liveOnly: false,
  });
  useEffect(() => {
    const sync = () => setHash(location.hash);
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  if (!window.hushDashboard || !full) return <App />;
  if (
    hash === "#survey" ||
    hash.startsWith("#check-in/") ||
    hash === "#export"
  ) {
    const [, floorId, id] = hash.split("/");
    const place = library.spots.find(
      (p) =>
        p.status === "reference" && p.placeId === id && p.floorId === floorId,
    );
    const initial = full.sheets.some((s) => s.floorId === floorId)
      ? { floorId, place }
      : undefined;
    return (
      <App
        key={hash}
        initial={initial}
        onMap={() => {
          location.hash = "map";
        }}
      />
    );
  }
  return (
    <Dashboard
      prefs={prefs}
      update={update}
      library={library}
      pack={full}
      central={!!central}
      initial={focus}
      checkIn={(floor, spot) => {
        setFocus(spot);
        location.hash = "check-in/" + floor + (spot ? "/" + spot.placeId : "");
      }}
    />
  );
}
createRoot(document.getElementById("root")!).render(<Root />);
