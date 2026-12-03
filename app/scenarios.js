// Simulated mornings for rehearsal and screenshots. Open the app with ?scenario=<name>.
// Every value here is made up to exercise one path through the opening decision. Nothing is real data,
// and the app shows a "Simulated" banner whenever one of these is loaded. They need no network.

export const SCENARIO_DATE = "2026-06-13"; // a Saturday market morning
export const SCENARIO_TIME = "07:30"; // Toronto time, before opening
const NOW_MS = Date.parse(`${SCENARIO_DATE}T${SCENARIO_TIME}:00-04:00`); // EDT
const TRCA = "TRCA (Toronto and Region Conservation Authority) flood messages";

export const SCENARIOS = {
  ordinary: {
    title: "Ordinary morning",
    story: "Dry week, river low, no official message.",
    rain: { "2026-06-05": 3 },
    flow: () => 3.1,
    official: { status: "No flood message in effect", source: TRCA, issued: null, manual: true, enteredAt: "7:05 a.m." },
  },
  "watch-dry": {
    title: "Showers on wet ground",
    story: "Showers forecast on ground that is already wet.",
    rain: { "2026-06-10": 6, "2026-06-11": 5, "2026-06-13": 12, "2026-06-14": 10.5 }, // scores 19% with the 15-input model
    flow: () => 4.6,
    official: { status: "Watershed Conditions Statement: Water Safety", source: TRCA, issued: "2026-06-12T15:40", manual: true, enteredAt: "7:05 a.m." },
  },
  stop: {
    title: "Staff-led STOP",
    story: "Two wet days and more rain forecast. The river is rising but under the line at 7:30. Later it keeps rising: Maya calls STOP from the Counter screen.",
    rain: { "2026-06-11": 32, "2026-06-12": 44, "2026-06-13": 18, "2026-06-14": 6 },
    flow: (hoursAgo) => (hoursAgo > 20 ? 5 : 5 + (20 - hoursAgo) * 0.4), // about 13 m3/s at 7:30, rising
    official: { status: "Flood Watch", source: TRCA, issued: "2026-06-13T06:10", manual: true, enteredAt: "7:05 a.m." },
  },
  "no-forecast": {
    title: "Forecast missing",
    story: "The weather service returned no rain forecast for part of today and tomorrow.",
    rain: { "2026-06-10": 6, "2026-06-11": 5, "2026-06-13": 11, "2026-06-14": 9 },
    gapFrom: "2026-06-13T12:00", // forecast rain missing from here on
    flow: () => 4.6,
    official: { status: "Watershed Conditions Statement: Water Safety", source: TRCA, issued: "2026-06-12T15:40", manual: true, enteredAt: "7:05 a.m." },
  },
};

const pad = (n) => String(n).padStart(2, "0");
const addDays = (s, n) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export function buildScenario(name, { stale = false } = {}) {
  const sc = SCENARIOS[name];
  if (!sc) return null;
  const H = { time: [], relative_humidity_2m: [], precipitation: [], temperature_2m: [], surface_pressure: [], snow_depth: [] };
  for (let k = -40; k <= 8; k++) {
    const date = addDays(SCENARIO_DATE, k), mm = sc.rain[date] || 0;
    for (let h = 0; h < 24; h++) {
      const t = `${date}T${pad(h)}:00`, wet = mm && h >= 12 && h < 18;
      H.time.push(t);
      H.precipitation.push(sc.gapFrom && t >= sc.gapFrom ? null : wet ? mm / 6 : 0);
      H.relative_humidity_2m.push(wet ? 95 : h === 11 ? (mm ? 88 : 80) : 68);
      H.temperature_2m.push(17 + (h > 9 && h < 19 ? 5 : 0));
      H.surface_pressure.push(1012 - (mm ? Math.min(12, mm / 3) * (h / 23) : 0));
      H.snow_depth.push(0);
    }
  }
  const rain = {};
  for (const [d, mm] of Object.entries(sc.rain)) if (d < SCENARIO_DATE) rain[d] = [mm];
  for (let k = -40; k < 0; k++) { const d = addDays(SCENARIO_DATE, k); rain[d] ||= [0]; }
  const series = [];
  for (let m = 8 * 24 * 60; m >= 0; m -= 5) series.push({ t: new Date(NOW_MS - m * 6e4), q: sc.flow(m / 60), h: null });
  return {
    today: SCENARIO_DATE, nowKey: `${SCENARIO_DATE}T${SCENARIO_TIME.slice(0, 2)}:00`, nowMs: NOW_MS, asOfMs: NOW_MS - (stale ? 5 * 60 : 10) * 6e4,
    H, rain, series, live: false, simulated: true, scenario: name, scenarioTitle: sc.title, story: sc.story,
    official: sc.official, forecastIssued: "Simulated forecast, issued 6:00 a.m. Toronto time",
  };
}
