import { expect, test, it, describe } from "vitest";
import { readFileSync } from "node:fs";
import { campusLevels, planFor } from "../src/domain/layout";
import raw from "../src/data/campus.demo.json";
import {
  campusSchema,
  inputSchema,
  reportSchema,
  storeSchema,
} from "../src/domain/validation";
import { summarize, liveWindowMs } from "../src/domain/aggregation";
import { DemoReportRepository } from "../src/services/demoReportRepository";
import type {
  Observation,
  Noise,
  ReportInput,
  CornerInput,
} from "../src/domain/types";

const now = Date.parse("2026-12-31T02:00:00Z");
const stamp = new Date(now).toISOString();
const campus = campusSchema.parse(raw);
const placeId = "window-nook";
const input: ReportInput = {
  floorId: "a2",
  placeId,
  requestId: "one",
  mapRevision: campus.mapRevision,
  noiseLevel: 4,
  mode: "quick",
  crowd: "Busy",
  seats: "Limited",
  observedAt: stamp,
  reportType: "live",
};
const corner: CornerInput = {
  floorId: "a2",
  mapRevision: campus.mapRevision,
  xNorm: 0,
  yNorm: 1,
  shortDescription: "By a planter",
  requestId: "two",
};
function setup() {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, data: string) => {
      values.set(key, data);
    },
  };
  const repo = new DemoReportRepository(campus, storage, () => now);
  const snapshot = () => storeSchema.parse(JSON.parse(values.get(repo.key)!));
  return { repo, snapshot, storage, values };
}
function summary(levels: Noise[], elapsed = 0) {
  const reports: Observation[] = levels.map((noiseLevel, i) => ({
    noiseLevel,
    reporter: "person-" + i,
    reportId: "test-" + i,
    placeId,
    observedAt: stamp,
    submittedAt: stamp,
    reportType: "live",
    mapRevision: campus.mapRevision,
    source: "demoSession",
  }));
  return summarize(reports, placeId, "live", now + elapsed);
}
describe("ordered categories", () => {
  it.each([
    [[], undefined, "unknown"],
    [[1], 1, "provisional"],
    [[1, 2], 2, "provisional"],
    [[1, 5], 3, "provisional"],
    [[5, 4, 5], 5, "fresh"],
    [[1, 4, 1, 3], 2, "provisional"],
  ] as const)("median and freshness for %j", (values, median, state) => {
    const s = summary([...values]);
    expect(s.noiseMedian).toBe(median);
    expect(s.freshness).toBe(state);
    expect(s.sampleCount).toBe(values.length);
    expect(s.distribution.reduce((a, b) => a + b)).toBe(values.length);
  });
  it("keeps the boundary inclusive, exposes stale separately", () => {
    expect(summary([3], liveWindowMs).noiseMedian).toBe(3);
    const stale = summary([3], liveWindowMs + 1);
    expect(stale).toMatchObject({
      sampleCount: 0,
      freshness: "stale",
      lastKnownLevel: 3,
      latestObservedAt: stamp,
    });
    expect(stale.noiseMedian).toBeUndefined();
  });
});
test("every original SVG viewBox agrees with the manifest", () => {
  for (const f of campus.floors)
    expect(readFileSync("public" + f.mapAssetPath, "utf8")).toContain(
      'viewBox="' + f.viewBox.join(" ") + '"',
    );
});
test("malformed campus data fails before rendering", () => {
  for (const patch of [
    { mode: "pilot" },
    { schemaVersion: 0 },
    { timezone: "unknown" },
    { mapRevision: "old" },
    { places: [...raw.places, raw.places[0]] },
    ...[
      { xNorm: 1.1 },
      { yNorm: -1 },
      { sourceType: "verifiedPilot" },
      { verifiedAt: "yesterday" },
      { floorId: "missing" },
      { mapRevision: "wrong" },
    ].map((p) => ({ places: [{ ...raw.places[0], ...p }] })),
    ...[
      { buildingId: "unknown" },
      { mapAssetPath: "https://example.org/plan.svg" },
      { viewBox: [0, 0, 0, 20] },
    ].map((f) => ({
      floors: [{ ...raw.floors[0], ...f }, ...raw.floors.slice(1)],
    })),
  ]) {
    expect(campusSchema.safeParse({ ...raw, ...patch }).success).toBe(false);
  }
});
test("rejects invalid report variants and observations", async () => {
  const { repo } = setup();
  for (const patch of [
    { noiseLevel: 0 },
    { noiseLevel: 6 },
    { noiseLevel: 2.5 },
    { reportType: "typical" },
    { observedAt: "2026-12-31T02:00:00+00:00" },
    { timeBlock: "morning" },
    { email: "no" },
  ]) {
    expect(inputSchema.safeParse({ ...input, ...patch }).success).toBe(false);
  }
  for (const patch of [
    { placeId: "unknown" },
    { floorId: "a1" },
    { mapRevision: "old" },
    { observedAt: new Date(now + 1).toISOString() },
  ])
    await expect(repo.submitReport({ ...input, ...patch })).rejects.toThrow();
  expect(
    reportSchema.safeParse({
      ...(await repo.submitReport(input)),
      source: "verifiedPilot",
    }).success,
  ).toBe(false);
  expect(() => repo.listPlaces("missing")).toThrow();
  expect(() => repo.getSummaries(["missing"], "live")).toThrow();
});
test("append, retry, reload, disagreement and reset", async () => {
  const { repo, values, snapshot, storage } = setup();
  const before = repo.getSummaries([placeId], "live")[0];
  const original = snapshot();
  const [first, second] = await Promise.all([
    repo.submitReport(input),
    repo.submitReport(input),
  ]);
  expect(first).toEqual(second);
  await expect(
    repo.submitReport({ ...input, noiseLevel: 1 }),
  ).rejects.toThrow();
  await repo.submitReport({ ...input, requestId: "next", noiseLevel: 1 });
  const after = new DemoReportRepository(
    campus,
    storage,
    () => now,
  ).getSummaries([placeId], "live")[0];
  expect(after.sampleCount).toBe(before.sampleCount + 1);
  expect(after.distribution[0]).toBe(before.distribution[0] + 1);
  expect(snapshot().reports.slice(0, -2)).toEqual(original.reports);
  expect([...values.keys()]).toEqual([repo.key]);
  await repo.reset();
  expect(snapshot()).toEqual(original);
});
test("typical requires its own block, never enters live", async () => {
  const { repo } = setup();
  const typical = {
    requestId: "separate",
    placeId,
    floorId: "a2",
    noiseLevel: 2,
    mode: "quick",
    crowd: "Busy",
    seats: "Yes",
    mapRevision: campus.mapRevision,
    reportType: "typical",
    timeBlock: "all day",
  } as const;
  const live = repo.getSummaries([placeId], "live");
  const morning = repo.getSummaries([placeId], "morning");
  expect(
    inputSchema.safeParse({ ...typical, timeBlock: undefined }).success,
  ).toBe(false);
  expect(
    inputSchema.safeParse({ ...typical, timeBlock: "weekend" }).success,
  ).toBe(false);
  expect(await repo.submitReport(typical)).not.toHaveProperty("observedAt");
  expect(repo.getSummaries([placeId], "all day")[0]).toMatchObject({
    sampleCount: 1,
    noiseMedian: 2,
    latestSubmittedAt: stamp,
  });
  expect(repo.getSummaries([placeId], "morning")).toEqual(morning);
  expect(repo.getSummaries([placeId], "live")).toEqual(live);
});
test("pending suggestions validate boundaries, deduplicate and never create places", async () => {
  const { repo, snapshot } = setup();
  for (const patch of [
    { floorId: "none" },
    { mapRevision: "old" },
    { shortDescription: "  " },
    { shortDescription: "x".repeat(101) },
    { xNorm: -0.001 },
    { yNorm: 1.1 },
    { xNorm: NaN },
  ])
    await expect(
      repo.submitSuggestion({ ...corner, ...patch }),
    ).rejects.toThrow();
  const before = repo.listPlaces("a2");
  const saved = await repo.submitSuggestion(corner);
  expect(await repo.submitSuggestion(corner)).toEqual(saved);
  expect(saved.status).toBe("pending");
  expect(snapshot().suggestions).toHaveLength(2);
  expect(repo.listPlaces("a2")).toEqual(before);
  await repo.reset();
  expect(snapshot().suggestions).toHaveLength(1);
});
test("corrupt storage fails closed and can be reset", async () => {
  const { repo, storage } = setup();
  storage.setItem(repo.key, "{}");
  expect(() => repo.getSummaries([placeId], "live")).toThrow();
  await repo.reset();
  expect(repo.getSummaries([placeId], "live")[0].sampleCount).toBe(6);
});
test("library zones exclude blank space, accept west study area, and validate directions", async () => {
  const { repo } = setup();
  const plan = { ...corner, floorId: "library-5", xNorm: 0.13, yNorm: 0.57 };
  await expect(
    repo.submitSuggestion({ ...plan, xNorm: 0.7, yNorm: 0.8 }),
  ).rejects.toThrow();
  await expect(
    repo.submitSuggestion({ ...plan, yNorm: 0.84 }),
  ).rejects.toThrow();
  expect((await repo.submitSuggestion(plan)).status).toBe("pending");
  const invalid = structuredClone(campus);
  invalid.buildings[1].direction = invalid.buildings[0].direction;
  expect(campusSchema.safeParse(invalid).success).toBe(false);
  const misplaced = structuredClone(campus);
  misplaced.places.find((p) => p.placeId === "n505")!.yNorm = 0.7;
  expect(campusSchema.safeParse(misplaced).success).toBe(false);
});

test("one level per floor number with shared and missing wing plans", () => {
  const levels = campusLevels({
    ...campus,
    floors: [...campus.floors].reverse(),
  });
  expect(levels.map((l) => l.label)).toEqual([
    "6F",
    "5F",
    "4F",
    "3F",
    "2F",
    "1F",
  ]);
  const [six, five, four] = levels;
  expect(five.plans).toHaveLength(1);
  expect(planFor(five, "a")).toBe(planFor(five, "b"));
  expect(planFor(five, "a")?.floorId).toBe("library-5");
  expect(planFor(six, "a")).toBeUndefined();
  expect(planFor(four, "d")).toBeUndefined();
  expect(planFor(four, "a")?.floorId).toBe("a4");
});
