import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { feedbackSchema, type Feedback } from "../../src/collection/followup";
import type { libraryData } from "../../src/collection/data";
import { analyze } from "./analysis";
import type { Snapshot } from "./store";

export type Ticket = Feedback & { created: string; resolved: number };
const scope = z.strictObject({
  id: z.string(),
  revision: z.string(),
  floor: z.string(),
});
const decision = scope.extend({
  action: z.enum(["open", "keep", "separate", "invalid", "merge"]),
  target: z.string().nullable(),
});
export type Decision = z.infer<typeof decision> & { at: string };
const update = z.union([
  decision,
  z.strictObject({ feedbackId: z.string(), resolved: z.boolean() }),
]);

export function reviewStore(
  db: DatabaseSync,
  library: ReturnType<typeof libraryData>,
) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS approvals(
 request_id TEXT PRIMARY KEY REFERENCES observations(request_id) ON DELETE CASCADE
 ) STRICT;
 CREATE TABLE IF NOT EXISTS feedback(
 id TEXT PRIMARY KEY,revision TEXT NOT NULL REFERENCES revisions,placeId TEXT,topic TEXT NOT NULL,
 message TEXT NOT NULL,created TEXT NOT NULL,resolved INTEGER NOT NULL DEFAULT 0
 ) STRICT;
 CREATE TABLE IF NOT EXISTS area_history(
 seq INTEGER PRIMARY KEY,id TEXT NOT NULL,revision TEXT NOT NULL,floor TEXT NOT NULL,action TEXT NOT NULL,target TEXT,at TEXT NOT NULL,
 FOREIGN KEY(id,floor,revision) REFERENCES places,
 FOREIGN KEY(target,floor,revision) REFERENCES places
 ) STRICT;
 `);
  function feedback(input: unknown, at: string) {
    const result = feedbackSchema.safeParse(input);
    if (!result.success) return 422;
    const r = result.data;
    const prev = db
      .prepare("SELECT revision,placeId,topic,message FROM feedback WHERE id=?")
      .get(r.id);
    if (prev)
      return prev.revision === r.revision &&
        prev.placeId === r.placeId &&
        prev.topic === r.topic &&
        prev.message === r.message
        ? 204
        : 409;
    if (
      r.revision !== library.campus.mapRevision ||
      (r.placeId !== null &&
        !library.catalog.some((p) => p.placeId === r.placeId))
    )
      return 422;
    if (
      db
        .prepare(
          "SELECT 1 FROM removals WHERE request_id=? UNION SELECT 1 FROM observations WHERE request_id=?",
        )
        .get(r.id, r.id)
    )
      return 409;
    db.prepare(
      "INSERT INTO feedback(id,revision,placeId,topic,message,created) VALUES(?,?,?,?,?,?)",
    ).run(r.id, r.revision, r.placeId, r.topic, r.message, at);
    return 204;
  }
  function decide(input: unknown, at: string) {
    const result = update.safeParse(input);
    if (!result.success) return 422;
    const r = result.data;
    if ("feedbackId" in r)
      return db
        .prepare("UPDATE feedback SET resolved=? WHERE id=?")
        .run(Number(r.resolved), r.feedbackId).changes
        ? 204
        : 404;
    const match = db.prepare(
      "SELECT verification_status, wing FROM places WHERE place_id=? AND floor_id=? AND map_revision=?",
    );
    const place = match.get(r.id, r.floor, r.revision);
    if (!place || place.verification_status === "restricted") return 422;
    if (r.action === "merge") {
      if (
        place.verification_status !== "pending" ||
        !r.target ||
        r.target === r.id
      )
        return 422;
      const target = match.get(r.target, r.floor, r.revision);
      if (
        !target ||
        target.verification_status !== "reference" ||
        (!!place.wing && place.wing !== target.wing)
      )
        return 422;
    } else if (r.target !== null) return 422;
    // A decision covers existing rows only. The next submission needs a fresh review.
    const key = [r.id, r.floor, r.revision];
    db.prepare(
      "DELETE FROM approvals WHERE request_id IN (SELECT request_id FROM observations WHERE place_id=? AND floor_id=? AND map_revision=?)",
    ).run(...key);
    if (
      (r.action === "keep" && place.verification_status === "reference") ||
      r.action === "merge"
    ) {
      db.prepare(
        "INSERT INTO approvals SELECT request_id FROM observations WHERE place_id=? AND floor_id=? AND map_revision=? AND short_repeat=0 AND request_id NOT IN (SELECT request_id FROM reviews)",
      ).run(...key);
    }
    db.prepare(
      "INSERT INTO area_history(id,revision,floor,action,target,at) VALUES(?,?,?,?,?,?)",
    ).run(r.id, r.revision, r.floor, r.action, r.target, at);
    return 204;
  }
  return {
    feedback,
    decide,
    read: () => ({
      tickets: db
        .prepare(
          "SELECT *, 'demo' AS source FROM feedback ORDER BY created DESC",
        )
        .all() as Ticket[],
      history: db
        .prepare(
          "SELECT id,revision,floor,action,target,at FROM area_history ORDER BY seq",
        )
        .all() as Decision[],
    }),
  };
}

// Return counts and reasons, never individual observations or request IDs.
export function queue(s: Snapshot) {
  const grouped = analyze(s);
  const areas = s.places.map((p, i) => {
    const rows = s.observations.filter(
      (r) =>
        r.place_id === p.place_id &&
        r.floor_id === p.floor_id &&
        r.map_revision === p.map_revision,
    );
    const issues: string[] = [];
    const repeats = rows.filter((r) => r.status === "short_repeat").length;
    if (repeats) issues.push("短时重复 " + repeats + " 条（已单列）");
    for (const c of grouped[i].cells) {
      const label = [c.type === "live" ? "Now" : "Typical", c.period].join(
        " · ",
      );
      for (const [title, m] of [
        ["噪声", c.noise],
        ["拥挤", c.crowd],
      ] as const) {
        if (m.flag.includes("disagreement"))
          issues.push(label + " · " + title + "分歧，分布 " + m.distribution);
        if (c.total >= 3 && (m.fraction ?? 0) >= 0.5)
          issues.push(
            label + " · " + title + "不确定 " + m.missing + "/" + c.total,
          );
      }
      if (c.total >= 3) {
        const days = new Set(
          rows
            .filter(
              (r) =>
                r.status === "included" &&
                r.report_type === c.type &&
                r.time_block === c.period,
            )
            .map((r) =>
              new Date(r.observed_at ?? r.submitted_at).toLocaleDateString(
                "en-CA",
                { timeZone: r.timezone },
              ),
            ),
        );
        if (days.size === 1)
          issues.push(
            label +
              " · " +
              c.total +
              " 条集中在同一" +
              (c.type === "live" ? "观察日" : "填报日"),
          );
      }
    }
    const actions = s.history.filter(
      (a) =>
        a.id === p.place_id &&
        a.floor === p.floor_id &&
        a.revision === p.map_revision,
    );
    const pendingReview = rows.filter(
      (r) => !r.approved && r.status === "included",
    ).length;
    const totals = grouped[i].cells
      .filter((c) => c.total)
      .map((c) =>
        [
          c.type === "live" ? "Now" : "Typical",
          c.period,
          c.total + " 条",
          "噪声中位数 " + (c.noise.median ?? "—"),
          "拥挤等级中位数 " + (c.crowd.median ?? "—"),
        ].join(" · "),
      );
    return { ...p, count: rows.length, pendingReview, totals, issues, actions };
  });
  return { areas, tickets: s.tickets, asOf: s.asOf };
}
export type Queue = ReturnType<typeof queue>;
