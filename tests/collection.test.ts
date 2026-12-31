import { expect, test } from "vitest";
import raw from "../src/data/campus.demo.json";
import { libraryData, type Answers } from "../src/collection/data";
const db = libraryData(raw);
const live: Answers = { reportType: "live", noiseLevel: 3, crowd: null };
test("collection rejects non-library spots, invalid periods and two unknowns", () => {
  expect(() => db.makeRow("window-nook", live)).toThrow();
  expect(() => db.makeRow("n6-f", { ...live, noiseLevel: null })).toThrow();
  expect(() =>
    db.makeRow("n6-f", { ...live, reportType: "typical" }),
  ).toThrow();
  expect(() =>
    db.makeRow("n6-f", {
      ...live,
      reportType: "typical",
      timeBlock: "all day",
    } as unknown as Answers),
  ).toThrow();
});
test("Shanghai clock boundaries, explicit impressions and stable west linkage", () => {
  for (const [hour, block] of [
    [4, "evening"],
    [5, "morning"],
    [11, "midday"],
    [14, "afternoon"],
    [18, "evening"],
  ] as const) {
    const now = Date.UTC(2026, 11, 31, hour - 8);
    expect(db.makeRow("w5-groups", live, now)).toMatchObject({
      floorId: "library-5",
      timeBlock: block,
      observedAt: new Date(now).toISOString(),
    });
  }
  expect(
    db.makeRow("n6-f", {
      ...live,
      reportType: "typical",
      timeBlock: "morning",
    }),
  ).not.toHaveProperty("observedAt");
  expect(db.placesCsv()).toContain("w5-groups,library-5,5F,W,");
});
test("a retry cannot duplicate or overwrite the original demo entry", () => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  } as unknown as Storage;
  const row = db.makeRow("n6-f", live);
  db.save(row, storage);
  db.save(row, storage);
  expect(data.size).toBe(1);
  expect(() => db.save({ ...row, noiseLevel: 4 }, storage)).toThrow();
  expect(() => db.save({ ...row, floorId: "library-5" }, storage)).toThrow();
  expect(() => db.save({ ...row, mapRevision: "other" }, storage)).toThrow();
});
test("group partitions cover each reference once and keep pending areas separate", () => {
  expect(
    db.areas
      .filter((a) => a.spot.status === "reference")
      .map((a) => a.spot.placeId)
      .sort(),
  ).toEqual(db.spots.map((p) => p.placeId).sort());
  expect(new Set(db.catalog.map((p) => p.placeId)).size).toBe(
    db.catalog.length,
  );
  for (const l of db.levels) {
    const items = db.areas.filter((a) => a.spot.floorId === l.plans[0].floorId);
    expect(items.filter((a) => a.spot.status === "pending")).toHaveLength(1);
    for (const { zone: a } of items) {
      for (const { zone: b } of items) {
        if (a === b) continue;
        expect(
          a.right <= b.left ||
            a.left >= b.right ||
            a.bottom <= b.top ||
            a.top >= b.bottom,
        ).toBe(true);
      }
    }
  }
});
