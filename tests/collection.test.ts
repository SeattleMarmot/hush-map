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
      dayType: "weekday",
      recency: "older",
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
  ).toEqual(
    db.spots
      .filter((p) => p.status === "reference")
      .map((p) => p.placeId)
      .sort(),
  );
  expect(new Set(db.catalog.map((p) => p.placeId)).size).toBe(
    db.catalog.length,
  );
  for (const l of db.levels) {
    const items = db.areas.filter((a) => a.spot.floorId === l.plans[0].floorId);
    expect(items.every((a) => a.spot.status === "reference")).toBe(true);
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

const typical: Answers = {
  ...live,
  reportType: "typical",
  timeBlock: "afternoon",
  dayType: "weekend",
  recency: "past_7_days",
};
function store() {
  const entries = new Map<string, string>();
  return {
    get length() {
      return entries.size;
    },
    clear: () => entries.clear(),
    removeItem: (key: string) => {
      entries.delete(key);
    },
    key: (i: number) => [...entries.keys()][i] ?? null,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  } satisfies Storage;
}
test("Shanghai dates and day types change at local midnight even if the browser is elsewhere", () => {
  const now = Date.parse("2027-01-01T16:00:00.000Z");
  expect(db.makeRow("n6-f", live, now - 1)).toMatchObject({
    observedDate: "2027-01-01",
    dayType: "weekday",
  });
  expect(db.makeRow("n6-f", live, now)).toMatchObject({
    observedDate: "2027-01-02",
    dayType: "weekend",
    timeBlock: "evening",
  });
  expect(() => db.makeRow("n6-f", { ...live, recency: "older" })).toThrow();
  const row = db.makeRow("n6-f", live, now);
  expect(() => db.save({ ...row, dayType: "weekday" }, store())).toThrow();
  expect(() =>
    db.save({ ...row, observedDate: "2027-01-01" }, store()),
  ).toThrow();
});
test("Typical requires explicit day, block and age, never an observation date", () => {
  const row = db.makeRow("n6-f", typical);
  expect(row.observedDate).toBeUndefined();
  expect(row.observedAt).toBeUndefined();
  for (const field of ["dayType", "timeBlock", "recency"]) {
    expect(() =>
      db.makeRow("n6-f", { ...typical, [field]: undefined }),
    ).toThrow();
  }
  expect(() =>
    db.save({ ...row, observedAt: row.submittedAt }, store()),
  ).toThrow();
  expect(() =>
    db.save({ ...row, observedDate: "2026-12-31" }, store()),
  ).toThrow();
});
test("an optional seat answer remains independent of crowd and both unknowns stay invalid", () => {
  expect(db.makeRow("n6-f", { ...live, crowd: "Busy" }).seats).toBeUndefined();
  for (const seats of ["Yes", "Limited", "No"] as const)
    expect(db.makeRow("n6-f", { ...live, crowd: "Busy", seats }).seats).toBe(
      seats,
    );
  expect(() =>
    db.makeRow("n6-f", { ...live, noiseLevel: null, seats: "Yes" }),
  ).toThrow();
  expect(() =>
    db.makeRow("n6-f", { ...live, seats: "Other" } as unknown as Answers),
  ).toThrow();
});
test("N606 is reference-only and its full footprint is excluded from new proposals", () => {
  expect(db.placesCsv()).toContain(",restricted,demo,");
  expect(db.areas.some((a) => a.spot.placeId === "n606")).toBe(false);
  const floor = db.levels[1].plans[0];
  const room = floor.libraryZones![3];
  const zones = db.zones.filter((z) => z.floorId === floor.floorId);
  for (const xNorm of [room.left, 0.89, room.right])
    for (const yNorm of [room.top, 0.25, room.bottom]) {
      expect(zones.every((z) => z.locate({ xNorm, yNorm }) === undefined)).toBe(
        true,
      );
    }
  expect(() => db.makeRow("n606", live)).toThrow();
  expect(() => db.makeRow("pending-library-6-3-0-0", typical)).toThrow();
  expect(() =>
    db.save({ ...db.makeRow("n6-f", live), placeId: "n606" }, store()),
  ).toThrow();
});
test("suggestions group nearby taps, stay private until submitted and can be resolved without rewriting the observation", () => {
  for (const level of db.levels) {
    const floor = level.plans[0];
    const candidates = db.zones
      .filter((z) => z.floorId === floor.floorId)
      .flatMap((z) => z.cells)
      .filter((c) => c.status === "pending");
    expect(candidates.length).toBeGreaterThan(1);
    for (const c of candidates) {
      const z = db.zones.find(
        (z) => z.floorId === c.floorId && z.locate(c) !== undefined,
      )!;
      expect(z.cells[z.locate(c)!].placeId).toBe(c.placeId);
      expect(z.locate({ ...c, xNorm: c.xNorm + 0.001 })).toBe(z.locate(c));
    }
    for (const c of db.spots.filter(
      (p) => p.floorId === floor.floorId && p.status === "reference",
    )) {
      const z = db.zones.find(
        (z) => z.floorId === c.floorId && z.locate(c) !== undefined,
      )!;
      expect(z.cells[z.locate(c)!].placeId).toBe(c.placeId);
    }
  }
  const storage = store();
  const pin = db.zones
    .find((z) => z.floorId === "library-6" && z.index === 2)!
    .cells.find((c) => c.status === "pending")!;
  const id = pin.placeId;
  expect(db.placesCsv(storage)).not.toContain(id);
  db.save(db.makeRow(id, live), storage);
  db.save(db.makeRow(id, typical), storage);
  expect(db.placesCsv(storage).split(id)).toHaveLength(2);
  expect(db.observationsCsv(storage).split(id)).toHaveLength(3);
  expect(storage.getItem(storage.key(0)!)).not.toMatch(/xNorm|yNorm/);
  const review = { mapRevision: raw.mapRevision, merges: { [id]: "n6-d" } };
  const revised = libraryData(raw, review);
  expect(revised.observationsCsv(storage)).toContain(id);
  expect(revised.placesCsv(storage)).toContain(",merged,demo,n6-d");
  expect(
    revised.zones.flatMap((z) => z.cells).some((c) => c.placeId === id),
  ).toBe(false);
  expect(
    revised
      .observationsCsv(storage)
      .trim()
      .split("\r\n")
      .slice(1)
      .every((r) => r.endsWith(",n6-d")),
  ).toBe(true);
  for (const target of ["n606", "n5-c", id, "missing"]) {
    expect(() =>
      libraryData(raw, { ...review, merges: { [id]: target } }),
    ).toThrow();
  }
  expect(() => libraryData(raw, { ...review, mapRevision: "old" })).toThrow();
});
test("legacy exports retain the previous pending ID and leave uncollected fields blank", () => {
  const storage = store(),
    reportId = "1".repeat(32);
  const row = {
    version: "library-checkin-1",
    source: "demo",
    reportId,
    placeId: "pending-n5-04",
    floorId: "library-5",
    mapRevision: raw.mapRevision,
    noiseLevel: 1,
    crowd: "Empty",
    reportType: "typical",
    timeBlock: "morning",
    submittedAt: "2026-12-31T00:00:00.000Z",
  };
  storage.setItem(
    [
      "hush",
      "experiment",
      row.version,
      raw.campusId,
      raw.mapRevision,
      reportId,
    ].join(":"),
    JSON.stringify(row),
  );
  expect(db.placesCsv(storage)).toContain("pending-n5-04");
  expect(db.observationsCsv(storage)).toContain("library-checkin-1,demo,,,,,");
  expect(() => db.makeRow(row.placeId, typical)).toThrow();
  db.save(db.makeRow("n5-c", live), storage);
  expect(db.observationsCsv(storage).trim().split("\r\n")).toHaveLength(3);
});

test("a shared 5F plan still prohibits merges across wings", () => {
  const north = db.zones
    .find((z) => z.floorId === "library-5" && z.index === 1)!
    .cells.find((c) => c.status === "pending")!;
  expect(() =>
    libraryData(raw, {
      mapRevision: raw.mapRevision,
      merges: { [north.placeId]: "w5-groups" },
    }),
  ).toThrow("Invalid pin review");
});
