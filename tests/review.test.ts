import { expect, test } from "vitest";
import { openStore, week } from "../scripts/collection/store";
import { queue } from "../scripts/collection/review";
import { simulate } from "../scripts/collection/simulation";
import { libraryData } from "../src/collection/data";
import { remaining } from "../src/collection/followup";
import raw from "../src/data/campus.demo.json";

const lib = libraryData(raw);
const revision = lib.campus.mapRevision;
test("team priorities come first but never suggest pending areas or completed spots", () => {
  const current = lib.spots.find((p) => p.placeId === "n505")!;
  const result = remaining(lib.catalog, new Set(["n505", "n6-d"]), current, [
    "pending-n5-04",
    "n6-d",
    "n6-f",
    "n505",
  ]);
  expect(result[0].placeId).toBe("n6-f");
  expect(result).toHaveLength(5);
  expect(result.slice(1, 4).every((p) => p.floorId === "library-5")).toBe(true);
  expect(
    remaining(lib.catalog, new Set(lib.spots.map((p) => p.placeId)), current),
  ).toHaveLength(0);
});
test("standalone demo feedback rejects identifiers and bad context, retries once, expires", () => {
  let now = Date.now();
  const db = openStore(":memory:", raw, () => now);
  const ticket = {
    id: "a".repeat(32),
    revision,
    placeId: "n505",
    message: "Example desk boundary",
    topic: "Map or area",
    source: "demo",
  };
  for (const patch of [
    { message: "  " },
    { message: "user@example.test" },
    { message: "12345678" },
    { message: "a".repeat(241) },
    { placeId: "unknown" },
    { revision: "old" },
    { source: "pilot" },
    { gps: 1 },
  ]) {
    expect(db.feedback({ ...ticket, ...patch })).toBe(422);
  }
  expect(db.feedback(ticket)).toBe(204);
  expect(db.feedback(ticket)).toBe(204);
  expect(db.feedback({ ...ticket, message: "conflict" })).toBe(409);
  expect(db.snapshot().observations).toHaveLength(0);
  expect(db.snapshot().tickets).toHaveLength(1);
  expect(db.review("remove", ticket.id)).toBe(204);
  expect(db.feedback(ticket)).toBe(409);
  expect(db.feedback({ ...ticket, id: "b".repeat(32), placeId: null })).toBe(
    204,
  );
  now += week;
  expect(db.snapshot().tickets).toHaveLength(0);
  db.close();
});
test("area proposals are reversible, revision-scoped and never relabel observations", () => {
  const db = openStore(":memory:");
  const change = {
    id: lib.zones[1].cells.find((c) => c.status === "pending")!.placeId,
    revision,
    floor: "library-5",
    action: "merge",
    target: "n505",
  };
  for (const patch of [
    { target: "n6-f" },
    { id: "n5-c" },
    { revision: "old" },
    { target: null },
    { target: change.id },
    { action: "keep" },
  ])
    expect(db.decide({ ...change, ...patch })).toBe(422);
  expect(db.decide(change)).toBe(204);
  expect(db.decide({ ...change, action: "open", target: null })).toBe(204);
  expect(db.snapshot().history.map((h) => h.action)).toEqual(["merge", "open"]);
  expect(
    db.snapshot().places.find((p) => p.place_id === change.id)
      ?.verification_status,
  ).toBe("pending");
  db.close();
});
test("teams see reasons but no raw responses", () => {
  const { after } = simulate();
  const view = queue(after);
  const flags = view.areas.flatMap((p) => p.issues).join(" ");
  expect(flags).toContain("分歧");
  expect(flags).toContain("短时重复");
  expect(flags).toContain("同一观察日");
  expect(JSON.stringify(view)).not.toContain("request_id");
});
