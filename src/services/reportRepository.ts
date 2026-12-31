import type {
  Campus,
  CornerInput,
  Observation,
  Period,
  Place,
  ReportInput,
  Suggestion,
  Summary,
} from "../domain/types";
export interface ReportRepository {
  listCampus(): Campus;
  listPlaces(floorId: string): Place[];
  getSummaries(placeIds: string[], period: Period): Summary[];
  submitReport(input: ReportInput): Promise<Observation>;
  submitSuggestion(input: CornerInput): Promise<Suggestion>;
  reset(): Promise<void>;
}
