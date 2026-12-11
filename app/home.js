// The Today screen. One layout, three audiences: each sees only what applies to it.
//   Organizer: how to open the stall and where things go.
//   Visitor:   is there risk, and the ways in and out.
//   Staff:     the opening choice and who to go to.
// Pure string builders (no DOM, no storage), so the screen can be tested without a browser.
// Nothing here reads the Flood Desk score: the screen follows the recorded choice and the measured river.
import { ROLES, GROUPS, TASKS, AUDIENCES, SETUP, EVENT_SETUP, VISIT, CONTACTS } from "./protocol.js";

export const CHIP = { aisha: "Vendor", marcus: "Events", daniel: "With kids", rose: "Senior", sam: "Wheelchair", lin: "Learning English", priya: "Group leader", maya: "Site lead", jordan: "Evergreen" };
export const TONE = { waiting: "idle", usual: "normal", samples: "watch", closed: "warning", checks: "recovery", stop: "flood" };
const MOMENT = { usual: "normal", samples: "watch", stop: "stopped" };

const STAFF = {
  waiting: { title: "Choose before opening", maya: "Official status and the site check first. Flood Desk stays hidden until you record a choice.", jordan: "Maya has not recorded today's choice yet." },
  usual: { title: "Open as usual", maya: "Name today's guide and check the exit route.", jordan: "The market opens as usual today." },
  samples: { title: "Open with samples", maya: "Approve a dry spot for stock. Check the river every 2 hours.", jordan: "Samples only today. You know which exit was checked." },
  closed: { title: "Closed today", maya: "Tell Evergreen staff. Nobody loads the counter.", jordan: "Be ready to make the closure announcement." },
  checks: { title: "Closed for checks", maya: "Walk the site with facilities before anyone returns.", jordan: "Decide with facilities when people can come back." },
  stop: { title: "Selling has stopped", maya: "Stock stays where it is. The guide leads visitors out.", jordan: "Make the real announcement. Send staff to guide visitors." },
};

const svg = (d, extra = "") => `<svg viewBox="0 0 24 24" aria-hidden="true"${extra}>${d}</svg>`;
const GLYPH = {
  waiting: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  usual: svg('<circle cx="12" cy="12" r="8.5"/><path d="M8 12.5l2.8 2.8L16.2 9.5"/>'),
  samples: svg('<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.6"/>'),
  closed: svg('<circle cx="12" cy="12" r="8.5"/><path d="M6.2 6.2l11.6 11.6"/>'),
  checks: svg('<rect x="5.5" y="4.5" width="13" height="16" rx="2.5"/><path d="M9 4.5h6v3H9zM9 12l2 2 4-4.5M9 17h6"/>'),
  stop: svg('<path d="M13 4H6v16h7"/><path d="M10 12h10M16.5 8.5L20 12l-3.5 3.5"/>'),
  counter: svg('<path d="M3 10h18v3.5H3z"/><path d="M5 13.5V20M19 13.5V20M8 10V7M12 10V6M16 10V7"/>'),
  stock: svg('<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>'),
  clear: svg('<path d="M4 20L10 4M20 20L14 4M12 6v2M12 11v2.5M12 16.5V19"/>'),
  stalls: svg('<path d="M3 9l2-5h14l2 5"/><path d="M3 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3"/><path d="M5 12v8h14v-8"/>'),
  guests: svg('<path d="M4 5h16v11H10l-4 4v-4H4z"/><path d="M8 9h8M8 12h5"/>'),
  go: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
};

const sentences = (t) => t.split(/(?<=[.!?])\s+/).filter(Boolean);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// The one line a person is given for the situation, taken from the protocol so both stay in step.
export function personLine(role, situation) {
  const g = GROUPS.find((x) => x.role === role);
  if (MOMENT[situation]) return g[MOMENT[situation]];
  if (situation === "checks") return TASKS.recovery[role][0][1];
  if (situation === "closed") return role === "marcus" ? TASKS.warning.marcus[0][1] : TASKS.recovery[role][0][1];
  return TASKS.unknown[role][0][1];
}

// ---------- site sketch ----------
// A sketch of the Garden Market, not a survey: high ground at the top, the Don at the bottom. The same base
// is redrawn for each audience with only its own layer on top. Staff set the real routes each morning.
function arrow(x1, y1, x2, y2, cls) {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 8, w = 4.5;
  const bx = x2 - h * Math.cos(a), by = y2 - h * Math.sin(a);
  const p = (dx, dy) => `${(bx + dx).toFixed(1)},${(by + dy).toFixed(1)}`;
  return `<g class="m-arrow ${cls}"><line x1="${x1}" y1="${y1}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}"/><polygon points="${x2},${y2} ${p(-w * Math.sin(a), w * Math.cos(a))} ${p(w * Math.sin(a), -w * Math.cos(a))}"/></g>`;
}
const pin = (x, y, letter, label, cls = "") => `<g class="m-pin ${cls}"><circle cx="${x}" cy="${y}" r="10.5"/><text class="m-letter" x="${x}" y="${y + 4}">${letter}</text>${label ? `<text class="m-label" x="${x}" y="${y + 25}" text-anchor="middle">${label}</text>` : ""}</g>`;

export function siteMap(aud, situation, role) {
  const stop = situation === "stop", shut = stop || situation === "closed" || situation === "checks";
  const base = `<defs><pattern id="mHatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><line class="m-hatch" x1="0" y1="0" x2="0" y2="7"/></pattern></defs>
    <rect class="m-low" x="0" y="148" width="320" height="48"/><rect x="0" y="148" width="320" height="48" fill="url(#mHatch)"/>
    <path class="m-river" d="M0 192C40 182 80 202 120 192S200 182 240 192 300 200 320 190V216H0Z"/>
    <text class="m-label on-river" x="160" y="210" text-anchor="middle">Don River</text>
    <rect class="m-bldg" x="80" y="52" width="160" height="104" rx="12"/>
    <text class="m-cap" x="238" y="45" text-anchor="end">Garden Market</text>
    <rect class="m-door" x="106" y="49" width="28" height="6" rx="3"/><rect class="m-door" x="77" y="88" width="6" height="24" rx="3"/><rect class="m-door" x="237" y="88" width="6" height="24" rx="3"/>`;
  const low = (t) => `<text class="m-label m-lowlabel" x="10" y="176">${t}</text>`;
  const counter = (inner = "", cls = "") => `<rect class="m-counter ${cls}" x="112" y="116" width="96" height="18" rx="5"/>${inner}`;
  let layer = "", legend = [], alt = "";

  if (aud === "visitor") {
    const access = role === "sam", group = role === "priya";
    layer = counter(`<text class="m-label" x="160" y="129" text-anchor="middle">Counter</text>`)
      + (stop ? `<path class="m-route${access ? " dim" : ""}" d="M146 116C122 104 104 100 86 100"/><path class="m-route" d="M174 116C198 104 216 100 234 100"/>` : "")
      + (shut ? `<g class="m-noentry"><circle cx="120" cy="30" r="11"/><line x1="113" y1="30" x2="127" y2="30"/></g><text class="m-label" x="137" y="34">${stop ? "No way in" : "Closed"}</text>`
        : arrow(120, 14, 120, 47, "in") + `<text class="m-label in" x="130" y="30">Way in</text>`)
      + `<g class="${access ? "dim" : ""}">${arrow(74, 100, 30, 100, "out")}<text class="m-label out" x="26" y="90">Way out</text></g>`
      + `<g class="m-arrow out free"><line x1="246" y1="100" x2="292" y2="100"/></g>` + arrow(292, 100, 292, 66, "out free") + `<text class="m-label out" x="316" y="122" text-anchor="end">Step-free</text><text class="m-label out" x="316" y="137" text-anchor="end">way out</text>`
      + `<g class="m-meet${group || stop ? " on" : ""}"><circle cx="292" cy="32" r="10.5"/><path d="M289 38V26l7 3-7 3"/></g><text class="m-label" x="316" y="58" text-anchor="end">Meeting point</text>`
      + low(situation === "usual" ? "Low ground" : "Low ground: keep out");
    legend = [["in", "Way in"], ["out", "Way out"], ["free", "Step-free way out, to the meeting point"], ["meet", "Meeting point"], ["low", "Low ground, floods first"]];
    alt = `Sketch of the Garden Market. ${shut ? "The way in is closed." : "The way in is at the top."} One way out on the left and a step-free way out on the right that leads up to the meeting point. The meeting point is on high ground at the top right. The low ground by the river floods first.`;
  } else if (aud === "organizer" && role === "marcus") {
    // Event stalls: on the high side whenever staff are on watch; nothing on the low side unless it is a normal day.
    const up = situation === "usual" || situation === "samples", ghost = !up && !stop;
    const stall = (x, y, cls = "") => `<g class="m-stall ${cls}"><rect x="${x}" y="${y}" width="18" height="15" rx="3"/><path d="M${x} ${y + 5}h18"/></g>`;
    layer = counter("", "off") + `<text class="m-label" x="160" y="147" text-anchor="middle">Counter</text>`
      + `<path class="m-keep" d="M88 100H106M214 100H232M120 60V82M120 22V44"/>`
      + [14, 36, 58].map((x) => stall(x, 20, ghost ? "ghost" : "")).join("") + `<text class="m-label" x="14" y="50">${up ? "Your stalls" : stop ? "Leave the stalls" : "No stalls yet"}</text>`
      + [14, 36].map((x) => stall(x, 156, situation === "usual" ? "" : "ghost no")).join("")
      + (stop ? `<g class="m-cross"><line x1="36" y1="19" x2="54" y2="36"/><line x1="54" y1="19" x2="36" y2="36"/></g>` : "")
      + `<text class="m-label m-lowlabel" x="60" y="168">${situation === "usual" ? "Low side: fine today" : "Low ground: no stalls, no gear"}</text>`;
    legend = [["stall", "Event stalls, on the high side"], ["keep", "Keep these paths clear"], ["low", "Low ground, floods first"]];
    alt = `Sketch of the site for event setup. Event stalls go on the high side at the top left, away from the river. Keep the paths to the doors clear. ${situation === "usual" ? "The low side can be used today." : "No stalls or gear on the low ground."}`;
  } else if (aud === "organizer") {
    const packs = (n, x0, y, gap = 9) => Array.from({ length: n }, (_, i) => `<rect class="m-pack" x="${x0 + i * gap}" y="${y}" width="6" height="8" rx="1.5"/>`).join("");
    const onCounter = situation === "usual" ? packs(9, 119, 121) : situation === "samples" ? `<rect class="m-tray" x="136" y="118" width="48" height="14" rx="4"/>${packs(4, 142, 121, 10)}` : "";
    const dryFull = situation === "samples";
    layer = counter(onCounter, situation === "waiting" ? "empty" : stop || shut ? "off" : "")
      + (stop ? `<g class="m-cross"><line x1="150" y1="118" x2="170" y2="132"/><line x1="170" y1="118" x2="150" y2="132"/></g>` : "")
      + `<text class="m-label" x="160" y="147" text-anchor="middle">Counter</text>`
      + `<path class="m-keep" d="M88 100H106M214 100H232M120 60V82"/>`
      + `<rect class="m-dry${dryFull ? " on" : ""}" x="148" y="62" width="40" height="26" rx="6"/>${dryFull ? packs(3, 154, 66, 10) + packs(3, 154, 77, 10) : ""}<text class="m-label" x="194" y="79">Dry spot</text>`
      + (dryFull ? arrow(168, 90, 164, 113, "carry") : "")
      + low("Low ground: no stock here");
    legend = [["counter", situation === "samples" ? "Counter: samples on the tray" : "Counter"], ["dry", "Dry spot for stock"], ["keep", "Keep these paths clear"], ["low", "Low ground, floods first"]];
    alt = `Sketch of the Garden Market for stall setup. The counter is in the middle. The dry spot for stock is on the high side, away from the river. Keep the paths to the doors clear and put no stock on the low ground.`;
  } else {
    layer = counter() + pin(160, 100, "M", "", "lead") + `<text class="m-label" x="160" y="147" text-anchor="middle">Maya, at the counter</text>`
      + pin(38, 30, "J", "Jordan") + pin(56, 100, "G", "Guide", stop ? "on" : "") + pin(266, 100, "G", "Guide", stop ? "on" : "")
      + `<g class="m-meet on"><circle cx="292" cy="32" r="10.5"/><path d="M289 38V26l7 3-7 3"/></g><text class="m-label" x="316" y="58" text-anchor="end">Meeting point</text>`
      + (stop ? `<path class="m-route" d="M146 116C122 104 104 100 86 100"/><path class="m-route" d="M174 116C198 104 216 100 234 100"/>` : "")
      + low("Low ground: nobody goes back");
    legend = [["pin", "M  Maya, site lead"], ["pin", "J  Jordan, Evergreen staff"], ["pin", "G  Today's guide, at each way out"], ["meet", "Meeting point"]];
    alt = `Sketch of where people are. Maya is at the counter. Jordan, Evergreen staff, is at the top left. A guide stands at each way out. The meeting point is on high ground at the top right.`;
  }
  return `<figure class="sitemap" data-aud="${aud}" data-sit="${situation}"><svg viewBox="0 0 320 216" role="img" aria-label="${esc(alt)}">${base}${layer}</svg>
    <ul class="legend-chips">${legend.map(([k, t]) => `<li><i class="k k-${k}" aria-hidden="true"></i>${t}</li>`).join("")}</ul>
    <figcaption>A sketch, not to scale. Staff set the real routes each morning.</figcaption></figure>`;
}

// ---------- pieces ----------
function riverMeter(river, plain) {
  if (!river) return "";
  const { q, high } = river, frac = Math.max(0.04, Math.min(1, q / (high * 1.25)));
  const word = q >= high ? "high" : q >= high / 2 ? "rising" : "low";
  return `<div class="meter" data-river="${word}"><span class="meter-label">River now: <b>${word}</b>${plain ? "" : ` <span class="muted">${q.toFixed(1)} m³/s, high-water line ${high}</span>`}</span>
    <span class="meter-track" aria-hidden="true"><i style="--f:${frac.toFixed(3)}"></i><em></em></span><span class="meter-mark" aria-hidden="true">high water</span></div>`;
}

// The four levels a morning can sit at, in order. The ladder shows them as steps so a change reads as one step up
// or down, not a jump. Waiting and checks sit on no step.
const LADDER = ["usual", "samples", "closed", "stop"];
const LADDER_LABELS = { visitor: ["Low risk", "Some risk", "Closed", "Leave now"], other: ["Open", "Samples", "Closed", "STOP"] };
export function ladder(situation, aud) {
  const at = LADDER.indexOf(situation), labels = LADDER_LABELS[aud === "visitor" ? "visitor" : "other"];
  return `<ol class="ladder" data-at="${at}" aria-label="${at < 0 ? "Level not set yet" : `Level ${at + 1} of 4: ${labels[at]}`}">${labels.map((l, i) =>
    `<li class="${i <= at ? "on" : ""}${i === at ? " now" : ""}" style="--i:${i}"><i aria-hidden="true"></i><span>${l}</span></li>`).join("")}</ol>`
    + (at < 0 ? `<p class="ladder-note" aria-hidden="true">No level yet. Staff set it before opening.</p>` : "");
}

function hero({ situation, kicker, title, line, extra = "", aud = "staff" }) {
  return `<section class="card hero" data-tone="${TONE[situation]}">
    <span class="hero-glyph">${GLYPH[situation]}</span>
    <div class="hero-copy"><p class="hero-kicker">${kicker}</p><h2 class="hero-title">${title}</h2><p class="hero-line">${line}</p></div>
    ${ladder(situation, aud)}${extra}</section>`;
}

function chips(aud, role) {
  const roles = AUDIENCES[aud].roles;
  return `<div class="who-chips" role="radiogroup" aria-label="Show this for">${roles.map((r) =>
    `<button type="button" role="radio" aria-checked="${r === role}" data-role="${r}">${CHIP[r]}</button>`).join("")}</div>`;
}

const steps = (text) => `<ol class="bigsteps">${sentences(text).map((s, i) => `<li><span class="n" aria-hidden="true">${i + 1}</span><span>${s}</span></li>`).join("")}</ol>`;

// ---------- the screen ----------
// The days ahead, for vendors and events. Only shared once staff have recorded this morning's choice, so the
// Flood Desk score still never reaches anyone before the site lead's blind first choice.
// outlook: null (not shared yet) or [{ day: "Sunday", label: "Watch" | "Warning" | "No forecast" }, ...]
// (empty: every day in the next 3 has a forecast and none reaches Watch)
function outlookCard(outlook) {
  const risky = (outlook || []).some((d) => d.label !== "No forecast");
  const body = outlook == null
    ? `<p class="muted">Shared here once staff have checked this morning's forecast.</p>`
    : outlook.length
      ? `<ul class="outlook">${outlook.map((d) => `<li data-l="${d.label === "No forecast" ? "none" : d.label.toLowerCase()}"><b>${d.day}</b><span>${d.label}</span></li>`).join("")}</ul>
         <p class="muted small">${risky ? "A higher river risk is forecast. Plan to keep stock off the bottom shelf and the low ground. " : "Flood Desk has no forecast for these days yet. "}Staff confirm the real choice each morning.</p>`
      : `<p class="muted">No higher river risk in the next 3 days.</p>`;
  return `<section class="card"><div class="card-head"><h3>Looking ahead</h3><span class="tag">Next 3 days</span></div>${body}</section>`;
}

// state: { aud, role, situation, river: {q, high}|null, dayLabel, recorded: "7:35 a.m."|null, shown: "22% · Watch"|null, tasksLeft, outlook }
export function homeHTML(state) {
  const { aud, role, situation, river = null, dayLabel = "", recorded = null, shown = null, tasksLeft = 0, outlook = null } = state;
  const R = ROLES[role], kicker = `Garden Market${dayLabel ? ` · ${dayLabel}` : ""}`;
  const foot = `<p class="home-foot">Rehearsal only. Evergreen staff make every real announcement.</p>`;

  if (aud === "visitor") {
    const V = VISIT[situation];
    return hero({ situation, kicker, aud, title: V.title, line: V.line, extra: riverMeter(river, true) })
      + chips(aud, role)
      + `<section class="card"><div class="card-head"><h3>What to do</h3><span class="tag">${R.role}</span></div>${steps(personLine(role, situation))}</section>`
      + `<section class="card"><div class="card-head"><h3>Ways in and out</h3></div>${siteMap(aud, situation, role)}</section>`
      + `<p class="helps"><b>How this helps ${R.name}.</b> ${GROUPS.find((g) => g.role === role).helps}</p>` + foot;
  }

  if (aud === "organizer") {
    const P = SETUP[situation], E = EVENT_SETUP[situation], vendor = role === "aisha";
    const tiles = [["counter", "On the counter", P.counter], ["stock", "Your stock", P.stock], ["clear", "Keep clear", P.clear]];
    const line = vendor ? P.line : E.stalls;
    return hero({ situation, kicker, aud, title: P.title, line: recorded ? `${line} Staff chose this at ${recorded.replace(/\.$/, "")}.` : line })
      + chips(aud, role)
      + outlookCard(outlook)
      + (vendor
        ? `<section class="card"><div class="card-head"><h3>Open your stall</h3></div><ul class="tiles">${tiles.map(([k, h, t]) => `<li><span class="tile-glyph">${GLYPH[k]}</span><span><b>${h}</b>${t}</span></li>`).join("")}</ul></section>
           <section class="card"><div class="card-head"><h3>Where things go</h3></div>${siteMap(aud, situation, role)}
           <button type="button" class="btn primary wide" data-go="counter">Practise at the counter ${GLYPH.go}</button></section>`
        : `<section class="card"><div class="card-head"><h3>Set up your event</h3></div><ul class="tiles">${[["stalls", "Your stalls", E.stalls], ["stock", "Your gear", E.gear], ["guests", "Tell your guests", E.guests]].map(([k, h, t]) => `<li><span class="tile-glyph">${GLYPH[k]}</span><span><b>${h}</b>${t}</span></li>`).join("")}</ul>
           <p class="rule">Pass on only what Evergreen staff confirm.</p></section>
           <section class="card"><div class="card-head"><h3>Where things go</h3></div>${siteMap(aud, situation, role)}</section>`)
      + `<p class="helps"><b>How this helps ${R.name}.</b> ${GROUPS.find((g) => g.role === role).helps}</p>` + foot;
  }

  const T = STAFF[situation], isLead = role === "maya";
  const action = situation === "waiting" && isLead ? `<button type="button" class="btn primary wide" data-go="forecast">Record the opening choice ${GLYPH.go}</button>` : "";
  const facts = [recorded ? `Recorded ${recorded}` : null, shown ? `Flood Desk: ${shown}` : null].filter(Boolean);
  const urgent = situation === "stop" ? 2 : situation === "closed" ? 1 : 0;
  return hero({ situation, kicker, aud, title: T.title, line: T[role],
      extra: (facts.length ? `<ul class="facts">${facts.map((f) => `<li>${f}</li>`).join("")}</ul>` : "") + riverMeter(river, false) + action })
    + chips(aud, role)
    + `<section class="card"><div class="card-head"><h3>Who to go to</h3></div><ul class="contacts">${CONTACTS.map((c, i) => {
        const who = c.role ? ROLES[c.role] : null, me = c.role === role;
        return `<li class="${i === urgent && situation !== "waiting" && situation !== "usual" && situation !== "samples" ? "now" : ""}"><span class="need">${c.need}</span>
          <span class="avatar sm" aria-hidden="true">${who ? who.name[0] : c.initial}</span>
          <span class="person"><b>${who ? who.name : c.name}${me ? ` <em class="you">You</em>` : ""}</b><small>${c.why}</small></span></li>`; }).join("")}</ul></section>`
    + `<section class="card"><div class="card-head"><h3>Where people are</h3></div>${siteMap(aud, situation, role)}
       <button type="button" class="btn quiet wide" data-go="tasks">Full checklist${tasksLeft ? ` <span class="pill-n">${tasksLeft} left</span>` : ""} ${GLYPH.go}</button></section>` + foot;
}

export function homeEmpty(aud) {
  return `<section class="card hero" data-tone="idle"><span class="hero-glyph">${GLYPH.waiting}</span>
    <div class="hero-copy"><p class="hero-kicker">Garden Market</p><h2 class="hero-title">${aud === "visitor" ? "Ask staff" : "No live data"}</h2>
    <p class="hero-line">${aud === "visitor" ? "Staff at the entrance know if the market is open." : "Use official information and the site check, then press refresh."}</p></div></section>`;
}
