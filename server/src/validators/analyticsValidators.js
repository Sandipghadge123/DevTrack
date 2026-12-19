const ranges = new Set(["7d", "30d", "90d", "12m"]);

export function validateAnalyticsRange(req, res, next) {
  const range = req.query?.range;

  if (range !== undefined && (typeof range !== "string" || !ranges.has(range))) {
    return res.status(400).json({
      status: "error",
      message: "Range must be one of 7d, 30d, 90d, or 12m",
    });
  }

  req.analyticsRange = range || "30d";
  return next();
}
