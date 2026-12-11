import { buildFeatures, dailyFromHourly, score } from "./flood-model.js";
import { ROLES, LEVELS, TASKS, GROUPS, MOMENTS, AUDIENCES, audienceFor, situationFor, momentFor, levelFor } from "./protocol.js";
import { homeHTML, homeEmpty } from "./home.js";
import { mountCounter } from "./counter.js";
import { WX_VARS, mergeForecast, forecastUnavailable, isStale } from "./forecast-merge.js";
import { buildScenario, SCENARIOS } from "./scenarios.js";
import { CHOICES, OUTCOMES, newMorning, recordFirst, reveal, recordSecond, recordOutcome, tally } from "./decisions.js";

const TZ = "America/Toronto";
const LAT = 43.75, LON = -79.37; // middle of the Don watershed, same point the model was trained on
const STATIONS = ["6158355", "615S001", "6158731"]; // Toronto City, North York, Pearson (rain gauges)
const HIGH_WATER = 20; // m3/s daily mean at Todmorden
const ECCC = "https://api.weather.gc.ca/collections";
const RAIN_MODELS = ["gem_seamless", "gfs_seamless", "ecmwf_ifs025", "icon_seamless"]; // Canada, US, Europe, Germany
const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const params = new URLSearchParams(location.search);
// Who is looking: ?group=organizer|visitor|staff, or the group of ?role=, or the last one used on this device.
const startRole = ROLES[params.get("role")] ? params.get("role") : null;
const startAud = AUDIENCES[params.get("group")] ? params.get("group") : startRole ? audienceFor(startRole) : store.get("fd-aud", "staff");
const roleIn = (aud) => { const r = store.get(`fd-role-${aud}`, null); return AUDIENCES[aud].roles.includes(r) ? r : AUDIENCES[aud].roles[0]; };
const S = { model: null, aud: AUDIENCES[startAud] ? startAud : "staff", role: null, view: "home", replay: false, data: null, level: "normal",
  scenario: SCENARIOS[params.get("scenario")] ? params.get("scenario") : null };
S.role = startRole && audienceFor(startRole) === S.aud ? startRole : roleIn(S.aud);

const clock = (ms) => new Date(ms).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", timeZone: TZ });
const stamp = (ms) => new Date(ms).toLocaleString("en-CA", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ, timeZoneName: "short" });
// A Toronto wall-clock string such as "2026-06-12T15:40", shown as written (no time-zone conversion).
const localStamp = (s) => (s ? new Date(s + ":00Z").toLocaleString("en-CA", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" }) + " Toronto time" : "issue time not entered");

// ---------- dates ----------
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hourKey = (d) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, hour: "2-digit", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:00`;
};
const addDays = (s, n) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = (s, len = "short") => new Date(s + "T12:00:00Z").toLocaleDateString("en-CA", { weekday: len, timeZone: "UTC" });
const md = (s) => new Date(s + "T12:00:00Z").toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });
const pct = (p) => (p < 0.01 ? "<1" : Math.round(p * 100));

// ---------- data ----------
async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url.split("?")[0]}`);
  return r.json();
}

async function stationRain(from, to) {
  const rain = {};
  await Promise.all(STATIONS.map(async (id) => {
    try {
      const j = await getJSON(`${ECCC}/climate-daily/items?CLIMATE_IDENTIFIER=${id}&datetime=${from}/${to}&properties=LOCAL_DATE,TOTAL_PRECIPITATION&f=json&limit=500`);
      for (const f of j.features) { const p = f.properties; if (p.TOTAL_PRECIPITATION != null) (rain[p.LOCAL_DATE.slice(0, 10)] ||= []).push(p.TOTAL_PRECIPITATION); }
    } catch { /* one station down is fine */ }
  }));
  return rain;
}

async function loadLive() {
  const today = ymd(new Date());
  const vars = "relative_humidity_2m,precipitation,temperature_2m,surface_pressure,snow_depth";
  const [wx, rain, gauge, ens] = await Promise.all([
    getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=${vars}&past_days=35&forecast_days=8&timezone=${encodeURIComponent(TZ)}`),
    stationRain(addDays(today, -40), addDays(today, -1)),
    getJSON(`${ECCC}/hydrometric-realtime/items?STATION_NUMBER=02HC024&properties=DATETIME,DISCHARGE,LEVEL&sortby=-DATETIME&f=json&limit=9000`).catch(() => null),
    getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=precipitation&models=${RAIN_MODELS.join(",")}&past_days=1&forecast_days=8&timezone=${encodeURIComponent(TZ)}`).catch(() => null),
  ]);
  // Rain for today onward: the average of four weather models instead of one. On real 2024-2026 forecasts this caught
  // 15 of 22 high-water events a day ahead, against 11 of 22 with the default single model (model/README.md).
  if (ens?.hourly) {
    const at = Object.fromEntries(ens.hourly.time.map((t, i) => [t, i]));
    wx.hourly.precipitation = wx.hourly.time.map((t, i) => {
      if (t.slice(0, 10) < today || !(t in at)) return wx.hourly.precipitation[i];
      const v = RAIN_MODELS.map((m) => ens.hourly[`precipitation_${m}`]?.[at[t]]).filter((x) => x != null);
      return v.length >= 2 ? v.reduce((a, b) => a + b, 0) / v.length : wx.hourly.precipitation[i];
    });
  }
  const series = (gauge?.features || []).map((f) => ({ t: new Date(f.properties.DATETIME), q: f.properties.DISCHARGE, h: f.properties.LEVEL })).filter((x) => x.q != null).reverse();
  const now = Date.now();
  return { today, nowKey: hourKey(new Date()), nowMs: now, asOfMs: now, H: wx.hourly, rain, series, live: true,
    official: store.get(`fd-official-${today}`, null),
    forecastIssued: `Open-Meteo forecast fetched ${clock(now)} Toronto time (the source does not give the model run time)` };
}

async function loadReplay() {
  // 16 July 2024: about 51 mm fell on the Don watershed (more downtown) and the Brick Works flooded. Days from the 16th play as "forecast".
  const today = "2024-07-16", from = "2024-06-05", to = "2024-07-22";
  const vars = WX_VARS.join(",");
  const [wx, rain] = await Promise.all([
    getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=${LAT}&longitude=${LON}&start_date=${from}&end_date=${to}&hourly=${vars}&timezone=${encodeURIComponent(TZ)}`),
    stationRain(from, to),
  ]);
  // No hindsight: from the storm day on, use only the forecast issued the day before (Open-Meteo previous-runs
  // archive). A missing forecast value stays missing and the day shows "forecast unavailable"; the archive is
  // kept separately as `observed` for the later outcome comparison. It called for under 10 mm; about 51 mm fell.
  const fc = await getJSON(`https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&start_date=${today}&end_date=${to}&hourly=${WX_VARS.map((v) => v + "_previous_day1").join(",")}&timezone=${encodeURIComponent(TZ)}`).catch(() => null);
  const { H, observed, persisted } = mergeForecast(wx.hourly, fc?.hourly, { from: `${today}T00:00` });
  const nowMs = Date.parse("2024-07-16T08:00:00-04:00");
  return { today, nowKey: "2024-07-16T08:00", nowMs, asOfMs: nowMs, H, observed, rain, series: [], live: false, replay: true,
    official: { status: "Watershed Conditions Statement (issued 15 July): heavy rain possible", source: "TRCA flood messages (archived)", issued: "2024-07-15T00:00", issuedDateOnly: true, manual: false },
    forecastIssued: `Open-Meteo forecast from the previous day's run, about 24 hours ahead (the source does not give the exact run time)${persisted.length ? `; ${persisted.join(", ").replace("_", " ")} is not in that archive, so the last value observed before the morning is carried forward` : ""}` };
}

function assemble(raw) {
  const { today } = raw;
  const observedRain = {};
  for (const [d, v] of Object.entries(raw.rain)) if (d < today) observedRain[d] = v;
  const flowByDay = {};
  for (const x of raw.series) (flowByDay[ymd(x.t)] ||= []).push(x.q);
  const flow = Object.fromEntries(Object.entries(flowByDay).filter(([, v]) => v.length >= 200).map(([d, v]) => [d, v.reduce((a, b) => a + b, 0) / v.length]));
  const rows = dailyFromHourly(raw.H, {}, observedRain).filter((r) => r.hours >= 20);
  const feats = buildFeatures(rows);
  const days = rows.map((r, i) => {
    // From today on, a score is forecast-labelled: show it only when today's and tomorrow's forecast are complete.
    const gap = r.date >= today ? forecastUnavailable(raw.H, r.date) : null;
    return {
      ...r, p: gap ? null : score(S.model.weather, feats[i]), gap, f: feats[i], river: flow[r.date] ?? null,
      source: r.date < today ? (observedRain[r.date] ? "observed" : "analysis") : r.date === today ? "today" : "forecast",
      rainSource: observedRain[r.date] ? "gauges" : "model",
    };
  });
  return { ...raw, days, flow };
}

async function load() {
  setBusy(true);
  try {
    if (!S.model) S.model = await getJSON("model.json");
    S.data = assemble(S.scenario ? buildScenario(S.scenario, { stale: params.has("stale") }) : S.replay ? await loadReplay() : await loadLive());
    if (S.scenario && params.get("record") && !morning(S.data)) prerecord(S.data, params.get("record").split(","));
    render();
  } catch (e) {
    console.error(e);
    if (S.data) { S.data.refreshFailedAt = Date.now(); render(); return; } // keep the last data, flagged with its timestamp
    $("asOf").textContent = "Could not reach the weather service. Use official information and the site check, then press refresh.";
    $("headline").textContent = "No live data right now";
    $("levelName").textContent = "Unknown";
    renderOpening(null); $("home").removeAttribute("aria-busy"); $("home").innerHTML = homeEmpty(S.aud);
  } finally { setBusy(false); }
}

function setBusy(b) { $("refresh").classList.toggle("spin", b); $("refresh").disabled = b; }

// ---------- level ----------
function currentLevel(D) {
  const t = D.days.find((d) => d.date === D.today);
  const recent = D.series.slice(-72); // last ~6 h of 5-minute readings
  const flowNow = recent.length ? recent.reduce((a, x) => a + x.q, 0) / recent.length : null;
  const highRecently = [1, 2].some((k) => (D.flow[addDays(D.today, -k)] ?? 0) >= HIGH_WATER);
  return levelFor(t?.p ?? null, S.model.tiers, { riverHigh: flowNow != null && flowNow >= HIGH_WATER, recovering: highRecently });
}
const dayLevel = (d, D) => (d.date === D.today ? S.level : levelFor(d.p, S.model.tiers));

// ---------- render ----------
function render() {
  const D = S.data; if (!D) return;
  S.level = currentLevel(D);
  counter.update(S.level, S.role); renderOpening(D); renderHome(D); renderForecast(D); renderTasks(D); renderModel(D);
  const when = D.simulated ? `Simulated rehearsal: ${md(D.today)} at ${clock(D.nowMs)} Toronto time`
    : D.live ? `Updated ${clock(D.asOfMs)} Toronto time` : "Replay: 16 July 2024 at 8 am Toronto time, with the forecast issued the day before (no hindsight)";
  $("asOf").textContent = when;
  const sim = $("simBanner");
  sim.hidden = !D.simulated;
  if (D.simulated) sim.innerHTML = `<b>SIMULATED</b> ${D.scenarioTitle}. <details class="sim-det"><summary>Change</summary><span class="sim-more">Made-up data for rehearsal, not a real forecast. ${D.story}</span>
    <span class="sim-links">${Object.entries(SCENARIOS).map(([k, v]) => `<a href="?scenario=${k}#forecast"${k === D.scenario ? ' aria-current="true"' : ""}>${v.title}</a>`).join("")}<a href="./">Live data</a></span></details>`;
}

function renderForecast(D) {
  const t = D.days.find((d) => d.date === D.today);
  const lv = S.level, card = $("status");
  card.dataset.level = lv;
  $("levelName").textContent = LEVELS[lv].label;
  $("pctToday").textContent = t.p == null ? "–" : pct(t.p);
  requestAnimationFrame(() => $("dialArc").style.strokeDasharray = `${t.p == null ? 0 : Math.max(1, Math.round(t.p * 100))} 100`);
  const ahead = D.days.filter((d) => d.date > D.today && d.date <= addDays(D.today, 6));
  const nextAlert = ahead.find((d) => d.p != null && d.p >= S.model.tiers.watch);
  const head = {
    normal: nextAlert ? `Low today. ${levelFor(nextAlert.p, S.model.tiers) === "warning" ? "Warning" : "Watch"} ${dow(nextAlert.date, "long")}.` : "Low risk all week",
    watch: "Watch: staff check the site before opening",
    warning: "Warning: open with samples or close",
    flood: "The Don is high right now. STOP.",
    recovery: "Water is down. Staff check before normal opening.",
    unknown: "Forecast unavailable",
  }[lv];
  $("headline").textContent = head;
  $("speech").textContent = {
    normal: nextAlert ? "Calm today, but rain is on the way later this week. Keep an eye on it." : "All calm in the valley today. Go enjoy the market!",
    watch: "Ooh, clouds are gathering. Samples on the counter might be the smart move.",
    warning: "Eek! Big rain is possible. Maya decides: samples only, or closed.",
    flood: "The river is up! Leave the stock and follow the guide to the exit.",
    recovery: "Phew, the water's going down. Staff will check before we reopen.",
    unknown: "I can't see the forecast right now. Check the official status and the site.",
  }[lv];
  $("subline").textContent = t.p == null
    ? `Flood Desk has no complete forecast for today and tomorrow (${t.gap}), so it shows no score. Use the official status and the site check.`
    : `River-flow risk score ${pct(t.p)}%: how strongly 15 weather inputs point to the Don at Todmorden averaging 20 m³/s or more today or tomorrow. It is not the chance of water at the shop. Our Watch starts at 15%. ${LEVELS[lv].summary}`;

  // Drivers: the inputs pushing today's score up the most, in plain words.
  const M = S.model.weather, f = t.f;
  const contrib = Object.fromEntries(M.features.map((k, j) => [k, M.w[j] * ((f[k] - M.mu[j]) / M.sd[j])]));
  const rainOn = (n) => Math.expm1(D.days.find((d) => d.date === addDays(D.today, n))?.f.lp ?? 0);
  const items = [
    ["lp", "Rain today", `${rainOn(0).toFixed(0)} mm`],
    ["lpn", "Rain tomorrow", `${rainOn(1).toFixed(0)} mm`],
    ["lp1", "Last 3 days", `${(rainOn(-1) + rainOn(-2) + rainOn(-3)).toFixed(0)} mm`],
    ["lapi", "Ground wetness", `${Math.expm1(f.lapi).toFixed(0)} mm stored`],
    ["rh5pk", "Humidity before rain", `${Math.round(f.rh5pk * 100)}%`],
    ["melt", "Snowmelt", f.melt > 0 ? `${Math.expm1(f.melt).toFixed(0)} cm` : "none"],
  ];
  $("drivers").innerHTML = t.p == null ? `<li><span>No complete forecast, so no drivers are shown</span><b>–</b></li>` : items.map(([k, label, v]) => `<li${contrib[k] > 0.4 ? ' class="up"' : ""}><span>${label}</span><b>${v}</b></li>`).join("");

  // Day strip: 3 days back, today, 6 ahead.
  const win = D.days.filter((d) => d.date >= addDays(D.today, -3) && d.date <= addDays(D.today, 6));
  const box = $("days"); box.style.setProperty("--n", win.length);
  box.innerHTML = win.map((d) => {
    const l = dayLevel(d, D), fc = d.source === "forecast" || d.source === "today";
    const tag = d.source === "today" ? "Today" : dow(d.date);
    const none = d.p == null;
    const label = `${dow(d.date, "long")} ${md(d.date)}: ${none ? "forecast unavailable" : `risk score ${pct(d.p)}%, ${Math.expm1(d.f.lp).toFixed(0)} mm rain`}, ${fc ? "forecast" : "measured"}`;
    return `<div class="day ${fc ? "fc" : "obs"} ${d.date === D.today ? "today" : ""}" role="listitem" aria-label="${label}">
      <span class="dow">${tag}</span><span class="date">${md(d.date)}</span>
      <span class="bar"><i data-lv="${l}" style="transform:scaleY(0)" data-h="${none ? 0 : Math.max(0.04, Math.min(1, d.p / 0.6))}"></i></span>
      <span class="pct">${none ? "n/a" : `${pct(d.p)}%`}</span><span class="rain">${none ? "no fcst" : `${Math.expm1(d.f.lp).toFixed(0)} mm`}</span></div>`;
  }).join("");
  requestAnimationFrame(() => box.querySelectorAll("i").forEach((el, i) => { el.style.transitionDelay = `${i * 40}ms`; el.style.transform = `scaleY(${el.dataset.h})`; }));

  // Gauge
  if (D.series.length) {
    const recent = D.series.slice(-12), now = recent.reduce((a, x) => a + x.q, 0) / recent.length;
    $("flowNow").textContent = now < 10 ? now.toFixed(1) : now.toFixed(0);
    $("gaugeTag").textContent = D.simulated ? "Simulated" : "Live";
    const wk = D.series.filter((x) => x.t > D.nowMs - 7 * 864e5);
    const peak = wk.length ? Math.max(...wk.map((x) => x.q)) : null;
    $("flowSub").textContent = `Measured separately from the forecast. High-water line is ${HIGH_WATER} m³/s as a daily average. ${peak == null ? "" : `Highest single reading in the last 7 days: ${peak.toFixed(1)} m³/s (daily averages run lower). `}Latest reading ${clock(D.series.at(-1).t)} Toronto time. Water Survey of Canada gauge 02HC024.`;
    lineChart($("gaugeChart"), wk.map((x) => [x.t.getTime(), x.q]), { thr: HIGH_WATER, thrLabel: "High-water line" });
  } else {
    $("flowNow").textContent = "–"; $("gaugeTag").textContent = D.live ? "Offline" : "Replay";
    $("flowSub").textContent = D.live ? "The live gauge did not answer. The forecast still works without it." : "This daily view only had the day-before forecast. Open the minute-by-minute storm replay to see the river gauges.";
    $("gaugeChart").innerHTML = "";
  }

  // Next 48 h
  const i0 = Math.max(0, D.H.time.indexOf(D.nowKey));
  const hrs = D.H.time.slice(i0, i0 + 48).map((tm, k) => ({ tm, p: D.H.precipitation[i0 + k], rh: D.H.relative_humidity_2m[i0 + k] }));
  const missingHrs = hrs.filter((h) => h.p == null).length;
  hourChart($("hourChart"), hrs);
  const humid = hrs.filter((h) => h.rh >= 75).length;
  $("humidityNote").textContent = `Bars: rain per hour. Line: humidity, with 75 to 80% shaded. Humidity is above 75% for ${humid} of the next ${hrs.length} hours. That alone is normal in Toronto, so it only counts alongside the rain.${missingHrs ? ` Rain forecast missing for ${missingHrs} of these hours: those are gaps, not zero.` : ""}`;
}

// ---------- charts (plain SVG) ----------
let W = 600; // set to the chart's real width so text is never stretched
function lineChart(el, pts, { thr, thrLabel } = {}) {
  W = Math.max(280, el.clientWidth || 600);
  if (!pts.length) { el.innerHTML = ""; return; }
  const H = el.clientHeight || 150, pad = { l: 34, r: 8, t: 10, b: 22 };
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(thr ?? 0, ...ys) * 1.1 || 1;
  const X = (x) => pad.l + ((x - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r), Y = (y) => pad.t + (1 - y / y1) * (H - pad.t - pad.b);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
  const ticks = [0, y1 / 2, y1].map((v) => `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${pad.l - 6}" y="${Y(v) + 4}" text-anchor="end">${v.toFixed(v < 10 ? 1 : 0)}</text>`).join("");
  const days = []; for (let t = Math.ceil(x0 / 864e5) * 864e5; t <= x1; t += 864e5) days.push(t);
  const xl = days.map((t) => `<text x="${X(t)}" y="${H - 4}" text-anchor="middle">${new Date(t).toLocaleDateString("en-CA", { weekday: "short", timeZone: TZ })}</text>`).join("");
  const th = thr != null ? `<line class="thr" x1="${pad.l}" x2="${W - pad.r}" y1="${Y(thr)}" y2="${Y(thr)}"/><text class="thrlabel" x="${W - pad.r}" y="${Y(thr) - 5}" text-anchor="end">${thrLabel}</text>` : "";
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${ticks}${th}<path class="area" d="${d}L${X(x1)},${Y(0)}L${X(x0)},${Y(0)}Z"/><path class="line" d="${d}" vector-effect="non-scaling-stroke"/>${xl}</svg>`;
}

function hourChart(el, hrs) {
  W = Math.max(280, el.clientWidth || 600);
  const H = el.clientHeight || 190, pad = { l: 34, r: 34, t: 10, b: 22 }, n = hrs.length || 1;
  const pmax = Math.max(4, ...hrs.map((h) => h.p)) * 1.1, bw = (W - pad.l - pad.r) / n;
  const X = (i) => pad.l + i * bw, Yp = (v) => pad.t + (1 - v / pmax) * (H - pad.t - pad.b), Yr = (v) => pad.t + (1 - v / 100) * (H - pad.t - pad.b);
  const band = `<rect class="band" x="${pad.l}" width="${W - pad.l - pad.r}" y="${Yr(80)}" height="${Yr(75) - Yr(80)}"/>`;
  const bars = hrs.map((h, i) => h.p > 0 ? `<rect class="rainbar" x="${X(i) + 1}" width="${Math.max(1, bw - 2)}" y="${Yp(h.p)}" height="${Yp(0) - Yp(h.p)}" rx="1.5"/>` : "").join("");
  const rh = hrs.map((h, i) => `${i ? "L" : "M"}${(X(i) + bw / 2).toFixed(1)},${Yr(h.rh ?? 0).toFixed(1)}`).join("");
  const xl = hrs.map((h, i) => (h.tm.endsWith("T00:00") ? `<line class="now" x1="${X(i)}" x2="${X(i)}" y1="${pad.t}" y2="${H - pad.b}"/><text x="${X(i) + 4}" y="${H - 4}">${dow(h.tm.slice(0, 10))}</text>` : "")).join("");
  const axes = `<text x="${pad.l - 6}" y="${Yp(0) + 4}" text-anchor="end">0</text><text x="${pad.l - 6}" y="${Yp(pmax / 1.1) + 4}" text-anchor="end">${(pmax / 1.1).toFixed(0)}mm</text><text x="${W - pad.r + 6}" y="${Yr(75) + 4}">75%</text><text x="${W - pad.r + 6}" y="${Yr(100) + 8}">100%</text>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}"><line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${Yp(0)}" y2="${Yp(0)}"/>${band}${bars}<path class="rh" d="${rh}" vector-effect="non-scaling-stroke"/>${xl}${axes}</svg>`;
}

function hindcastChart(el, days) {
  W = Math.max(280, el.clientWidth || 600);
  const H = el.clientHeight || 190, pad = { l: 34, r: 40, t: 10, b: 22 }, n = days.length || 1, bw = (W - pad.l - pad.r) / n;
  const qmax = Math.max(HIGH_WATER * 1.2, ...days.map((d) => d.river ?? 0));
  const X = (i) => pad.l + i * bw, Yp = (v) => pad.t + (1 - v) * (H - pad.t - pad.b), Yq = (v) => pad.t + (1 - v / qmax) * (H - pad.t - pad.b);
  const hit = (i) => (days[i]?.river ?? 0) >= HIGH_WATER || (days[i + 1]?.river ?? 0) >= HIGH_WATER;
  const bars = days.map((d, i) => `<rect class="${hit(i) ? "hit" : "rainbar"}" x="${X(i) + 1}" width="${Math.max(1, bw - 2)}" y="${Yp(d.p)}" height="${Yp(0) - Yp(d.p)}" rx="1.5" opacity=".85"/>`).join("");
  const rv = days.filter((d) => d.river != null);
  const line = days.map((d, i) => (d.river == null ? "" : `${rv.length && days.indexOf(rv[0]) === i ? "M" : "L"}${(X(i) + bw / 2).toFixed(1)},${Yq(d.river).toFixed(1)}`)).join("");
  const xl = days.map((d, i) => (i % 7 === 0 ? `<text x="${X(i)}" y="${H - 4}">${md(d.date)}</text>` : "")).join("");
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}">
    <line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${Yp(0)}" y2="${Yp(0)}"/><line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${Yp(0.5)}" y2="${Yp(0.5)}"/>
    <text x="${pad.l - 6}" y="${Yp(0) + 4}" text-anchor="end">0%</text><text x="${pad.l - 6}" y="${Yp(0.5) + 4}" text-anchor="end">50%</text>
    <line class="thr" x1="${pad.l}" x2="${W - pad.r}" y1="${Yq(HIGH_WATER)}" y2="${Yq(HIGH_WATER)}"/><text class="thrlabel" x="${W - pad.r + 4}" y="${Yq(HIGH_WATER) + 4}">${HIGH_WATER} m³/s</text>
    ${bars}<path class="line" d="${line}" vector-effect="non-scaling-stroke"/>${xl}</svg>`;
}

// ---------- today, per group ----------
// The Today screen follows the recorded opening choice and the measured river, so it never gives away the
// Flood Desk score before the site lead has recorded a first choice.
function renderHome(D) {
  const m = morning(D), choice = m?.second?.choice || m?.first?.choice || null;
  const g = D.series.length ? D.series.at(-1) : null;
  const rec = m?.second || m?.first;
  const done = store.get(`fd-done-${D.today}-${S.level}`, {});
  const situation = situationFor({ choice, level: S.level, stopped: counter.stopped() });
  const changed = S.situation !== undefined && S.situation !== situation; S.situation = situation;
  if (changed) queueMicrotask(swapIn); // a new level arrives as a step, not a jump
  $("home").removeAttribute("aria-busy");
  $("home").innerHTML = homeHTML({
    aud: S.aud, role: S.role, situation,
    river: g ? { q: g.q, high: HIGH_WATER } : null, dayLabel: `${dow(D.today)} ${md(D.today)}`,
    recorded: rec ? clock(rec.at) : null,
    shown: m?.forecast ? (m.forecast.p == null ? "unavailable" : `${pct(m.forecast.p)}% · ${LEVELS[m.forecast.level].label}`) : null,
    tasksLeft: m?.forecast ? tasksFor(S.level, S.role, D.today).filter((_, i) => !done[`${S.role}-${i}`]).length : 0,
    outlook: m?.forecast ? D.days.filter((d) => d.date > D.today && d.date <= addDays(D.today, 3) && (d.p == null || d.p >= S.model.tiers.watch))
      .map((d) => ({ day: dow(d.date, "long"), label: d.p == null ? "No forecast" : LEVELS[levelFor(d.p, S.model.tiers)].label })) : null,
  });
  $("home").querySelectorAll("[data-role]").forEach((b) => (b.onclick = () => setRole(b.dataset.role)));
  $("home").querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => show(b.dataset.go)));
  $("home").querySelector(".who-chips")?.addEventListener("keydown", (e) => arrowKeys(e, "[role=radio]", (n) => setRole(n.dataset.role)));
}

// ---------- tasks ----------
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function tasksFor(level, role, date) {
  return (TASKS[level][role] || []).filter(([when]) => !WEEKDAYS.includes(when) || when === dow(date));
}

function renderTasks(D) {
  const R = ROLES[S.role], lv = S.level;
  $("persona").innerHTML = `<div class="avatar" aria-hidden="true">${R.name[0]}</div><div><h2>${R.name}</h2><p class="muted">${R.role}</p></div>
    <ul class="needs" aria-label="${R.name}'s needs">${R.needs.map((n) => `<li>${n}</li>`).join("")}</ul>`;
  $("todayTitle").textContent = `Today, ${dow(D.today, "long")} ${md(D.today)}`;
  const chip = $("todayChip"); chip.className = `level-chip small lv-${lv}`; chip.style.background = `var(--${lv}-soft)`; chip.lastElementChild.textContent = LEVELS[lv].label;

  const doneKey = `fd-done-${D.today}-${lv}`, done = store.get(doneKey, {});
  const mine = tasksFor(lv, S.role, D.today).map((t, i) => ({ t, id: `${S.role}-${i}`, owner: null }));
  const others = S.role === "maya" || S.role === "jordan" ? Object.keys(ROLES).filter((r) => r !== S.role).flatMap((r) => tasksFor(lv, r, D.today).map((t, i) => ({ t, id: `${r}-${i}`, owner: ROLES[r].name }))) : [];
  const li = ({ t: [when, text], id, owner }) => `<li class="task ${done[id] ? "done" : ""}"><input type="checkbox" id="t-${id}" data-id="${id}" ${done[id] ? "checked" : ""}>
    <span class="when">${when}</span><label for="t-${id}">${owner ? `<span class="owner">${owner}</span>` : ""}${text}</label></li>`;
  $("todayTasks").innerHTML = mine.map(li).join("") + (others.length ? `<li class="task" style="grid-template-columns:1fr"><span class="when">Everyone else today, so ${ROLES[S.role].name} can see the whole picture</span></li>` + others.map(li).join("") : "");
  $("todayTasks").querySelectorAll("input").forEach((cb) => cb.onchange = () => {
    const cur = store.get(doneKey, {}); cur[cb.dataset.id] = cb.checked; store.set(doneKey, cur);
    cb.closest(".task").classList.toggle("done", cb.checked); updateCount(D);
  });
  const m = S.data && morning(S.data), final = m?.second?.choice || m?.first?.choice;
  $("taskNote").textContent = `Level ${LEVELS[lv].label}: ${LEVELS[lv].summary} ${final ? `Maya's recorded decision today: ${CHOICES[final]}.` : "Maya has not recorded today's decision yet."} The level is guidance; Maya's decision is what everyone follows. Rehearsal only: Evergreen staff control real announcements and directions. Ticks are saved on this device.`;
  updateCount(D);

  $("week").innerHTML = D.days.filter((d) => d.date >= D.today && d.date <= addDays(D.today, 6)).map((d) => {
    const l = dayLevel(d, D);
    let list = tasksFor(l, S.role, d.date);
    if (l === "normal") { const special = list.filter(([w]) => WEEKDAYS.includes(w)); list = [["", "Routine checks"], ...special]; }
    return `<li><span><b>${d.date === D.today ? "Today" : dow(d.date, "long")}</b><br><span class="muted small">${md(d.date)} · ${d.p == null ? "no forecast" : `${pct(d.p)}%`}</span></span>
      <span class="lv lv-${l}">${LEVELS[l].label}</span><span class="what">${list.map(([w, t]) => `<span class="muted small">${w}</span> ${t}`).join("<br>")}</span></li>`;
  }).join("");

  renderGroups(lv);
  $("matrix").innerHTML = Object.entries(LEVELS).map(([k, L]) => `<section><h4 class="lv-${k}">${L.label}</h4><p class="muted small">${L.summary}</p><dl>${Object.entries(ROLES).map(([r, R]) => `<dt>${R.name} <span class="muted small">${R.short}</span></dt><dd>${TASKS[k][r].map(([w, t]) => `<p><b>${w}</b> ${t}</p>`).join("")}</dd>`).join("")}</dl></section>`).join("");
}

// One row per group the market serves, for the moment picked (defaults to the moment today's level belongs to).
let pickedMoment = null;
function renderGroups(lv) {
  const now = momentFor(lv), m = pickedMoment || now || "normal";
  $("momentPick").innerHTML = Object.entries(MOMENTS).map(([k, label]) => `<button type="button" role="radio" aria-checked="${k === m}" data-m="${k}">${label}${k === now ? " <span class=\"muted small\">(today)</span>" : ""}</button>`).join("");
  $("momentPick").querySelectorAll("button").forEach((b) => (b.onclick = () => { pickedMoment = b.dataset.m; renderGroups(lv); }));
  $("groupTable").querySelector("tbody").innerHTML = GROUPS.map((g) => { const R = ROLES[g.role];
    return `<tr class="${g.role === S.role ? "me" : ""}"><th scope="row">${g.group}<br><span class="muted small">${R.name}, ${R.role.toLowerCase()}</span></th><td>${g[m]}</td><td class="muted">${g.helps}</td></tr>`; }).join("");
}

function updateCount(D) {
  const done = store.get(`fd-done-${D.today}-${S.level}`, {});
  const left = tasksFor(S.level, S.role, D.today).filter((_, i) => !done[`${S.role}-${i}`]).length;
  $("taskCount").hidden = !left; $("taskCount").textContent = left;
}

// ---------- model tab ----------
function renderModel(D) {
  const past = D.days.filter((d) => d.date < D.today).slice(-30);
  hindcastChart($("hindcastChart"), past);
  const top = past.reduce((a, d) => (d.p > (a?.p ?? -1) ? d : a), null);
  const rv = past.filter((d) => d.river != null), peak = rv.reduce((a, d) => (d.river > (a?.river ?? -1) ? d : a), null);
  $("hindcastNote").textContent = D.live
    ? `Bars: the model's score for each day using measured rain (red when the river crossed the line that day or the next). Line: the river's daily average. Highest score: ${top ? `${pct(top.p)}% on ${md(top.date)}` : "n/a"}. ${peak ? `Highest daily average: ${peak.river.toFixed(1)} m³/s on ${md(peak.date)}.` : "River readings unavailable."}`
    : D.simulated ? "Simulated: bars show the model's score for the made-up weeks before this rehearsal morning." : "Replay: bars show the model's score for the weeks before the 16 July 2024 storm.";

  renderMornings(D);
  if (!D.live) return;
  const L = store.get("fd-ledger", {});
  for (const d of D.days) {
    if (d.date >= D.today && !L[d.date] && d.p != null) L[d.date] = { first: d.p, made: D.today };
    if (L[d.date] && d.source === "observed") { L[d.date].obs = d.p; if (d.river != null) L[d.date].river = d.river; }
  }
  const keys = Object.keys(L).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - 60))) delete L[k];
  store.set("fd-ledger", L);
  const rows = Object.entries(L).filter(([d]) => d <= addDays(D.today, 6)).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 14);
  $("ledger").tBodies[0].innerHTML = rows.map(([d, e]) => `<tr><th scope="row">${dow(d)} ${md(d)}</th><td>${pct(e.first)}% <span class="muted small">(${e.made === d ? "same day" : `${Math.round((new Date(d) - new Date(e.made)) / 864e5)} d ahead`})</span></td>
    <td>${e.obs != null ? `${pct(e.obs)}%` : `<span class="muted">${d >= D.today ? "waiting for the day" : "waiting for gauges"}</span>`}</td>
    <td>${e.river != null ? `${e.river.toFixed(1)} m³/s${e.river >= HIGH_WATER ? " · high" : ""}` : '<span class="muted">–</span>'}</td></tr>`).join("");
}

// ---------- opening decision ----------
// Maya records her choice from the official status and the site check first. Only then is Flood Desk revealed,
// and she records the choice again with a reason. Both stay as recorded. River reading and shop outcome come later.
const SITE_CHECK = ["Lower lot and the path to the counter are dry", "Drains near the counter are clear", "Today's exit route is checked and the guide is named", "Counter surface checked, liner in place"];
const mornings = () => store.get("fd-mornings", {});
const mKey = (D) => `${D.today}|${D.scenario || (D.live ? "live" : "replay")}`;
function morning(D) { return mornings()[mKey(D)] || null; }
function saveMorning(D, m) { const all = mornings(); all[mKey(D)] = m; store.set("fd-mornings", all); }
const decidedAt = (D) => (D.live ? Date.now() : D.nowMs);
const todayChoice = () => { const m = S.data && morning(S.data); return m?.second?.choice || m?.first?.choice || null; };

function officialLine(o) {
  if (!o) return { status: "Not entered yet", detail: "Check TRCA's flood messages (trca.ca/flood) and enter the status below." };
  const when = o.issuedDateOnly ? `Issued ${md(o.issued.slice(0, 10))} (time not recorded)` : `Issued ${localStamp(o.issued)}`;
  return { status: o.status, detail: `${o.source || "TRCA flood messages"}. ${o.issued ? when : "Issue time not entered"}.${o.manual ? ` Entered manually by staff${o.enteredAt ? ` at ${o.enteredAt}` : ""}` : ""}` };
}

function renderOpening(D) {
  const box = $("opening");
  if (!D) { box.innerHTML = `<div class="card-head"><h3>Before opening</h3></div><p class="banner">No Flood Desk data. Decide from the official alert status and the site check.</p>`; return; }
  const m = morning(D) || newMorning({ date: D.today, simulated: !!D.simulated, scenario: D.scenario || null });
  const t = D.days.find((d) => d.date === D.today);
  const stale = isStale(D.asOfMs, D.live ? Date.now() : D.nowMs) || D.refreshFailedAt;
  const o = officialLine(D.official);
  const g = D.series.length ? D.series.at(-1) : null;
  const isMaya = S.role === "maya";
  const blind = !m.forecast; // Flood Desk stays hidden on every view until Maya has recorded her first choice
  document.body.classList.toggle("fd-hidden", blind);
  const choiceBtns = (step, rec) => Object.entries(CHOICES).map(([k, label]) =>
    `<button type="button" class="btn choice c-${k}${rec?.choice === k ? " picked" : ""}" data-step="${step}" data-choice="${k}" ${rec || !isMaya ? "disabled" : ""}>${label}</button>`).join("");
  const at = (r) => (r ? `${clock(r.at)} Toronto time` : "");
  const fdText = m.forecast
    ? (m.forecast.p == null ? `<strong>Forecast unavailable</strong><small>${m.forecast.gap}. No score shown.</small>`
      : `<strong>${pct(m.forecast.p)}% · ${LEVELS[m.forecast.level].label}</strong><small>River-flow risk score (Watch starts at 15%). Not the chance of water at the shop. ${m.forecast.issued}.</small>`)
    : `<strong>Hidden</strong><small>Revealed after Maya records her first choice.</small>`;

  box.innerHTML = `
    <div class="card-head"><h3>Before opening</h3><span class="tag big">${dow(D.today, "long")} ${md(D.today)} · ${clock(D.nowMs)} Toronto time${D.simulated ? " · SIMULATED" : ""}</span></div>
    ${stale ? `<p class="banner">Flood Desk data last updated ${stamp(D.asOfMs)}.${D.refreshFailedAt ? ` A refresh failed at ${clock(D.refreshFailedAt)}.` : ""} Do not rely on it: use official information and the site check.</p>` : ""}
    <div class="open-grid">
      <div class="src"><span class="lbl">Official alert status</span><strong>${o.status}</strong><small>${o.detail}</small></div>
      <div class="src"><span class="lbl">River gauge, measured</span><strong>${g ? `${g.q.toFixed(1)} m³/s` : "No reading"}</strong><small>${g ? `Todmorden 02HC024, reading from ${clock(g.t)} Toronto time; high-water line ${HIGH_WATER} m³/s (daily average).` : "Gauge not available in this view."}</small></div>
      <div class="src fd ${m.forecast ? "shown" : ""}"><span class="lbl">Flood Desk (our model)</span>${fdText}</div>
    </div>
    ${D.live && isMaya ? `<details class="manual"><summary>Enter the official status by hand</summary>
      <div class="row"><label class="field">Status <select id="offStatus">${["No flood message in effect", "Watershed Conditions Statement: Water Safety", "Watershed Conditions Statement: Flood Outlook", "Flood Watch", "Flood Warning"].map((s) => `<option${D.official?.status === s ? " selected" : ""}>${s}</option>`).join("")}</select></label>
      <label class="field">Issued (Toronto time) <input type="datetime-local" id="offIssued" value="${D.official?.issued || ""}"></label>
      <button class="btn quiet" type="button" id="offSave">Save</button></div></details>` : ""}
    <fieldset class="checks sitecheck"><legend>Site check</legend>${SITE_CHECK.map((c, i) => `<label><input type="checkbox" class="sc" data-i="${i}" ${m.first ? "disabled" : ""} ${m.first?.siteCheck.includes(c) ? "checked" : ""}> ${c}</label>`).join("")}</fieldset>
    <ol class="decide">
      <li class="${m.first ? "done" : "now"}"><p class="step-title">1. Choice from the official status and the site check${m.first ? ` <span class="rec">Recorded ${at(m.first)}</span>` : ""}</p>
        <div class="row choices">${choiceBtns(1, m.first)}</div></li>
      <li class="${m.second ? "done" : m.first ? "now" : ""}"><p class="step-title">2. Choice after seeing Flood Desk${m.second ? ` <span class="rec">Recorded ${at(m.second)}${m.second.changed ? " · changed" : " · unchanged"}</span>` : ""}</p>
        ${m.first && !m.forecast ? `<div class="row"><button class="btn primary" type="button" id="reveal" ${isMaya ? "" : "disabled"}>Reveal Flood Desk</button></div>` : ""}
        ${m.forecast ? `<div class="row choices">${choiceBtns(2, m.second)}</div>
          ${m.second ? `<p class="small">Why: ${esc(m.second.reason)}</p>` : `<label class="field wide">Why it changed or stayed the same <input id="reason" maxlength="200" placeholder="One line" ${isMaya ? "" : "disabled"}></label>`}` : ""}</li>
      <li class="${m.second ? "now" : ""}"><p class="step-title">3. Later: what actually happened</p>
        <div class="row"><label class="field">River, daily mean (m³/s) <input id="outRiver" inputmode="decimal" value="${m.river ?? ""}" ${m.second ? "" : "disabled"}></label>
        <label class="field">At the shop <select id="outShop" ${m.second ? "" : "disabled"}><option value="">Not known yet</option>${Object.entries(OUTCOMES).map(([k, v]) => `<option value="${k}"${m.outcome === k ? " selected" : ""}>${v}</option>`).join("")}</select></label>
        <button class="btn quiet" type="button" id="outSave" ${m.second ? "" : "disabled"}>Save outcome</button></div></li>
    </ol>
    <p class="note">${isMaya ? "Both choices are kept exactly as recorded. Log quiet mornings too." : `Viewing as ${ROLES[S.role].name}: only Maya records the decision.`} ${D.simulated ? "Simulated decisions are marked as such in the log." : ""}</p>`;

  const err = (e) => { $("message").textContent = e.message; };
  box.querySelectorAll("button.choice").forEach((b) => (b.onclick = () => {
    try {
      const cur = morning(D) || m;
      if (b.dataset.step === "1") {
        const checked = [...box.querySelectorAll(".sc")].filter((c) => c.checked).map((c) => SITE_CHECK[+c.dataset.i]);
        saveMorning(D, recordFirst(cur, { choice: b.dataset.choice, official: D.official, siteCheck: checked, at: decidedAt(D) }));
      } else saveMorning(D, recordSecond(cur, { choice: b.dataset.choice, reason: $("reason").value, at: decidedAt(D) }));
      render();
    } catch (e) { err(e); }
  }));
  if ($("reveal")) $("reveal").onclick = () => {
    try {
      saveMorning(D, reveal(morning(D), { p: t?.p ?? null, gap: t?.gap ?? null, level: S.level, issued: D.forecastIssued, river: g ? g.q : null, at: decidedAt(D) }));
      render(); countUp(document.querySelector(".src.fd.shown strong"));
    } catch (e) { err(e); }
  };
  if ($("outSave")) $("outSave").onclick = () => { saveMorning(D, recordOutcome(morning(D), { river: $("outRiver").value, outcome: $("outShop").value || null })); $("message").textContent = "Outcome saved."; render(); };
  if ($("offSave")) $("offSave").onclick = () => {
    const off = { status: $("offStatus").value, issued: $("offIssued").value || null, source: "TRCA flood messages", manual: true, enteredAt: clock(Date.now()) };
    store.set(`fd-official-${D.today}`, off); D.official = off; render();
  };
}
// Rehearsal shortcut for screenshots and quick demos, simulated scenarios only: ?scenario=watch-dry&record=usual,samples
// records both choices through the same locked steps a person would use.
function prerecord(D, [a, b]) {
  if (!CHOICES[a]) return;
  const t = D.days.find((d) => d.date === D.today), g = D.series.at(-1);
  let m = recordFirst(newMorning({ date: D.today, simulated: true, scenario: D.scenario }), { choice: a, official: D.official, siteCheck: SITE_CHECK, at: D.nowMs });
  if (CHOICES[b]) {
    m = reveal(m, { p: t?.p ?? null, gap: t?.gap ?? null, level: currentLevel(D), issued: D.forecastIssued, river: g ? g.q : null, at: D.nowMs });
    m = recordSecond(m, { choice: b, reason: a === b ? "Flood Desk agreed with the official status and site check" : `Flood Desk at Watch on wet ground: ${CHOICES[b].toLowerCase()} instead`, at: D.nowMs + 5 * 6e4 });
  }
  saveMorning(D, m);
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function renderMornings() {
  const entries = Object.entries(mornings()).filter(([, m]) => m.first).sort((a, b) => (a[1].date < b[1].date ? 1 : -1));
  const line = (T, what) => `${what}: ${T.mornings} mornings, ${T.awaitingOutcome} waiting for an outcome, ${T.quiet} quiet. Flood Desk changed the choice ${T.changed} times: ${T.usefulEarlier} useful earlier changes, ${T.unnecessary} unnecessary setups on dry days, ${T.missed} missed events.`;
  const real = entries.filter(([, m]) => !m.simulated).map(([, m]) => m), sim = entries.filter(([, m]) => m.simulated).map(([, m]) => m);
  $("morningTally").textContent = `${line(tally(real), "Real mornings")} ${sim.length ? line(tally(sim), "Simulated rehearsals (not counted above)") : ""}`;
  $("mornings").tBodies[0].innerHTML = entries.length ? entries.map(([k, m]) => `<tr><th scope="row">${md(m.date)}${m.simulated ? ` <span class="tag sim">Simulated${m.scenario ? `: ${SCENARIOS[m.scenario]?.title || m.scenario}` : ""}</span>` : ""}</th>
    <td>${CHOICES[m.first.choice]}</td>
    <td>${m.forecast ? (m.forecast.p == null ? "unavailable" : `${pct(m.forecast.p)}% ${LEVELS[m.forecast.level].label}`) : "–"}</td>
    <td>${m.second ? `${CHOICES[m.second.choice]}${m.second.changed ? " (changed)" : ""}<br><span class="muted small">${esc(m.second.reason)}</span>` : "–"}</td>
    <td>${m.second ? `<input class="logRiver" data-k="${esc(k)}" inputmode="decimal" size="5" value="${m.river ?? ""}" aria-label="River daily mean, m³/s">` : "–"}</td>
    <td>${m.second ? `<select class="logOut" data-k="${esc(k)}" aria-label="Shop outcome"><option value="">Later</option>${Object.entries(OUTCOMES).map(([o, v]) => `<option value="${o}"${m.outcome === o ? " selected" : ""}>${v}</option>`).join("")}</select>` : "–"}</td></tr>`).join("")
    : `<tr><td colspan="6" class="muted">No mornings recorded on this device yet.</td></tr>`;
  // Outcomes can be added on any later day, in their own fields; the choices themselves stay as recorded.
  $("mornings").querySelectorAll(".logRiver,.logOut").forEach((el) => (el.onchange = () => {
    const all = mornings(), k = el.dataset.k;
    all[k] = recordOutcome(all[k], el.classList.contains("logRiver") ? { river: el.value } : { outcome: el.value || null });
    store.set("fd-mornings", all); renderMornings();
  }));
}

// ---------- navigation, groups & roles ----------
const TITLES = { home: "Today", forecast: "Before opening", tasks: "Who does what", counter: "Counter rehearsal", model: "Forecast accuracy" };
const allowed = (view) => AUDIENCES[S.aud].views.includes(view);
function show(view) {
  if (!allowed(view)) view = "home";
  S.view = view; document.body.dataset.view = view;
  document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === view)));
  document.querySelectorAll(".view").forEach((v) => { const on = v.id === `view-${view}`; v.hidden = !on; if (on) { v.classList.remove("enter"); void v.offsetWidth; v.classList.add("enter"); } });
  $("viewTitle").textContent = view === "home" ? AUDIENCES[S.aud].title : TITLES[view];
  try { if (location.hash !== `#${view}`) history.replaceState(null, "", location.pathname + location.search + `#${view}`); } catch { /* embedded preview */ }
  if (view === "forecast" || view === "model") render(); // charts need visible size
  if (view !== "home") scrollTo({ top: 0 });
}
// Arrow keys move through a row of tabs or radio buttons and pick the one they land on.
function arrowKeys(e, sel, pick) {
  const items = [...e.currentTarget.querySelectorAll(sel)].filter((x) => !x.hidden), i = items.indexOf(document.activeElement);
  if (i < 0 || !["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
  e.preventDefault();
  const n = items[(i + (e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length];
  pick(n); (document.querySelector(`[data-role="${n.dataset.role}"]`) || n).focus();
}
document.querySelectorAll(".tabs button").forEach((b) => (b.onclick = () => show(b.dataset.view)));
document.querySelector(".tabs").addEventListener("keydown", (e) => arrowKeys(e, "button", (n) => show(n.dataset.view)));

// Switching group changes the colours, the tabs on offer and everything on the Today screen.
function paintAudience() {
  document.body.dataset.aud = S.aud;
  const order = Object.keys(AUDIENCES);
  $("aud").style.setProperty("--i", order.indexOf(S.aud));
  $("aud").querySelectorAll("button").forEach((b) => { const on = b.dataset.aud === S.aud; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
  const views = AUDIENCES[S.aud].views;
  document.querySelectorAll(".tabs button").forEach((b) => (b.hidden = !views.includes(b.dataset.view)));
  document.querySelector(".rail").classList.toggle("single", views.length < 2);
}
// Plays the Today screen's entrance once, only when the group or person changes (not on every refresh).
// The revealed score climbs from 0 to its value, passing Normal, Watch and Warning on the way, so the level it lands
// on reads as a point on a scale. Skipped when the person asked for reduced motion.
function countUp(el) {
  const m = el && /^(\d+)%/.exec(el.textContent); if (!m || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const end = +m[1], final = el.textContent, t0 = performance.now(), ms = 500 + Math.min(end, 60) * 25;
  const tier = (v) => (v >= 30 ? "Warning" : v >= 15 ? "Watch" : "Normal");
  (function step() { // reads the clock itself: the frame timestamp can run on a different clock inside an embedded page
    const k = Math.max(0, Math.min(1, (performance.now() - t0) / ms)), v = Math.round(end * (1 - (1 - k) ** 3));
    el.textContent = k < 1 ? `${v}% · ${tier(v)}` : final;
    if (k < 1) requestAnimationFrame(step);
  })();
}
let swapT; function swapIn() { const h = $("home"); h.classList.remove("swap"); void h.offsetWidth; h.classList.add("swap"); clearTimeout(swapT); swapT = setTimeout(() => h.classList.remove("swap"), 700); }
function setAudience(a, view = "home") {
  if (!AUDIENCES[a]) return;
  S.aud = a; store.set("fd-aud", a); S.role = roleIn(a);
  paintAudience(); show(view); render(); swapIn();
  scrollTo({ top: 0 }); // a new group starts at the top of its own screen
}
function setRole(r) {
  if (audienceFor(r) !== S.aud) return;
  S.role = r; store.set(`fd-role-${S.aud}`, r); counter.update(S.level, r); render(); swapIn();
}
$("aud").querySelectorAll("button").forEach((b) => (b.onclick = () => setAudience(b.dataset.aud)));
$("aud").addEventListener("keydown", (e) => arrowKeys(e, "button", (n) => setAudience(n.dataset.aud)));
$("refresh").onclick = load;
$("replay").onclick = () => { if (S.scenario) { location.href = "./?replay"; return; } S.replay = !S.replay; $("replay").setAttribute("aria-pressed", String(S.replay)); $("replay").textContent = S.replay ? "Back to live" : "Try the morning of 16 July 2024"; load(); };
// A link to a screen another group owns (#counter, #forecast) opens that group.
const ownerOf = (view) => (allowed(view) ? S.aud : Object.keys(AUDIENCES).find((a) => AUDIENCES[a].views.includes(view)));
addEventListener("hashchange", () => { const v = location.hash.slice(1); if (!TITLES[v] || v === S.view) return; if (allowed(v)) show(v); else setAudience(ownerOf(v), v); });
// Another tab or phone-sized frame on this device recorded the choice: redraw so every group's screen follows it.
addEventListener("storage", (e) => { if (e.key === "fd-mornings" && S.data) render(); });
let resizeT; addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(render, 150); });

// ?reset clears the counter rehearsal and simulated mornings only. Real mornings are never deleted here.
if (params.has("reset")) {
  const keep = Object.fromEntries(Object.entries(mornings()).filter(([, m]) => !m.simulated));
  store.set("fd-mornings", keep);
  try { localStorage.removeItem("fd-counter"); } catch { /* private mode */ }
}
const counter = mountCounter({ panel: $("counterPanel"), say: (m) => ($("message").textContent = m), todayChoice, onChange: () => S.data && renderHome(S.data),
  script: S.scenario && params.get("counter") ? params.get("counter").split(",") : null });
counter.update(S.level, S.role);
{
  const v = TITLES[location.hash.slice(1)] ? location.hash.slice(1) : "home";
  if (!allowed(v)) { S.aud = ownerOf(v); S.role = roleIn(S.aud); }
  paintAudience(); show(v);
}
if (!S.scenario && params.has("replay")) $("replay").click(); else load();
setInterval(() => { if (!S.replay && !S.scenario && document.visibilityState === "visible") load(); }, 15 * 60 * 1000);
