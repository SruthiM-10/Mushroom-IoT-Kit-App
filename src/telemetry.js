export function parseTelemetry(raw, label) {
  try {
    const d = JSON.parse(raw);
    if (
      d.label !== label ||
      !["co2", "humidity", "co2_threshold", "humidity_threshold"].every(
        (k) => typeof d[k] === "number" && Number.isFinite(d[k]),
      )
    )
      return null;
    if (
      d.co2 < 0 ||
      d.co2 > 100000 ||
      d.humidity < 0 ||
      d.humidity > 100 ||
      d.co2_threshold < 250 ||
      d.co2_threshold > 10000 ||
      d.humidity_threshold < 1 ||
      d.humidity_threshold > 100
    )
      return null;
    return {
      ...d,
      status:
        d.co2 > d.co2_threshold || d.humidity < d.humidity_threshold
          ? "WARNING"
          : "OPTIMAL",
    };
  } catch {
    return null;
  }
}
