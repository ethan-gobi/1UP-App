// Every group the Garden Market serves has a view at every level. Run with: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { ROLES, LEVELS, TASKS, GROUPS, MOMENTS, momentFor, AUDIENCES, audienceFor, situationFor, SETUP, VISIT, CONTACTS } from "../app/protocol.js";
import { homeHTML, personLine, TONE } from "../app/home.js";

const VISITORS = ["daniel", "rose", "sam", "lin", "priya"];
const sentences = (t) => t.split(/(?<=[.!?])\s+/).filter(Boolean);
const words = (t) => t.trim().split(/\s+/).length;

test("the market's groups are all present, each with a person in the role list", () => {
  const groups = GROUPS.map((g) => g.group).join(" | ");
  for (const g of [/Vendors/, /Families with young kids/, /Seniors/, /mobility/, /learning English/, /Camp and school groups/, /Event organizers/, /Evergreen staff/, /site lead/])
    assert.match(groups, g);
  for (const g of GROUPS) assert.ok(ROLES[g.role], `${g.group} has a role`);
  assert.deepEqual(new Set(GROUPS.map((g) => g.role)), new Set(Object.keys(ROLES)), "every role is a group and every group a role");
});

test("every group says what it sees and does on a normal morning, a watch morning and when selling stops", () => {
  assert.deepEqual(Object.keys(MOMENTS), ["normal", "watch", "stopped"]);
  for (const g of GROUPS) {
    for (const m of Object.keys(MOMENTS)) assert.ok(g[m] && g[m].trim().length > 5, `${g.group}: ${m}`);
    assert.ok(g.helps, `${g.group}: what helps`);
  }
});

test("every role has at least one task at every level, so the full protocol never breaks", () => {
  for (const lv of Object.keys(LEVELS)) for (const r of Object.keys(ROLES)) {
    assert.ok(Array.isArray(TASKS[lv][r]) && TASKS[lv][r].length > 0, `${lv} / ${r}`);
    for (const [when, text] of TASKS[lv][r]) assert.ok(when && text, `${lv} / ${r} has when and text`);
  }
});

test("levels map to the three moments", () => {
  assert.equal(momentFor("normal"), "normal");
  for (const l of ["watch", "warning", "unknown"]) assert.equal(momentFor(l), "watch");
  assert.equal(momentFor("flood"), "stopped");
  assert.equal(momentFor("recovery"), null);
});

test("new group text is plain: no STOP jargon, no model jargon, short sentences for visitors", () => {
  const visitorText = [...GROUPS.filter((g) => VISITORS.includes(g.role)).flatMap((g) => Object.keys(MOMENTS).map((m) => g[m])),
    ...Object.values(TASKS).flatMap((t) => VISITORS.filter((r) => r !== "daniel").flatMap((r) => t[r].map(([, x]) => x)))];
  const all = JSON.stringify([GROUPS, Object.values(TASKS).map((t) => ["rose", "sam", "lin", "priya", "jordan"].map((r) => t[r]))]);
  assert.doesNotMatch(all, /\bSTOP\b/);
  assert.doesNotMatch(all, /m³\/s|percent|%|probab|score/i);
  for (const t of visitorText) for (const s of sentences(t)) assert.ok(words(s) <= 14, `too long for a visitor: "${s}"`);
  const lin = [...GROUPS.filter((g) => g.role === "lin").flatMap((g) => Object.keys(MOMENTS).map((m) => g[m])), ...Object.values(TASKS).flatMap((t) => t.lin.map(([, x]) => x))];
  for (const t of lin) for (const s of sentences(t)) assert.ok(words(s) <= 8, `too long for someone still learning English: "${s}"`);
});

test("visitors never need a phone, and when selling stops they leave shopping behind and follow a person", () => {
  const visitorText = JSON.stringify(GROUPS.filter((g) => VISITORS.includes(g.role)));
  assert.doesNotMatch(visitorText, /\b(app|phone|text message|scan|QR|website)\b/i);
  for (const r of VISITORS) {
    const g = GROUPS.find((x) => x.role === r);
    assert.match(g.stopped, /guide|staff|person/i, `${r} follows a person`);
  }
  for (const r of ["daniel", "lin"]) assert.match(GROUPS.find((x) => x.role === r).stopped, /Leave your shopping/);
});

test("the step-free exit is checked in the morning and used when selling stops", () => {
  assert.match(GROUPS.find((g) => g.role === "maya").watch, /step-free exit/);
  assert.match(GROUPS.find((g) => g.role === "sam").stopped, /step-free exit/);
  assert.match(JSON.stringify(TASKS.flood.sam), /step-free exit/);
});

test("Evergreen staff alone make real announcements; others pass on only what staff confirm", () => {
  const jordan = JSON.stringify([GROUPS.find((g) => g.role === "jordan"), Object.values(TASKS).map((t) => t.jordan)]);
  assert.match(jordan, /real (closure )?announcement/);
  for (const r of Object.keys(ROLES).filter((x) => x !== "jordan" && x !== "maya")) {
    const text = JSON.stringify([GROUPS.find((g) => g.role === r), Object.values(TASKS).map((t) => t[r])]);
    assert.doesNotMatch(text, /\b(make|makes|making) (the |a |any )?(real )?(closure )?announcement/i, `${r} does not announce`);
  }
  assert.match(GROUPS.find((g) => g.role === "marcus").stopped, /only after Evergreen staff confirm/);
});

// ---------- Organizer, Visitor, Staff: each sees only its own screen ----------
const SITUATIONS = ["waiting", "usual", "samples", "closed", "checks", "stop"];
const screen = (aud, role, situation, extra = {}) => homeHTML({ aud, role, situation, river: { q: 4.6, high: 20 }, dayLabel: "Sat Jun 13", ...extra });

test("every person belongs to exactly one of the three groups", () => {
  assert.deepEqual(Object.keys(AUDIENCES), ["organizer", "visitor", "staff"]);
  const all = Object.values(AUDIENCES).flatMap((a) => a.roles);
  assert.deepEqual([...all].sort(), Object.keys(ROLES).sort());
  assert.equal(new Set(all).size, all.length);
  for (const r of Object.keys(ROLES)) assert.ok(AUDIENCES[audienceFor(r)].roles.includes(r));
});

test("visitors get one screen; the opening decision, the forecast and accuracy belong to staff alone", () => {
  assert.deepEqual(AUDIENCES.visitor.views, ["home"]);
  for (const v of ["forecast", "tasks", "model"]) {
    assert.ok(AUDIENCES.staff.views.includes(v));
    assert.ok(!AUDIENCES.organizer.views.includes(v) && !AUDIENCES.visitor.views.includes(v));
  }
  assert.ok(AUDIENCES.organizer.views.includes("counter"));
});

test("the situation follows the recorded choice, a STOP at the counter and the measured river, never the score", () => {
  assert.equal(situationFor({}), "waiting");
  assert.equal(situationFor({ level: "warning" }), "waiting", "a high score alone tells nobody anything before the choice");
  assert.equal(situationFor({ choice: "usual", level: "watch" }), "usual");
  assert.equal(situationFor({ choice: "samples" }), "samples");
  assert.equal(situationFor({ choice: "close" }), "closed");
  assert.equal(situationFor({ choice: "samples", stopped: true }), "stop");
  assert.equal(situationFor({ stopped: true }), "waiting", "an old rehearsal STOP does not count without today's choice");
  assert.equal(situationFor({ level: "flood" }), "stop");
  assert.equal(situationFor({ level: "recovery", choice: "usual" }), "checks");
});

test("every group has a headline, a line and a screen for every situation", () => {
  for (const s of SITUATIONS) {
    assert.ok(TONE[s]);
    for (const k of ["title", "line", "counter", "stock", "clear"]) assert.ok(SETUP[s][k], `setup ${s}.${k}`);
    assert.ok(VISIT[s].title && VISIT[s].line, `visit ${s}`);
    for (const [aud, A] of Object.entries(AUDIENCES)) for (const r of A.roles) {
      assert.ok(personLine(r, s).length > 5, `${r} / ${s}`);
      const html = screen(aud, r, s);
      assert.match(html, /class="card hero"/);
      assert.doesNotMatch(html, /undefined|null|NaN/, `${aud} / ${r} / ${s}`);
    }
  }
});

test("each group sees only what applies to it", () => {
  const visitor = SITUATIONS.map((s) => AUDIENCES.visitor.roles.map((r) => screen("visitor", r, s)).join("")).join("");
  assert.match(visitor, /Ways in and out/);
  assert.match(visitor, /Step-free way out/);
  assert.doesNotMatch(visitor, /Who to go to|Open your stall|Flood Desk|m³\/s|%|Record the opening choice|dry spot/i);
  const vendor = SITUATIONS.map((s) => screen("organizer", "aisha", s)).join("");
  const events = SITUATIONS.map((s) => screen("organizer", "marcus", s)).join("");
  for (const h of [/Set up your event/, /Your stalls/, /Tell your guests/, /Where things go/, /How this helps Marcus/]) assert.match(events, h);
  assert.doesNotMatch(events, /Who to go to|Ways in and out|Flood Desk|Record the opening choice|Open your stall/);
  assert.match(screen("organizer", "marcus", "stop"), /once Evergreen staff confirm it/);
  assert.match(vendor, /Open your stall/);
  assert.match(vendor, /Where things go/);
  assert.doesNotMatch(vendor, /Who to go to|Ways in and out|Flood Desk|Record the opening choice/);
  const staff = SITUATIONS.map((s) => AUDIENCES.staff.roles.map((r) => screen("staff", r, s)).join("")).join("");
  assert.match(staff, /Who to go to/);
  assert.doesNotMatch(staff, /Open your stall|Ways in and out/);
});

test("the Today screen never shows the Flood Desk score before it has been revealed", () => {
  for (const [aud, A] of Object.entries(AUDIENCES)) for (const r of A.roles)
    assert.doesNotMatch(screen(aud, r, "waiting"), /Flood Desk: |\d%/);
  assert.match(screen("staff", "maya", "samples", { recorded: "7:35 a.m.", shown: "19% · Watch" }), /Flood Desk: 19% · Watch/);
  assert.match(screen("staff", "maya", "waiting"), /Record the opening choice/);
  assert.doesNotMatch(screen("staff", "jordan", "waiting"), /Record the opening choice/);
});

test("who to go to: every contact is a real person or today's guide, and only Evergreen staff announce", () => {
  for (const c of CONTACTS) assert.ok(c.need && c.why && (ROLES[c.role] || (c.name && c.initial)));
  assert.match(CONTACTS.find((c) => c.role === "jordan").why, /announcement/);
  assert.doesNotMatch(JSON.stringify(CONTACTS.filter((c) => c.role !== "jordan")), /announce/i);
  assert.match(JSON.stringify(CONTACTS), /Today's guide/);
});

test("when selling stops, visitors are told to leave and the way in is shut on the sketch", () => {
  const html = screen("visitor", "sam", "stop");
  assert.match(html, /Leave now/);
  assert.match(html, /No way in/);
  assert.match(html, /step-free exit/);
  assert.match(screen("organizer", "aisha", "stop"), /Nobody goes back/);
});

test("vendors and events see the days ahead only after staff have checked this morning's forecast", () => {
  const base = { aud: "organizer", role: "aisha", situation: "usual", dayLabel: "Fri Dec 11" };
  assert.match(homeHTML({ ...base, outlook: null }), /Shared here once staff have checked/);
  const ahead = homeHTML({ ...base, outlook: [{ day: "Sunday", label: "Watch" }, { day: "Monday", label: "Warning" }] });
  assert.match(ahead, /<b>Sunday<\/b><span>Watch<\/span>/);
  assert.match(ahead, /<b>Monday<\/b><span>Warning<\/span>/);
  assert.match(homeHTML({ ...base, outlook: [] }), /No higher river risk in the next 3 days/);
  assert.match(homeHTML({ ...base, role: "marcus", outlook: [] }), /Looking ahead/);
  const days = [{ day: "Sunday", label: "Watch" }];
  for (const role of ["daniel", "rose", "sam", "lin", "priya"])
    assert.doesNotMatch(homeHTML({ aud: "visitor", role, situation: "usual", outlook: days }), /Looking ahead|Sunday/, role);
  for (const [role, situation] of [["maya", "waiting"], ["maya", "usual"], ["jordan", "samples"]])
    assert.doesNotMatch(homeHTML({ aud: "staff", role, situation, outlook: days }), /Looking ahead/, `${role} ${situation}`);
});

test("before staff choose, the level ladder says no level is set yet", () => {
  assert.match(homeHTML({ aud: "staff", role: "maya", situation: "waiting" }), /No level yet/);
  assert.doesNotMatch(homeHTML({ aud: "staff", role: "maya", situation: "usual" }), /No level yet/);
});

test("a day with no forecast is shown as unknown, never as no risk", () => {
  const html = homeHTML({ aud: "organizer", role: "aisha", situation: "usual", outlook: [{ day: "Sunday", label: "No forecast" }] });
  assert.match(html, /<b>Sunday<\/b><span>No forecast<\/span>/);
  assert.match(html, /no forecast for these days yet/);
  assert.doesNotMatch(html, /No higher river risk|A higher river risk is forecast/);
});
