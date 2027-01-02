import { z } from "zod";
import priority from "./priority.json";
import type { libraryData } from "./data";

type Spot = ReturnType<typeof libraryData>["catalog"][number];
const priorities: Record<string, string[]> = priority;

// A session is this page's successful submissions only. No peer data.
export function remaining(
  spots: Spot[],
  saved: Set<string>,
  current: Spot,
  ids = priorities[current.mapRevision] ?? [],
) {
  return spots
    .filter((p) => p.status === "reference" && !saved.has(p.placeId))
    .sort(
      (a, b) =>
        Number(ids.includes(b.placeId)) - Number(ids.includes(a.placeId)) ||
        Number(b.floorId === current.floorId) -
          Number(a.floorId === current.floorId),
    );
}

export const topics = [
  "Map or area",
  "Something broke",
  "Suggestion",
  "Other",
] as const;
export const feedbackSchema = z.strictObject({
  id: z.string().regex(/^[a-f0-9]{32}$/),
  source: z.literal("demo"),
  revision: z.string().max(64),
  placeId: z.string().max(64).nullable(),
  topic: z.enum(topics),
  message: z
    .string()
    .trim()
    .min(1)
    .max(240)
    .transform((t) => t.replace(/\s+/gu, " "))
    .refine(
      (t) => !/[\p{Cc}\p{Cf}]|@|https?:|www\.|(?:\d[ .()-]*){7}/iu.test(t),
    ),
});
export type Feedback = z.infer<typeof feedbackSchema>;
