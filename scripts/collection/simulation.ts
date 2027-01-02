import { libraryData, type Answers } from "../../src/collection/data";
import manifest from "../../src/data/campus.demo.json";
import { openStore } from "./store";

// No connection to the operator's database. Fix time and public example IDs.
export function simulate() {
  const lib = libraryData(manifest);
  let now = Date.parse("2027-01-02T06:00:00Z"),
    counter = 0;
  const db = openStore(":memory:", manifest, () => now);
  function submit(
    id: string,
    noiseLevel: Answers["noiseLevel"],
    crowd: Answers["crowd"],
    typical = false,
    session?: string,
  ) {
    const reportId = (++counter).toString(16).padStart(32, "0");
    const row = {
      ...lib.makeRow(
        id,
        typical
          ? {
              noiseLevel,
              crowd,
              reportType: "typical",
              timeBlock: "morning",
              dayType: "weekday",
              recency: "past_7_days",
            }
          : { noiseLevel, crowd, reportType: "live" },
        now,
      ),
      reportId,
    };
    const entry = { session: session ?? reportId, row };
    if (db.submit(entry) !== 204 || db.submit(entry) !== 204)
      throw Error("Invalid fixture");
    now += 1000;
  }
  function snapshot() {
    const s = db.snapshot();
    s.observations.forEach((r, i) => (r.observation_id = "example-" + (i + 1)));
    return s;
  }
  try {
    submit("n6-f", 1, "Empty", true);
    const before = snapshot();
    submit("n6-f", 2, "Some people", true);
    submit("n6-f", 5, "Full", true);
    for (let i = 0; i < 12; i++) submit("n505", i % 2 ? 2 : 3, "Busy");
    submit(
      lib.zones[1].cells.find((c) => c.status === "pending")!.placeId,
      null,
      "Some people",
    );
    submit("n6-d", 3, null);
    const session = "e".repeat(32);
    now = Date.parse("2027-01-02T15:59:40Z");
    submit("w5-groups", 4, "Full", false, session);
    now = Date.parse("2027-01-02T16:00:01Z");
    submit("w5-groups", 4, "Full", false, session);
    now += 86400000;
    submit("w5-groups", 4, "Full", false, session);
    return { before, after: snapshot() };
  } finally {
    db.close();
  }
}
