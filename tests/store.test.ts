import { expect, test } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore, week } from "../scripts/collection/store";
import raw from "../src/data/campus.demo.json";
import { libraryData } from "../src/collection/data";

const data = libraryData(raw);
const candidate = data.zones[1].cells.find(
  (c) => c.status === "pending",
)!.placeId;
const session = "a".repeat(32);
const start = Date.parse("2027-01-01T15:59:30.000Z");
const live = { reportType: "live", noiseLevel: 2, crowd: "Busy" } as const;
const row = data.makeRow("w5-groups", live, start);
test("only valid demo groups, periods, enums and timestamps may be written", () => {
  const db = openStore(":memory:", raw, () => start);
  for (const patch of [
    { floorId: "library-6" },
    { placeId: "window-nook" },
    { placeId: "pending-fake" },
    { mapRevision: "prior" },
    { wing: "W" },
    { group: "free" },
    { source: "pilot" },
    { version: "other" },
    { reportId: "x" },
    { timeBlock: "all day" },
    { timeBlock: "morning" },
    { reportType: "typical" },
    { observedAt: null },
    { noiseLevel: 0 },
    { noiseLevel: 1.5 },
    { crowd: "N/A" },
    { noiseLevel: null, crowd: null },
    { noiseLevel: undefined },
    { xNorm: 0.5 },
    { submittedAt: "bad" },
    { name: "test" },
  ]) {
    expect(db.submit({ session, row: { ...row, ...patch } })).toBe(422);
  }
  for (const delta of [-300001, 300001])
    expect(
      db.submit({ session, row: data.makeRow("n6-f", live, start + delta) }),
    ).toBe(422);
  expect(db.submit({ session, row, extra: "no" })).toBe(422);
  expect(db.snapshot().observations).toEqual([]);
  db.close();
});
test("immutable requests, independent visits, grouped pending, review, deletion and expiry", () => {
  let now = start;
  const db = openStore(":memory:", raw, () => now);
  const send = (s = session) =>
    db.submit({ session: s, row: data.makeRow(candidate, live, now) });
  expect(db.submit({ session, row })).toBe(204);
  expect(db.submit({ session, row: { ...row, noiseLevel: 5 } })).toBe(409);
  send();
  now += 60000;
  send();
  send("b".repeat(32));
  now += 86400000;
  send();
  expect(db.submit({ session, row })).toBe(204);
  const { places, observations: obs } = db.snapshot();
  expect(obs.map((x) => x.status)).toEqual([
    "included",
    "included",
    "short_repeat",
    "included",
    "included",
  ]);
  expect(obs.every((o) => o.time_block === "evening")).toBe(true);
  expect(
    places
      .filter((p) => p.place_id === candidate)
      .map((p) => p.verification_status),
  ).toEqual(["pending"]);
  expect(db.review("exclude", row.reportId)).toBe(204);
  expect(db.snapshot().observations[0]).toMatchObject({
    status: "excluded",
    noise_level: 2,
  });
  expect(db.review("remove", row.reportId)).toBe(204);
  expect(db.submit({ session, row })).toBe(409);
  expect(db.snapshot().observations).toHaveLength(4);
  now += week;
  expect(db.snapshot().observations).toHaveLength(0);
  db.close();
});
test("same place ID keeps both map revisions across restart, rejects stale edits", () => {
  const dir = mkdtempSync(join(tmpdir(), "hush-test-"));
  const file = join(dir, "demo.sqlite");
  try {
    const db = openStore(file, raw, () => start);
    db.submit({ session, row });
    db.close();
    const updated = structuredClone(raw);
    updated.places.find((p) => p.placeId === row.placeId)!.label = "Revised";
    expect(() => openStore(file, updated, () => start)).toThrow("revision");
    for (const item of [updated, ...updated.places, ...updated.floors])
      item.mapRevision = "new-2";
    const next = openStore(file, updated, () => start);
    expect(next.submit({ session, row })).toBe(204);
    expect(
      next.submit({ session, row: data.makeRow(row.placeId, live, start) }),
    ).toBe(422);
    expect(
      next.submit({
        session,
        row: libraryData(updated).makeRow(row.placeId, live, start),
      }),
    ).toBe(204);
    const snapshot = next.snapshot();
    expect(snapshot.observations.map((r) => r.map_revision)).toEqual([
      row.mapRevision,
      "new-2",
    ]);
    expect(
      snapshot.places
        .filter((p) => p.place_id === row.placeId)
        .map((p) => p.place_name),
    ).toEqual(["Group study rooms", "Revised"]);
    next.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
