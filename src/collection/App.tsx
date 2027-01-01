import { createRoot } from "react-dom/client";
import { useLayoutEffect, useRef, useState } from "react";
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

const library = libraryData(window.hushOffline?.campus);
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
  place,
  back,
  complete,
}: {
  place: Spot;
  back: () => void;
  complete: () => void;
}) {
  const [fields, set] = useState<Partial<Answers>>({});
  const { reportType, timeBlock, dayType, recency, noiseLevel, crowd, seats } =
    fields;
  const [error, fail] = useState(false);
  const pending = useRef<ReturnType<typeof library.makeRow> | undefined>(
    undefined,
  );
  function change(next: Partial<Answers>) {
    pending.current = undefined;
    fail(false);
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
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        try {
          pending.current ??= library.makeRow(place.placeId, {
            reportType,
            noiseLevel,
            crowd,
            seats,
            ...(reportType === "typical"
              ? { timeBlock, dayType, recency }
              : {}),
          });
          library.save(pending.current);
          complete();
        } catch {
          fail(true);
        }
      }}
    >
      <button type="button" className="back" onClick={back}>
        <ArrowLeft size={16} />
        Change spot
      </button>
      <h2>{place.label}</h2>
      <p className="where">
        {place.floor} · {place.direction} · {place.markerLabel}
      </p>
      {place.status === "pending" && (
        <p className="tip">
          Pending review · Only an approximate area is saved.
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
          reportType === "typical" ? "Any free seats then?" : "Any free seats?"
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
      {error && (
        <p role="alert">
          Couldn’t save locally. Allow browser storage and retry.
        </p>
      )}
      <button className="action" type="submit" disabled={!ready}>
        {error ? "Retry" : "Submit demo"}
      </button>
    </form>
  );
}
function Exports() {
  const [failed, fail] = useState(false);
  function download(kind: "Places" | "Observations") {
    try {
      const csv =
        kind === "Places" ? library.placesCsv() : library.observationsCsv();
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
        Local test files only. Match the two exports by place ID, floor and map
        revision. New areas stay pending until reviewed.
      </p>
      {(["Places", "Observations"] as const).map((kind) => (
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

function App() {
  const { campus, levels, spots, catalog, areas, zones } = library;
  const [preview, hover] = useState<number>();
  const [level, setLevel] = useState(levels[0]);
  const [wing, focusWing] = useState<string>();
  const [place, select] = useState<Spot>();
  const [view, show] = useState<"campus" | "pick" | "form" | "thanks" | "done">(
    location.hash === "#export" ? "done" : "campus",
  );
  const panel = useRef<HTMLDivElement>(null);
  function openFloor(next: typeof level) {
    setLevel(next);
    focusWing(undefined);
    hover(undefined);
    show("pick");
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
  const available = spots.filter((p) =>
    level.plans.some((f) => f.floorId === p.floorId),
  );
  const restricted = available.filter((p) => p.status === "restricted");
  function pick(id: string) {
    const spot = catalog.find(
      (p) =>
        p.placeId === id && level.plans.some((f) => f.floorId === p.floorId),
    );
    if (!spot || spot.status === "restricted") return;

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
      className={"libraryApp step-" + view}
      onKeyDown={(e) => {
        if (e.key === "Escape" && view === "form") back();
        else if (e.key === "Escape" && view === "pick") overview();
      }}
    >
      <div className="mast">
        <School size={21} /> Campus check-in <span>Offline demo</span>
      </div>
      <p className="demoHint">
        Use fictional answers only. Saved in this browser.
      </p>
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
        {(view === "pick" || view === "form") && (
          <section
            className="atlas detail"
            aria-label="Library floor plan"
            inert={view !== "pick"}
          >
            {view === "pick" && (
              <button className="back" onClick={overview}>
                <ArrowLeft size={16} />
                Campus overview
              </button>
            )}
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
              zones={zones.filter((z) => z.floorId === level.plans[0].floorId)}
              areas={areas.filter(
                (a) => a.spot.floorId === level.plans[0].floorId,
              )}
              selected={place}
              pick={pick}
            />
          </section>
        )}
        <div className="entry" ref={panel} tabIndex={-1}>
          {view === "campus" ? (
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
              place={place}
              back={back}
              complete={() => show("thanks")}
            />
          ) : (
            <div className="finish">
              <CheckCircle2 size={40} />
              {view === "thanks" ? (
                <>
                  <h2>Thanks for sharing!</h2>
                  <p>Your demo entry was saved in this browser.</p>
                  <button className="action" onClick={back}>
                    Add another spot
                  </button>
                  <button className="doneButton" onClick={() => show("done")}>
                    Done
                  </button>
                </>
              ) : (
                <>
                  <h2>All done</h2>
                  <p>You can close this tab.</p>
                  <button className="doneButton" onClick={overview}>
                    Start again
                  </button>
                  <Exports />
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
