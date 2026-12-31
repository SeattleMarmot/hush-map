import { ArrowRight, Check, CheckCircle2, EyeOff, Zap } from "lucide-react";
import { anchors, Details, Meter, PeriodSwitch } from "../summary/Noise";
import type { FormFields, Noise, Period, Summary } from "../../domain/types";
import {
  crowds,
  seats,
  lights,
  activities,
  distractions,
} from "../../domain/validation";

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
          Couldn’t confirm the save. Check your connection or browser storage
          and retry.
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

function Single<T extends string>({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: readonly T[];
  value?: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="choices">
        {options.map((v) => (
          <label key={v} className="choice">
            <input
              type="radio"
              name={title}
              value={v}
              checked={v === value}
              onChange={() => onChange(v)}
            />
            {v}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
function Multi<T extends string>({
  title,
  hint,
  options,
  value = [],
  onChange,
}: {
  title: string;
  hint: string;
  options: readonly T[];
  value?: T[];
  onChange: (v: T[]) => void;
}) {
  return (
    <fieldset>
      <legend>
        {title} <small>{hint}</small>
      </legend>
      <div className="checklist">
        {options.map((v) => (
          <label key={v} className="choice">
            <input
              type="checkbox"
              checked={value.includes(v)}
              onChange={() =>
                onChange(
                  value.includes(v)
                    ? value.filter((x) => x !== v)
                    : [...value, v],
                )
              }
            />
            {value.includes(v) && <Check size={14} />}
            {v}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Distribution({ summary }: { summary: Summary }) {
  return (
    <div className="hist" aria-label="Noise distribution">
      {anchors.map(([label], i) => {
        const votes = summary.distribution[i];

        return (
          <div key={label}>
            <Meter value={(i + 1) as Noise} />
            <span>{label}</span>
            <span className="track">
              <i
                style={{
                  width: (votes / Math.max(1, summary.sampleCount)) * 100 + "%",
                }}
              />
            </span>
            <b>{votes}</b>
          </div>
        );
      })}
    </div>
  );
}
export function Report({
  summary,
  others,
  zone,
  period,
  setPeriod,
  fields,
  setFields,
  status,
  close,
  send,
  survey,
  shared,
}: {
  summary: Summary;
  others?: Summary;
  zone: string;
  period: Period;
  setPeriod: (p: Period) => void;
  fields: Partial<FormFields>;
  setFields: (f: Partial<FormFields>) => void;
  status: Status;
  close: () => void;
  send: () => void;
  survey: boolean;
  shared: boolean;
}) {
  const { noiseLevel, crowd, seats: seat, lighting, activities: uses } = fields;
  const valid =
    !!noiseLevel &&
    !!crowd &&
    !!seat &&
    (!survey || (!!lighting && !!uses?.length));
  if (status === "saved")
    return (
      <div className="success" role="status">
        <CheckCircle2 size={34} />
        <h3>{survey ? "Survey saved" : "Report saved"}</h3>
        <p>
          {shared ? "Saved to this shared demo." : "Saved in this browser."}{" "}
          Your latest answer counts once for this spot and time.
        </p>
        <Details s={summary} zone={zone} />
        <div className="compare">
          Your rating{" "}
          <b>
            {noiseLevel} · {anchors[noiseLevel! - 1][0]}
          </b>
        </div>
        <h4>Other noise ratings</h4>
        {others?.sampleCount ? (
          <Distribution summary={others} />
        ) : (
          <p>No other ratings for this time yet.</p>
        )}
        {survey && (
          <div className="surveyNotes">
            {summary.activities.length > 0 && (
              <p>Reported activities · {summary.activities.join(", ")}</p>
            )}
            {summary.distractions.length > 0 && (
              <p>Distractions · {summary.distractions.join(", ")}</p>
            )}
          </div>
        )}
        <button className="primary" onClick={close}>
          Done <Check size={18} />
        </button>
      </div>
    );
  return (
    <form
      className="reportForm"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) send();
      }}
    >
      <div className="formMode">
        {survey ? <EyeOff size={16} /> : <Zap size={16} />}
        {survey ? "Campus survey · 30–60 sec" : "Quick report · 5–10 sec"}
      </div>
      {survey && (
        <p className="instruction">
          When did you visit? Choose Now for this visit or Typical for a usual
          time of day.
        </p>
      )}
      <PeriodSwitch period={period} set={setPeriod} />
      {!survey && <Details s={summary} zone={zone} />}
      <fieldset>
        <legend>
          {period === "live"
            ? "How loud is it now?"
            : "How loud is it usually?"}
        </legend>
        <div className="noiseChoices">
          {anchors.map(([label, description], i) => (
            <label
              className={"choice n" + (i + 1)}
              key={label}
              title={description}
            >
              <input
                type="radio"
                name="noise"
                value={i + 1}
                aria-label={i + 1 + " · " + label + " · " + description}
                checked={noiseLevel === i + 1}
                onChange={() =>
                  setFields({ ...fields, noiseLevel: (i + 1) as Noise })
                }
              />
              <Meter value={(i + 1) as Noise} />
              {i + 1}
            </label>
          ))}
        </div>
        <div className="rangeLabels">
          <span>Very quiet</span>
          <b>{noiseLevel && anchors[noiseLevel - 1][0]}</b>
          <span>Very loud</span>
        </div>
      </fieldset>
      <Single
        title="How crowded is it?"
        options={crowds}
        value={crowd}
        onChange={(v) => setFields({ ...fields, crowd: v })}
      />
      <Single
        title="Can you easily find a seat?"
        options={seats}
        value={seat}
        onChange={(v) => setFields({ ...fields, seats: v })}
      />
      {survey && (
        <>
          <Single
            title="How bright is it?"
            options={lights}
            value={lighting}
            onChange={(v) => setFields({ ...fields, lighting: v })}
          />
          <Multi
            title="What would you do here?"
            hint="Pick one or more"
            options={activities}
            value={uses}
            onChange={(v) => setFields({ ...fields, activities: v })}
          />
          <Multi
            title="What might distract you?"
            hint="Optional"
            options={distractions}
            value={fields.distractions}
            onChange={(v) => setFields({ ...fields, distractions: v })}
          />
        </>
      )}
      <Submit
        status={status}
        disabled={!valid}
        label={survey ? "Submit survey" : "Submit report"}
      />
      <div className="privacy">
        {shared ? "Shared with this demo group" : "Only on this browser"} · Use
        fictional reports
      </div>
    </form>
  );
}
