import { memo, useRef, useState, useLayoutEffect, useCallback } from "react";
import { Plus, Minus, Maximize2, Search, Crosshair, X } from "lucide-react";
import type { Drawing, Details } from "./geometry";
import { Plan, type Focus } from "./Plan";
import { RoomFinder } from "./RoomFinder";
import type { Point } from "./levels";

const MapDrawing = memo(Plan);
const steps = [1, 1.5, 2, 3, 4, 6, 8, 12];
const clamp = (n: number) => Math.min(12, Math.max(1, n));
const stepFrom = (k: number, sign: number) =>
  sign > 0
    ? (steps.find((n) => n > k + 0.001) ?? 12)
    : ([...steps].reverse().find((n) => n < k - 0.001) ?? 1);
type View = {
  left: number;
  top: number;
  width: number;
  height: number;
  scale: number;
};
const midpoint = (el: HTMLElement): Point => [
  el.clientWidth / 2,
  el.clientHeight / 2,
];
function local(el: HTMLElement, x: number, y: number): Point {
  const r = el.getBoundingClientRect();
  return [x - r.left, y - r.top];
}
// The scroller can be wider than the fitted drawing. Only its actual SVG
// rectangle participates in zoom anchoring and coordinate readout.
function point(el: HTMLElement, v: View, [x, y]: Point): Point {
  return [
    (el.scrollLeft + x - v.left) / v.width,
    (el.scrollTop + y - v.top) / v.height,
  ];
}
function anchor(item: Details["items"][number]): Point {
  return (
    item.at ??
    item.outline.reduce<Point>(
      (p, q) => [
        p[0] + q[0] / item.outline.length,
        p[1] + q[1] / item.outline.length,
      ],
      [0, 0],
    )
  );
}
export function MapPanel({
  drawing,
  details,
  focus,
  level,
}: {
  drawing: Drawing;
  details?: Details;
  focus: Focus;
  level: string;
}) {
  const pane = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ left: 0, top: 0, width: 1, height: 1, scale: 1 });
  const drag = useRef<{ x: number; y: number; l: number; t: number } | null>(
    null,
  );
  const suppress = useRef(false);
  const [scale, setScale] = useState(1);
  const [finding, setFinding] = useState(false);
  const [selected, setSelected] = useState<number>();
  const [measuring, setMeasuring] = useState(false);
  const [mark, setMark] = useState<Point>();
  const { width, height } = drawing;
  const place = useCallback(
    (factor: number, center: Point, at?: Point) => {
      const el = pane.current!;
      const canvas = el.firstElementChild as HTMLDivElement;
      const sheet = canvas.firstElementChild as HTMLDivElement;
      const k = clamp(factor),
        unit = Math.min(el.clientWidth / width, el.clientHeight / height) * k;
      if (unit <= 0) return;
      const w = width * unit,
        h = height * unit;
      const cw = Math.max(el.clientWidth, w),
        ch = Math.max(el.clientHeight, h);
      const left = (cw - w) / 2,
        top = (ch - h) / 2;
      Object.assign(canvas.style, { width: cw + "px", height: ch + "px" });
      Object.assign(sheet.style, {
        width: w + "px",
        height: h + "px",
        left: left + "px",
        top: top + "px",
      });
      const [x, y] = at ?? midpoint(el);
      view.current = { left, top, width: w, height: h, scale: k };
      el.scrollLeft = left + center[0] * w - x;
      el.scrollTop = top + center[1] * h - y;
      setScale(+k.toFixed(3));
    },
    [width, height],
  );
  const zoom = (k: number) => {
    const el = pane.current!;
    const v = view.current;
    const target =
      mark ??
      (selected !== undefined && details
        ? anchor(details.items[selected])
        : undefined);
    if (target) {
      const x = v.left + target[0] * v.width - el.scrollLeft,
        y = v.top + target[1] * v.height - el.scrollTop;
      if (x >= 0 && x <= el.clientWidth && y >= 0 && y <= el.clientHeight) {
        place(k, target);
        return;
      }
    }
    // Preserve an edge when browser clamping put a tapped point off centre.
    const pin = (offset: number, extent: number, viewport: number) =>
      extent <= viewport
        ? viewport / 2
        : offset < 1
          ? 0
          : offset + viewport >= extent - 1
            ? viewport
            : viewport / 2;
    const at: Point = [
      pin(el.scrollLeft, el.scrollWidth, el.clientWidth),
      pin(el.scrollTop, el.scrollHeight, el.clientHeight),
    ];
    place(k, point(el, v, at), at);
  };
  function reset() {
    setSelected(undefined);
    setMark(undefined);
    setMeasuring(false);
    place(1, [0.5, 0.5]);
  }
  useLayoutEffect(() => {
    const el = pane.current!;
    let w = el.clientWidth,
      h = el.clientHeight;
    place(1, [0.5, 0.5]);
    const resize = new ResizeObserver(() => {
      if (w === el.clientWidth && h === el.clientHeight) return;
      const a = point(el, view.current, [w / 2, h / 2]);
      w = el.clientWidth;
      h = el.clientHeight;
      place(view.current.scale, a);
    });
    resize.observe(el);
    // Keep normal page scrolling at full extent. Wheel magnification starts
    // only inside a focused map and never overrides browser keyboard zoom.
    function wheel(e: WheelEvent) {
      if (e.metaKey || e.ctrlKey || document.activeElement !== el || !e.deltaY)
        return;
      if (view.current.scale === 1 && e.deltaY > 0) return;
      e.preventDefault();
      const at = local(el, e.clientX, e.clientY);
      const delta =
        e.deltaY *
        (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1);
      place(
        view.current.scale *
          Math.exp(-Math.max(-160, Math.min(160, delta)) * 0.0028),
        point(el, view.current, at),
        at,
      );
    }
    let pinch: { distance: number; scale: number; anchor: Point } | undefined;
    let touch: { x: number; y: number; l: number; t: number } | undefined;
    function fingers(e: TouchEvent) {
      const [a, b] = [e.touches[0], e.touches[1]];
      return {
        at: local(el, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2),
        distance: Math.max(
          1,
          Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        ),
      };
    }
    function start(e: TouchEvent) {
      touch = undefined;
      if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        const { at, distance } = fingers(e);
        pinch = {
          distance,
          scale: view.current.scale,
          anchor: point(el, view.current, at),
        };
        suppress.current = true;
      } else if (e.touches.length === 1 && !pinch) {
        suppress.current = false;
        const a = e.touches[0];
        touch = {
          x: a.clientX,
          y: a.clientY,
          l: el.scrollLeft,
          t: el.scrollTop,
        };
      }
    }
    function move(e: TouchEvent) {
      if (pinch && e.touches.length >= 2) {
        if (e.cancelable) e.preventDefault();
        const { distance, at } = fingers(e);
        place((pinch.scale * distance) / pinch.distance, pinch.anchor, at);
      } else if (touch && e.touches.length === 1 && view.current.scale > 1) {
        if (e.cancelable) e.preventDefault();
        const { clientX: x, clientY: y } = e.touches[0];
        if (Math.hypot(x - touch.x, y - touch.y) > 5) suppress.current = true;
        el.scrollTo(touch.l + touch.x - x, touch.t + touch.y - y);
      }
    }
    function end(e: TouchEvent) {
      if (e.touches.length < 2) pinch = undefined;
      if (e.touches.length === 0) touch = undefined;
    }
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("touchstart", start, { passive: false });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      resize.disconnect();
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [place]);
  const selectedLabel =
    selected !== undefined && details?.items[selected]?.label;
  const choose = (index: number) => {
    if (!details) return;
    setFinding(false);
    setMeasuring(false);
    setMark(undefined);
    setSelected(index);
    const item = details.items[index];
    const xs = item.outline.map((p) => p[0]),
      ys = item.outline.map((p) => p[1]);
    const span = Math.max(
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
    );
    place(Math.min(10, Math.max(3, 0.45 / span)), anchor(item));
    pane.current!.focus({ preventScroll: true });
  };
  return (
    <>
      <div
        className="plan"
        ref={pane}
        tabIndex={0}
        role="region"
        aria-label="楼层图，加减号缩放，方向键平移，0 复位"
        data-zoom={scale}
        data-overview={scale < 1.45}
        data-small={scale < 2.2}
        data-measure={measuring}
        onKeyDown={(e) => {
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          const el = e.currentTarget;
          const diff: Record<string, Point> = {
            ArrowRight: [1, 0],
            ArrowLeft: [-1, 0],
            ArrowDown: [0, 1],
            ArrowUp: [0, -1],
          };
          if (e.key === "0" || e.key === "Escape") reset();
          else if (["+", "=", "-"].includes(e.key))
            zoom(stepFrom(scale, e.key === "-" ? -1 : 1));
          else if (diff[e.key]) {
            const [dx, dy] = diff[e.key];
            if (measuring && !e.shiftKey) {
              const [x, y] = mark ?? point(el, view.current, midpoint(el));
              const bounded = (n: number) => Math.min(1, Math.max(0, n));
              const next: Point = [
                bounded(x + dx / width),
                bounded(y + dy / height),
              ];
              setMark(next);
              const v = view.current;
              const l = next[0] * v.width + v.left - el.scrollLeft,
                t = next[1] * v.height + v.top - el.scrollTop;
              if (
                l < 8 ||
                l > el.clientWidth - 8 ||
                t < 8 ||
                t > el.clientHeight - 8
              )
                place(scale, next);
            } else el.scrollBy(dx * 60, dy * 60);
          } else return;
          e.preventDefault();
        }}
        onPointerDown={(e) => {
          if (e.pointerType === "touch" || e.button !== 0) return;
          suppress.current = false;
          if (scale > 1) {
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              l: e.currentTarget.scrollLeft,
              t: e.currentTarget.scrollTop,
            };
          }
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || e.pointerType === "touch" || !e.buttons) return;
          if (
            !suppress.current &&
            Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4
          )
            return;
          suppress.current = true;
          if (!e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.scrollTo(
            d.l + d.x - e.clientX,
            d.t + d.y - e.clientY,
          );
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onLostPointerCapture={() => (drag.current = null)}
        onClick={(e) => {
          if (suppress.current) return;
          const el = e.currentTarget;
          const p = point(el, view.current, local(el, e.clientX, e.clientY));
          if (measuring) {
            setMark(p.every((n) => n >= 0 && n <= 1) ? p : undefined);
            return;
          }
          const id = (e.target as Element)
            .closest("[data-item]")
            ?.getAttribute("data-item");
          const i = id != null ? Number(id) : undefined;
          setSelected(
            i !== undefined && details?.items[i]?.label ? i : undefined,
          );
          if (scale === 1)
            place(3, p.map((n) => Math.min(1, Math.max(0, n))) as Point);
        }}
      >
        <div className="canvas">
          <div className="sheet">
            <MapDrawing
              drawing={drawing}
              focus={focus}
              details={details}
              selected={details ? selected : undefined}
            />
            {measuring && mark && (
              <div
                className="cross"
                aria-hidden="true"
                style={{ left: mark[0] * 100 + "%", top: mark[1] * 100 + "%" }}
              >
                <Crosshair size={22} />
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="mapActions">
        {details?.items.some((i) => i.label) && (
          <button
            onClick={() => setFinding(true)}
            aria-label="查房号"
            title="查找本层房号"
          >
            <Search size={16} />
            <span>查房号</span>
          </button>
        )}
        <button
          aria-label="读坐标"
          aria-pressed={measuring}
          title="读取净图幅坐标"
          onClick={() => {
            setMeasuring(!measuring);
            setMark(undefined);
            setSelected(undefined);
            pane.current?.focus({ preventScroll: true });
          }}
        >
          <Crosshair size={16} />
          <span>读坐标</span>
        </button>
        <div className="zoom">
          <button
            aria-label="缩小"
            disabled={scale <= 1}
            onClick={() => zoom(stepFrom(scale, -1))}
          >
            <Minus size={17} />
          </button>
          <button
            aria-label="适合窗口"
            title="适合窗口，清除选择"
            onClick={reset}
          >
            <Maximize2 size={14} />
            {+scale.toFixed(2)}×
          </button>
          <button
            aria-label="放大"
            disabled={scale >= 12}
            onClick={() => zoom(stepFrom(scale, 1))}
          >
            <Plus size={17} />
          </button>
        </div>
      </div>
      {(measuring || selectedLabel) && (
        <div className="readout">
          <span aria-live="polite">
            {measuring
              ? mark
                ? "x " + mark[0].toFixed(4) + "   y " + mark[1].toFixed(4)
                : "点图读坐标，方向键微调"
              : level + "  /  " + selectedLabel}
          </span>
          <button
            aria-label="清除选择"
            onClick={() => {
              setMark(undefined);
              setMeasuring(false);
              setSelected(undefined);
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {finding && details && (
        <RoomFinder
          data={details}
          level={level}
          choose={choose}
          close={() => setFinding(false)}
        />
      )}
    </>
  );
}
