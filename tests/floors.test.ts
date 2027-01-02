import { paths } from "../src/floors/Plan";
import { expect, test } from "vitest";
import {
  prepare,
  prepareDetails,
  prepareNote,
  reviewDetails,
} from "../src/floors/geometry";
import {
  floors,
  northUp,
  project,
  normalize,
  type Point,
  type Direction,
} from "../src/floors/levels";

const triangle = {
  id: "a",
  direction: "N",
  outline: [
    [0, 0],
    [1, 0],
    [0, 1],
  ],
};
const shape = {
  floorId: "nyush-1f",
  revision: "r1",
  width: 320,
  height: 700,
  drawnUp: "W",
  pieces: [triangle],
};
const northEdge: Record<Direction, Point> = {
  N: [0.5, 0],
  W: [1, 0.5],
  S: [0.5, 1],
  E: [0, 0.5],
};
test("eleven independent floor IDs and three explicit orientation exceptions", () => {
  expect(floors.map((f) => f.label)).toEqual([
    "B2",
    "B1",
    "1F",
    "2F",
    "3F",
    "4F",
    "5F",
    "6F",
    "7F",
    "8F",
    "9F",
  ]);
  expect(new Set(floors.map((f) => f.floorId)).size).toBe(11);
  expect(
    floors.filter((f) => f.sourceUp !== "N").map((f) => [f.label, f.sourceUp]),
  ).toEqual([
    ["B2", "S"],
    ["1F", "W"],
    ["6F", "S"],
  ]);
  expect(northUp([0.25, 0.1], "W")).toEqual([0.1, 0.75]);
  expect(northUp([0.25, 0.1], "S")).toEqual([0.75, 0.9]);
});
test.each(floors)(
  "$label north-up dimensions, normalization and independent replacement",
  (floor) => {
    const up = floor.sourceUp;
    const model = { ...shape, drawnUp: up, floorId: floor.floorId };
    const prepared = prepare(floor, model);
    expect(northUp(northEdge[up], up)).toEqual([0.5, 0]);
    expect([prepared.width, prepared.height]).toEqual(
      up === "W" ? [700, 320] : [320, 700],
    );
    expect(prepared.pieces[0].rings[0][0]).toEqual(northUp([0, 0], up));
    // Draft traced on an already north-up canvas must not be rotated twice.
    const replacement = prepare(floor, {
      ...model,
      revision: "r2",
      width: 934,
      height: 355,
      drawnUp: "N",
    });
    expect(replacement.pieces[0].rings[0]).toEqual(triangle.outline);
    expect(prepared.revision).toBe("r1");
    const pt: Point = [0.25, 0.75];
    expect(normalize(project(pt, 934, 355), 934, 355)).toEqual(pt);
    expect(replacement.floorId).toBe(prepared.floorId);
  },
);
test("reject wrong floor, source convention, invalid geometry and attached metadata", () => {
  for (const bad of [
    { floorId: "library-5" },
    { drawnUp: "S" },
    { height: 0 },
    { width: NaN },
    { pieces: [] },
    { pieces: [triangle, triangle] },
    { image: "file" },
    {
      pieces: [
        {
          ...triangle,
          outline: [
            [0, 0],
            [1.2, 1],
            [0, 1],
          ],
        },
      ],
    },
    {
      pieces: [
        {
          ...triangle,
          outline: [
            [0, 0],
            [0, 1],
            [0, 0.5],
          ],
        },
      ],
    },
  ])
    expect(() => prepare(floors[2], { ...shape, ...bad })).toThrow();
  expect(() => normalize([1, 356], 934, 355)).toThrow();
});

test("joined bodies have no artificial seam, nearby edges remain distinct", () => {
  const right = {
    id: "right",
    direction: "E",
    outline: [
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  };
  const plan = (piece: unknown) =>
    paths(
      prepare(floors[2], { ...shape, drawnUp: "N", pieces: [triangle, piece] }),
    );
  const joined = plan(right);
  expect(joined.perimeter.match(/M/g)).toHaveLength(4);
  expect(joined.parts.map((p) => p.kind)).toEqual(["body", "body"]);
  expect(
    plan({
      ...right,
      outline: [
        [1, 0.01],
        [1, 1],
        [0, 1],
      ],
    }).perimeter.match(/M/g),
  ).toHaveLength(6);
  for (const kind of ["outline", "link", "terrace"]) {
    const separated = plan({ ...right, direction: null, kind });
    expect(separated.perimeter.match(/M/g)).toHaveLength(3);
    expect(separated.parts[1].kind).toBe(kind);
  }
  expect(() => plan({ ...right, kind: "seat" })).toThrow();
});

test("room marks keep separate identities across repeated labels and require the matching sheet", () => {
  const d = prepare(floors[2], shape);
  const common = { kind: "room", outline: triangle.outline, label: "N100" };
  const overlay = {
    floorId: d.floorId,
    revision: d.revision,
    items: [
      common,
      {
        ...common,
        outline: [
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      },
    ],
  };
  expect(prepareDetails(d, overlay).items).toHaveLength(2);
  for (const bad of [
    { floorId: "nyush-2f" },
    { revision: "other" },
    { items: [{ ...common, image: "raw" }] },
    { items: [{ ...common, kind: "seat" }] },
    { items: [{ ...common, at: [0, 2] }] },
  ])
    expect(() => prepareDetails(d, { ...overlay, ...bad })).toThrow();
});

test("private review notes are scoped to a single floor revision", () => {
  const d = prepare(floors[2], shape);
  const note = {
    floorId: d.floorId,
    revision: d.revision,
    text: "Review the outline.",
  };
  expect(prepareNote(d, note)).toEqual(note.text);
  for (const patch of [
    { revision: "next" },
    { floorId: "other" },
    { text: "" },
    { image: "other" },
  ])
    expect(() => prepareNote(d, { ...note, ...patch })).toThrow();
});

test("only confirmed room labels survive on a view-only floor", () => {
  const d = prepare(floors[2], shape);
  const data = prepareDetails(d, {
    floorId: d.floorId,
    revision: d.revision,
    items: ["N110", "N111", "N112"].map((label) => ({
      kind: "room",
      outline: triangle.outline,
      label,
    })),
  });
  const use = { reviewOnly: true, meetingRooms: ["N112"] };
  const result = reviewDetails(d, data, use, d.revision);
  expect(result.items.map((i) => i.label)).toEqual([
    undefined,
    undefined,
    "N112",
  ]);
  expect(result.items).toHaveLength(data.items.length);
  expect(data.items[0].label).toBe("N110");
  for (const patch of [
    { meetingRooms: ["N999"] },
    { meetingRooms: ["N112", "N112"] },
    { restricted: ["N112"] },
  ])
    expect(() =>
      reviewDetails(d, data, { ...use, ...patch }, d.revision),
    ).toThrow();
  data.items[2].kind = "lift";
  expect(() => reviewDetails(d, data, use, d.revision)).toThrow();
});
