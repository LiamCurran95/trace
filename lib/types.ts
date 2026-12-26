export type ViewMode = "static" | "heat" | "playback";

export type Run = {
  id: string;
  date: string; // ISO date (YYYY-MM-DD)
  name: string;
  distanceKm: number;
  points: [number, number][]; // [lng, lat]
};
