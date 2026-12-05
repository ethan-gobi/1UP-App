// Counter rehearsal screen: the existing counter, a lift-off display, an immediate sale and a staff-led STOP.
// One screen with a card per person so a watcher can see who does what. State lives in this browser only.
import { VARIETIES, TOTAL, setup, exposed, sellable, available, visit, stop, handle } from "./counter-logic.js";
import { CHOICES } from "./decisions.js";

const KEY = "fd-counter";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const write = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };

export function mountCounter({ panel, say, todayChoice, script = null, onChange = null }) {
  let role = "maya";
  let s = read();
  let relayed = false, confirmed = false;

  // Rehearsal shortcut for simulated mornings (?counter=setup,buy,leave,stop,confirm,relay): runs the same
  // rules a person would trigger by pressing the buttons, once today's choice is known.
  let pending = script && script.length ? script : null;
  function runScript() {
    const choice = todayChoice();
    if (!pending || !choice) return;
    let reserveOk = true;
    for (const step of pending) {
      if (step === "nodryspot") reserveOk = false;
      else if (step === "setup") s = setup({ mode: choice, reserveOk });
      else if (step === "buy" && s) s = visit(s, { buy: [available(s)[0]] }).s;
      else if (step === "leave" && s) s = visit(s, {}).s;
      else if (step === "stop" && s) s = stop(s);
      else if (step === "grab" && s) s = handle(s).s;
      else if (step === "confirm") confirmed = true;
      else if (step === "relay" && confirmed) relayed = true;
    }
    pending = null; write(s);
  }

  const save = (n, msg) => { s = n; write(s); if (msg) say(msg); draw(); if (onChange) onChange(); };

  function draw() {
    const choice = todayChoice();
    const mode = s?.mode;
    const is = (r) => (role === r ? " me" : "");
    const stopped = s?.phase === "stopped";
    const opts = VARIETIES.map((v) => `<option ${s && !available(s).includes(v) ? "disabled" : ""}>${v}</option>`).join("");
    panel.innerHTML = `
      <div class="ctr-grid">
        <section class="ctr card${is("maya")}" aria-label="Maya, site lead">
          <p class="who-tag">Maya · site lead</p>
          <p class="small">Today's recorded choice: <b>${choice ? CHOICES[choice] : "not recorded yet (Forecast screen)"}</b></p>
          <label class="inline"><input type="checkbox" id="reserveOk" ${s ? (s.reserveOk ? "checked" : "") : "checked"}> A nearby dry spot is approved for stock today</label>
          <div class="row">
            <button class="btn primary" id="setup" type="button">${s ? "Reset and set up again" : "Set up the counter"}</button>
            <button class="btn stop" id="stopBtn" type="button" ${!s || s.phase !== "open" ? "disabled" : ""}>Call STOP</button>
          </div>
          ${stopped ? `<div class="stopbox"><b>STOP called.</b> Stock stays where it is. The designated guide speaks to visitors and leads them toward the exit staff checked today.
            <div class="row"><button class="btn quiet" id="confirm" type="button" ${confirmed ? "disabled" : ""}>${confirmed ? "Closure confirmed to Marcus" : "Confirm closure to Marcus"}</button></div></div>` : ""}
        </section>
        <section class="ctr card${is("aisha")}" aria-label="Aisha, vendor">
          <p class="who-tag">Aisha · vendor</p>
          ${!s ? `<p class="muted">Waiting for Maya to set up.</p>` : s.phase === "closed" ? `<p>Closed today. Nothing goes on the counter.</p>` : `
          <ul class="ctr-stats">
            <li><strong>${exposed(s)}</strong><span>packets on the counter${mode === "samples" && s.reserveOk ? " (samples)" : ""}</span></li>
            <li><strong>${mode === "samples" && s.reserveOk ? sellable(s) : "–"}</strong><span>in the approved dry spot</span></li>
            <li><strong>${s.sales.length}</strong><span>sold</span></li>
          </ul>
          ${mode === "samples" && !s.reserveOk ? `<p class="banner soft">No dry spot today: Aisha brought less stock. One packet of each variety came today, sold straight from the counter. Sign: "Today: only what you see here."</p>` : ""}
          <p class="muted small">${mode === "usual" ? `Normal layout: all ${TOTAL} packets on the counter.` : `${s.reserveOk ? "One sample of each variety" : "One packet of each variety"} on the tray, on a loose liner, with a gap from the brick.`}</p>`}
        </section>
        <section class="ctr card${is("daniel")}" aria-label="Daniel, visitor">
          <p class="who-tag">Daniel · visitor with kids</p>
          <div class="row"><label class="field">Packet <select id="variety">${opts}</select></label>
            <button class="btn primary" id="buy" type="button" ${!s || s.phase !== "open" || !available(s).length ? "disabled" : ""}>Buy one</button>
            <button class="btn quiet" id="leave" type="button" ${!s || s.phase !== "open" ? "disabled" : ""}>Leave without buying</button></div>
          <p class="muted small">${s ? `${s.browsers.length} shoppers so far, ${s.browsers.filter((n) => n === 0).length} bought nothing. Buying nothing counts.` : ""}</p>
          ${stopped ? `<button class="btn quiet" id="grab" type="button">Try to grab stock after STOP</button>` : ""}
        </section>
        <section class="ctr card${is("marcus")}" aria-label="Marcus, event organizer">
          <p class="who-tag">Marcus · event organizer</p>
          <button class="btn quiet" id="relay" type="button" ${confirmed && !relayed ? "" : "disabled"}>Relay the staff-confirmed closure</button>
          <p class="muted small">${relayed ? "Relayed: “Evergreen staff have closed the Garden Market for today. Please follow staff directions.”" : confirmed ? "Staff confirmed. Relay it now." : "Only after Maya confirms. Evergreen staff control real announcements."}</p>
        </section>
      </div>
      ${s ? `<p class="note">At STOP: <b>${s.exposedAtStop ?? "–"}</b> packets exposed (target 10 or fewer, normal layout exposes ${TOTAL}). Handling after STOP: <b>0</b>${s.blockedAfterStop ? ` (${s.blockedAfterStop} attempt${s.blockedAfterStop > 1 ? "s" : ""} refused)` : ""}. Packets bought per shopper: ${s.browsers.join(", ") || "none yet"}.</p>` : ""}`;

    const el = (id) => panel.querySelector(`#${id}`);
    el("setup").onclick = () => {
      const m = choice || "samples"; confirmed = relayed = false;
      save(setup({ mode: m, reserveOk: el("reserveOk").checked }), m === "close" ? "Closed today: nothing set up." : `Counter set up: ${CHOICES[m]}.`);
    };
    el("stopBtn").onclick = () => save(stop(s), "STOP. Stock stays where it is.");
    if (el("confirm")) el("confirm").onclick = () => { confirmed = true; say("Closure confirmed to Marcus."); draw(); };
    el("buy").onclick = () => { const r = visit(s, { buy: [el("variety").value] }); r.error ? say(r.error) : save(r.s, `Sold one ${r.got[0]} packet.`); };
    el("leave").onclick = () => { const r = visit(s, {}); r.error ? say(r.error) : save(r.s, "Shopper left without buying. Counted."); };
    if (el("grab")) el("grab").onclick = () => { const r = handle(s); save(r.s, r.error); };
    el("relay").onclick = () => { relayed = true; say("Closure relayed to guests."); draw(); };
  }

  addEventListener("storage", (e) => { if (e.key === KEY) { s = read(); draw(); if (onChange) onChange(); } });
  draw();
  // stopped(): the site lead has called STOP at the counter. The Today screens follow it.
  return { update(_level, r) { role = r; runScript(); draw(); }, stopped: () => s?.phase === "stopped" };
}
