// Every group the Garden Market serves has a view at every level. Run with: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { ROLES, LEVELS, TASKS, GROUPS, MOMENTS, momentFor } from "../app/protocol.js";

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
