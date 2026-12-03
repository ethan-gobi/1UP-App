// Keeps forecast-labelled scores honest. Pure functions, no DOM, so tests can import them.
//
// A replay (or a live run) mixes two kinds of hourly weather:
//   before the decision day: what was observed (archive),
//   from the decision day on: what had been forecast (Open-Meteo previous-day run, or the live forecast).
// The earlier replay loaded the archive first and overwrote it wherever the forecast had a value, so any
// forecast gap silently kept the rain that actually fell. Here a gap stays null, the day is marked
// "forecast unavailable", and the observed series is kept on the side for the later outcome comparison.

export const WX_VARS = ["relative_humidity_2m", "precipitation", "temperature_2m", "surface_pressure", "snow_depth"];

// How much of a day must be present for a forecast-labelled score. Rain drives the model, so every hour
// of rain is required (one missing hour could be the storm). The other inputs tolerate a few gaps.
export const MIN_COVERAGE = { precipitation: 1, relative_humidity_2m: 0.75, temperature_2m: 0.75, surface_pressure: 0.75, snow_depth: 0.75 };

// archive: Open-Meteo hourly block of observations. forecast: hourly block whose variables end in `suffix`.
// from: first hourly key ("YYYY-MM-DDTHH:00") that must come from the forecast.
// persist: variables the forecast source does not publish at all (the previous-runs archive has no snow depth).
// For those only, the last value observed before `from` is carried forward. That value was known at decision
// time, so it is not hindsight, and the result lists them in `persisted` so the app can say so.
export function mergeForecast(archive, forecast, { from, vars = WX_VARS, suffix = "_previous_day1", persist = ["snow_depth"] }) {
  const at = new Map((forecast?.time || []).map((t, j) => [t, j]));
  const H = { time: archive.time.slice() }, observed = { time: archive.time.slice() }, persisted = [];
  for (const v of vars) {
    observed[v] = (archive[v] || []).slice();
    if (forecast && persist.includes(v) && !(forecast[v + suffix] || []).some((x) => x != null)) {
      let last = null;
      H[v] = archive.time.map((t, i) => { if (t < from) { if (archive[v]?.[i] != null) last = archive[v][i]; return archive[v]?.[i] ?? null; } return last; });
      persisted.push(v);
      continue;
    }
    H[v] = archive.time.map((t, i) => {
      if (t < from) return archive[v]?.[i] ?? null;
      const j = at.get(t);
      const x = j == null ? null : forecast[v + suffix]?.[j];
      return x ?? null; // never fall back to the observed value
    });
  }
  return { H, observed, persisted };
}

// Share of hours with a value, per variable, for one local date.
export function coverage(H, date, vars = WX_VARS) {
  const ix = []; H.time.forEach((t, i) => { if (t.startsWith(date)) ix.push(i); });
  const out = { hours: ix.length };
  for (const v of vars) out[v] = ix.length ? ix.filter((i) => H[v]?.[i] != null).length / ix.length : 0;
  return out;
}

// What is missing on a date, as a list of variable names. Empty means the day is usable.
export function gapsOn(H, date, min = MIN_COVERAGE) {
  const c = coverage(H, date, Object.keys(min));
  if (c.hours < 23) return ["hours"]; // a local day has 23, 24 or 25 hours
  return Object.keys(min).filter((v) => c[v] < min[v]);
}

const nextDay = (s) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

// A forecast-labelled score for `date` uses that day and the next (rain tomorrow is an input).
// Returns null when both are fully covered, or a short reason when the score must not be shown.
export function forecastUnavailable(H, date) {
  for (const d of [date, nextDay(date)]) {
    const g = gapsOn(H, d);
    if (g.length) return `${d}: ${g.includes("hours") ? "no forecast hours" : `missing ${g.join(", ")}`}`;
  }
  return null;
}

// Data older than this sends staff back to official information and the site check.
export const STALE_HOURS = 3;
export const isStale = (asOfMs, nowMs, hours = STALE_HOURS) => asOfMs == null || nowMs - asOfMs > hours * 36e5;
