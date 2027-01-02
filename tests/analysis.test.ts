import { test, expect } from "vitest";
import { simulate } from "../scripts/collection/simulation";
import { analyze, analysisFiles } from "../scripts/collection/analysis";

test("simulation separates missing, low sample, disagreement and zero coverage", () => {
  const { before, after } = simulate();
  expect(simulate()).toEqual({ before, after });
  const sample = analyze(before).find((p) => p.identity[0] === "n6-f")!
    .cells[1];
  expect(sample).toMatchObject({
    complete: 1,
    needed: 2,
    noise: { flag: "low_n" },
  });
  const result = analyze(after);
  const cell = (id: string, i: number) =>
    result.find((p) => p.identity[0] === id)!.cells[i];
  expect(cell("n6-f", 1)).toMatchObject({
    complete: 3,
    needed: 0,
    action: "met",
    freshness: "not_applicable",
    noise: {
      n: 3,
      missing: 0,
      median: 2,
      distribution: "1|1|0|0|1",
      flag: "disagreement",
    },
    crowd: { median: 2, distribution: "1|1|0|1", flag: "disagreement" },
  });
  expect(cell("n6-f", 0)).toMatchObject({
    total: 0,
    noise: { median: null, fraction: null, flag: "no_data" },
  });
  expect(cell("n505", 4)).toMatchObject({
    total: 12,
    stale: 12,
    freshness: "expired",
    noise: { median: 2.5 },
  });
  expect(cell("n505", 0).needed).toBe(3);
  expect(cell("n505", 2).needed).toBe(3);
  expect(
    cell(
      after.places.find((p) => p.verification_status === "pending")!.place_id,
      4,
    ),
  ).toMatchObject({
    action: "review",
    partial: 1,
    noise: { fraction: 1, median: null },
    crowd: { median: 2 },
  });
  expect(cell("n6-d", 4)).toMatchObject({
    crowd: { missing: 1, n: 0, fraction: 1, median: null },
  });
  expect(cell("w5-groups", 6)).toMatchObject({
    total: 2,
    stale: 1,
    freshness: "mixed",
  });
  expect(after.observations).toHaveLength(20);
  expect(analysisFiles(after).Summary.trim().split("\r\n")).toHaveLength(65);
});
test("distinct revisions, excluded rows and repeated request IDs", () => {
  const { before } = simulate();
  const row = before.observations[0],
    place = before.places.find((p) => p.place_id === row.place_id)!;
  const revision = "map-2";
  before.places.push({ ...place, map_revision: revision });
  before.observations.push(
    row,
    { ...row, status: "excluded", request_id: "test" },
    { ...row, map_revision: revision, noise_level: 4, request_id: "revised" },
  );
  const results = analyze(before).filter((p) => p.identity[0] === row.place_id);
  expect(
    results.map((p) => [p.cells[1].noise.n, p.cells[1].noise.median]),
  ).toEqual([
    [1, 1],
    [1, 4],
  ]);
});
