import { wingAt } from "../domain/layout";
import { seed } from "../data/fixtures";
import { summarize } from "../domain/aggregation";
import {
  campusSchema,
  cornerSchema,
  inputSchema,
  storeSchema,
} from "../domain/validation";
import type {
  Campus,
  CornerInput,
  Period,
  ReportInput,
  Observation,
  Suggestion,
} from "../domain/types";
import type { ReportRepository } from "./reportRepository";

type Data = { reports: Observation[]; suggestions: Suggestion[] };
type StoragePort = Pick<Storage, "getItem" | "setItem">;
function check(condition: unknown): asserts condition {
  if (!condition) throw Error("Invalid demo record or conflicting request");
}
export class DemoReportRepository implements ReportRepository {
  readonly key: string;
  private campus: Campus;
  constructor(
    raw: unknown,
    private storage: StoragePort,
    private now: () => number = Date.now,
  ) {
    const campus = (this.campus = campusSchema.parse(raw));
    this.key = [
      "hush",
      "demo",
      campus.schemaVersion,
      campus.campusId,
      campus.mapRevision,
    ].join(":");
    campus.buildings.sort((a, b) => a.sortOrder - b.sortOrder);
    campus.floors.sort((a, b) => b.sortOrder - a.sortOrder);
  }
  listCampus() {
    return this.campus;
  }
  private floor(id: string) {
    const f = this.campus.floors.find((f) => f.floorId === id);
    check(f);
    return f;
  }
  private place(id: string) {
    const p = this.campus.places.find((p) => p.placeId === id);
    check(p);
    return p;
  }
  listPlaces(floorId: string) {
    this.floor(floorId);
    return this.campus.places.filter((p) => p.floorId === floorId);
  }
  private validate(data: unknown) {
    const parsed = storeSchema.parse(data);
    const ids = new Set<string>();
    for (const r of parsed.reports) {
      check(
        this.place(r.placeId).mapRevision === r.mapRevision &&
          !ids.has(r.reportId),
      );
      check(
        r.reportType === "typical" ||
          Date.parse(r.observedAt) <= Date.parse(r.submittedAt),
      );
      ids.add(r.reportId);
    }
    for (const s of parsed.suggestions) {
      check(
        this.floor(s.floorId).mapRevision === s.mapRevision &&
          wingAt(this.floor(s.floorId), s) &&
          !ids.has(s.suggestionId),
      );
      ids.add(s.suggestionId);
    }
    return parsed;
  }
  private write(data: Data) {
    this.storage.setItem(this.key, JSON.stringify(this.validate(data)));
  }
  private read() {
    const raw = this.storage.getItem(this.key);
    if (raw !== null) return this.validate(JSON.parse(raw));
    const data = seed(this.campus, this.now());
    this.write(data);
    return data;
  }
  reports() {
    return this.read().reports;
  }
  getSummaries(ids: string[], period: Period) {
    const data = this.read();
    const now = this.now();
    return ids.map((id) =>
      summarize(data.reports, this.place(id).placeId, period, now),
    );
  }
  private async exclusive<T>(action: () => T): Promise<T> {
    return typeof window !== "undefined" && window.navigator.locks
      ? navigator.locks.request(this.key, action)
      : action();
  }
  reset() {
    return this.exclusive(() => this.write(seed(this.campus, this.now())));
  }
  submitReport(input: ReportInput) {
    return this.exclusive(() => {
      const { requestId, floorId, ...body } = inputSchema.parse(input);
      const place = this.place(body.placeId);
      check(
        place.floorId === floorId && place.mapRevision === body.mapRevision,
      );
      const data = this.read();
      const previous = data.reports.find((r) => r.reportId === requestId);
      const report: Observation = {
        ...body,
        reportId: requestId,
        source: "demoSession",
        submittedAt:
          previous?.submittedAt ?? new Date(this.now()).toISOString(),
      };
      if (previous) {
        check(
          JSON.stringify(
            storeSchema.parse({ reports: [report], suggestions: [] })
              .reports[0],
          ) === JSON.stringify(previous),
        );
        return previous;
      }
      data.reports.push(report);
      this.write(data);
      return report;
    });
  }
  submitSuggestion(input: CornerInput) {
    return this.exclusive(() => {
      const { requestId, ...body } = cornerSchema.parse(input);
      check(this.floor(body.floorId).mapRevision === body.mapRevision);
      const data = this.read();
      const previous = data.suggestions.find(
        (s) => s.suggestionId === requestId,
      );
      const suggestion: Suggestion = {
        ...body,
        suggestionId: requestId,
        status: "pending",
        source: "demoSession",
        submittedAt:
          previous?.submittedAt ?? new Date(this.now()).toISOString(),
      };
      if (previous) {
        check(
          JSON.stringify(
            storeSchema.parse({ reports: [], suggestions: [suggestion] })
              .suggestions[0],
          ) === JSON.stringify(previous),
        );
        return previous;
      }
      data.suggestions.push(suggestion);
      this.write(data);
      return suggestion;
    });
  }
}
