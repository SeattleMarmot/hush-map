import { expect, test } from "vitest";
import { seed } from "../src/data/fixtures";
import raw from "../src/data/campus.demo.json";
import {
  campusSchema,
  inputSchema,
  reportSchema,
} from "../src/domain/validation";
import { summarize, liveWindowMs } from "../src/domain/aggregation";
import { rankSpaces, intents, weights, blockAt } from "../src/domain/matching";
import type { Observation } from "../src/domain/types";

const now = Date.parse("2026-12-31T06:05:00Z");
const campus = campusSchema.parse(raw);
const placeId = "periodicals",
  mapRevision = campus.mapRevision;
const reports = seed(campus, now).reports;
const stamp = (delta = 0) => new Date(now - delta).toISOString();
const quick = {
  placeId,
  mapRevision,
  mode: "quick",
  noiseLevel: 3,
  crowd: "Some people",
  seats: "Yes",
  reportType: "live",
  observedAt: stamp(),
} as const;
const input = { ...quick, requestId: "one", floorId: "a3" };
const live: Observation = {
  ...quick,
  source: "demoSession",
  reportId: "one",
  submittedAt: stamp(),
};
const full: Observation = {
  ...live,
  mode: "survey",
  lighting: "Bright",
  activities: ["Coding", "Studying"],
};
const one = (entries: Observation[], time = now) =>
  rankSpaces(campus, entries, "Deep Focus", time).find(
    (m) => m.place.placeId === placeId,
  )!;
test("activity weights and hard speech rules", () => {
  const first = new Set<string>();
  for (const intent of intents) {
    expect(weights[intent].reduce((a, b) => a + b, 0)).toBe(100);
    const list = rankSpaces(campus, reports, intent, now);
    expect(list.length).toBeGreaterThanOrEqual(3);
    expect(list.map((m) => m.score)).toEqual(
      list.map((m) => m.score).sort((a, b) => b - a),
    );
    first.add(list[0].place.placeId);
    if (intent === "Online Meeting")
      expect(
        list.every((m) => m.place.amenities!.speech === "calls"),
      ).toBeTruthy();
    if (intent === "Group Discussion")
      expect(
        list.every((m) => m.place.amenities!.speech !== "silent"),
      ).toBeTruthy();
  }
  expect(first.size).toBe(5);
});
test("unknown inputs are neutral. A survey changes score, a quick update preserves light", () => {
  expect(one([])).toMatchObject({ source: "Unknown", score: 50 });
  // 0.55 × 50 + 0.25 × 96 + 0.15 × 100 + 0.05 × 50
  expect(one([full])).toMatchObject({ score: 69, source: "Limited data" });
  const updated = one([
    full,
    { ...live, reportId: "two", seats: "No", crowd: "Full", noiseLevel: 5 },
  ]);
  expect(updated.score).toBe(18);
  expect(updated.summary).toMatchObject({
    sampleCount: 1,
    lightScore: 100,
    seatScore: 0,
    crowdScore: 0,
  });
  expect(updated.summary.activities).toContain("Coding");
  expect(one([{ ...full, crowd: "Full" }]).score).toBeLessThan(
    one([full]).score,
  );
});
test("same place and same Shanghai block only, through 28 days", () => {
  const old: Observation = {
    placeId,
    mapRevision,
    reportType: "typical",
    timeBlock: "afternoon",
    noiseLevel: 1,
    source: "demoSession",
    reportId: "past",
    submittedAt: stamp(86400000),
    mode: "survey",
    crowd: "Empty",
    seats: "Yes",
    lighting: "Dim",
    activities: ["Reading"],
  };
  expect(blockAt(now, "Asia/Shanghai")).toBe("afternoon");
  expect(one([old])).toMatchObject({
    source: "Historical pattern",
    summary: { noiseMedian: 1 },
  });
  expect(one([{ ...old, timeBlock: "morning" }]).source).toBe("Unknown");
  expect(one([{ ...old, submittedAt: stamp(28 * 86400000 + 1) }]).source).toBe(
    "Unknown",
  );
  const mixed = one([old, live]);
  expect(mixed.summary.noiseMedian).toBe(3);
  expect(mixed.details.find((d) => d.name === "Light")).toMatchObject({
    from: "History",
    value: 20,
  });
  expect(summarize([old], placeId, "live", now).sampleCount).toBe(0);
});
test("expired observations never masquerade as live", () => {
  expect(one([full], now + liveWindowMs).source).toBe("Limited data");
  expect(one([full], now + liveWindowMs + 1).source).toBe("Historical pattern");
  expect(one([full], now + 6 * 3600000).source).toBe("Unknown");
  expect(one([full], now + 86400000).source).toBe("Historical pattern");
});
test("a single source never creates quorum. Big disagreements override three reports", () => {
  const group = ["a", "b", "c"].map((reporter) => ({
    ...live,
    reporter,
    reportId: reporter,
  }));
  expect(one(group).source).toBe("Recent reports");
  expect(
    one(group.map((r) => ({ ...r, reporter: "a" }))).summary.sampleCount,
  ).toBe(1);
  const conflicting = one([
    ...group,
    { ...live, reporter: "d", noiseLevel: 1, crowd: "Full", seats: "No" },
  ]);
  expect(conflicting.summary.mixed).toBe(true);
  expect(conflicting.source).toBe("Limited data");
  expect(conflicting.summary.distribution).toEqual([1, 0, 3, 0, 0]);
});
test("only well-formed survey and quick records pass the write boundary", () => {
  const survey = {
    ...input,
    mode: "survey",
    lighting: "Bright",
    activities: ["Studying", "Coding"],
  };
  expect(inputSchema.safeParse(input).success).toBe(true);
  expect(inputSchema.safeParse(survey).success).toBe(true);
  for (const patch of [
    { crowd: "Crowded" },
    { seats: undefined },
    { lighting: undefined },
    { activities: [] },
    { activities: ["Coding", "Coding"] },
    { distractions: ["private notes"] },
    { mode: "quick" },
    { reporter: "other" },
  ])
    expect(inputSchema.safeParse({ ...survey, ...patch }).success).toBe(false);
  const legacy = {
    ...live,
    mode: undefined,
    crowd: undefined,
    seats: undefined,
  };
  expect(reportSchema.safeParse(legacy).success).toBe(true);
  expect(inputSchema.safeParse({ ...input, seats: undefined }).success).toBe(
    false,
  );
});
