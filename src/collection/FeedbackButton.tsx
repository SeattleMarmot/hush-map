import { useState, useRef } from "react";
import { MessageSquare, X } from "lucide-react";
import { newId } from "../services/assets";
import { feedbackSchema, topics, type Feedback } from "./followup";
import { RejectedEntry, type CollectionAdapter } from "./adapter";

export function FeedbackButton({
  adapter,
  revision,
  place,
}: {
  adapter: CollectionAdapter;
  revision: string;
  place?: {
    placeId: string;
    label: string;
    floor: string;
    markerLabel?: string;
  };
}) {
  const [opened, setOpen] = useState(false);
  const box = useRef<HTMLDialogElement>(null);
  const [error, fail] = useState("");
  const [sending, busy] = useState(false);
  const [saved, confirm] = useState("");
  const pending = useRef<Feedback | undefined>(undefined);
  return (
    <div className="feedbackEntry" onKeyDown={(e) => e.stopPropagation()}>
      <button
        className="feedbackLink"
        onClick={() => {
          confirm("");
          fail("");
          setOpen(true);
          box.current?.showModal();
        }}
      >
        <MessageSquare size={15} />
        Feedback / Report an issue
      </button>
      <dialog
        onClose={() => setOpen(false)}
        ref={box}
        aria-labelledby="feedbackTitle"
        onCancel={(e) => {
          if (sending) e.preventDefault();
        }}
      >
        <div className="feedbackTop">
          <h2 id="feedbackTitle">
            {saved ? "Thanks for the feedback!" : "Feedback / Report an issue"}
          </h2>
          <button
            aria-label="Close feedback"
            disabled={sending}
            onClick={() => box.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        {!opened ? null : saved ? (
          <>
            <p>
              {adapter.exportCsv
                ? "Saved in this browser only."
                : "Sent to the test team."}
            </p>
            <p>
              Receipt <code>{saved}</code>
            </p>
            <button className="action" onClick={() => box.current?.close()}>
              Back to check-in
            </button>
          </>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (sending) return;
              const fields = new FormData(e.currentTarget);
              const result = feedbackSchema.safeParse({
                id: pending.current?.id ?? newId(),
                source: "demo",
                revision,
                placeId: fields.get("area") || null,
                topic: fields.get("topic"),
                message: fields.get("message"),
              });
              if (!result.success) {
                fail(
                  "Write a short note without links, contact details or IDs.",
                );
                return;
              }
              const item = result.data;
              if (
                pending.current &&
                JSON.stringify(pending.current) !== JSON.stringify(item)
              )
                item.id = newId();
              pending.current = item;
              busy(true);
              fail("");
              try {
                await adapter.feedback(item);
                confirm(item.id);
                pending.current = undefined;
              } catch (err) {
                fail(
                  err instanceof RejectedEntry
                    ? "Check the map version and note."
                    : "Not confirmed. Keep this window open and retry.",
                );
              } finally {
                busy(false);
              }
            }}
          >
            <p>
              Optional · Fictional examples only. No names, links, contacts, IDs
              or exact seats.{" "}
              {adapter.exportCsv
                ? "Only saved on this browser."
                : "Team only · 7-day test storage."}
            </p>
            <fieldset disabled={sending}>
              <label>
                Topic
                <select name="topic" required defaultValue="">
                  <option disabled value="">
                    Choose a topic
                  </option>
                  {topics.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              {place && (
                <label>
                  About
                  <select name="area" defaultValue={place.placeId}>
                    <option value={place.placeId}>
                      {place.floor} · {place.label} · {place.markerLabel}
                    </option>
                    <option value="">General feedback</option>
                  </select>
                </label>
              )}
              <label>
                Note · up to 240 characters
                <textarea
                  name="message"
                  rows={4}
                  maxLength={240}
                  required
                  placeholder="What could we improve?"
                />
              </label>
            </fieldset>
            {error && <p role="alert">{error}</p>}
            <button className="action" disabled={sending}>
              {sending
                ? "Saving…"
                : adapter.exportCsv
                  ? "Save feedback locally"
                  : "Send feedback"}
            </button>
          </form>
        )}
      </dialog>
    </div>
  );
}
