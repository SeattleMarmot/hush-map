import type { z } from "zod";
import type {
  campusSchema,
  inputSchema,
  reportSchema,
  cornerSchema,
  suggestionSchema,
  blocks,
} from "./validation";
export type Campus = z.infer<typeof campusSchema>;
export type Floor = Campus["floors"][number];
export type Place = Campus["places"][number];
export type Observation = z.infer<typeof reportSchema>;
export type Suggestion = z.infer<typeof suggestionSchema>;
export type ReportInput = z.infer<typeof inputSchema>;
export type CornerInput = z.infer<typeof cornerSchema>;
export type Noise = Observation["noiseLevel"];
export type Block = (typeof blocks)[number];
export type Period = "live" | Block;
export type Point = Pick<Place, "xNorm" | "yNorm">;
export type Summary = {
  placeId: string;
  windowType: "live" | "typical";
  timeBlock?: Block;
  sampleCount: number;
  mixed: boolean;
  crowdScore?: number;
  seatScore?: number;
  lightScore?: number;
  lightCount: number;
  seatCount: number;
  activities: string[];
  distractions: string[];
  noiseMedian?: Noise;
  distribution: number[];
  latestObservedAt?: string;
  latestSubmittedAt?: string;
  lastKnownLevel?: Noise;
  freshness: "unknown" | "provisional" | "fresh" | "stale";
};

export type FormFields = Pick<
  ReportInput,
  "noiseLevel" | "crowd" | "seats" | "lighting" | "activities" | "distractions"
>;
