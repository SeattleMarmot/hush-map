import { expect, test } from "vitest";
import { libraryData, type Answers } from "../src/collection/data";
import raw from "../src/data/campus.demo.json";
import { samplePack } from "../src/dashboard/sample";
import { matches, context, aggregate, example } from "../src/dashboard/signals";
import { openStore } from "../scripts/collection/store";
import { rawFiles } from "../scripts/collection/export";
import { liveWindowMs } from "../src/domain/aggregation";
const pack = samplePack();
const lib = libraryData(raw, pack);
const now = Date.parse("2027-01-04T07:30:00Z");
const visit: Answers = {
  reportType: "typical",
  noiseLevel: 1,
  crowd: "Busy",
  seats: "Yes",
  timeBlock: "afternoon",
  recency: "past_7_days",
  dayType: "weekday",
};
const source = "n505";
const row = (details: Partial<Answers> = {}) =>
  lib.makeRow(source, { ...visit, ...details }, now);
const feed = (items: ReturnType<typeof row>[], at = now) =>
  aggregate(lib.spots, pack.revision, items, at);
test("demo covers all floors, uses only registered pins, excludes access-controlled spaces", () => {
  expect(lib.levels).toHaveLength(11);
  expect(lib.spots).toHaveLength(7);
  expect(
    lib.catalog.some(
      (s) => s.placeId === "n606" || ["7F", "8F", "9F"].includes(s.floor),
    ),
  ).toBe(false);
  expect(() => lib.makeRow("n606", visit, now)).toThrow();
  expect(context(now)).toEqual({ day: "weekday", block: "afternoon" });
  const data = example(lib.spots, pack.revision, now);
  expect(
    matches(lib.campus, lib.spots, data, "Online Meeting", false).map(
      (r) => r.spot.placeId,
    ),
  ).toEqual(["w5-groups"]);
  expect(
    matches(lib.campus, lib.spots, data, "Deep Focus", true).every(
      (m) => m.source === "Now",
    ),
  ).toBe(true);
  expect(
    matches(
      lib.campus,
      lib.spots,
      { ...data, revision: "wrong" },
      "Deep Focus",
      false,
    ),
  ).toEqual([]);
});
test("a bucket requires three complete observations of this map, day and period", () => {
  const two = [row(), row()];
  const other = [
    row({ timeBlock: "morning" }),
    row({ dayType: "weekend" }),
    row({ crowd: null }),
    { ...row(), mapRevision: "old" },
    { ...row(), floorId: "another" },
  ];
  expect(feed([...two, ...other]).areas).toEqual({});
  const data = feed([
    ...two,
    row({ recency: "older", seats: undefined }),
    ...other,
  ]);
  expect(data.areas[source].typical).toMatchObject({ count: 3, older: 1 });
  expect(data.areas[source].typical?.seats).toBeUndefined();
  expect(
    feed([...two, row(), row({ recency: "older" })]).areas[source].typical
      ?.older,
  ).toBe(0);
  expect(matches(lib.campus, lib.spots, data, "Individual Work", true)).toEqual(
    [],
  );
});
test("Now never uses memories, recent data takes priority then expires", () => {
  const items = [
    row(),
    row(),
    row(),
    ...Array.from({ length: 3 }, () =>
      lib.makeRow(
        source,
        { reportType: "live", crowd: "Full", noiseLevel: 5, seats: "No" },
        now,
      ),
    ),
  ];
  const result = (t: number) =>
    matches(lib.campus, lib.spots, feed(items, t), "Deep Focus", false)[0];
  expect(result(now)).toMatchObject({ source: "Now", score: 0 });
  expect(result(now + liveWindowMs + 1).source).toBe("Typical");
  expect(result(now + liveWindowMs + 1).score).toBeGreaterThan(80);
});
test("review snapshot gates each submission, raw exports stay intact after a withdrawal", () => {
  const db = openStore(":memory:", raw, () => now, pack);
  const submit = () => {
    const entry = row();
    expect(db.submit({ row: entry, session: entry.reportId })).toBe(204);
    return entry;
  };
  const decide = (action: string) =>
    expect(
      db.decide({
        action,
        floor: "nyush-5f",
        revision: pack.revision,
        id: source,
        target: null,
      }),
    ).toBe(204);
  try {
    const first = submit();
    submit();
    submit();
    expect(db.feed().areas).toEqual({});
    decide("keep");
    expect(db.feed().areas[source].typical?.count).toBe(3);
    expect(JSON.stringify(db.feed())).not.toContain(first.reportId);
    submit();
    expect(db.feed().areas[source].typical?.count).toBe(3);
    decide("keep");
    expect(db.feed().areas[source].typical?.count).toBe(4);
    db.review("exclude", first.reportId);
    expect(db.feed().areas[source].typical?.count).toBe(3);
    decide("invalid");
    expect(db.feed().areas).toEqual({});
    const csv = rawFiles(db.snapshot()).Observations;
    expect(csv).toContain("Yes,weekday,past_7_days");
    expect(csv).toContain("excluded");
  } finally {
    db.close();
  }
});
test("only same-wing, same-floor merged suggestions can contribute. Reopening removes them", () => {
  const db = openStore(":memory:", raw, () => now, pack);
  try {
    const pin = lib.catalog.find(
      (p) => p.floor === "5F" && p.direction === "N" && p.status === "pending",
    )!;
    for (let i = 0; i < 3; i++) {
      const r = lib.makeRow(pin.placeId, visit, now);
      expect(db.submit({ session: r.reportId, row: r })).toBe(204);
    }
    const common = {
      id: pin.placeId,
      revision: pack.revision,
      floor: pin.floorId,
      action: "merge",
    };
    for (const target of ["n606", "n6-f", "w5-groups"])
      expect(db.decide({ ...common, target })).toBe(422);
    expect(db.decide({ ...common, target: source })).toBe(204);
    expect(db.feed().areas).toEqual({});
    expect(
      db.decide({ ...common, id: source, target: null, action: "keep" }),
    ).toBe(204);
    expect(db.feed().areas[source].typical?.count).toBe(3);
    expect(db.decide({ ...common, target: null, action: "open" })).toBe(204);
    expect(db.feed().areas).toEqual({});
  } finally {
    db.close();
  }
});
