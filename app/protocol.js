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
  daniel: { name: "Daniel", role: "Parent with young kids", short: "Family",
    needs: ["Browse, buy a packet or leave, no pressure", "Keep the kids together and know where to go", "Clear directions from a person, not a phone"] },
  rose: { name: "Rose", role: "Senior visitor", short: "Senior",
    needs: ["Large, clear print", "Time to walk at her own pace", "A place to sit while waiting"] },
  sam: { name: "Sam", role: "Visitor who uses a wheelchair", short: "Access",
    needs: ["A step-free route that staff checked this morning", "Samples within reach from a seat", "A guide who goes at his pace"] },
  lin: { name: "Lin", role: "Visitor still learning English", short: "Language",
    needs: ["Short words and pictures", "Pointing at a sample works", "Follow a person and an arrow sign"] },
  priya: { name: "Priya", role: "Day camp or school group leader", short: "Groups",
    needs: ["Know early if the market is open", "A head count and one meeting point", "Hear closures from Evergreen staff"] },
  jordan: { name: "Jordan", role: "Evergreen staff, site operations", short: "Evergreen",
    needs: ["Hear Maya's decision before the gates open", "Make every real announcement", "Decide when people can come back"] },
};

// The groups the Garden Market serves, and what each sees and does at three moments of a market day.
// Visitor lines are short and plain so they can be read aloud, printed large or pointed at.
// Nobody needs a phone: every visitor line works from a person, a printed card or a sign.
export const MOMENTS = {
  normal: "A normal morning",
  watch: "A watch morning",
  stopped: "When selling stops",
};

export const GROUPS = [
  { role: "maya", group: "Garden Market site lead",
    normal: "Checks official alerts and the site. Records the choice. Opens as usual.",
    watch: "Checks the site again. Usually opens with samples. Names a guide and checks a step-free exit.",
    stopped: "Stops all selling. Tells Evergreen staff. Nobody goes back for stock.",
    helps: "Two-step decision record, official status first, Flood Desk second." },
  { role: "aisha", group: "Vendors",
    normal: "Normal counter. Counts sales and shoppers who buy nothing.",
    watch: "One sample of each kind on the counter. Fills orders from a dry spot staff approved.",
    stopped: "Stops handling stock. Steps away from the counter. Follows the guide.",
    helps: "Knows the decision before loading the counter, so there is no repacking." },
  { role: "daniel", group: "Families with young kids",
    normal: "Browse and buy as usual.",
    watch: "Point at a sample. The vendor hands you a packet. You can also just look.",
    stopped: "Hold your children's hands. Follow the guide to the exit. Leave your shopping.",
    helps: "A person leads the way. Buying nothing is fine." },
  { role: "rose", group: "Seniors",
    normal: "Browse and buy as usual.",
    watch: "Samples are on the counter. Ask for a packet. A seat is near the counter.",
    stopped: "Walk at your own pace. A guide walks with you. Nobody will rush you.",
    helps: "Large-print signs. The guide waits for slower walkers." },
  { role: "sam", group: "People with mobility needs",
    normal: "Step-free route to the counter, as usual.",
    watch: "Samples sit at seated reach. Staff checked the step-free exit this morning.",
    stopped: "The guide takes the step-free exit. Ask staff if you need help.",
    helps: "The site lead names a step-free exit at the morning briefing." },
  { role: "lin", group: "People still learning English",
    normal: "Browse and buy as usual.",
    watch: "Point at a sample. Show how many with your fingers.",
    stopped: "Follow the person in the vest. Follow the arrow. Leave your shopping.",
    helps: "Picture signs and short words. A person and an arrow show the way." },
  { role: "priya", group: "Camp and school groups",
    normal: "Visit as booked.",
    watch: "Staff tell you the market is open with samples. Keep your group together.",
    stopped: "Count your group. Follow Evergreen staff to the meeting point.",
    helps: "Group leaders hear the morning decision when they arrive." },
  { role: "marcus", group: "Event organizers",
    normal: "Note today's site decision on bookings.",
    watch: "Tell guests only what Evergreen staff confirm.",
    stopped: "Pass on the closure only after Evergreen staff confirm it.",
    helps: "One confirmed message to pass on, never a guess." },
  { role: "jordan", group: "Evergreen staff",
    normal: "Hears the market's opening choice.",
    watch: "Knows the market opened with samples and which exit was checked.",
    stopped: "Makes the real announcement. Sends staff to guide visitors. Decides when people return.",
    helps: "Evergreen staff stay in charge of every real announcement." },
];

// Which of the three moments a level belongs to. Recovery has no moment: the site is not open yet.
export function momentFor(level) {
  if (level === "flood") return "stopped";
  if (level === "watch" || level === "warning" || level === "unknown") return "watch";
  if (level === "normal") return "normal";
  return null;
}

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
    rose: [["Visit", "Browse and buy as usual. Signs are in large print."]],
    sam: [["Visit", "Step-free route to the counter, as usual."]],
    lin: [["Visit", "Browse. Point at what you want."]],
    priya: [["Arrival", "Visit as booked. Agree one meeting point with your group."]],
    jordan: [["Before opening", "Hear the market's opening choice from Maya."]],
  },
  watch: {
    maya: [["Before opening", "Official status first, then the site check: lower lot, drains, exit route. Record your choice before revealing Flood Desk."],
      ["Before opening", "If you open with samples, approve a nearby dry spot for Aisha's stock, or tell her there is none."],
      ["Every 2 h", "Check the official status and the river gauge card. Call STOP if conditions worsen."]],
    aisha: [["Setup", "One sample of each variety on the counter, the tray on its liner, a gap from the brick."],
      ["Orders", "Fill orders from the dry spot staff approved. No spot? Bring less stock and tell shoppers what is available."]],
    marcus: [["Today", "The site is open. Do not announce anything staff have not confirmed."]],
    daniel: [["Visit", "Samples are on the counter. Ask for a packet, or leave empty-handed."]],
    rose: [["Visit", "Samples are on the counter. Ask for a packet. A seat is near the counter."]],
    sam: [["Visit", "Samples sit at seated reach. Staff checked the step-free exit this morning."]],
    lin: [["Visit", "Point at a sample. Show how many with your fingers."]],
    priya: [["Arrival", "Staff tell you the market is open with samples. Keep your group together."]],
    jordan: [["Before opening", "Hear Maya's choice and which step-free exit she checked."],
      ["Any time", "Watch official alerts. You make any real announcement."]],
  },
  warning: {
    maya: [["Before opening", "After the official status and the site check, choose: open with samples, or close. Write down the reason."],
      ["Before opening", "Name the designated guide and check today's exit route."],
      ["Any time", "If conditions worsen, call STOP."]],
    aisha: [["Setup", "Samples only, if Maya opens. Keep drains and exits clear."],
      ["STOP", "Stop handling stock. Leave it where it is."]],
    marcus: [["Today", "Wait for staff confirmation before relaying any closure."]],
    daniel: [["Visit", "Follow staff directions on site."]],
    rose: [["Visit", "Follow staff directions. Ask for a seat if you need one."]],
    sam: [["Visit", "Staff checked the step-free exit. Ask staff if you need help."]],
    lin: [["Visit", "Follow the person in the vest."]],
    priya: [["Arrival", "Ask staff if the market is open. Keep your group together."]],
    jordan: [["Before opening", "Hear Maya's choice: samples or closed."],
      ["Any time", "Be ready to make the closure announcement and send guides."]],
  },
  flood: {
    maya: [["Now", "Call STOP. Stock stays where it is. Nobody goes back for it."],
      ["Now", "The designated guide speaks to visitors and leads them toward the exit staff checked today."],
      ["Then", "Confirm the closure to Marcus. Evergreen staff control real announcements."]],
    aisha: [["Now", "Stop handling stock and step away from the counter. Follow the guide."]],
    marcus: [["After staff confirm", "Relay the staff-confirmed closure to guests. Nothing before."]],
    daniel: [["Now", "Follow the guide to the exit."]],
    rose: [["Now", "Walk at your own pace. A guide walks with you."]],
    sam: [["Now", "The guide takes the step-free exit. Staff can help."]],
    lin: [["Now", "Follow the person in the vest. Follow the arrow."]],
    priya: [["Now", "Count your group. Follow Evergreen staff to the meeting point."]],
    jordan: [["Now", "Make the real closure announcement. Send staff to guide visitors."],
      ["Then", "Confirm the closure to Marcus and camp leaders."]],
  },
  recovery: {
    maya: [["Day 1", "Walk the site with facilities before anyone returns. Check the counter surface and log any marks."],
      ["Day 1", "Add the river reading and what actually happened at the shop to each recent morning in the log."],
      ["Day 2", "Decide with staff when to open as usual again."]],
    aisha: [["Day 2", "Count stock and note anything lost."]],
    marcus: [["Day 2", "Relay the reopening only once staff confirm it."]],
    daniel: [["Before a trip", "Check the site status."]],
    rose: [["Before a trip", "Check the site status, or call ahead."]],
    sam: [["Before a trip", "Check that the step-free route is open again."]],
    lin: [["Before a trip", "Look for the open sign."]],
    priya: [["Before a trip", "Check with Evergreen staff before bringing the group."]],
    jordan: [["Day 2", "Decide with facilities when people can come back. Announce the reopening."]],
  },
  unknown: {
    maya: [["Before opening", "Flood Desk has no usable forecast this morning. Decide from the official alert status and the site check alone, and log it."],
      ["Every 2 h", "Check the official status and the river gauge directly."]],
    aisha: [["Setup", "Wait for Maya's decision before loading the counter."]],
    marcus: [["Today", "Pass on only what staff confirm."]],
    daniel: [["Visit", "Follow staff directions on site."]],
    rose: [["Visit", "Follow staff directions on site."]],
    sam: [["Visit", "Ask staff which exit is step-free today."]],
    lin: [["Visit", "Follow the person in the vest."]],
    priya: [["Arrival", "Ask staff if the market is open."]],
    jordan: [["Before opening", "Hear Maya's choice. You make any real announcement."]],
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
