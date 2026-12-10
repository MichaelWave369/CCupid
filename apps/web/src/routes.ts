export const CCUPID_ROUTES = [
  "/",
  "/network",
  "/calibration",
  "/discover",
  "/compatibility-lab",
  "/replication-crucible",
  "/matches/demo",
  "/contracts/demo",
  "/dates/demo",
  "/relationships/demo"
] as const;

// Backward-compatible name retained for the v0.2 Visual Spark audit surface.
export const VISUAL_SPARK_ROUTES = CCUPID_ROUTES;
