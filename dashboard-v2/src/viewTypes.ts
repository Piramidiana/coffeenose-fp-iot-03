import type { Bucket } from "./aggregate";
import type { Measurement } from "./types";

export type Origin = "ALL" | Measurement["data_origin"];

export interface ViewData {
  rows: Measurement[];
  shownRows: Measurement[];
  buckets: Bucket[];
  latest: Measurement | null;
  isOnline: boolean;
  loading: boolean;
  truncated: boolean;
  intervalSeconds: number;
  raw: boolean;
  origin: Origin;
  setIntervalSeconds: (seconds: number) => void;
  setOrigin: (origin: Origin) => void;
}
