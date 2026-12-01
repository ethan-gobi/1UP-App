// Honest accuracy check for the flood model: `node model/honest-eval.mjs` (Node 18+, open internet, about 10 minutes).
// Downloads are cached in the system temp folder. Prints every number quoted in model/README.md "Honest evaluation".
//
// 1. Leave-one-year-out cross-validation on 2000-2019 (each year scored by a model that never saw it).
//    This is where the extra rain input (sq3) was chosen. 2020-2023 and 1990-1999 were not looked at until it was frozen.
// 2. Sealed tests: train on 2000-2019, score 2020-2023 (the 20 events on the deck) and 1990-1999 (69 events) once.
// 3. Real-forecast test, 2024 to now: the shipped weights fed the rain forecast Open-Meteo issued at the time
//    (Previous Runs API), not the rain that fell. Official river flows stop at 2023, so high water here comes from the
//    TRCA Todmorden level gauge (model/data/trca-hourly.json), with the level that matches 20 m3/s set on 2016-2019.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildFeatures, dailyFromHourly, eventLevel, fitLogistic, predict, score, target, FEATURES_WEATHER } from "../app/flood-model.js";

const OLD = FEATURES_WEATHER.filter((k) => k !== "sq3"); // the model before this check
const NEW = FEATURES_WEATHER;
const CACHE = path.join(os.tmpdir(), "flood-eval"); fs.mkdirSync(CACHE, { recursive: true });
const ECCC = "https://api.weather.gc.ca/collections";
const STATIONS = ["6158355", "615S001", "6158733", "6158731"];
const LAT = 43.75, LON = -79.37, TZ = "America%2FToronto";
const today = new Date().toISOString().slice(0, 10), lastArchive = new Date(Date.now() - 8 * 864e5).toISOString().slice(0, 10);

async function cached(name, fn) {
  const f = path.join(CACHE, name);
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  const v = await fn(); fs.writeFileSync(f, JSON.stringify(v)); return v;
}
async function get(url) {
  for (let t = 0; ; t++) {
    try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return await r.json(); }
    catch (e) { if (t >= 4) throw new Error(`${e.message} ${url}`); await new Promise((r) => setTimeout(r, 3000 * (t + 1))); }
  }
}
async function ogc(url) {
  let rows = [];
  for (let off = 0; ; off += 10000) {
    const j = await get(`${url}&f=json&limit=10000&offset=${off}`);
    rows = rows.concat(j.features.map((f) => f.properties));
    if (j.features.length < 10000) return rows;
  }
}
async function archive(a, b) {
  const H = {};
  for (let y = +a.slice(0, 4); y <= +b.slice(0, 4); y += 6) {
    const s = y === +a.slice(0, 4) ? a : `${y}-01-01`, e = y + 5 >= +b.slice(0, 4) ? b : `${y + 5}-12-31`;
    const j = await get(`https://archive-api.open-meteo.com/v1/archive?latitude=${LAT}&longitude=${LON}&start_date=${s}&end_date=${e}&hourly=relative_humidity_2m,precipitation,temperature_2m,surface_pressure,snow_depth&timezone=${TZ}`);
    for (const k in j.hourly) H[k] = (H[k] || []).concat(j.hourly[k]);
  }
  return H;
}

console.error("downloading (cached after the first run)...");
const H = await cached("archive-1990-2023.json", () => archive("1990-01-01", "2023-12-31"));
const flow = await cached("flow.json", async () => Object.fromEntries((await ogc(`${ECCC}/hydrometric-daily-mean/items?STATION_NUMBER=02HC024&datetime=1990-01-01/2023-12-31&properties=DATE,DISCHARGE`)).map((r) => [r.DATE, r.DISCHARGE])));
const rain = await cached(`rain-${today}.json`, async () => {
  const out = {};
  for (const id of STATIONS) for (const r of await ogc(`${ECCC}/climate-daily/items?CLIMATE_IDENTIFIER=${id}&datetime=1990-01-01/${today}&properties=LOCAL_DATE,TOTAL_PRECIPITATION`))
    if (r.TOTAL_PRECIPITATION != null) (out[r.LOCAL_DATE.slice(0, 10)] ||= []).push(r.TOTAL_PRECIPITATION);
  return out;
});
const rows = dailyFromHourly(H, flow, rain);

// ---------- helpers
const yr = (f) => +f.date.slice(0, 4);
const pct = (a, b) => `${Math.round((100 * a) / b)}%`;
function label(rows) {
  const F = buildFeatures(rows).filter((f) => f.q != null && f.q1 != null);
  return { F, ok: F.map((f, i) => (F[i + 1] ? i : -1)).filter((i) => i >= 0) };
}
const fit = (F, ix, feats) => ({ ...fitLogistic(ix.map((i) => feats.map((k) => F[i][k])), ix.map((i) => target(F, i, 20))), features: feats });
const line = (name, e, e30) => `${name.padEnd(34)} Watch ${String(e.caughtAhead).padStart(3)}/${e.events} a day ahead (${pct(e.caughtAhead, e.events)}), ${e.caughtByDay} by the day, ${e.falseAlarmDaysPerYear.toFixed(1)} false-alarm days/yr` +
  (e30 ? ` | Warning ${e30.caughtAhead} ahead, ${e30.caughtByDay} by the day, ${e30.falseAlarmDaysPerYear.toFixed(1)}/yr` : "");

// ---------- 1. leave-one-year-out CV on 2000-2019
const { F, ok } = label(rows);
console.log("\n1. Leave-one-year-out cross-validation, 2000-2019 (where the change was chosen)");
for (const [name, feats] of [["old model (14 inputs)", OLD], ["new model (+ 3-day rain total)", NEW]]) {
  const dev = ok.filter((i) => yr(F[i]) >= 2000 && yr(F[i]) <= 2019), p = new Map();
  for (let y = 2000; y <= 2019; y++) {
    const M = fit(F, dev.filter((i) => yr(F[i]) !== y), feats);
    dev.filter((i) => yr(F[i]) === y).forEach((i) => p.set(i, predict(M, feats.map((k) => F[i][k]))));
  }
  const days = dev.map((i) => F[i]), pp = dev.map((i) => p.get(i));
  let matched; for (let t = 0.02; t < 0.6; t += 0.005) { const e = eventLevel(days, pp, t, 20); if (e.falseAlarmDaysPerYear <= 13.3) { matched = e; break; } }
  console.log(line(name, eventLevel(days, pp, 0.15, 20), eventLevel(days, pp, 0.3, 20)));
  console.log(`${"".padEnd(34)} at a matched 13 false-alarm days/yr: ${matched.caughtAhead}/${matched.events} a day ahead`);
}

// ---------- 2. sealed periods
console.log("\n2. Sealed periods (train 2000-2019, scored once)");
for (const [name, feats] of [["old model", OLD], ["new model", NEW]]) {
  const M = fit(F, ok.filter((i) => yr(F[i]) >= 2000 && yr(F[i]) <= 2019), feats);
  for (const [lo, hi] of [[2020, 2023], [1990, 1999]]) {
    const te = ok.filter((i) => yr(F[i]) >= lo && yr(F[i]) <= hi), days = te.map((i) => F[i]), pp = te.map((i) => score(M, F[i]));
    console.log(line(`${name}, ${lo}-${hi}`, eventLevel(days, pp, 0.15, 20), eventLevel(days, pp, 0.3, 20)));
  }
}
console.log("Same 2020-2023 test with the original split (train 2000-2015):");
for (const [name, feats] of [["old model", OLD], ["new model", NEW]]) {
  const M = fit(F, ok.filter((i) => yr(F[i]) >= 2000 && yr(F[i]) <= 2015), feats);
  const te = ok.filter((i) => yr(F[i]) >= 2020), days = te.map((i) => F[i]), pp = te.map((i) => score(M, F[i]));
  console.log(line(`${name}, 2020-2023`, eventLevel(days, pp, 0.15, 20), eventLevel(days, pp, 0.3, 20)));
}

// ---------- 3. real forecasts, 2024 to now
const trcaFile = new URL("./data/trca-hourly.json", import.meta.url);
if (!fs.existsSync(trcaFile)) { console.log("\n3. Skipped: model/data/trca-hourly.json not found (run model/trca-fetch.mjs)."); process.exit(0); }
const lvH = JSON.parse(fs.readFileSync(trcaFile, "utf8"))["41"].hourly, lvD = {};
for (const [k, v] of Object.entries(lvH)) if (v > 70) (lvD[k.slice(0, 10)] ||= []).push(v);
const level = Object.fromEntries(Object.entries(lvD).filter(([, a]) => a.length >= 18).map(([d, a]) => [d, a.reduce((s, v) => s + v, 0) / a.length]));
let L = 78, best = Infinity; // level that best matches "20 m3/s or more", fitted on 2016-2019 only
for (let l = 77.8; l < 78.4; l += 0.005) {
  let err = 0; for (const d in level) if (d >= "2016" && d < "2020" && flow[d] != null) err += (level[d] >= l) !== (flow[d] >= 20);
  if (err < best) { best = err; L = l; }
}
const H2 = await cached(`archive-2023-${lastArchive}.json`, () => archive("2023-11-01", lastArchive));
const P = await cached(`prevruns-${lastArchive}.json`, async () => (await get(`https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&start_date=2024-01-01&end_date=${lastArchive}&hourly=precipitation,precipitation_previous_day1,precipitation_previous_day2&timezone=${TZ}`)).hourly);
const fc = {};
P.time.forEach((t, i) => {
  const o = (fc[t.slice(0, 10)] ||= { f0: 0, f1: 0, f2: 0, f0max: 0, miss: 0 });
  if (P.precipitation[i] == null || P.precipitation_previous_day1[i] == null || P.precipitation_previous_day2[i] == null) o.miss++;
  o.f0 += P.precipitation[i] ?? 0; o.f1 += P.precipitation_previous_day1[i] ?? 0; o.f2 += P.precipitation_previous_day2[i] ?? 0; o.f0max = Math.max(o.f0max, P.precipitation[i] ?? 0);
});
// Average of four weather models (what the app uses from 1 Dec 2026), kept only when at least two models have the hour.
const MODELS = ["gem_seamless", "gfs_seamless", "ecmwf_ifs025", "icon_seamless"], ens = {};
for (const m of MODELS) {
  const h = await cached(`prevruns-${m}-${lastArchive}.json`, async () => (await get(`https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&start_date=2024-01-01&end_date=${lastArchive}&hourly=precipitation,precipitation_previous_day1&models=${m}&timezone=${TZ}`)).hourly);
  h.time.forEach((t, i) => { const o = (ens[t] ||= { f0: [], f1: [] }); if (h.precipitation[i] != null) o.f0.push(h.precipitation[i]); if (h.precipitation_previous_day1[i] != null) o.f1.push(h.precipitation_previous_day1[i]); });
}
const efc = {};
for (const [t, o] of Object.entries(ens)) {
  const d = (efc[t.slice(0, 10)] ||= { f0: 0, f1: 0, f0max: 0, miss: 0 }), mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  if (o.f0.length < 2 || o.f1.length < 2) { d.miss++; continue; }
  d.f0 += mean(o.f0); d.f1 += mean(o.f1); d.f0max = Math.max(d.f0max, mean(o.f0));
}
const lvFlow = Object.fromEntries(Object.entries(level).map(([d, v]) => [d, v >= L ? 25 : 5]));
const rows2 = dailyFromHourly(H2, lvFlow, rain), R = Object.fromEntries(rows2.map((r) => [r.date, r]));
const byDay = {}; H2.time.forEach((t, i) => (byDay[t.slice(0, 10)] ||= []).push(i));
for (const r of rows2) r.pgrid = byDay[r.date].reduce((a, i) => a + (H2.precipitation[i] ?? 0), 0);
const F2 = buildFeatures(rows2);
const nx = (d) => new Date(Date.parse(d + "T12:00Z") + 864e5).toISOString().slice(0, 10);
const pv = (d) => new Date(Date.parse(d + "T12:00Z") - 864e5).toISOString().slice(0, 10);
const days = F2.filter((f) => f.date >= "2024-01-01" && f.q != null && R[nx(f.date)]?.q024 != null && fc[f.date]?.miss === 0 && fc[nx(f.date)]?.miss === 0);
const l1p = (x) => Math.log1p(Math.max(0, x ?? 0));
const swap = (f, a, b, amax) => ({ ...f, lp: l1p(a), lpn: l1p(b), lpmax: amax == null ? f.lpmax : l1p(amax), sq3: Math.sqrt(Math.max(0, R[pv(f.date)]?.p ?? 0) + a + b) });
const V = [
  ["rain that fell, station gauges", (f) => f],
  ["rain that fell, weather-model grid", (f) => swap(f, R[f.date].pgrid, R[nx(f.date)].pgrid)],
  ["forecast, tomorrow issued 1 day ahead", (f) => swap(f, fc[f.date].f0, fc[nx(f.date)].f1, fc[f.date].f0max)],
  ["forecast, tomorrow issued 2 days ahead", (f) => swap(f, fc[f.date].f0, fc[nx(f.date)].f2, fc[f.date].f0max)],
  ["forecast, average of 4 models, 1 day ahead", (f) => (efc[f.date]?.miss === 0 && efc[nx(f.date)]?.miss === 0 ? swap(f, efc[f.date].f0, efc[nx(f.date)].f1, efc[f.date].f0max) : null)],
];
const final = { "old model": fit(F, ok.filter((i) => yr(F[i]) >= 2000), OLD), "new model": fit(F, ok.filter((i) => yr(F[i]) >= 2000), NEW) };
console.log(`\n3. Real forecasts, 2024-01 to ${lastArchive} (${days.length} days; high water = Todmorden level >= ${L.toFixed(2)} m, matched to 20 m3/s on 2016-2019 with ${best} wrong days)`);
for (const [vn, fn] of V) for (const [mn, M] of Object.entries(final)) {
  const use = days.filter((f) => fn(f) != null), pp = use.map((f) => score(M, fn(f)));
  console.log(line(`${mn}, ${vn}`.slice(0, 60), eventLevel(use, pp, 0.15, 20), eventLevel(use, pp, 0.3, 20)));
}
