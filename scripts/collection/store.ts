import type { CampusPack } from "../../src/collection/campus";
import { aggregate, type Reading } from "../../src/dashboard/signals";
import { reviewStore, type Ticket, type Decision } from "./review";
import { DatabaseSync } from "node:sqlite";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { libraryData, recordSchema, type Row } from "../../src/collection/data";
import manifest from "../../src/data/campus.demo.json";

export type PlaceRow = {
  place_id: string;
  floor_id: string;
  map_revision: string;
  floor: string;
  wing: string;
  place_name: string;
  x_norm: number;
  y_norm: number;
  verification_status: string;
  source: "demo";
};
export type Observation = {
  observation_id: string;
  request_id: string;
  place_id: string;
  floor_id: string;
  map_revision: string;
  report_type: Row["reportType"];
  time_block: Row["timeBlock"];
  observed_at: string | null;
  submitted_at: string;
  client_at: string;
  noise_level: Row["noiseLevel"];
  crowd_level: Row["crowd"];
  seats: Row["seats"] | null;
  day_type: Row["dayType"] | null;
  visit_recency: Row["recency"] | null;
  observed_date_local: string | null;
  approved: number;
  collection_version: string;
  source: "demo";
  timezone: string;
  status: "included" | "short_repeat" | "excluded";
};
export type Snapshot = {
  tickets: Ticket[];
  history: Decision[];
  places: PlaceRow[];
  observations: Observation[];
  asOf: string;
};
const envelope = z.strictObject({
  session: z.string().regex(/^[a-f0-9]{32}$/),
  row: recordSchema,
});
export const week = 7 * 86400000;
const iso = (n: number) => new Date(n).toISOString();
const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

export function openStore(
  file: string,
  raw: unknown = manifest,
  clock = Date.now,
  pack?: CampusPack,
) {
  const library = libraryData(raw, pack);
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=3000;
    PRAGMA synchronous=FULL;
    PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS revisions(
      revision TEXT PRIMARY KEY, fingerprint TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS places(
      place_id TEXT NOT NULL, floor_id TEXT NOT NULL, map_revision TEXT NOT NULL REFERENCES revisions,
      floor TEXT NOT NULL, wing TEXT NOT NULL, place_name TEXT NOT NULL,
      x_norm REAL NOT NULL CHECK(x_norm BETWEEN 0 AND 1), y_norm REAL NOT NULL CHECK(y_norm BETWEEN 0 AND 1),
      verification_status TEXT NOT NULL, source TEXT NOT NULL CHECK(source='demo'),
      PRIMARY KEY(place_id,floor_id,map_revision)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS observations(
      observation_id TEXT PRIMARY KEY, request_id TEXT NOT NULL UNIQUE, digest TEXT NOT NULL,
      place_id TEXT NOT NULL, floor_id TEXT NOT NULL, map_revision TEXT NOT NULL,
      report_type TEXT NOT NULL CHECK(report_type IN ('live','typical')),
      time_block TEXT NOT NULL CHECK(time_block IN ('morning','midday','afternoon','evening')),
      observed_at TEXT, submitted_at TEXT NOT NULL, client_at TEXT NOT NULL,
      noise_level INTEGER CHECK(noise_level BETWEEN 1 AND 5),
      crowd_level TEXT CHECK(crowd_level IN ('Empty','Some people','Busy','Full')),
      collection_version TEXT NOT NULL, source TEXT NOT NULL CHECK(source='demo'), timezone TEXT NOT NULL,
      short_repeat INTEGER NOT NULL CHECK(short_repeat IN (0,1)),
      CHECK(noise_level IS NOT NULL OR crowd_level IS NOT NULL),
      CHECK((report_type='live')=(observed_at IS NOT NULL)),
      FOREIGN KEY(place_id,floor_id,map_revision) REFERENCES places
    ) STRICT;
    CREATE TABLE IF NOT EXISTS reviews(
      request_id TEXT PRIMARY KEY REFERENCES observations(request_id) ON DELETE CASCADE,
      excluded_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS removals(request_id TEXT PRIMARY KEY, removed_at TEXT NOT NULL) STRICT;
  `);
  const columns = db
    .prepare("PRAGMA table_info(observations)")
    .all()
    .map((col) => col.name);
  for (const column of [
    "seats",
    "day_type",
    "visit_recency",
    "observed_date_local",
  ])
    if (!columns.includes(column))
      db.exec("ALTER TABLE observations ADD COLUMN " + column + " TEXT");
  const reviewData = reviewStore(db, library);
  function transaction<T>(fn: () => T) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function expire(now: number) {
    db.prepare("DELETE FROM observations WHERE submitted_at<=?").run(
      iso(now - week),
    );
    db.prepare("DELETE FROM feedback WHERE created<=?").run(iso(now - week));
    db.prepare("DELETE FROM removals WHERE removed_at<=?").run(iso(now - week));
  }
  try {
    transaction(() => {
      const revision = library.campus.mapRevision;
      const fingerprint = hash([
        library.campus,
        library.catalog,
        pack ?? library.areas,
      ]);
      db.prepare("INSERT OR IGNORE INTO revisions VALUES (?,?)").run(
        revision,
        fingerprint,
      );
      if (
        db
          .prepare("SELECT fingerprint FROM revisions WHERE revision=?")
          .get(revision)?.fingerprint !== fingerprint
      )
        throw Error("Map changed without a new revision");
      const insert = db.prepare(
        "INSERT OR IGNORE INTO places VALUES(?,?,?,?,?,?,?,?,?,'demo')",
      );
      const ids = new Set<string>();
      for (const p of library.catalog) {
        if (ids.has(p.placeId)) throw Error("Non-unique group");
        ids.add(p.placeId);
        insert.run(
          p.placeId,
          p.floorId,
          p.mapRevision,
          p.floor,
          p.direction,
          p.label,
          p.xNorm,
          p.yNorm,
          p.status,
        );
      }
      if (ids.size !== library.catalog.length)
        throw Error("Incomplete group catalog");
      expire(clock());
    });
  } catch (e) {
    db.close();
    throw e;
  }
  // Session and similarity keys are transient. Only a review flag reaches disk.
  const recent = new Map<string, number>();
  function submit(input: unknown) {
    const parsed = envelope.safeParse(input);
    if (!parsed.success) return 422;
    const { session, row: r } = parsed.data,
      now = clock();
    const digest = hash(r);
    const signature = hash([
      session,
      r.mapRevision,
      r.floorId,
      r.placeId,
      r.reportType,
      r.timeBlock,
      r.noiseLevel,
      r.crowd,
      r.seats,
      r.reportType === "typical" ? r.dayType : null,
      r.recency,
    ]);
    for (const [k, until] of recent) if (until <= now) recent.delete(k);
    const repeat = recent.has(signature);
    let inserted = false;
    const status = transaction(() => {
      expire(now);
      if (db.prepare("SELECT 1 FROM feedback WHERE id=?").get(r.reportId))
        return 409;
      const previous = db
        .prepare("SELECT digest FROM observations WHERE request_id=?")
        .get(r.reportId);
      if (previous) return previous.digest === digest ? 204 : 409;
      if (
        db.prepare("SELECT 1 FROM removals WHERE request_id=?").get(r.reportId)
      )
        return 409;
      if (
        !library.schema.safeParse(r).success ||
        !Number.isFinite(Date.parse(r.submittedAt)) ||
        Math.abs(Date.parse(r.submittedAt) - now) > 300000
      )
        return 422;
      db.prepare(
        "INSERT INTO observations VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      ).run(
        randomUUID(),
        r.reportId,
        digest,
        r.placeId,
        r.floorId,
        r.mapRevision,
        r.reportType,
        r.timeBlock,
        r.observedAt ?? null,
        iso(now),
        r.submittedAt,
        r.noiseLevel,
        r.crowd,
        r.version,
        r.source,
        library.campus.timezone,
        Number(repeat),
        r.seats ?? null,
        r.dayType,
        r.recency ?? null,
        r.observedDate ?? null,
      );
      inserted = true;
      return 204;
    });
    if (inserted && !repeat) recent.set(signature, now + 90000);
    return status;
  }
  function snapshot(): Snapshot {
    return transaction(() => {
      const now = clock();
      expire(now);
      const places = db
        .prepare(
          `SELECT * FROM places p WHERE verification_status='reference' OR
        EXISTS(SELECT 1 FROM observations o WHERE o.place_id=p.place_id AND o.map_revision=p.map_revision AND o.floor_id=p.floor_id)
        OR EXISTS(SELECT 1 FROM feedback f WHERE f.placeId=p.place_id AND f.revision=p.map_revision)
        OR EXISTS(SELECT 1 FROM area_history h WHERE h.id=p.place_id AND h.revision=p.map_revision AND h.floor=p.floor_id)
        ORDER BY map_revision,floor_id,place_id`,
        )
        .all() as PlaceRow[];
      const observations = db
        .prepare(
          `
        SELECT observation_id,o.request_id,place_id,floor_id,map_revision,report_type,time_block,
        observed_at,submitted_at,client_at,noise_level,crowd_level,collection_version,source,timezone,seats,day_type,visit_recency,observed_date_local,
        EXISTS(SELECT 1 FROM approvals a WHERE a.request_id=o.request_id) as approved,
        CASE WHEN excluded_at IS NOT NULL THEN 'excluded' WHEN short_repeat THEN 'short_repeat' ELSE 'included' END AS status
        FROM observations o LEFT JOIN reviews USING(request_id) ORDER BY submitted_at,o.rowid
      `,
        )
        .all() as Observation[];
      return { places, observations, ...reviewData.read(), asOf: iso(now) };
    });
  }
  function feed() {
    const rev = library.campus.mapRevision;
    const s = snapshot();
    const latest = new Map(
      s.history.filter((h) => h.revision === rev).map((h) => [h.id, h]),
    );
    const rows: Reading[] = [];
    for (const r of s.observations) {
      if (
        r.map_revision !== rev ||
        r.status !== "included" ||
        !r.approved ||
        !r.day_type
      )
        continue;
      const decision = latest.get(r.place_id);
      const dest = decision?.action === "merge" ? decision.target : r.place_id;
      if (!dest || latest.get(dest)?.action !== "keep") continue;
      rows.push({
        placeId: dest,
        floorId: r.floor_id,
        mapRevision: rev,
        reportType: r.report_type,
        timeBlock: r.time_block,
        observedAt: r.observed_at ?? undefined,
        dayType: r.day_type,
        recency: r.visit_recency ?? undefined,
        seats: r.seats ?? undefined,
        crowd: r.crowd_level,
        noiseLevel: r.noise_level,
      });
    }
    return aggregate(library.spots, rev, rows, Date.parse(s.asOf));
  }
  function review(action: "exclude" | "remove", id: string) {
    return transaction(() => {
      const now = iso(clock());
      if (
        action === "remove" &&
        db.prepare("DELETE FROM feedback WHERE id=?").run(id).changes
      ) {
        db.prepare("INSERT INTO removals VALUES(?,?)").run(id, now);
        return 204;
      }
      if (!db.prepare("SELECT 1 FROM observations WHERE request_id=?").get(id))
        return 404;
      if (action === "exclude")
        db.prepare("INSERT OR IGNORE INTO reviews VALUES(?,?)").run(id, now);
      else {
        db.prepare("INSERT INTO removals VALUES(?,?)").run(id, now);
        db.prepare("DELETE FROM observations WHERE request_id=?").run(id);
      }
      return 204;
    });
  }
  return {
    submit,
    feed,
    feedback: (input: unknown) =>
      transaction(() => {
        const now = clock();
        expire(now);
        return reviewData.feedback(input, iso(now));
      }),
    decide: (input: unknown) =>
      transaction(() => reviewData.decide(input, iso(clock()))),
    snapshot,
    review,
    sweep: () => {
      const now = clock();
      expire(now);
      for (const [k, v] of recent) if (v <= now) recent.delete(k);
    },
    close: () => db.close(),
  };
}
