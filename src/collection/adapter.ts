import type { libraryData, Row } from "./data";
import { newId } from "../services/assets";

export type RawFile = "Places" | "Observations";
export interface CollectionAdapter {
  submit(row: Row): Promise<void>;
  // Only the offline owner has read access in a participant client.
  exportCsv?: (kind: RawFile) => string;
}
export function offlineAdapter(
  db: ReturnType<typeof libraryData>,
): CollectionAdapter {
  return {
    async submit(row) {
      db.save(row);
    },
    exportCsv(kind) {
      return kind === "Places" ? db.placesCsv() : db.observationsCsv();
    },
  };
}

export function serviceAdapter(): CollectionAdapter {
  // Ephemeral, per page. Never written to storage or used as an identity.
  const session = newId();
  return {
    async submit(row) {
      const response = await fetch("/api/observations", {
        method: "POST",
        credentials: "omit",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session, row }),
        signal: AbortSignal.timeout(8000),
      });
      if (response.status === 422 || response.status === 409)
        throw new RejectedEntry();
      if (response.status !== 204) throw Error("Unconfirmed submission");
    },
  };
}
export class RejectedEntry extends Error {}
