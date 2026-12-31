import { DemoReportRepository } from "./demoReportRepository";
import { inputSchema, reportSchema, storeSchema } from "../domain/validation";
import { newId } from "./assets";
import type { Observation, ReportInput, Period } from "../domain/types";
import { summarize } from "../domain/aggregation";

// Only the optional room server injects a room path. Files never contact it.
export class SharedRepository extends DemoReportRepository {
  readonly shared = true;
  private data: Observation[] = [];
  private device: string;
  private offset = 0;
  private version = -1;

  constructor(
    raw: unknown,
    private room: string,
  ) {
    super(raw, {
      getItem: () => null,
      setItem: () => {
        throw Error("Local writes unavailable");
      },
    });
    const key = "hush:room-device";
    this.device = localStorage.getItem(key) || newId();
    localStorage.setItem(key, this.device);
  }
  time() {
    return Date.now() + this.offset;
  }
  async sync() {
    const response = await fetch(this.room + "/reports", {
      cache: "no-store",
      signal: AbortSignal.timeout(5500),
    });
    if (!response.ok) throw Error("Demo room unavailable");
    const { reports, now } = await response.json();
    const validated = storeSchema.parse({ reports, suggestions: [] }).reports;
    if (Number.isFinite(now) && now >= this.version) {
      this.data = validated;
      this.offset = now - Date.now();
      this.version = now;
    }
  }
  reports() {
    return this.data;
  }
  getSummaries(ids: string[], period: Period) {
    return ids.map((id) => summarize(this.data, id, period, this.time()));
  }
  async submitReport(input: ReportInput) {
    const response = await fetch(this.room + "/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        device: this.device,
        report: inputSchema.parse(input),
      }),
    });
    if (!response.ok) throw Error("Room save failed");
    const { report, reports, now } = await response.json();
    const saved = reportSchema.parse(report);
    if (now >= this.version) {
      this.data = storeSchema.parse({ reports, suggestions: [] }).reports;
      this.offset = now - Date.now();
      this.version = now;
    }
    return saved;
  }
  async submitSuggestion(): Promise<never> {
    throw Error("Suggestions only available locally");
  }
  async reset(): Promise<never> {
    throw Error("Only the host controls a room");
  }
}
