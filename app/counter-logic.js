// Counter rehearsal rules, kept pure so tests can check them.
// The pilot tests a lift-off display on the existing counter and an immediate sale. No venue, van,
// delivery or off-site stock is assumed. Stock is the same 40 packets in every run.

export const VARIETIES = ["Tomato", "Basil", "Bean", "Pea", "Kale", "Lettuce", "Squash", "Sunflower"];
export const PER_VARIETY = 5; // 8 varieties x 5 = 40 packets
export const TOTAL = VARIETIES.length * PER_VARIETY;

const each = (n) => Object.fromEntries(VARIETIES.map((v) => [v, n]));
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// mode: "usual" | "samples" | "close". reserveOk: staff approved a nearby dry spot for stock today.
export function setup({ mode, reserveOk = true }) {
  const s = { mode, reserveOk, phase: mode === "close" ? "closed" : "open", counter: each(0), reserve: each(0), samples: each(0),
    sales: [], browsers: [], blockedAfterStop: 0, exposedAtStop: null };
  if (mode === "usual") s.counter = each(PER_VARIETY);
  if (mode === "samples") {
    if (reserveOk) { s.samples = each(1); s.reserve = each(PER_VARIETY - 1); } // one display sample per variety; orders come from the dry spot
    else s.counter = each(1); // no dry spot: bring less stock (one packet per variety, sold from the counter) and tell shoppers what is available
  }
  return s;
}

// Sellable packets plus samples sitting on the counter, the ones exposed if water arrives.
export const exposed = (s) => sum(s.counter) + sum(s.samples);
export const sellable = (s) => sum(s.counter) + sum(s.reserve);
export const available = (s) => VARIETIES.filter((v) => s.counter[v] + s.reserve[v] > 0);

// One shopper's visit. Buying nothing is a valid visit and is counted.
export function visit(s, { buy = [] } = {}) {
  if (s.phase !== "open") return { s, error: s.phase === "stopped" ? "STOP is in effect. No handling." : "The counter is closed today." };
  const n = { ...s, counter: { ...s.counter }, reserve: { ...s.reserve }, sales: [...s.sales], browsers: [...s.browsers] };
  const got = [];
  for (const v of buy) {
    if (n.reserve[v] > 0) { n.reserve[v]--; got.push(v); } // filled from the approved dry spot
    else if (n.counter[v] > 0) { n.counter[v]--; got.push(v); }
  }
  n.sales.push(...got);
  n.browsers.push(got.length);
  return { s: n, got };
}

export function stop(s) {
  if (s.phase === "stopped") return s;
  return { ...s, phase: "stopped", exposedAtStop: exposed(s) };
}

// Any attempt to handle stock after STOP is refused and counted, so the drill can show zero handling.
export function handle(s) {
  if (s.phase === "stopped") return { s: { ...s, blockedAfterStop: s.blockedAfterStop + 1 }, error: "STOP is in effect. Stock stays where it is." };
  return { s };
}

export function summary(s) {
  return { exposed: exposed(s), exposedAtStop: s.exposedAtStop, sold: s.sales.length, browsers: s.browsers.length,
    boughtNothing: s.browsers.filter((n) => n === 0).length, spendPerBrowser: s.browsers.slice(), handledAfterStop: 0 };
}
