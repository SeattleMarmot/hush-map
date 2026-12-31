import { mkdirSync, writeFileSync } from "node:fs";
import { analysisFiles } from "./analysis";
import { csv } from "../../src/collection/data";
import type { RawFile } from "../../src/collection/adapter";
import type { Snapshot, PlaceRow, Observation } from "./store";

const placeKeys: (keyof PlaceRow)[] = [
  "place_id",
  "floor_id",
  "map_revision",
  "floor",
  "wing",
  "place_name",
  "x_norm",
  "y_norm",
  "verification_status",
  "source",
];
const obsKeys: (keyof Observation)[] = [
  "observation_id",
  "request_id",
  "place_id",
  "floor_id",
  "map_revision",
  "report_type",
  "time_block",
  "observed_at",
  "submitted_at",
  "client_at",
  "timezone",
  "noise_level",
  "crowd_level",
  "collection_version",
  "source",
  "status",
];
export function rawFiles(s: Snapshot): Record<RawFile, string> {
  return {
    Places: csv(
      placeKeys,
      s.places.map((p) => placeKeys.map((k) => p[k])),
    ),
    Observations: csv(
      obsKeys,
      s.observations.map((r) => obsKeys.map((k) => r[k])),
    ),
  };
}
export function writeFiles(dir: string, s: Snapshot) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const files = { ...rawFiles(s), ...analysisFiles(s) };
  for (const [name, content] of Object.entries(files))
    writeFileSync(dir + "/" + name + ".csv", content, { mode: 0o600 });
  console.log(
    "Demo · " +
      s.asOf +
      " · " +
      s.observations.length +
      " observations · " +
      dir,
  );
}
