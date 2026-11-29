// Opening decision, counter rehearsal and rehearsal scenarios. Run with: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { newMorning, recordFirst, reveal, recordSecond, recordOutcome, tally } from "../app/decisions.js";
import { setup, exposed, visit, stop, handle, TOTAL } from "../app/counter-logic.js";
import { buildScenario, SCENARIOS } from "../app/scenarios.js";
import { forecastUnavailable } from "../app/forecast-merge.js";
import { buildFeatures, dailyFromHourly, score } from "../app/flood-model.js";
import { TASKS, LEVELS, ROLES } from "../app/protocol.js";

const model = JSON.parse(fs.readFileSync(new URL("../app/model.json", import.meta.url)));

test("two decisions: first is locked before Flood Desk is revealed, both kept as recorded", () => {
  let m = newMorning({ date: "2026-06-13", simulated: true, scenario: "watch-dry" });
  assert.throws(() => reveal(m, { p: 0.2 }), /first choice/);
  m = recordFirst(m, { choice: "usual", official: { status: "No flood message" }, siteCheck: ["Drains clear"], at: 1 });
  assert.throws(() => recordFirst(m, { choice: "close", at: 2 }), /cannot be changed/);
  assert.throws(() => recordSecond(m, { choice: "samples", reason: "x", at: 2 }), /Reveal/);
  m = reveal(m, { p: 0.19, level: "watch", issued: "6:00 a.m." });
  const again = reveal(m, { p: 0.9, level: "warning" });
  assert.equal(again.forecast.p, 0.19, "the forecast as first shown is kept");
  assert.throws(() => recordSecond(m, { choice: "samples", reason: " ", at: 3 }), /why/);
  m = recordSecond(m, { choice: "samples", reason: "Watch on wet ground", at: 3 });
  assert.equal(m.second.changed, true);
  assert.equal(m.first.choice, "usual");
  assert.throws(() => recordSecond(m, { choice: "close", reason: "y", at: 4 }), /cannot be changed/);
  const later = recordOutcome(m, { river: "9.2", outcome: "dry" });
  assert.equal(later.river, 9.2); assert.equal(later.first.choice, "usual"); assert.equal(later.forecast.p, 0.19);
});

test("tally counts quiet mornings, useful earlier changes, misses and unnecessary setup", () => {
  const done = (a, b, outcome) => recordOutcome(recordSecond(reveal(recordFirst(newMorning({ date: "d" }), { choice: a, at: 0 }), { p: 0.2 }), { choice: b, reason: "r", at: 0 }), { outcome });
  const T = tally([done("usual", "samples", "water"), done("usual", "samples", "dry"), done("usual", "usual", "water"), done("usual", "usual", "dry"), done("samples", "samples", null)]);
  assert.deepEqual(T, { mornings: 5, complete: 5, quiet: 2, changed: 2, usefulEarlier: 1, missed: 1, unnecessary: 1, awaitingOutcome: 1 });
});

test("counter: samples expose 10 or fewer of 40, buying nothing counts, no handling after STOP", () => {
  assert.equal(exposed(setup({ mode: "usual" })), TOTAL);
  let s = setup({ mode: "samples", reserveOk: true });
  assert.ok(exposed(s) <= 10, `exposed ${exposed(s)}`);
  ({ s } = visit(s, { buy: ["Tomato"] }));
  ({ s } = visit(s, {}));
  assert.equal(exposed(s), 8, "sale filled from the dry spot, sample stays");
  assert.deepEqual(s.browsers, [1, 0]);
  s = stop(s);
  assert.equal(s.exposedAtStop, 8);
  const v = visit(s, { buy: ["Basil"] });
  assert.match(v.error, /STOP/);
  const h = handle(s);
  assert.match(h.error, /STOP/);
  assert.equal(h.s.sales.length, 1);
});

test("counter: no approved dry spot means less stock, still 10 or fewer exposed, and it can sell out", () => {
  let s = setup({ mode: "samples", reserveOk: false });
  assert.ok(exposed(s) <= 10);
  ({ s } = visit(s, { buy: ["Kale"] }));
  const r = visit(s, { buy: ["Kale"] });
  assert.deepEqual(r.got, [], "only what was brought is available");
  assert.equal(setup({ mode: "close" }).phase, "closed");
});

test("protocol no longer assumes a venue, van, delivery or off-site stock", () => {
  const text = JSON.stringify([TASKS, LEVELS, ROLES]);
  for (const w of [/Copp/i, /\bvan\b/i, /Plan B/i, /off.?site/i, /Yorkminster|Redeemer|Leaside/i, /cabinet/i, /deliver/i, /pickup/i, /\bhost\b/i])
    assert.doesNotMatch(text, w);
});

test("rehearsal scenarios produce the intended mornings", () => {
  const today = (name) => {
    const r = buildScenario(name), obs = {};
    for (const [d, v] of Object.entries(r.rain)) if (d < r.today) obs[d] = v;
    const rows = dailyFromHourly(r.H, {}, obs), f = buildFeatures(rows), i = rows.findIndex((x) => x.date === r.today);
    return { r, p: score(model.weather, f[i]), gap: forecastUnavailable(r.H, r.today) };
  };
  assert.deepEqual(Object.keys(SCENARIOS), ["ordinary", "watch-dry", "stop", "no-forecast"]);
  const o = today("ordinary"); assert.ok(o.p < model.tiers.watch && !o.gap);
  const w = today("watch-dry"); assert.ok(w.p >= model.tiers.watch && w.p < model.tiers.warning, `watch ${w.p}`);
  const s = today("stop"); assert.ok(s.p >= model.tiers.warning && s.r.series.at(-1).q < 20, "Warning, river rising but under the line at 7:30");
  const n = today("no-forecast"); assert.ok(n.gap, "missing forecast is detected");
  for (const name of Object.keys(SCENARIOS)) assert.equal(buildScenario(name).simulated, true);
});
