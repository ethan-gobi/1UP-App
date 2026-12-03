// Two decisions for the same morning, recorded in order and never rewritten.
//  1. What official messages and the site check alone would lead staff to do (Flood Desk hidden).
//  2. After Flood Desk is revealed: the choice again, and why it changed or did not.
// The river reading and what actually happened at the shop are added later, in their own fields.
// Pure functions so the order rules can be tested without a browser.

export const CHOICES = {
  usual: "Open as usual",
  samples: "Open with samples",
  close: "Close",
};
const CAUTION = { usual: 0, samples: 1, close: 2 };
export const OUTCOMES = { dry: "Stayed dry at the shop", water: "Water reached the low ground" };

export function newMorning({ date, simulated = false, scenario = null }) {
  return { date, simulated, scenario, first: null, forecast: null, second: null, river: null, outcome: null };
}

function need(cond, msg) { if (!cond) throw new Error(msg); }

// Step 1. Locked once saved.
export function recordFirst(m, { choice, official, siteCheck = [], at }) {
  need(!m.first, "The first choice is already recorded and cannot be changed.");
  need(CHOICES[choice], `Unknown choice: ${choice}`);
  return { ...m, first: Object.freeze({ choice, official: official ? { ...official } : null, siteCheck: [...siteCheck], at }) };
}

// Reveal Flood Desk only after step 1. The forecast snapshot is kept exactly as it was shown.
export function reveal(m, snapshot) {
  need(m.first, "Record the first choice before revealing Flood Desk.");
  if (m.forecast) return m; // revealing twice keeps the original snapshot
  return { ...m, forecast: Object.freeze({ ...snapshot }) };
}

// Step 2. A reason is required, so the log says why the choice changed or held.
export function recordSecond(m, { choice, reason, at }) {
  need(m.forecast, "Reveal Flood Desk before the second choice.");
  need(!m.second, "The second choice is already recorded and cannot be changed.");
  need(CHOICES[choice], `Unknown choice: ${choice}`);
  need(reason && reason.trim(), "Write one line on why the choice changed or stayed the same.");
  return { ...m, second: Object.freeze({ choice, reason: reason.trim(), changed: choice !== m.first.choice, at }) };
}

// Later, separate fields. These are the only parts of a morning that can be filled in after the fact.
export function recordOutcome(m, { river, outcome }) {
  const out = { ...m };
  if (river !== undefined) out.river = river === "" || river == null ? null : +river;
  if (outcome !== undefined) { need(outcome == null || OUTCOMES[outcome], `Unknown outcome: ${outcome}`); out.outcome = outcome ?? null; }
  return out;
}

// Counts for the pilot. Quiet mornings count too: most of the evidence is on dry days.
//   usefulEarlier: Flood Desk made the choice more cautious and water did reach the low ground.
//   missed:        water reached the low ground and the final choice was "open as usual".
//   unnecessary:   Flood Desk made the choice more cautious on a day that stayed dry.
export function tally(mornings) {
  const t = { mornings: 0, complete: 0, quiet: 0, changed: 0, usefulEarlier: 0, missed: 0, unnecessary: 0, awaitingOutcome: 0 };
  for (const m of mornings) {
    if (!m.first) continue;
    t.mornings++;
    if (!m.second) continue;
    t.complete++;
    const moreCautious = CAUTION[m.second.choice] > CAUTION[m.first.choice];
    if (m.second.changed) t.changed++;
    if (!m.outcome) { t.awaitingOutcome++; continue; }
    if (m.outcome === "dry") { t.quiet++; if (moreCautious) t.unnecessary++; }
    if (m.outcome === "water") { if (moreCautious) t.usefulEarlier++; if (m.second.choice === "usual") t.missed++; }
  }
  return t;
}
