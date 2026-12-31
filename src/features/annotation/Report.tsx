import { Check, CheckCircle2, ArrowRight } from "lucide-react";
import { anchors, Details, Meter, PeriodSwitch } from "../summary/Noise";
import type { Noise, Period, Summary } from "../../domain/types";

export type Status = "idle" | "saving" | "failed" | "saved";
export function Submit({
  status,
  disabled,
  label,
}: {
  status: Status;
  disabled: boolean;
  label: string;
}) {
  return (
    <>
      {status === "failed" && (
        <small role="alert">
          Couldn’t confirm the save. Check local storage and retry.
        </small>
      )}
      <button
        type="submit"
        className="primary"
        disabled={disabled || status === "saving"}
      >
        {status === "saving"
          ? "Saving…"
          : status === "failed"
            ? "Retry"
            : label}
        <ArrowRight size={17} />
      </button>
    </>
  );
}
export function Report({
  summary,
  zone,
  period,
  setPeriod,
  value,
  setValue,
  status,
  close,
  send,
}: {
  summary: Summary;
  zone: string;
  period: Period;
  setPeriod: (p: Period) => void;
  value?: Noise;
  setValue: (n: Noise) => void;
  status: Status;
  close: () => void;
  send: () => void;
}) {
  if (status === "saved")
    return (
      <div className="success" role="status">
        <CheckCircle2 size={40} />
        <h3>Report saved</h3>
        <p>
          Your {period === "live" ? "live" : "typical"} report was added to this
          local demo.
        </p>
        <Details s={summary} zone={zone} />
        <div className="hist">
          {anchors.map(([a], i) => (
            <div key={a}>
              <Meter value={(i + 1) as Noise} />
              {a}
              <b>{summary.distribution[i]}</b>
            </div>
          ))}
        </div>
        <button className="primary" onClick={close}>
          Done
          <Check size={18} />
        </button>
      </div>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <PeriodSwitch period={period} set={setPeriod} />
      <Details s={summary} zone={zone} />
      <fieldset>
        <legend>
          {period === "live"
            ? "How loud is it now?"
            : "How loud is it usually?"}
        </legend>
        {anchors.map(([a, b], i) => (
          <label key={a} className={"option " + (value === i + 1 ? "on" : "")}>
            <input
              type="radio"
              name="noise"
              checked={value === i + 1}
              onChange={() => setValue((i + 1) as Noise)}
            />
            <Meter value={(i + 1) as Noise} />
            <span>
              {a}
              <small>{b}</small>
            </span>
            {value === i + 1 && <Check size={17} />}
          </label>
        ))}
      </fieldset>
      <Submit status={status} disabled={!value} label="Submit report" />
    </form>
  );
}
