import type {
  Campus,
  Noise,
  Observation,
  Block,
  Suggestion,
} from "../domain/types";

// Synthetic conditions only. They are independent of the map and campus rules.
type Scene = [
  NonNullable<Observation["crowd"]>,
  NonNullable<Observation["seats"]>,
  NonNullable<Observation["lighting"]>,
];
const examples: Record<string, Scene> = {
  "window-nook": ["Some people", "Limited", "Bright"],
  "reading-lounge": ["Busy", "Limited", "Bright"],
  "long-table": ["Some people", "Yes", "Moderate"],
  "study-booths": ["Busy", "Limited", "Moderate"],
  "garden-bench": ["Some people", "Yes", "Bright"],
  "loft-desks": ["Some people", "Yes", "Bright"],
  "studio-tables": ["Busy", "Limited", "Moderate"],
  "sky-lounge": ["Empty", "Yes", "Bright"],
  "book-corner": ["Some people", "Yes", "Moderate"],
  "n5-c": ["Some people", "Yes", "Bright"],
  n505: ["Busy", "Limited", "Moderate"],
  "n5-a": ["Some people", "Yes", "Moderate"],
  "w5-groups": ["Some people", "Yes", "Bright"],
  "n6-f": ["Some people", "Yes", "Bright"],
  "n6-e": ["Busy", "Limited", "Moderate"],
  "n6-d": ["Some people", "Yes", "Dim"],
  n606: ["Empty", "Yes", "Moderate"],
  "the-alcove": ["Some people", "Yes", "Moderate"],
  "blue-sofas": ["Some people", "Yes", "Bright"],
};
// Offsets apply once at initialization/reset. A reload never refreshes old reports.
export function seed(campus: Campus, now: number) {
  const at = (minutes: number) => new Date(now - minutes * 60000).toISOString();
  const reports: Observation[] = [];
  const suggestions: Suggestion[] = [];
  const { mapRevision } = campus;
  function group(
    placeId: string,
    levels: Noise[],
    age: number,
    timeBlock?: Block,
  ) {
    if (!campus.places.some((p) => p.placeId === placeId)) return;
    levels.forEach((noiseLevel, i) => {
      const minutes = age + i * 9;
      const [crowd, seats, lighting] = examples[placeId];
      reports.push({
        mode: "survey",
        crowd,
        seats,
        lighting,
        activities: [noiseLevel <= 2 ? "Reading" : "Discussion"],
        distractions: noiseLevel > 3 ? ["Voices"] : [],
        reportId: "fixture-" + reports.length,
        placeId,
        noiseLevel,
        mapRevision,
        source: "demoFixture",
        submittedAt: at(minutes),
        ...(timeBlock
          ? { reportType: "typical", timeBlock }
          : { reportType: "live", observedAt: at(minutes + 0.1) }),
      });
    });
  }
  group("window-nook", [1, 1, 2, 1, 1, 2], 4);
  group("reading-lounge", [2, 3, 2, 1], 12);
  group("long-table", [3, 2, 3], 19);
  group("study-booths", [4, 4], 32);
  group("garden-bench", [3], 260);
  group("loft-desks", [2], 17);
  group("studio-tables", [5, 4, 5], 7);
  group("sky-lounge", [1, 2], 3);
  group("book-corner", [1, 1, 2], 27);
  group("window-nook", [2, 3, 2], 2500, "morning");
  group("window-nook", [3, 4], 820, "midday");
  group("reading-lounge", [1, 2], 1500, "morning");
  group("long-table", [4], 1800, "afternoon");
  group("study-booths", [2, 1, 2], 1600, "evening");
  group("book-corner", [3], 1650, "all day");
  // Synthetic demo observations only, independent of library noise policies.
  group("n5-c", [2, 1, 2], 8);
  group("n505", [3, 2, 3, 4], 15);
  group("n5-a", [2, 1], 26);
  group("w5-groups", [3, 4, 4], 18);
  group("n6-f", [1, 2, 1], 9);
  group("n6-e", [2, 1], 14);
  group("n6-d", [1, 2, 2], 7);
  group("n606", [1], 161);
  group("n505", [2, 3], 1400, "morning");
  group("n6-e", [2, 2, 1], 1700, "evening");
  // Same-block examples keep a useful fallback when the initial live data expires.
  for (const [i, block] of (
    ["morning", "midday", "afternoon", "evening"] as const
  ).entries()) {
    const age = 2900 + i * 150;
    group("the-alcove", [2, 2, 1], age, block);
    group("blue-sofas", i === 1 ? [4, 3] : [3, 2], age + 10, block);
    group("n6-f", [1, 2, 1], age + 40, block);
    group("n5-a", [2, 3, 2], age + 60, block);
    group("w5-groups", [3, 3, 2], age + 90, block);
    group("long-table", [3, 2], age + 120, block);
    group("sky-lounge", [3, 2, 2], age + 140, block);
  }
  if (campus.floors.some((f) => f.floorId === "a2"))
    suggestions.push({
      suggestionId: "fixture-corner",
      floorId: "a2",
      mapRevision,
      xNorm: 0.58,
      yNorm: 0.73,
      shortDescription: "Small bench beside the planter",
      status: "pending",
      submittedAt: at(90),
      source: "demoFixture",
    });
  return { reports, suggestions };
}
