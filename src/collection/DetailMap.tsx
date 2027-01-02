import { useLayoutEffect, useRef, useState } from "react";
import {
  Minus,
  Plus,
  MapPin,
  MapPinPlus,
  Maximize2,
  LockKeyhole,
  Check,
} from "lucide-react";
import { mapUrl } from "../services/assets";
import type { Floor } from "../domain/types";
import type { libraryData } from "./data";
type Inventory = ReturnType<typeof libraryData>;
type Spot = Inventory["catalog"][number];
const clamp = (n: number) => Math.max(1, Math.min(4, n));

export function DetailMap({
  floor,
  spots,
  areas,
  zones,
  selected,
  pick,
}: {
  floor: Floor;
  spots: Spot[];
  areas: Inventory["areas"];
  zones: Inventory["zones"];
  selected?: Spot;
  pick: (id: string) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [adding, add] = useState(false);
  const [notice, warn] = useState("");
  const [preview, setPreview] = useState<{ index: number; cell: number }>();
  const activeZone = zones.find((z) => z.index === preview?.index);
  const candidate = preview && activeZone?.cells[preview.cell];
  const rect =
    activeZone && preview
      ? {
          left:
            100 *
              (activeZone.zone.left +
                ((preview.cell % activeZone.cols) *
                  (activeZone.zone.right - activeZone.zone.left)) /
                  activeZone.cols) +
            "%",
          top:
            100 *
              (activeZone.zone.top +
                (Math.floor(preview.cell / activeZone.cols) *
                  (activeZone.zone.bottom - activeZone.zone.top)) /
                  activeZone.rows) +
            "%",
          width:
            (100 * (activeZone.zone.right - activeZone.zone.left)) /
              activeZone.cols +
            "%",
          height:
            (100 * (activeZone.zone.bottom - activeZone.zone.top)) /
              activeZone.rows +
            "%",
        }
      : undefined;
  function previewCell(index: number, cell: number | undefined) {
    if (cell === undefined) return;
    warn("");
    setPreview({ index, cell });
  }
  const [size, resize] = useState({ width: 0, height: 0 });
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const moved = useRef(false);
  const center = useRef({ x: 0.5, y: 0.5 });
  const ratio = floor.viewBox[2] / floor.viewBox[3];
  // On desktop the check-in form uses a wider column than the spot list.
  // Keep the selected area at least 1.9× the fitted map after that resize.
  const width = selected
    ? Math.max(1, size.width - 34) * Math.max(2.3, zoom)
    : Math.max(1, Math.min(size.width - 34, (size.height - 36) * ratio)) * zoom;
  const height = width / ratio;
  useLayoutEffect(() => {
    const el = frame.current!;
    const update = () =>
      resize({ width: el.clientWidth, height: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = frame.current!;
    const pos = selected
      ? { x: selected.xNorm, y: selected.yNorm }
      : center.current;
    el.scrollLeft =
      sheet.current!.offsetLeft + pos.x * width - el.clientWidth / 2;
    el.scrollTop =
      sheet.current!.offsetTop + pos.y * height - el.clientHeight / 2;
  }, [width, height, selected, size]);
  function remember() {
    const el = frame.current!;
    center.current = {
      x:
        (el.scrollLeft + el.clientWidth / 2 - sheet.current!.offsetLeft) /
        width,
      y:
        (el.scrollTop + el.clientHeight / 2 - sheet.current!.offsetTop) /
        height,
    };
  }
  function changeZoom(amount: number) {
    remember();
    setZoom(clamp(amount));
  }
  // Native one-finger scrolling; anchor a two-finger zoom to the map center.
  useLayoutEffect(() => {
    const el = frame.current!;
    let start = 0,
      scale = 1;
    const distance = (e: TouchEvent) =>
      Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY,
      );
    function pinch(e: TouchEvent) {
      if (e.touches.length !== 2) {
        start = 0;
        return;
      }
      e.preventDefault();
      moved.current = true;
      if (!start) {
        start = distance(e);
        scale = Number(el.dataset.zoom);
        const r = sheet.current!.getBoundingClientRect(),
          f = el.getBoundingClientRect();
        center.current = {
          x: (f.left + f.width / 2 - r.left) / r.width,
          y: (f.top + f.height / 2 - r.top) / r.height,
        };
      } else setZoom(clamp((scale * distance(e)) / start));
    }
    el.addEventListener("touchstart", pinch, { passive: false });
    el.addEventListener("touchmove", pinch, { passive: false });
    return () => {
      el.removeEventListener("touchstart", pinch);
      el.removeEventListener("touchmove", pinch);
    };
  }, []);
  // Selections can also come from the adjacent list, without calling open.
  useLayoutEffect(() => {
    if (selected) {
      warn("");
      add(false);
      setPreview(undefined);
    }
  }, [selected]);
  function open(id: string) {
    remember();
    pick(id);
  }
  return (
    <>
      {!selected && (
        <div className="tools">
          <button
            aria-pressed={adding}
            onClick={() => {
              setPreview(undefined);
              add(!adding);
              warn("");
            }}
          >
            <MapPinPlus size={17} />
            {adding ? "Cancel" : "Add a pin"}
          </button>
          <button
            aria-label="Zoom out"
            disabled={zoom <= 1}
            onClick={() => changeZoom(zoom / 1.6)}
          >
            <Minus size={17} />
          </button>
          <button aria-label="Fit map" onClick={() => changeZoom(1)}>
            <Maximize2 size={15} />
            {Math.round(zoom * 100)}%
          </button>
          <button
            aria-label="Zoom in"
            disabled={zoom >= 4}
            onClick={() => changeZoom(zoom * 1.6)}
          >
            <Plus size={17} />
          </button>
        </div>
      )}
      <div
        ref={frame}
        className="detailFrame"
        data-zoom={zoom}
        data-selected={!!selected}
        data-adding={adding}
        role="region"
        aria-label="Zoomable study map"
        tabIndex={selected ? -1 : 0}
        onPointerDown={(e) => {
          moved.current = false;
          if (e.pointerType !== "mouse" || e.button !== 0) return;
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            left: e.currentTarget.scrollLeft,
            top: e.currentTarget.scrollTop,
          };
        }}
        onPointerMove={(e) => {
          const start = drag.current;
          if (!start || !e.buttons) return;
          const dx = start.x - e.clientX,
            dy = start.y - e.clientY;
          if (Math.hypot(dx, dy) < 5 && !moved.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          moved.current = true;
          e.currentTarget.scrollTo(start.left + dx, start.top + dy);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onClickCapture={(e) => {
          if (moved.current && e.detail) {
            e.stopPropagation();
            moved.current = false;
          }
        }}
        onClick={(e) => {
          warn(
            e.target instanceof Element && e.target.closest(".lockedPin")
              ? "N606 is restricted. Choose another study area."
              : adding
                ? "Choose an open study area inside the dashed outlines."
                : "Choose a marked spot or use Add a pin to see study areas.",
          );
          setPreview(undefined);
        }}
        onKeyDown={(e) => {
          if (e.key === "+") changeZoom(zoom * 1.6);
          if (e.key === "-") changeZoom(zoom / 1.6);
          if (e.key === "0") changeZoom(1);
        }}
      >
        <div
          className="canvasPad"
          style={{
            width: width + (selected ? size.width : 34),
            height: height + (selected ? size.height : 36),
          }}
        >
          <div
            ref={sheet}
            className="localSheet"
            data-floor={floor.floorId}
            style={{ width, height }}
          >
            <img
              draggable={false}
              src={mapUrl(floor.mapAssetPath)}
              alt={floor.label + " · Library schematic, north up"}
            />
            {!selected &&
              adding &&
              zones.map((z) => (
                <button
                  key={z.index}
                  className="zoneHit"
                  data-zone={z.index}
                  aria-label={
                    "Choose an area in " +
                    z.direction +
                    " section " +
                    (z.index + 1)
                  }
                  aria-describedby="pin-help"
                  style={{
                    left: z.zone.left * 100 + "%",
                    top: z.zone.top * 100 + "%",
                    width: (z.zone.right - z.zone.left) * 100 + "%",
                    height: (z.zone.bottom - z.zone.top) * 100 + "%",
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!e.detail) {
                      if (activeZone === z && candidate)
                        open(candidate.placeId);
                      else previewCell(z.index, Math.floor(z.cells.length / 2));
                      return;
                    }
                    const r = sheet.current!.getBoundingClientRect();
                    previewCell(
                      z.index,
                      z.locate({
                        xNorm: (e.clientX - r.left) / r.width,
                        yNorm: (e.clientY - r.top) / r.height,
                      }),
                    );
                  }}
                  onKeyDown={(e) => {
                    if (
                      ![
                        "ArrowLeft",
                        "ArrowRight",
                        "ArrowUp",
                        "ArrowDown",
                      ].includes(e.key)
                    )
                      return;
                    e.preventDefault();
                    const pos = preview?.index === z.index ? preview.cell : 0;
                    const x = pos % z.cols,
                      y = Math.floor(pos / z.cols);
                    const dx =
                      e.key === "ArrowLeft"
                        ? -1
                        : e.key === "ArrowRight"
                          ? 1
                          : 0;
                    const dy =
                      e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
                    previewCell(
                      z.index,
                      Math.min(z.rows - 1, Math.max(0, y + dy)) * z.cols +
                        Math.min(z.cols - 1, Math.max(0, x + dx)),
                    );
                  }}
                />
              ))}
            {!selected &&
              !adding &&
              areas.map(({ spot, zone }) => (
                <button
                  key={spot.placeId}
                  className="groupHit"
                  data-area={spot.placeId}
                  aria-label={"Choose area · " + spot.markerLabel}
                  tabIndex={-1}
                  style={{
                    left: zone.left * 100 + "%",
                    top: zone.top * 100 + "%",
                    width: (zone.right - zone.left) * 100 + "%",
                    height: (zone.bottom - zone.top) * 100 + "%",
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    open(spot.placeId);
                  }}
                />
              ))}
            {!selected && restrictedMarkers(spots)}
            {adding && candidate && (
              <div className="previewCell" style={rect} aria-hidden="true">
                <MapPin size={19} />
              </div>
            )}
            {(selected
              ? [selected]
              : spots.filter((p) => p.status === "reference")
            ).map((p) => (
              <button
                key={p.placeId}
                className="marker"
                aria-label={p.label}
                aria-pressed={!!selected}
                style={{ left: p.xNorm * 100 + "%", top: p.yNorm * 100 + "%" }}
                onClick={(e) => {
                  e.stopPropagation();
                  open(p.placeId);
                }}
              >
                <span className="neutralPin">
                  <MapPin size={17} />
                </span>
                <span>{p.markerLabel}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {!selected && (
        <>
          <p id="pin-help" className="mapHelp" role="status">
            {notice ||
              (adding
                ? candidate
                  ? (candidate.status === "pending"
                      ? "New area · " +
                        candidate.markerLabel +
                        " · Pending review"
                      : "Existing spot · " + candidate.label) +
                    ". Tap again to move."
                  : "Pick a spot in a dashed area. Use a tap or the arrow keys. Only the area is saved."
                : "Tap a pin or study area. Zoom and drag for detail.")}
          </p>
          {candidate && (
            <button
              className="confirmArea"
              onClick={() => open(candidate.placeId)}
            >
              <Check size={17} />
              {candidate.status === "pending"
                ? "Use this area"
                : "Use " + candidate.label}
            </button>
          )}
        </>
      )}
    </>
  );
}

function restrictedMarkers(spots: Spot[]) {
  return spots
    .filter((p) => p.status === "restricted")
    .map((p) => (
      <span
        key={p.placeId}
        className="lockedPin"
        role="img"
        aria-label={p.markerLabel + " · Restricted"}
        style={{ left: p.xNorm * 100 + "%", top: p.yNorm * 100 + "%" }}
      >
        <LockKeyhole size={16} />
        <span>{p.markerLabel}</span>
      </span>
    ));
}
