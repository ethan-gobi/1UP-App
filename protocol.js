// Opening protocol: who does what at each level, built around one decision before the market opens.
// Maya (site lead) checks the official alert status and the site first, records her choice, then looks at
// Flood Desk. Everyone else's tasks hang off her decision. The app shows these roles for rehearsal only:
// Evergreen staff control real announcements and directions.
// The pilot tests a lift-off display on the existing counter and an immediate sale. It does not assume a
// venue, a van, deliveries or off-site stock.

export const ROLES = {
  maya: { name: "Maya", role: "Site lead", short: "Staff",
    needs: ["One opening decision, written down before the gates open", "Official alerts and a site check first, Flood Desk second", "Nobody near the low ground once she calls STOP", "A quick, calm return to normal"] },
  aisha: { name: "Aisha", role: "Garden Market vendor", short: "Vendor",
    needs: ["Know the decision before loading the counter", "Keep selling with fewer packets exposed"] },
  marcus: { name: "Marcus", role: "Event organizer", short: "Events",
    needs: ["Relay only closures staff have confirmed", "One clear message for guests"] },
  daniel: { name: "Daniel", role: "Visitor with kids", short: "Visitor",
    needs: ["Browse, buy a packet or leave, no pressure", "Clear directions if staff call STOP"] },
};

export const LEVELS = {
  normal: { label: "Normal", summary: "River-flow risk score under 15%. Open as usual unless the official status or site check says otherwise." },
  watch: { label: "Watch", summary: "Score at 15% or more. Staff check the site. Opening with samples is the likely choice." },
  warning: { label: "Warning", summary: "Score at 30% or more. Staff choose between opening with samples and closing." },
  flood: { label: "Flood", summary: "The river is at or above the high-water line now. Maya calls STOP." },
  recovery: { label: "Recovery", summary: "Water is down. Staff check the site before normal opening." },
  unknown: { label: "Forecast unavailable", summary: "Flood Desk has no usable forecast. Decide from official information and the site check." },
};

// Each task: [when, text].
export const TASKS = {
  normal: {
    maya: [["Before opening", "Check the official alert status and walk the site. Record your choice, then reveal Flood Desk and record it again."],
      ["Before opening", "Name today's designated guide and check the exit route."],
      ["Fri", "Check the tray, the liner and the counter surface. Log any marks."]],
    aisha: [["Setup", "Normal layout on the existing counter unless Maya chooses otherwise."],
      ["Close", "Count packets sold and shoppers who bought nothing."]],
    marcus: [["Daily", "Note today's site decision on event bookings. Pass on only what staff confirm."]],
    daniel: [["Visit", "Browse, buy a packet or just look."]],
  },
  watch: {
    maya: [["Before opening", "Official status first, then the site check: lower lot, drains, exit route. Record your choice before revealing Flood Desk."],
      ["Before opening", "If you open with samples, approve a nearby dry spot for Aisha's stock, or tell her there is none."],
      ["Every 2 h", "Check the official status and the river gauge card. Call STOP if conditions worsen."]],
    aisha: [["Setup", "One sample of each variety on the counter, the tray on its liner, a gap from the brick."],
      ["Orders", "Fill orders from the dry spot staff approved. No spot? Bring less stock and tell shoppers what is available."]],
    marcus: [["Today", "The site is open. Do not announce anything staff have not confirmed."]],
    daniel: [["Visit", "Samples are on the counter. Ask for a packet, or leave empty-handed."]],
  },
  warning: {
    maya: [["Before opening", "After the official status and the site check, choose: open with samples, or close. Write down the reason."],
      ["Before opening", "Name the designated guide and check today's exit route."],
      ["Any time", "If conditions worsen, call STOP."]],
    aisha: [["Setup", "Samples only, if Maya opens. Keep drains and exits clear."],
      ["STOP", "Stop handling stock. Leave it where it is."]],
    marcus: [["Today", "Wait for staff confirmation before relaying any closure."]],
    daniel: [["Visit", "Follow staff directions on site."]],
  },
  flood: {
    maya: [["Now", "Call STOP. Stock stays where it is. Nobody goes back for it."],
      ["Now", "The designated guide speaks to visitors and leads them toward the exit staff checked today."],
      ["Then", "Confirm the closure to Marcus. Evergreen staff control real announcements."]],
    aisha: [["Now", "Stop handling stock and step away from the counter. Follow the guide."]],
    marcus: [["After staff confirm", "Relay the staff-confirmed closure to guests. Nothing before."]],
    daniel: [["Now", "Follow the guide to the exit."]],
  },
  recovery: {
    maya: [["Day 1", "Walk the site with facilities before anyone returns. Check the counter surface and log any marks."],
      ["Day 1", "Add the river reading and what actually happened at the shop to each recent morning in the log."],
      ["Day 2", "Decide with staff when to open as usual again."]],
    aisha: [["Day 2", "Count stock and note anything lost."]],
    marcus: [["Day 2", "Relay the reopening only once staff confirm it."]],
    daniel: [["Before a trip", "Check the site status."]],
  },
  unknown: {
    maya: [["Before opening", "Flood Desk has no usable forecast this morning. Decide from the official alert status and the site check alone, and log it."],
      ["Every 2 h", "Check the official status and the river gauge directly."]],
    aisha: [["Setup", "Wait for Maya's decision before loading the counter."]],
    marcus: [["Today", "Pass on only what staff confirm."]],
    daniel: [["Visit", "Follow staff directions on site."]],
  },
};

// The level for a day, from the model's river-flow risk score and the live river.
export function levelFor(p, tiers, { riverHigh = false, recovering = false } = {}) {
  if (riverHigh) return "flood";
  if (recovering) return "recovery";
  if (p == null) return "unknown";
  if (p >= tiers.warning) return "warning";
  if (p >= tiers.watch) return "watch";
  return "normal";
}
