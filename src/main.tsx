import { createRoot } from "react-dom/client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  Layers3,
  Map,
  MapPinPlus,
  RotateCcw,
  X,
  Box,
  Info,
} from "lucide-react";
import { DemoReportRepository } from "./services/demoReportRepository";
import type { ReportRepository } from "./services/reportRepository";
import type {
  CornerInput,
  Floor,
  Noise,
  Period,
  Point,
  ReportInput,
  Summary,
} from "./domain/types";
import { floorsFor, wingAt } from "./domain/layout";
import { Compass } from "./features/campus/Compass";
import { Model } from "./features/campus/Model";
import { Plan } from "./features/campus/Plan";
import { Report, Submit, type Status } from "./features/annotation/Report";
import {
  anchors,
  Meta,
  Meter,
  nameOf,
  PeriodSwitch,
  timeIn,
} from "./features/summary/Noise";
import campusUrl from "./data/campus.demo.json?url&no-inline";
import "@fontsource-variable/dm-sans/wght.css";
import "./theme.css";

function Demo() {
  return (
    <span className="demo">
      <i />
      Demo / Fictional noise
    </span>
  );
}
function Recovery({ repo }: { repo?: ReportRepository }) {
  return (
    <main className="recovery">
      <Demo />
      <h1>Can’t load the demo</h1>
      <p>Check local storage and the map dataset.</p>
      <button className="outline" onClick={() => location.reload()}>
        Retry
      </button>
      {repo && (
        <button
          className="outline"
          onClick={async () => {
            if (
              confirm(
                "Replace local demo reports and suggestions with the original examples?",
              )
            ) {
              try {
                await repo.reset();
                location.reload();
              } catch {
                alert("Local storage is unavailable.");
              }
            }
          }}
        >
          Reset demo
        </button>
      )}
    </main>
  );
}
function App({ repo }: { repo: ReportRepository }) {
  const campus = repo.listCampus();
  const library = campus.floors.filter((f) => f.libraryZones).reverse();
  const first =
    library[0] ??
    campus.floors.find(
      (f) =>
        f.buildingId === campus.buildings[0].buildingId && f.sortOrder === 2,
    ) ??
    campus.floors.find((f) => f.buildingId === campus.buildings[0].buildingId)!;
  const [{ floor, wing }, setSelection] = useState({
    floor: first,
    wing: first.buildingId,
  });
  const [preview, previewFloor] = useState<string>();
  const [plan, setPlan] = useState(false);
  const [selected, select] = useState<string>();
  const [suggesting, suggest] = useState(false);
  const [period, periodTo] = useState<Period>("live");
  const [point, pin] = useState<Point>();
  const [description, describe] = useState("");
  const [noise, rate] = useState<Noise>();
  const [status, update] = useState<Status>("idle");
  const [failed, fail] = useState(false);
  const [compact, setCompact] = useState(
    () => matchMedia("(max-width:880px)").matches,
  );
  useEffect(() => {
    const media = matchMedia("(max-width:880px)");
    const resize = () => setCompact(media.matches);
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  const [clock, tick] = useState(Date.now);
  const [summaries, show] = useState<Summary[]>(() =>
    repo.getSummaries(
      repo.listPlaces(first.floorId).map((p) => p.placeId),
      "live",
    ),
  );
  const request = useRef<ReportInput | CornerInput | undefined>(undefined);
  const busy = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const places = repo.listPlaces(floor.floorId);
  const floors = floorsFor(campus, wing);
  const building = campus.buildings.find((b) => b.buildingId === wing)!;
  const place = places.find((p) => p.placeId === selected);
  const focused = place ?? (suggesting ? point : undefined);
  const visibleWings = campus.buildings
    .filter((b) =>
      focused
        ? wingAt(floor, focused) === b.buildingId
        : floor.libraryZones
          ? floor.libraryZones.some((z) => z.buildingId === b.buildingId)
          : b.buildingId === wing,
    )
    .sort((a, b) => Number(b.direction === "N") - Number(a.direction === "N"));
  const directions = visibleWings.map((b) => b.direction);
  const context =
    directions.join(" + ") +
    " · " +
    (floor.libraryZones ? "Library " : "") +
    floor.label;
  const editing = !!place || suggesting;
  const modal = compact && !!place;
  const restoreTo = useRef<string | undefined>(undefined);
  // Commit focus before the next key press, including when motion is disabled.
  useLayoutEffect(() => {
    if (editing) {
      if (panel.current) panel.current.scrollTop = 0;
      back.current?.focus({ preventScroll: true });
      if (suggesting) window.scrollTo(0, 0);
    } else if (restoreTo.current) {
      document
        .getElementById(restoreTo.current)
        ?.focus({ preventScroll: true });
    }
    restoreTo.current = undefined;
  }, [editing, selected, suggesting]);
  useLayoutEffect(() => {
    if (status === "saved" || status === "failed")
      back.current?.focus({ preventScroll: true });
  }, [status]);
  const title = place?.label ?? "Suggest a spot";
  function clearDraft() {
    request.current = undefined;
    update("idle");
  }
  function close(restore = true) {
    if (busy.current) return;
    select(undefined);
    suggest(false);
    rate(undefined);
    pin(undefined);
    describe("");
    clearDraft();
    if (editing && restore)
      restoreTo.current = selected ? "row-" + selected : "suggest";
  }
  function refresh(f: Floor, p: Period) {
    try {
      show(
        repo.getSummaries(
          repo.listPlaces(f.floorId).map((s) => s.placeId),
          p,
        ),
      );
    } catch {
      fail(true);
    }
  }
  function changePeriod(p: Period) {
    if (busy.current || p === period) return;
    clearDraft();
    rate(undefined);
    periodTo(p);
    refresh(floor, p);
  }
  function changeFloor(f: Floor, detail = true, from = wing) {
    if (busy.current) return;
    previewFloor(undefined);
    close(false);
    setPlan(detail);
    setSelection({
      floor: f,
      wing: floorsFor(campus, from).includes(f) ? from : f.buildingId,
    });
    refresh(f, period);
  }
  function choose(id: string) {
    const choices = floorsFor(campus, id);
    changeFloor(
      choices.find((f) => f.sortOrder === floor.sortOrder) ?? choices[0],
      plan,
      id,
    );
  }
  function edit(id?: string) {
    if (busy.current) return;
    clearDraft();
    const target = places.find((p) => p.placeId === id);
    if (target) setSelection({ floor, wing: wingAt(floor, target) ?? wing });
    select(id);
    suggest(!id);
    setPlan(true);
    rate(undefined);
    pin(undefined);
    describe("");
  }
  useEffect(() => {
    const poll = () => {
      if (busy.current) return;
      tick(Date.now());
      try {
        show(
          repo.getSummaries(
            repo.listPlaces(floor.floorId).map((s) => s.placeId),
            period,
          ),
        );
      } catch {
        fail(true);
      }
    };
    const interval = setInterval(poll, 30000);
    window.addEventListener("storage", poll);
    return () => {
      clearInterval(interval);
      window.removeEventListener("storage", poll);
    };
  }, [floor, period, repo]);
  async function send() {
    if (busy.current || status === "saved") return;
    busy.current = true;
    update("saving");
    try {
      if (!request.current) {
        const base = {
          floorId: floor.floorId,
          mapRevision: floor.mapRevision,
          requestId: crypto.randomUUID(),
        };
        if (place && noise)
          request.current = {
            ...base,
            placeId: place.placeId,
            noiseLevel: noise,
            ...(period === "live"
              ? { reportType: "live", observedAt: new Date().toISOString() }
              : { reportType: "typical", timeBlock: period }),
          };
        else if (suggesting && point)
          request.current = {
            ...base,
            ...point,
            shortDescription: description,
          };
        else throw Error();
      }
      const payload = request.current;
      if ("placeId" in payload) {
        await repo.submitReport(payload);
        const [next] = repo.getSummaries([payload.placeId], period);
        show((old) =>
          old.map((s) => (s.placeId === payload.placeId ? next : s)),
        );
      } else await repo.submitSuggestion(payload);
      update("saved");
      if (panel.current) panel.current.scrollTop = 0;
    } catch {
      update("failed");
    } finally {
      busy.current = false;
    }
  }
  if (failed) return <Recovery repo={repo} />;
  return (
    <div
      className={
        "app " + (place ? "reportOpen" : "") + (suggesting ? " cornerOpen" : "")
      }
      onKeyDown={(e) => {
        if (modal && e.key === "Tab") {
          const controls = panel.current?.querySelectorAll(
            "button:not(:disabled),select,input:checked,fieldset:not(:has(:checked)) label:first-of-type input",
          );
          const last = controls?.[controls.length - 1];
          if (e.shiftKey && e.target === back.current) {
            e.preventDefault();
            (last as HTMLElement)?.focus();
          } else if (!e.shiftKey && e.target === last) {
            e.preventDefault();
            back.current?.focus();
          }
        }
        if (e.key === "Escape") {
          if (editing) close();
          else setPlan(false);
        }
      }}
    >
      <header inert={modal}>
        <div className="wrap top">
          <div className="brand">
            <img src="/mark.svg" alt="" />
            Hush
          </div>
          <Demo />
          <span className="clock">
            <Clock3 size={16} />
            {timeIn(clock, campus.timezone)} · {campus.timezone}
          </span>
          <button
            className="reset"
            aria-label="Reset demo"
            onClick={async () => {
              if (
                !busy.current &&
                confirm("Reset all local demo reports and pending suggestions?")
              ) {
                try {
                  await repo.reset();
                  location.reload();
                } catch {
                  fail(true);
                }
              }
            }}
          >
            <RotateCcw size={16} />
            <span>Reset demo</span>
          </button>
        </div>
      </header>
      <main className="wrap">
        <div className="intro" inert={modal}>
          <div>
            <h1>
              Find your <em>quiet.</em>
            </h1>
            <p>
              Library plans are simplified. Other floors and all noise reports
              are fictional.
            </p>
          </div>
          <div className="libraryBar" role="group" aria-label="Library pilot">
            <BookOpen size={17} />
            Library
            {library.map((f) => (
              <button
                key={f.floorId}
                aria-label={"Library " + f.label}
                aria-pressed={f === floor}
                onClick={() => changeFloor(f, true, f.buildingId)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <button
            className="outline"
            id="suggest"
            disabled={suggesting}
            onClick={() => edit()}
          >
            <MapPinPlus size={18} />
            Suggest a spot
          </button>
        </div>
        <div className="layout">
          <section inert={modal} className="scene" aria-label="Campus map">
            <div className="toolbar">
              <div className="tabs views">
                <button
                  aria-pressed={!plan}
                  onClick={() => {
                    if (!busy.current) {
                      close(false);
                      setPlan(false);
                    }
                  }}
                >
                  <Box size={17} />
                  Campus
                </button>
                <button aria-pressed={plan} onClick={() => setPlan(true)}>
                  <Map size={17} />
                  Floor plan
                </button>
              </div>
              <div className="location">{context}</div>
            </div>
            <Compass active={directions} plan={plan} />
            <div className="art" key={plan ? "plan" : "overview"}>
              {plan ? (
                <Plan
                  locked={status === "saved" || status === "saving"}
                  key={floor.floorId + (suggesting ? "-placing" : "")}
                  {...{ floor, places, summaries, selected, suggesting, point }}
                  pick={edit}
                  setPoint={(p) => {
                    if (!busy.current && status !== "saved") {
                      setSelection({ floor, wing: wingAt(floor, p) ?? wing });
                      pin(p);
                      clearDraft();
                    }
                  }}
                />
              ) : (
                <Model
                  preview={preview}
                  campus={campus}
                  current={floor}
                  wing={wing}
                  choose={choose}
                  open={changeFloor}
                />
              )}
            </div>
            <div className="rail" role="group" aria-label="Floors">
              <span className="railWing" aria-label={building.label}>
                {building.direction}
              </span>
              {floors.map((f, i) => (
                <button
                  key={f.floorId}
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") previewFloor(f.floorId);
                  }}
                  onPointerLeave={() => previewFloor(undefined)}
                  onFocus={() => previewFloor(f.floorId)}
                  onBlur={() => previewFloor(undefined)}
                  aria-pressed={floor === f}
                  onClick={() => changeFloor(f)}
                  onKeyDown={(e) => {
                    const d = ["ArrowUp", "ArrowLeft"].includes(e.key)
                      ? -1
                      : ["ArrowDown", "ArrowRight"].includes(e.key)
                        ? 1
                        : 0;
                    if (d) {
                      e.preventDefault();
                      const next = (i + d + floors.length) % floors.length;
                      const buttons =
                        e.currentTarget.parentElement!.querySelectorAll(
                          "button",
                        );
                      buttons[next].focus();
                      changeFloor(floors[next]);
                    }
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="legend" aria-label="Noise levels">
              {anchors.map(([label], i) => (
                <span key={label}>
                  <i className={"n" + (i + 1)} />
                  {label}
                </span>
              ))}
            </div>
          </section>
          <aside
            role={modal ? "dialog" : undefined}
            aria-modal={modal || undefined}
            ref={panel}
            className={editing ? "editing" : ""}
            aria-label={editing ? title : "Study spots"}
            aria-busy={status === "saving"}
          >
            {!editing ? (
              <>
                <div className="heading">
                  <label className="pick">
                    <span className="direction">{building.direction}</span>
                    {building.label}
                    <ChevronDown size={18} />
                    <select
                      aria-label="Building"
                      value={wing}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {campus.buildings.map((b) => (
                        <option key={b.buildingId} value={b.buildingId}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="pick floor">
                    {floor.label}
                    <ChevronDown size={16} />
                    <select
                      aria-label="Floor"
                      value={floor.floorId}
                      onChange={(e) =>
                        changeFloor(
                          floors.find((f) => f.floorId === e.target.value)!,
                        )
                      }
                    >
                      {floors.map((f) => (
                        <option key={f.floorId} value={f.floorId}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="mapNote">
                  {floor.libraryZones ? (
                    <>
                      <b>{context}</b> · Simplified plan
                      <br />
                      Pins pending verification · Demo noise only
                    </>
                  ) : (
                    <>{context} · Fictional plan and reports</>
                  )}
                </div>
                <PeriodSwitch period={period} set={changePeriod} />
                <div className="listHead">
                  <h2>
                    Study spots <span>{places.length}</span>
                  </h2>
                  <small>
                    {period === "live" ? "Last 2 hours" : "Typical only"}
                  </small>
                </div>
                {places.map((p, i) => {
                  const s = summaries[i];
                  return (
                    <button
                      className="row"
                      id={"row-" + p.placeId}
                      key={p.placeId}
                      onClick={() => edit(p.placeId)}
                    >
                      <Meter value={s.noiseMedian} />
                      <span>
                        {p.label}{" "}
                        {p.markerLabel && (
                          <small className="spotCode">{p.markerLabel}</small>
                        )}
                        <span className={"level n" + (s.noiseMedian ?? 0)}>
                          {nameOf(s)}
                        </span>
                        <Meta s={s} />
                      </span>
                      <ChevronRight size={18} />
                    </button>
                  );
                })}
                {!places.length && (
                  <div className="empty">
                    <Layers3 size={32} />
                    <h3>No spots on this floor yet</h3>
                    <p>Try another floor or suggest a spot.</p>
                  </div>
                )}
                <div className="note">
                  <Info size={16} />
                  {period === "live"
                    ? "Based on demo reports. Tap a spot to add yours."
                    : "Typical patterns don’t describe current noise."}
                </div>
              </>
            ) : (
              <>
                <div className="editHead">
                  <div>
                    <small>{context}</small>
                    <h2>{title}</h2>
                  </div>
                  <button
                    aria-label="Back to spots"
                    ref={back}
                    onClick={() => close()}
                  >
                    <X size={20} />
                  </button>
                </div>
                <div className="sheetDemo">
                  <Demo />
                </div>
                <div inert={status === "saving"}>
                  {place ? (
                    <Report
                      summary={summaries[places.indexOf(place)]}
                      zone={campus.timezone}
                      {...{ period, status, close, send }}
                      setPeriod={changePeriod}
                      value={noise}
                      setValue={(v) => {
                        clearDraft();
                        rate(v);
                      }}
                    />
                  ) : status === "saved" ? (
                    <div role="status" className="success">
                      <CheckCircle2 size={38} />
                      <h3>Suggestion pending</h3>
                      <p>
                        Stored locally for review. It won’t appear in the spot
                        list.
                      </p>
                      <button className="primary" onClick={() => close()}>
                        <ArrowLeft size={18} />
                        Back to spots
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        send();
                      }}
                    >
                      <p>
                        {floor.libraryZones
                          ? "Pin a demo suggestion inside a study area."
                          : "Pin a fictional corner on the plan."}{" "}
                        Suggestions stay pending until reviewed.
                      </p>
                      <label className="description">
                        Short description
                        <textarea
                          maxLength={100}
                          value={description}
                          placeholder="e.g. Bench beside the planter"
                          onChange={(e) => {
                            describe(e.target.value);
                            clearDraft();
                          }}
                        />
                      </label>
                      <small>Demo only. Leave out personal details.</small>
                      <Submit
                        status={status}
                        label={
                          point ? "Submit suggestion" : "Place a pin first"
                        }
                        disabled={!point || !description.trim()}
                      />
                    </form>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
root.render(
  <main className="recovery">
    <Demo />
    <p>Loading campus…</p>
  </main>,
);
async function start() {
  let repo: DemoReportRepository | undefined;
  try {
    const response = await fetch(campusUrl);
    repo = new DemoReportRepository(await response.json(), localStorage);
    repo.getSummaries([], "live");
    root.render(<App repo={repo} />);
  } catch {
    root.render(<Recovery repo={repo} />);
  }
}
void start();
