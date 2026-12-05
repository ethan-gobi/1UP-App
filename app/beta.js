// Beta screens: the vendor "For You" feed and the Evergreen Brick Works feedback page.
// Both keep everything in this browser (localStorage), like the rest of the Flood Desk. Nothing is sent anywhere.

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
// Unlike the app's store.set this reports a failed save (a full or private-mode store), so a lost post is never silent.
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const ago = (t) => {
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- For You feed ----------
export const KINDS = {
  produce: { label: "Fresh produce", hue: "#2fb32d" },
  baked: { label: "Baked goods", hue: "#e8741a" },
  plants: { label: "Plants & seeds", hue: "#0c9a6f" },
  pantry: { label: "Honey & pantry", hue: "#d99a00" },
  ready: { label: "Ready to eat", hue: "#d4243c" },
  craft: { label: "Crafts", hue: "#5a54d6" },
};
const H = 3600000;
// Example posts so the feed is never empty on a fresh device. Marked "Example" on screen.
const EXAMPLES = [
  { id: "ex1", stall: "Aisha's Seed Table", item: "Heirloom tomato seeds", price: "$4 a packet", kind: "plants", note: "Six kinds, all saved from last summer's garden. Ask for the yellow pear ones.", ago: 0.6 },
  { id: "ex2", stall: "Don Valley Bakehouse", item: "Sourdough loaves", price: "$9", kind: "baked", note: "Baked at 5 this morning. Rye and seeded today.", ago: 1.2 },
  { id: "ex3", stall: "Hollow Hive Honey", item: "Wildflower honey", price: "$12 a jar", kind: "pantry", note: "From hives 20 minutes north of the Brick Works. Free tasting spoons.", ago: 2.5 },
  { id: "ex4", stall: "Ravine Greens", item: "Salad mix and pea shoots", price: "$6 a bag", kind: "produce", note: "Picked yesterday evening. Bring a bag and save 50¢.", ago: 3.1 },
  { id: "ex5", stall: "Kiln Street Tacos", item: "Mushroom tacos", price: "3 for $12", kind: "ready", note: "Ontario oyster mushrooms. Lunch from 11.", ago: 4.4 },
  { id: "ex6", stall: "Brick & Clay", item: "Hand-thrown mugs", price: "$28", kind: "craft", note: "Glazed in river blue. Each one is a little different.", ago: 6 },
].map((p) => ({ ...p, at: Date.now() - p.ago * H, example: true }));

const ICON = {
  plants: '<path d="M12 21v-8"/><path d="M12 13c0-4 3-7 7-7 0 4-3 7-7 7z"/><path d="M12 15c0-3-2.5-5.5-6-5.5 0 3 2.5 5.5 6 5.5z"/>',
  baked: '<path d="M4 13c0-4 3.6-7 8-7s8 3 8 7v5H4z"/><path d="M9 9l1 3M14 9l-1 3"/>',
  pantry: '<path d="M8 4h8v3l2 3v10H6V10l2-3z"/><path d="M6 13h12"/>',
  produce: '<circle cx="12" cy="14" r="6"/><path d="M12 8c0-2 1-4 3-4"/>',
  ready: '<path d="M4 15c0-4 3.6-7 8-7s8 3 8 7z"/><path d="M3 15h18"/>',
  craft: '<path d="M7 6h10l-1 13H8z"/><path d="M17 9h2a2 2 0 0 1 0 4h-2"/>',
};

// Shrinks a photo to at most 640 px across so a post fits in the browser's storage.
function shrink(file) {
  return new Promise((ok, fail) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 640 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error("not an image")); };
    img.src = url;
  });
}

export function mountFeed({ panel, say }) {
  let aud = "visitor", filter = "all";
  const posts = () => read("fd-feed", []);
  const likes = () => read("fd-feed-likes", {});
  const interests = () => read("fd-feed-interests", []);

  // "For you": kinds the visitor picked or liked come first, then the newest.
  function ranked() {
    const want = new Set(interests()), liked = likes(), all = [...posts(), ...EXAMPLES];
    const affinity = {};
    for (const p of all) if (liked[p.id]) affinity[p.kind] = (affinity[p.kind] || 0) + 1;
    const score = (p) => (want.has(p.kind) ? 10 : 0) + (affinity[p.kind] || 0) * 3 + (liked[p.id] ? 1 : 0) - (Date.now() - p.at) / (12 * H);
    return all.filter((p) => filter === "all" || liked[p.id]).sort((a, b) => score(b) - score(a));
  }

  function card(p, mine) {
    const k = KINDS[p.kind] || KINDS.produce, on = !!likes()[p.id];
    const pic = p.photo ? `<img src="${esc(p.photo)}" alt="${esc(p.item)} at ${esc(p.stall)}">`
      : `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[p.kind] || ICON.produce}</svg>`;
    return `<article class="post" style="--k:${k.hue}">
      <div class="post-pic${p.photo ? " photo" : ""}">${pic}<span class="tag post-kind">${esc(k.label)}</span>${p.example ? '<span class="tag post-ex">Example</span>' : ""}</div>
      <div class="post-body">
        <p class="post-stall">${esc(p.stall)} · <span class="muted">${ago(p.at)}</span></p>
        <h4>${esc(p.item)}</h4>
        ${p.price ? `<p class="post-price">${esc(p.price)}</p>` : ""}
        ${p.note ? `<p class="muted small">${esc(p.note)}</p>` : ""}
        <div class="post-actions">
          <button type="button" class="btn quiet like" data-like="${esc(p.id)}" aria-pressed="${on}" aria-label="${on ? "Saved" : "Save"} ${esc(p.item)}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>${on ? "Saved" : "Save"}</button>
          ${mine ? `<button type="button" class="btn quiet" data-del="${esc(p.id)}">Remove</button>` : ""}
        </div>
      </div></article>`;
  }

  function render(a) {
    if (a) aud = a;
    const vendor = aud === "organizer" || aud === "staff", want = new Set(interests());
    // Vendors see their own posts first; visitors get the For You order.
    const list = vendor ? ranked().sort((a, b) => !!a.example - !!b.example) : ranked();
    panel.innerHTML = `
      <div class="card beta-head">
        <div class="card-head"><h3>What's at the market today</h3><span class="tag beta">Beta</span></div>
        <p class="muted">${vendor ? "Post what your stall is selling today. Visitors see it in their For You feed, with the kinds they like first." : "Scroll what vendors are selling today. Pick what you like and the feed puts it first."}</p>
        <p class="note">Beta: posts and saves stay in this browser. They are not sent to Evergreen or to other phones yet.</p>
      </div>
      ${vendor ? `<form class="card compose" id="feedForm" novalidate>
        <div class="card-head"><h3>New post</h3><span class="tag beta">Beta</span></div>
        <div class="fgrid">
          <label>Stall name<input name="stall" required maxlength="40" autocomplete="organization" placeholder="Aisha's Seed Table"></label>
          <label>What you're selling<input name="item" required maxlength="60" placeholder="Heirloom tomato seeds"></label>
          <label>Price<input name="price" maxlength="24" placeholder="$4 a packet"></label>
          <label>Kind<select name="kind">${Object.entries(KINDS).map(([v, k]) => `<option value="${v}">${k.label}</option>`).join("")}</select></label>
          <label class="span2">A line for shoppers<textarea name="note" rows="2" maxlength="160" placeholder="Six kinds today. Ask for the yellow pear ones."></textarea></label>
          <label class="span2 file">Photo (optional)<input name="photo" type="file" accept="image/*"></label>
        </div>
        <p class="form-msg muted small" id="feedMsg" role="status"></p>
        <button class="btn primary" type="submit">Post to the feed</button>
      </form>` : ""}
      <div class="card">
        <div class="card-head"><h3>For you</h3><p class="muted small">${list.length} post${list.length === 1 ? "" : "s"}</p></div>
        ${vendor ? "" : `<fieldset class="chips"><legend class="small muted">I like</legend>${Object.entries(KINDS).map(([v, k]) => `<button type="button" data-want="${v}" aria-pressed="${want.has(v)}">${k.label}</button>`).join("")}</fieldset>`}
        <div class="seg feed-filter" role="radiogroup" aria-label="Show">
          ${[["all", "Everything"], ["saved", "Saved"]].map(([v, l]) => `<button type="button" role="radio" data-f="${v}" aria-checked="${filter === v}">${l}</button>`).join("")}
        </div>
        <div class="feed">${list.length ? list.map((p) => card(p, vendor && !p.example)).join("") : '<p class="muted">Nothing here yet.</p>'}</div>
      </div>`;
    wire();
  }

  function wire() {
    panel.querySelectorAll("[data-like]").forEach((b) => (b.onclick = () => { const l = likes(); l[b.dataset.like] = !l[b.dataset.like]; write("fd-feed-likes", l); render(); }));
    panel.querySelectorAll("[data-want]").forEach((b) => (b.onclick = () => {
      const w = new Set(interests()); w.has(b.dataset.want) ? w.delete(b.dataset.want) : w.add(b.dataset.want);
      write("fd-feed-interests", [...w]); render();
    }));
    panel.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { filter = b.dataset.f; render(); }));
    panel.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => { write("fd-feed", posts().filter((p) => p.id !== b.dataset.del)); say("Post removed."); render(); }));
    const f = panel.querySelector("#feedForm"); if (!f) return;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f)), msg = panel.querySelector("#feedMsg");
      if (!d.stall.trim() || !d.item.trim()) { msg.textContent = "Add your stall name and what you're selling."; return; }
      const post = { id: uid(), stall: d.stall.trim(), item: d.item.trim(), price: d.price.trim(), kind: d.kind, note: d.note.trim(), at: Date.now() };
      let photoNote = "";
      if (d.photo && d.photo.size) { try { post.photo = await shrink(d.photo); } catch { photoNote = " The photo couldn't be read, so it was left off."; } }
      let saved = write("fd-feed", [post, ...posts()]);
      if (!saved && post.photo) { delete post.photo; saved = write("fd-feed", [post, ...posts()]); photoNote = " The photo was too big for this browser, so it was left off."; }
      if (!saved) { msg.textContent = "This browser couldn't save the post (storage is full or private mode is on)."; return; }
      filter = "all"; say(`Posted.${photoNote}`); render();
    };
  }
  return { render };
}

// ---------- Evergreen Brick Works feedback ----------
const FACES = ["Not good", "Could be better", "Okay", "Good", "Loved it"];
const CAME_FOR = ["Garden Market", "Trails and the quarry", "Kids' activities", "Café", "An event", "Just visiting"];
const RIVER = { yes: "Yes", some: "Somewhat", no: "No" };
const EX_FEEDBACK = [
  { id: "fx1", rating: 5, came: ["Garden Market", "Café"], best: "The bread stall and the seed table. Easy to find everything.", change: "More benches near the market.", river: "yes", at: Date.now() - 20 * H },
  { id: "fx2", rating: 4, came: ["Trails and the quarry", "Kids' activities"], best: "Kids loved the pond walk.", change: "Signs to the step-free exit were hard to spot.", river: "some", at: Date.now() - 30 * H },
  { id: "fx3", rating: 4, came: ["Garden Market"], best: "Staff told us early that the low lot was closed. No surprises.", change: "", river: "yes", at: Date.now() - 52 * H },
].map((f) => ({ ...f, example: true }));

export function mountFeedback({ panel, say }) {
  let aud = "visitor", draft = { rating: 0, came: [] }, sent = false;
  const entries = () => read("fd-feedback", []);

  function summary() {
    const all = [...entries(), ...EX_FEEDBACK].sort((a, b) => b.at - a.at), n = all.length;
    const avg = n ? all.reduce((s, f) => s + f.rating, 0) / n : 0;
    const counts = Object.fromEntries(CAME_FOR.map((c) => [c, all.filter((f) => f.came.includes(c)).length]));
    const top = Object.entries(counts).filter(([, v]) => v).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const informed = all.filter((f) => f.river === "yes").length;
    return `<div class="card">
      <div class="card-head"><h3>What visitors are saying</h3><span class="tag beta">Beta</span></div>
      <div class="scores fb-scores">
        <div><strong>${avg.toFixed(1)}<small> / 5</small></strong><span>average visit rating from ${n} response${n === 1 ? "" : "s"}</span></div>
        <div><strong>${n ? Math.round((informed / n) * 100) : 0}%</strong><span>felt told about the river in time</span></div>
        <div><strong>${top.length ? esc(top[0][0]) : "–"}</strong><span>most common reason to come${top.length > 1 ? `, then ${top.slice(1).map(([c]) => esc(c)).join(" and ")}` : ""}</span></div>
      </div>
      <ul class="fb-list">${all.slice(0, aud === "staff" ? 20 : 4).map((f) => `<li>
        <p><span class="stars" aria-label="${f.rating} of 5">${"★".repeat(f.rating)}${"☆".repeat(5 - f.rating)}</span> <span class="muted small">${ago(f.at)} · ${f.came.map(esc).join(", ") || "No reason given"}</span>${f.example ? ' <span class="tag post-ex">Example</span>' : ""}</p>
        ${f.best ? `<p><b>Best part:</b> ${esc(f.best)}</p>` : ""}${f.change ? `<p><b>Change:</b> ${esc(f.change)}</p>` : ""}</li>`).join("")}</ul>
      ${aud === "staff" ? '<button type="button" class="btn quiet" id="fbExport">Download responses (CSV)</button>' : ""}
    </div>`;
  }

  function form() {
    if (sent) return `<div class="card fb-thanks"><div class="card-head"><h3>Thank you!</h3><span class="tag beta">Beta</span></div>
      <p class="muted">Your feedback is saved on this device for the Evergreen Brick Works team.</p>
      <button type="button" class="btn quiet" id="fbAgain">Send another</button></div>`;
    return `<form class="card fb-form" id="fbForm" novalidate>
      <div class="card-head"><h3>How was your visit to Evergreen Brick Works?</h3><span class="tag beta">Beta</span></div>
      <div class="faces" role="radiogroup" aria-label="Rate your visit">${FACES.map((l, i) => `<button type="button" role="radio" data-r="${i + 1}" aria-checked="${draft.rating === i + 1}" aria-label="${i + 1} of 5, ${l}">
        <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><circle cx="14" cy="16" r="2"/><circle cx="26" cy="16" r="2"/><path d="M12 ${28 - i * 1.2}q8 ${(i - 2) * 3} 16 0"/></svg><span>${l}</span></button>`).join("")}</div>
      <fieldset class="chips"><legend class="small muted">What did you come for?</legend>${CAME_FOR.map((c) => `<button type="button" data-c="${esc(c)}" aria-pressed="${draft.came.includes(c)}">${esc(c)}</button>`).join("")}</fieldset>
      <fieldset class="chips"><legend class="small muted">Did you hear about the river and any closed areas in time?</legend>${Object.entries(RIVER).map(([v, l]) => `<button type="button" role="radio" data-river="${v}" aria-checked="${draft.river === v}">${l}</button>`).join("")}</fieldset>
      <div class="fgrid">
        <label class="span2">Best part of your visit<textarea name="best" rows="2" maxlength="300"></textarea></label>
        <label class="span2">One thing we should change<textarea name="change" rows="2" maxlength="300"></textarea></label>
      </div>
      <p class="muted small">Please don't include your name, phone or email. Beta: answers stay in this browser for now.</p>
      <p class="form-msg muted small" id="fbMsg" role="status"></p>
      <button class="btn primary" type="submit">Send feedback</button>
    </form>`;
  }

  function render(a) {
    if (a) aud = a;
    panel.innerHTML = (aud === "staff" ? "" : form()) + summary();
    wire();
  }

  function wire() {
    const keep = () => { const f = panel.querySelector("#fbForm"); if (f) { draft.best = f.best.value; draft.change = f.change.value; } };
    const restore = () => { const f = panel.querySelector("#fbForm"); if (f) { f.best.value = draft.best || ""; f.change.value = draft.change || ""; } };
    const redo = () => { keep(); render(); restore(); };
    panel.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => { draft.rating = +b.dataset.r; redo(); }));
    panel.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { const c = b.dataset.c; draft.came = draft.came.includes(c) ? draft.came.filter((x) => x !== c) : [...draft.came, c]; redo(); }));
    panel.querySelectorAll("[data-river]").forEach((b) => (b.onclick = () => { draft.river = b.dataset.river; redo(); }));
    const again = panel.querySelector("#fbAgain"); if (again) again.onclick = () => { sent = false; render(); };
    const exp = panel.querySelector("#fbExport");
    if (exp) exp.onclick = () => {
      const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
      const rows = [["when", "rating", "came for", "heard about river", "best part", "change"], ...entries().map((f) => [new Date(f.at).toISOString(), f.rating, f.came.join("; "), RIVER[f.river] || "", f.best, f.change])];
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(q).join(",")).join("\n")], { type: "text/csv" }));
      a.download = "brick-works-feedback.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    const f = panel.querySelector("#fbForm"); if (!f) return;
    f.onsubmit = (e) => {
      e.preventDefault(); keep();
      if (!draft.rating) { panel.querySelector("#fbMsg").textContent = "Pick a face to rate your visit first."; return; }
      const entry = { id: uid(), rating: draft.rating, came: draft.came, river: draft.river || null, best: (draft.best || "").trim(), change: (draft.change || "").trim(), at: Date.now() };
      if (!write("fd-feedback", [entry, ...entries()])) { panel.querySelector("#fbMsg").textContent = "This browser couldn't save your feedback (storage is full or private mode is on)."; return; }
      draft = { rating: 0, came: [] }; sent = true; say("Thanks, feedback saved."); render(); scrollTo({ top: 0, behavior: "smooth" });
    };
  }
  return { render };
}
