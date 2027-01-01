import { useRef, useState, useLayoutEffect } from "react";
import { Plus, Minus, Maximize2 } from "lucide-react";
import type { Drawing, Details } from "./geometry";
import { Plan, type Focus } from "./Plan";

const steps = [1, 1.5, 2, 3, 4, 6, 8, 12];
export function MapPanel({
  drawing,
  details,
  focus,
}: {
  drawing: Drawing;
  details?: Details;
  focus: Focus;
}) {
  const [step, setStep] = useState(0);
  const pane = useRef<HTMLDivElement>(null);
  const centre = useRef([0.5, 0.5]);
  const drag = useRef<number[] | null>(null);
  function zoom(to: number, clientX?: number, clientY?: number) {
    const el = pane.current!;
    const r = el.getBoundingClientRect();
    centre.current = [
      (el.scrollLeft +
        (clientX === undefined ? el.clientWidth / 2 : clientX - r.left)) /
        el.scrollWidth,
      (el.scrollTop +
        (clientY === undefined ? el.clientHeight / 2 : clientY - r.top)) /
        el.scrollHeight,
    ];
    setStep(Math.min(steps.length - 1, Math.max(0, to)));
  }
  useLayoutEffect(() => {
    const el = pane.current!;
    el.scrollLeft = centre.current[0] * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = centre.current[1] * el.scrollHeight - el.clientHeight / 2;
  }, [step]);
  const extent = 100 * steps[step] + "%";
  return (
    <>
      <div
        className="plan"
        ref={pane}
        tabIndex={0}
        role="region"
        aria-label="楼层图，使用加减号缩放，方向键平移，0 复位"
        data-zoom={steps[step]}
        onKeyDown={(e) => {
          if (
            ["+", "=", "-", "0"].includes(e.key) &&
            !e.metaKey &&
            !e.ctrlKey
          ) {
            e.preventDefault();
            zoom(e.key === "0" ? 0 : step + (e.key === "-" ? -1 : 1));
          }
        }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && step > 0) {
            drag.current = [
              e.clientX,
              e.clientY,
              e.currentTarget.scrollLeft,
              e.currentTarget.scrollTop,
            ];
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        }}
        onPointerMove={(e) => {
          if (drag.current) {
            const [x, y, l, t] = drag.current;
            e.currentTarget.scrollTo(l + x - e.clientX, t + y - e.clientY);
          }
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onClick={(e) => {
          if (step === 0) zoom(3, e.clientX, e.clientY);
        }}
      >
        <div style={{ width: extent, height: extent }}>
          <Plan drawing={drawing} focus={focus} details={details} />
        </div>
      </div>
      <div className="zoom">
        <button
          aria-label="缩小"
          disabled={!step}
          onClick={() => zoom(step - 1)}
        >
          <Minus size={16} />
        </button>
        <button aria-label="适合窗口" title="适合窗口" onClick={() => zoom(0)}>
          <Maximize2 size={13} />
          {steps[step]}×
        </button>
        <button
          aria-label="放大"
          disabled={step === steps.length - 1}
          onClick={() => zoom(step + 1)}
        >
          <Plus size={16} />
        </button>
      </div>
    </>
  );
}
