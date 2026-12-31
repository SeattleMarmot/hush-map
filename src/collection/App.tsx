import { createRoot } from "react-dom/client";
import { useLayoutEffect, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  ArrowLeft,
  Download,
  BookOpen,
  MapPin,
  CheckCircle2,
} from "lucide-react";
import { Plan } from "../features/campus/Plan";
import { anchors } from "../features/summary/Noise";
import { crowds } from "../domain/validation";
import { libraryData, periods, type Answers, type Slot } from "./data";
import "@fontsource-variable/dm-sans/wght.css";
import "../theme.css";
import "./library.css";

const library = libraryData(window.hushOffline?.campus);
type Spot = (typeof library.spots)[number];
const times: Record<Slot, string> = {
  morning: "05–11",
  midday: "11–14",
  afternoon: "14–18",
  evening: "18–05",
};
function Options<T extends string | number | null>({
  title,
  name,
  values,
  value,
  onSelect,
}: {
  title: string;
  name: string;
  values: readonly (readonly [T, string, string?])[];
  value: T | undefined;
  onSelect: (v: T) => void;
}) {
  return (
    <fieldset className={"options " + name}>
      <legend>{title}</legend>
      <div>
        {values.map(([id, label, hint]) => (
          <label key={String(id)} className={id === null ? "unsure" : ""}>
            <input
              type="radio"
              name={name}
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
  const { reportType, timeBlock, noiseLevel, crowd } = fields;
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
    (reportType === "live" || timeBlock) &&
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
            timeBlock,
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
      <Options
        title="Which visit?"
        name="visit"
        values={[
          ["live", "Now", "Here at the moment"],
          ["typical", "Typical", "Your usual visit"],
        ]}
        value={reportType}
        onSelect={(v) => change({ reportType: v })}
      />
      {reportType === "typical" && (
        <Options
          title="What time of day?"
          name="slot"
          values={periods.map((p) => [p, p, times[p]] as const)}
          value={timeBlock}
          onSelect={(v) => change({ reportType, timeBlock: v })}
        />
      )}
      {reportType === "live" && (
        <p className="tip">Shanghai time is recorded when you submit.</p>
      )}
      <Options
        title="How noisy is it?"
        name="noise"
        values={[
          ...anchors.map(
            ([text], i) =>
              [
                (i + 1) as NonNullable<Answers["noiseLevel"]>,
                i === 2 ? "Soft talk" : text,
              ] as const,
          ),
          [null, "Not sure"],
        ]}
        value={noiseLevel}
        onSelect={(v) => change({ ...fields, noiseLevel: v })}
      />
      <Options
        title="How crowded is it?"
        name="crowd"
        values={[...crowds.map((c) => [c, c] as const), [null, "Not sure"]]}
        value={crowd}
        onSelect={(v) => change({ ...fields, crowd: v })}
      />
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
        Local test files only. This browser’s simulated entries are included.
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
  const { campus, levels, spots } = library;
  const [level, setLevel] = useState(levels[0]);
  const [wing, focusWing] = useState<string>();
  const [place, select] = useState<Spot>();
  const [view, show] = useState<"pick" | "form" | "thanks" | "done">(
    location.hash === "#export" ? "done" : "pick",
  );
  const panel = useRef<HTMLDivElement>(null);
  const last = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (view !== "pick") {
      panel.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    } else if (last.current) {
      last.current.focus();
      last.current = null;
    }
  }, [view]);
  const available = spots.filter((p) =>
    level.plans.some((f) => f.floorId === p.floorId),
  );
  function pick(id: string) {
    const spot = available.find((p) => p.placeId === id);
    if (!spot) return;
    last.current = document.activeElement as HTMLElement;
    select(spot);
    focusWing(spot.wing);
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
      }}
    >
      <div className="mast">
        <BookOpen size={21} /> Library check-in <span>Offline demo</span>
      </div>
      <p className="demoHint">
        Use fictional answers only. Saved in this browser.
      </p>
      <div className="workspace">
        {(view === "pick" || view === "form") && (
          <section
            className="atlas"
            aria-label="Library floor plan"
            inert={view !== "pick"}
          >
            <div className="floorLine">
              <h1>Pick a spot</h1>
              <div>
                {levels.map((l) => (
                  <button
                    key={l.order}
                    aria-pressed={l === level}
                    onClick={() => {
                      setLevel(l);
                      focusWing(undefined);
                    }}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="blueprint">
              <Plan
                key={level.order}
                blind
                campus={campus}
                level={level}
                wing={wing}
                choose={(id) => focusWing(id === wing ? undefined : id)}
                locked={false}
                places={available}
                summaries={[]}
                selected={place?.placeId}
                pick={pick}
                suggesting={false}
                setPoint={() => {}}
              />
            </div>
            <p>Simplified map · Locations pending verification</p>
          </section>
        )}
        <div className="entry" ref={panel} tabIndex={-1}>
          {view === "pick" ? (
            <>
              <h2>Library · {level.label}</h2>
              <p>Choose a pin or a place below.</p>
              <div className="spots">
                {available.map((p) => (
                  <button
                    key={p.placeId}
                    data-place={p.placeId}
                    data-focus={wing === p.wing}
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
              <p className="hint">
                Two questions about noise and crowds. No sign-in.
              </p>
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
                  <button className="doneButton" onClick={back}>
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
