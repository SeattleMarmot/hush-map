import { csv, type libraryData, type Row } from "./data";
import { newId } from "../services/assets";
import { feedbackSchema, type Feedback } from "./followup";

export type RawFile = "Places" | "Observations";
export interface CollectionAdapter {
  submit(row: Row): Promise<void>;
  feedback(item: Feedback): Promise<void>;
  exportCsv?: (kind: RawFile | "Feedback") => string;
}
export function offlineAdapter(
  db: ReturnType<typeof libraryData>,
): CollectionAdapter {
  const prefix = "hush:feedback:demo:" + db.campus.mapRevision + ":";
  return {
    async submit(row) {
      db.save(row);
    },
    async feedback(item) {
      const key = prefix + item.id,
        value = JSON.stringify(feedbackSchema.parse(item));
      const prev = localStorage.getItem(key);
      if (prev !== null && prev !== value) throw new RejectedEntry();
      localStorage.setItem(key, value);
    },
    exportCsv(kind) {
      if (kind !== "Feedback")
        return kind === "Places" ? db.placesCsv() : db.observationsCsv();
      const rows = Object.keys(localStorage)
        .filter((k) => k.startsWith(prefix))
        .map((k) => feedbackSchema.parse(JSON.parse(localStorage.getItem(k)!)));
      return csv(
        [
          "feedback_id",
          "map_revision",
          "place_id",
          "topic",
          "message",
          "source",
        ],
        rows.map((r) => [
          r.id,
          r.revision,
          r.placeId,
          r.topic,
          r.message,
          r.source,
        ]),
      );
    },
  };
}
async function send(path: string, body: unknown) {
  const response = await fetch(path, {
    method: "POST",
    credentials: "omit",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 422 || response.status === 409)
    throw new RejectedEntry();
  if (response.status !== 204) throw Error("Unconfirmed submission");
}
export function serviceAdapter(): CollectionAdapter {
  const session = newId();
  return {
    submit: (row) => send("/api/observations", { session, row }),
    feedback: (item) => send("/api/feedback", item),
  };
}
export class RejectedEntry extends Error {}
