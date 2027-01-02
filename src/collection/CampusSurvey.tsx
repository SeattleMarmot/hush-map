import { useMemo, useRef, useState } from "react";
import {
  MapPin,
  MapPinPlus,
  ChevronRight,
  Eye,
  LockKeyhole,
  ArrowUp,
  BookOpen,
  Scan,
  Layers,
  Check,
  X,
  TriangleAlert,
} from "lucide-react";
import { FacilityKey } from "../floors/Rooms";
import { MapPanel, type Camera } from "../floors/MapPanel";
import type { Level } from "../domain/layout";
import type { Point } from "../floors/levels";
import type { libraryData } from "./data";
import { cell, libraryWindow, type SheetData } from "./campus";
import "./campus.css";

type Spot = ReturnType<typeof libraryData>["catalog"][number];
type Nav = { levels: Level[]; open: (l: Level) => void };
export function FloorMenu({
  levels,
  open,
  hover,
}: { hover: (order?: number) => void } & Nav) {
  return (
    <>
      <h2>Choose a floor</h2>
      <p>Browse the whole campus or start in the library.</p>
      <div className="floorCards">
        {levels
          .filter((l) => l.order === 5 || l.order === 6)
          .map((l) => (
            <button
              key={l.order}
              aria-label={l.label}
              onClick={() => open(l)}
              onMouseEnter={() => hover(l.order)}
              onMouseLeave={() => hover()}
              onFocus={() => hover(l.order)}
              onBlur={() => hover()}
            >
              <b>{l.label}</b>
              <span>
                Library<small>{l.order === 5 ? "North + West" : "North"}</small>
              </span>
              <ChevronRight size={18} />
            </button>
          ))}
      </div>
      <h3 className="floorSub">
        <Layers size={16} />
        Other floors
      </h3>
      <div className="floorGrid">
        {levels
          .filter((l) => l.order !== 5 && l.order !== 6)
          .map((l) => (
            <button
              key={l.order}
              aria-label={l.label}
              onClick={() => open(l)}
              data-view={l.order >= 7}
              onMouseEnter={() => hover(l.order)}
              onMouseLeave={() => hover()}
            >
              {l.label}
              {l.order >= 7 && <Eye size={15} />}
            </button>
          ))}
      </div>
      <p className="openingNote">
        <Eye size={16} />
        7F–9F are view only. Student access is unverified.
      </p>
    </>
  );
}
export function FloorTabs({ levels, open, current }: Nav & { current: Level }) {
  return (
    <div className="levelTabs" role="group" aria-label="All campus floors">
      {levels.map((l) => (
        <button
          key={l.order}
          aria-pressed={current === l}
          onClick={() => open(l)}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
export function CampusMap({
  sheet,
  spots,
  selected,
  pick,
  locate,
  showLibrary,
  setLibrary,
  focusRoom,
  clearRoom,
  adding,
  add,
  lookup,
}: {
  sheet: SheetData;
  spots: Spot[];
  selected?: Spot;
  pick: (id: string) => void;
  locate?: { index: number };
  showLibrary: boolean;
  setLibrary: (enabled: boolean) => void;
  focusRoom: (index: number) => void;
  clearRoom: () => void;
  adding: boolean;
  add: (v: boolean) => void;
  lookup: (id: string) => Spot | undefined;
}) {
  const { label } = sheet;
  const use = sheet.details.use;
  const hasLibrary = !!use?.anchors;
  const locatedRoom = locate && sheet.details.items[locate.index]?.label;
  const libraryView = useRef<Camera>(undefined);
  const floorView = useRef<Camera>(undefined);
  const [message, say] = useState("");
  const [proposal, propose] = useState<Spot>();
  const isOnly = use?.reviewOnly;
  const cropped = !selected && showLibrary && hasLibrary;
  const viewport = useMemo(
    () => (cropped ? libraryWindow(sheet) : undefined),
    [cropped, sheet],
  );
  const { drawing: d, details } = viewport ?? sheet;
  const camera = useMemo(
    () =>
      selected
        ? { point: [selected.xNorm, selected.yNorm] as Point, scale: 5 }
        : undefined,
    [selected],
  );
  const tap = (pt: Point, i?: number) => {
    const p = viewport ? viewport.toFloor(pt) : pt;
    propose(undefined);
    const item = i === undefined ? undefined : details.items[i];
    const name = item?.label;
    if (name && use?.restricted?.includes(name)) {
      clearRoom();
      say(name + " is restricted and unavailable for check-in.");
      return false;
    }
    if (name && use?.meetingRooms?.includes(name)) {
      say("");
      focusRoom(sheet.details.items.findIndex((room) => room.label === name));
      return true;
    }
    if (isOnly) {
      say("This floor is view only.");
      return false;
    }
    const match = spots.find((spot) => spot.placeId === name?.toLowerCase());
    if (match) {
      pick(match.placeId);
      return true;
    }
    if (!adding) return false;
    const area = !viewport || viewport.visible(p) ? cell(sheet, p) : undefined;
    const spot = area && lookup(area.id);
    if (!spot || (viewport && area && !viewport.visible(area.center))) {
      propose(undefined);
      say(
        "Choose an unmarked area inside the floor outline, away from rooms and facilities.",
      );
      return true;
    }
    const nearby = spots.find(
      (s) => Math.hypot(s.xNorm - p[0], s.yNorm - p[1]) < 0.028,
    );
    if (nearby) {
      pick(nearby.placeId);
      return true;
    }
    propose(spot);
    say("");
    return true;
  };
  const pins = selected ? [selected] : spots;
  const renderPin = (spot: Spot, proposed = false) => {
    const point: Point = [spot.xNorm, spot.yNorm];
    if (viewport && !viewport.visible(point)) return null;
    const [x, y] = viewport ? viewport.toView(point) : point;
    const isNew = spot.status === "pending";
    return (
      <button
        key={spot.placeId}
        type="button"
        data-campus-pin={spot.placeId}
        data-wing={spot.direction}
        title={spot.label}
        aria-label={spot.label + " · " + spot.markerLabel}
        className={
          "surveyPin" +
          (isNew ? " newPin" : "") +
          (selected ? " currentPin" : "")
        }
        onClick={(e) => {
          e.stopPropagation();
          if (!selected) pick(spot.placeId);
        }}
        style={{ left: x * 100 + "%", top: y * 100 + "%" }}
      >
        {isNew ? <MapPinPlus size={16} /> : <MapPin size={17} />}
        {(!isNew || proposed || selected) && (
          <span>{isNew ? "Review" : spot.markerLabel}</span>
        )}
      </button>
    );
  };
  return (
    <div
      className="campusViewport"
      data-selected={!!selected}
      data-crop={cropped}
      data-wing-view={use?.westEnd ? "NW" : "N"}
      data-adding={adding}
    >
      {!selected && (
        <div className="campusTools">
          <h1>
            {label}
            <span>
              {hasLibrary
                ? showLibrary
                  ? "Library"
                  : "Full floor"
                : isOnly
                  ? "View only"
                  : "Floor plan"}
            </span>
          </h1>
          {hasLibrary && (
            <button
              onClick={() => {
                clearRoom();
                setLibrary(!showLibrary);
                propose(undefined);
                say("");
              }}
            >
              {showLibrary ? <Scan size={15} /> : <BookOpen size={15} />}
              {showLibrary ? "Full floor" : "Library"}
            </button>
          )}
          {!isOnly && (
            <button
              aria-pressed={adding}
              className="pinAction"
              onClick={() => {
                add(!adding);
                say("");
                propose(undefined);
              }}
            >
              {adding ? <X size={16} /> : <MapPinPlus size={16} />}
              {adding ? "Cancel" : "Add a pin"}
            </button>
          )}
        </div>
      )}
      <div className="surveyBoard" data-gesture-surface="">
        <MapPanel
          key={selected?.placeId ?? (cropped ? "library" : "floor")}
          drawing={d}
          details={details}
          focus="all"
          level={label}
          locate={locate}
          survey={{
            content: (
              <>
                {pins.map((s) => renderPin(s))}
                {proposal && adding && !selected && renderPin(proposal, true)}
              </>
            ),
            onTap: tap,
            onReset: () => {
              clearRoom();
              say("");
            },
            focus: camera,
            bookmark: selected ? undefined : cropped ? libraryView : floorView,
            compact: !!selected,
          }}
        />
        {!selected && (
          <span className="northHint">
            <ArrowUp size={14} />N
          </span>
        )}
      </div>
      {!selected && (
        <>
          <div className="facilityKey">
            <span>
              <FacilityKey kind="stairs" />
              Stairs
            </span>
            <span>
              <FacilityKey kind="lift" />
              Lift
            </span>
            {details.items.some((i) => i.kind === "wc") && (
              <span>
                <FacilityKey kind="wc" />
                WC
              </span>
            )}
          </div>
          {proposal && adding ? (
            <div className="confirmArea">
              <span>
                Suggest this area?{" "}
                <small>Only an approximate area will be saved.</small>
              </span>
              <button
                onClick={() => {
                  pick(proposal.placeId);
                  propose(undefined);
                }}
              >
                <Check size={16} />
                Use area
              </button>
            </div>
          ) : (
            <p className="mapHelp" role="status">
              {(!adding && locatedRoom
                ? locatedRoom + " · Meeting room. Student access unverified."
                : message) ||
                (adding
                  ? "Tap an unmarked common area. Suggestions stay pending review."
                  : isOnly
                    ? "M marks a meeting room. Select a room to zoom in."
                    : hasLibrary
                      ? "Tap a pin to check in. Pinch to zoom, drag to move."
                      : "Pinch to zoom. Use Add a pin to suggest a shared study area.")}
            </p>
          )}
        </>
      )}
    </div>
  );
}
export function AreaList({
  sheet,
  spots,
  locate,
  active,
  choose,
  add,
  adding,
}: {
  sheet: SheetData;
  spots: Spot[];
  locate: (i: number) => void;
  active?: number;
  choose: (id: string) => void;
  add: () => void;
  adding: boolean;
}) {
  const use = sheet.details.use;
  const meetings = use?.meetingRooms?.length ? (
    <section className="meetingInfo" aria-label="Meeting rooms">
      <h3 className="floorSub">
        <b className="meetingKey" aria-hidden="true">
          M
        </b>
        Meeting rooms · {use.meetingRooms.length}
      </h3>
      <div className="floorGrid meetings">
        {use.meetingRooms.map((name) => {
          const index = sheet.details.items.findIndex((i) => i.label === name);
          return (
            <button
              key={name}
              aria-pressed={index === active}
              onClick={() => locate(index)}
            >
              {name}
            </button>
          );
        })}
      </div>
      <p>
        Choose a room to locate it on the full floor. Student access has not
        been verified.
      </p>
    </section>
  ) : null;
  if (use?.reviewOnly)
    return (
      <>
        <h2>{sheet.label} · View only</h2>
        <p>This floor is not open for check-ins.</p>
        {meetings}
      </>
    );
  return (
    <>
      <h2>{spots.length ? "Pick a spot" : "Suggest an area"}</h2>
      <p>
        {use?.anchors
          ? "Library · " + (sheet.label === "5F" ? "North + West" : "North")
          : sheet.label +
            (spots.length
              ? " · Suggestions pending review"
              : " · No confirmed areas yet.")}
      </p>
      {spots.length > 0 && (
        <div className="spots">
          {spots.map((p) => (
            <button
              key={p.placeId}
              data-place={p.placeId}
              onClick={() => choose(p.placeId)}
            >
              <MapPin size={19} />
              <span>
                {p.label}
                <small>
                  {p.markerLabel}
                  {p.status === "pending" ? " · Pending review" : ""}
                </small>
              </span>
              <ChevronRight size={17} />
            </button>
          ))}
        </div>
      )}
      {use?.restricted?.map((id) => (
        <div key={id} className="closedArea">
          <LockKeyhole size={16} />
          {id} · Restricted access
        </div>
      ))}
      {meetings}
      {!use?.anchors && (
        <div className="proposalText">
          <p>
            Use a fictional example in an unmarked common area. Rooms and
            facilities are excluded.
          </p>
          <button onClick={add} className="action">
            {adding ? "Return to map" : "Add a suggested pin"}
          </button>
        </div>
      )}
      <p className="hint">
        <TriangleAlert size={14} />{" "}
        {use?.anchors
          ? "Demo pins are approximate. Locations have not been verified."
          : "New pins stay local and pending review."}
      </p>
    </>
  );
}
