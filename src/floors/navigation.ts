import type { Point } from "./levels";

// Chromium/Firefox trackpads use ctrl+wheel, WebKit on macOS uses gesture*,
// and touchscreens emit TouchEvents. Do not apply two transports at once.
export function navigateMap(
  el: HTMLElement,
  api: {
    scale: () => number;
    point: (p: Point) => Point;
    place: (k: number, anchor: Point, at: Point) => void;
    suppress: (b: boolean) => void;
  },
) {
  const host = el.closest<HTMLElement>("[data-gesture-surface]") ?? el;
  const at = (x: number, y: number): Point => {
    const r = el.getBoundingClientRect();
    return [
      Math.max(0, Math.min(r.width, x - r.left)),
      Math.max(0, Math.min(r.height, y - r.top)),
    ];
  };
  function stop(e: Event) {
    if (e.cancelable) e.preventDefault();
  }
  function eligible(e: Event) {
    return !(e.target as Element)?.closest?.(
      "dialog,.mapActions,.readout,input,select,textarea",
    );
  }
  type Start = { distance: number; scale: number; anchor: Point };
  let pinch: Start | undefined, safari: Start | undefined;
  let one:
    { x: number; y: number; l: number; t: number; scroll: number } | undefined;
  let active = false;
  function wheel(e: WheelEvent) {
    if (!eligible(e) || !e.deltaY || e.metaKey) return;
    if (safari || pinch) {
      stop(e);
      return;
    }
    if (!e.ctrlKey && api.scale() === 1 && e.deltaY > 0) return;
    stop(e);
    const p = at(e.clientX, e.clientY);
    const delta =
      e.deltaY *
      (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1);
    api.place(
      api.scale() *
        Math.exp(
          -Math.max(-180, Math.min(180, delta)) * (e.ctrlKey ? 0.012 : 0.0028),
        ),
      api.point(p),
      p,
    );
  }
  function fingers(e: TouchEvent) {
    const [a, b] = [e.touches[0], e.touches[1]];
    return {
      p: at((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2),
      distance: Math.max(
        1,
        Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      ),
    };
  }
  function start(e: TouchEvent) {
    if (!active && !eligible(e)) return;
    active = true;
    if (e.touches.length >= 2) {
      stop(e);
      const { p, distance } = fingers(e);
      safari = undefined;
      pinch = { distance, scale: api.scale(), anchor: api.point(p) };
      one = undefined;
      api.suppress(true);
    } else {
      api.suppress(false);
      const a = e.touches[0];
      one = {
        x: a.clientX,
        y: a.clientY,
        l: el.scrollLeft,
        t: el.scrollTop,
        scroll: window.scrollY,
      };
    }
  }
  function move(e: TouchEvent) {
    if (!active) return;
    if (e.touches.length >= 2) {
      if (!pinch) start(e);
      if (!pinch) return;
      stop(e);
      const { distance, p } = fingers(e);
      api.place((pinch.scale * distance) / pinch.distance, pinch.anchor, p);
    } else if (one && e.touches.length === 1) {
      const { clientX: x, clientY: y } = e.touches[0];
      if (Math.hypot(x - one.x, y - one.y) < 4) return;
      stop(e);
      api.suppress(true);
      if (api.scale() > 1) el.scrollTo(one.l + one.x - x, one.t + one.y - y);
      else window.scrollTo(window.scrollX, one.scroll + one.y - y);
    }
  }
  function end(e: TouchEvent) {
    if (!active) return;
    if (pinch) stop(e);
    if (e.touches.length < 2) pinch = undefined;
    if (!e.touches.length) {
      one = undefined;
      active = false;
    } else if (e.touches.length === 1) {
      const a = e.touches[0];
      one = {
        x: a.clientX,
        y: a.clientY,
        l: el.scrollLeft,
        t: el.scrollTop,
        scroll: window.scrollY,
      };
    }
  }
  function gesture(e: Event) {
    if (!eligible(e)) return;
    stop(e);
    if (e.type === "gestureend") {
      safari = undefined;
      return;
    }
    if (active) return;
    const { scale, clientX, clientY } = e as Event & {
      scale: number;
      clientX: number;
      clientY: number;
    };
    if (!Number.isFinite(scale) || scale <= 0) return;
    const p: Point =
      Number.isFinite(clientX) &&
      Number.isFinite(clientY) &&
      (clientX || clientY)
        ? at(clientX, clientY)
        : [el.clientWidth / 2, el.clientHeight / 2];
    if (!safari || e.type === "gesturestart")
      safari = {
        distance: e.type === "gesturestart" ? scale : 1,
        anchor: api.point(p),
        scale: api.scale(),
      };
    api.place((safari.scale * scale) / safari.distance, safari.anchor, p);
    api.suppress(true);
  }
  const events: [string, EventListener][] = [
    ["wheel", wheel as EventListener],
    ["touchstart", start as EventListener],
    ["touchmove", move as EventListener],
    ["touchend", end as EventListener],
    ["touchcancel", end as EventListener],
    ...["gesturestart", "gesturechange", "gestureend"].map(
      (name) => [name, gesture] as [string, EventListener],
    ),
  ];
  for (const [name, fn] of events)
    host.addEventListener(name, fn, { passive: false });
  return () => {
    for (const [name, fn] of events) host.removeEventListener(name, fn);
  };
}

// Spread very close symbols at overview scale. The room polygons, hit areas
// and registration coordinates are never moved. Zoom restores exact positions.
export function spaceFacilities(sheet: HTMLElement, unit: number) {
  const size = Math.max(14, Math.min(20, unit * 13 + 10));
  const gap = size + 1;
  const frame = sheet.querySelector("svg[data-plan]") as SVGSVGElement | null;
  if (!frame) return;
  const { width, height } = frame.viewBox.baseVal;
  const inside = (v: number, n: number) =>
    Math.min(n * unit - size / 2 - 1, Math.max(size / 2 + 1, v));
  sheet.style.setProperty("--facility-scale", String(size / (unit * 20)));
  const items = Array.from(
    sheet.querySelectorAll<SVGGElement>("[data-symbol]"),
    (el) => {
      const t = el.transform.baseVal.getItem(0).matrix;
      return { el, x: t.e * unit, y: t.f * unit, dx: 0, dy: 0 };
    },
  );
  for (let pass = 0; pass < 12; pass++) {
    let changed = false;
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      for (let j = 0; j < i; j++) {
        const b = items[j];
        const x = a.x + a.dx - b.x - b.dx,
          y = a.y + a.dy - b.y - b.dy;
        if (Math.abs(x) >= gap - 0.1 || Math.abs(y) >= gap - 0.1) continue;
        const horiz = Math.abs(x) > Math.abs(y);
        const v = horiz ? x : y;
        const move = ((v < 0 ? -1 : 1) * (gap - Math.abs(v))) / 2;
        const axis = horiz ? "dx" : "dy";
        a[axis] += move;
        b[axis] -= move;
        changed = true;
      }
    }
    for (const item of items) {
      item.dx = inside(item.x + item.dx, width) - item.x;
      item.dy = inside(item.y + item.dy, height) - item.y;
    }
    if (!changed && pass > 0) break;
  }
  for (const { el, dx, dy } of items) {
    const g = el.firstElementChild as SVGGElement;
    g.style.translate = dx || dy ? dx / unit + "px " + dy / unit + "px" : "";
  }
}
