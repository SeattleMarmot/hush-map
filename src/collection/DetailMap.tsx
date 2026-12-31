import { useLayoutEffect, useRef, useState } from "react";
import { Minus, Plus, MapPin, MapPinPlus, Maximize2 } from "lucide-react";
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
  selected,
  pick,
}: {
  floor: Floor;
  spots: Spot[];
  areas: Inventory["areas"];
  selected?: Spot;
  pick: (id: string) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [adding, add] = useState(false);
  const [invalid, warn] = useState(false);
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
  const width = selected
    ? Math.max(1, size.width - 34) * Math.max(2.15, zoom)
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
  function open(id: string) {
    remember();
    warn(false);
    add(false);
    pick(id);
  }
  return (
    <>
      {!selected && (
        <div className="tools">
          <button
            aria-pressed={adding}
            onClick={() => {
              add(!adding);
              warn(false);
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
        onClick={() => warn(true)}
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
              areas.map(({ spot, zone }) => (
                <button
                  key={spot.placeId}
                  className="groupHit"
                  data-show={adding}
                  data-new={spot.status === "pending"}
                  data-area={spot.placeId}
                  aria-label={
                    (spot.status === "pending"
                      ? "Suggest area · "
                      : "Choose area · ") + spot.markerLabel
                  }
                  tabIndex={adding ? 0 : -1}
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
            {(selected ? [selected] : spots).map((p) => (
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
        <p className="mapHelp" role="status">
          {invalid
            ? "Pick a study area. Use Add a pin to see the boundaries."
            : adding
              ? "Tap + for a new pin. Tables in one dashed area share a pin."
              : "Tap a pin or study area. Zoom and drag for detail."}
        </p>
      )}
    </>
  );
}
