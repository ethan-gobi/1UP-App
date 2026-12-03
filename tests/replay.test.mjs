// Replay hindsight regression: a forecast gap must never be filled with the rain that actually fell.
// Run with: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mergeForecast, forecastUnavailable, gapsOn, isStale, WX_VARS } from "../app/forecast-merge.js";
import { buildFeatures, dailyFromHourly, score } from "../app/flood-model.js";

const model = JSON.parse(fs.readFileSync(new URL("../app/model.json", import.meta.url)));
const pad = (n) => String(n).padStart(2, "0");

// Archive (what happened) for 15-18 July: a cloudburst of 51 mm on the 16th.
function archive() {
  const A = { time: [] }; for (const v of WX_VARS) A[v] = [];
  for (const d of [15, 16, 17, 18]) for (let h = 0; h < 24; h++) {
    A.time.push(`2024-07-${d}T${pad(h)}:00`);
    A.precipitation.push(d === 16 && h >= 9 && h < 15 ? 8.5 : 0);
    A.relative_humidity_2m.push(80); A.temperature_2m.push(24); A.surface_pressure.push(1008); A.snow_depth.push(0);
  }
  return A;
}
// The forecast issued the day before (16th onward) called for very little rain.
function forecast() {
  const F = { time: [] }; for (const v of WX_VARS) F[v + "_previous_day1"] = [];
  for (const d of [16, 17, 18]) for (let h = 0; h < 24; h++) {
    F.time.push(`2024-07-${d}T${pad(h)}:00`);
    F.precipitation_previous_day1.push(d === 16 && h === 12 ? 1.5 : 0);
    F.relative_humidity_2m_previous_day1.push(78); F.temperature_2m_previous_day1.push(25);
    F.surface_pressure_previous_day1.push(1010); F.snow_depth_previous_day1.push(0);
  }
  return F;
}
const from = "2024-07-16T00:00";
const idx = (H, t) => H.time.indexOf(t);

test("complete forecast: forecast values replace the archive from the decision day on", () => {
  const { H, observed } = mergeForecast(archive(), forecast(), { from });
  assert.equal(H.precipitation[idx(H, "2024-07-16T12:00")], 1.5);
  assert.equal(H.precipitation[idx(H, "2024-07-16T10:00")], 0); // forecast said 0, observed was 8.5
  assert.equal(H.precipitation[idx(H, "2024-07-15T10:00")], 0); // before the decision day: archive
  assert.equal(observed.precipitation[idx(H, "2024-07-16T10:00")], 8.5); // observed kept for the outcome comparison
  assert.equal(forecastUnavailable(H, "2024-07-16"), null);
});

test("a missing forecast value stays missing and cannot become the observed value", () => {
  const F = forecast();
  const j = F.time.indexOf("2024-07-16T10:00");
  F.precipitation_previous_day1[j] = null; // the source left this hour out
  const { H, observed } = mergeForecast(archive(), F, { from });
  const i = idx(H, "2024-07-16T10:00");
  assert.equal(H.precipitation[i], null, "gap must not be filled from the archive");
  assert.equal(observed.precipitation[i], 8.5, "observed rain is still available separately");
  assert.deepEqual(gapsOn(H, "2024-07-16"), ["precipitation"]);
  assert.match(forecastUnavailable(H, "2024-07-16"), /missing precipitation/);
});

test("a dropped forecast hour (absent from the response) is also a gap", () => {
  const F = forecast();
  const j = F.time.indexOf("2024-07-17T14:00");
  F.time.splice(j, 1); for (const v of WX_VARS) F[v + "_previous_day1"].splice(j, 1);
  const { H } = mergeForecast(archive(), F, { from });
  assert.equal(H.precipitation[idx(H, "2024-07-17T14:00")], null);
  // The 16th's score uses tomorrow's rain, so it is unavailable too.
  assert.match(forecastUnavailable(H, "2024-07-16"), /2024-07-17/);
});

test("no forecast at all: every forecast-labelled day is unavailable, nothing falls back to observations", () => {
  const { H } = mergeForecast(archive(), null, { from });
  assert.ok(H.precipitation.slice(idx(H, from)).every((v) => v === null));
  assert.ok(forecastUnavailable(H, "2024-07-16"));
});

test("why the guard matters: without it, a gap would silently score as a calm day", () => {
  const F = forecast();
  for (let k = 0; k < F.time.length; k++) if (F.time[k].startsWith("2024-07-16")) F.precipitation_previous_day1[k] = null;
  const { H } = mergeForecast(archive(), F, { from });
  const rows = dailyFromHourly(H), f = buildFeatures(rows), i = rows.findIndex((r) => r.date === "2024-07-16");
  const raw = score(model.weather, f[i]);
  assert.ok(raw < model.tiers.watch, `the raw model reads the gap as no rain (${raw})`);
  assert.ok(forecastUnavailable(H, "2024-07-16"), "so the app must show 'forecast unavailable' instead");
});

test("a variable the forecast archive never publishes carries the last pre-decision value, not later observations", () => {
  const A = archive(), F = forecast();
  A.snow_depth = A.snow_depth.map((_, i) => (A.time[i] < from ? 0.02 : 0.5)); // later observations differ
  delete F.snow_depth_previous_day1;
  const { H, persisted } = mergeForecast(A, F, { from });
  assert.deepEqual(persisted, ["snow_depth"]);
  assert.ok(H.snow_depth.slice(idx(H, from)).every((v) => v === 0.02));
  // Rain is never persisted: removing it entirely leaves the forecast unavailable.
  delete F.precipitation_previous_day1;
  assert.ok(forecastUnavailable(mergeForecast(A, F, { from }).H, "2024-07-16"));
});

test("stale data is flagged after three hours", () => {
  const now = Date.parse("2026-06-13T11:30:00Z");
  assert.equal(isStale(now - 2 * 36e5, now), false);
  assert.equal(isStale(now - 4 * 36e5, now), true);
  assert.equal(isStale(null, now), true);
});
