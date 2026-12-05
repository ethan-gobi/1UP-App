# Brick Works Flood Desk (app)

A static web app. No build step, no server, no keys. Host the `app/` folder anywhere free (Vercel with the root `vercel.json`, GitHub Pages, Netlify). On your computer: `python -m http.server 8000 -d app` (or `npx serve app`) and open the printed address. Add `?scenario=watch-dry&reset` for a simulated rehearsal morning that needs no internet. See [docs/OPENING-DECISION.md](../docs/OPENING-DECISION.md) for the demo.

## Three groups

The switch at the top picks who is looking. Each group gets its own colour, its own tabs and its own **Today** screen, and sees nothing that belongs to another group. Open a group directly with `?group=organizer`, `?group=visitor` or `?group=staff` (or `?role=marcus` and so on).

- **Organizer** (Aisha the vendor, Marcus the event organizer): how to open the stall today and where things go. Three lines (counter, stock, keep clear, or for events: stalls, gear, what to tell guests) and a sketch of the site. Tabs: Today, Counter, For You (beta).
- **Visitor** (parent with kids, senior, wheelchair user, someone learning English, group leader): whether there is risk today, what to do, and the ways in and out, including the step-free one. Tabs: Today, For You (beta), Feedback (beta).
- **Staff** (Maya the site lead, Jordan from Evergreen): the opening choice, who to go to for what, and where people are. Tabs: Today, Opening, Roles, Counter, Accuracy, Feedback (beta).

The Today screens follow Maya's recorded choice, a STOP called at the counter and the measured river. They never show the Flood Desk score before Maya has recorded her first choice. `home.js` builds them from `protocol.js`.

## Screens

- **Opening** (main): one decision before the Garden Market opens. The time in Toronto, the official alert status with its source and issue time (entered by hand, and marked as such), the river gauge on its own card, a site check, and Flood Desk's river-flow risk score, hidden until Maya records her first choice. She records open as usual, open with samples or close, reveals Flood Desk, and records the choice again with a reason. River reading and shop outcome are added later. Below: the 10-day strip, the live gauge and the next 48 hours.
- **Roles**: what each person does at each level. "Viewing as" covers the site lead (Maya), the vendor (Aisha), the event organizer (Marcus), Evergreen staff (Jordan), a camp or school group leader (Priya), and visitors: a parent with young kids (Daniel), a senior (Rose), a wheelchair user (Sam) and someone still learning English (Lin). **Everyone the market serves** shows what each group sees and does on a normal morning, a watch morning and when selling stops, in short plain sentences that work without a phone. Rehearsal only; Evergreen staff make every real announcement.
- **Counter**: the lift-off display on the existing counter, a sale on the spot, an unavailable dry spot, a shopper who buys nothing, and a staff-led STOP with zero handling after it.
- **Accuracy**: held-out scores, the humidity-rule test, the morning decision log with its counts, a 30-day check against the river and a forecast log.

**Replay July 2024 storm** reloads the app with the forecast issued the day before 16 July 2024. Forecast gaps show "forecast unavailable" instead of falling back to the rain that fell.

## Beta screens

- **For You** (`beta.js`): vendors post what their stall is selling today (name, item, price, kind, a line and an optional photo, shrunk to 640 px). Visitors scroll the feed, pick the kinds they like and save posts; picked and saved kinds come first. Six example posts are marked "Example".
- **Feedback**: visitors rate their Evergreen Brick Works visit, say what they came for, whether they heard about the river in time, the best part and one change. Staff see the average, the share told in time, the top reasons and the latest answers, and can download a CSV.

Both are marked Beta and keep everything in this browser (localStorage). Nothing is sent to Evergreen or to other phones yet.

## Live data (all free, CORS-enabled)

| What | Source |
|---|---|
| Hourly forecast and the last 35 days | Open-Meteo forecast API |
| Measured daily rain | Environment Canada climate stations Toronto City, North York, Pearson (`api.weather.gc.ca`) |
| River flow every 5 minutes | Water Survey of Canada real-time gauge 02HC024 Don River at Todmorden (`api.weather.gc.ca`) |

## Files

`app.js` screens and charts · `flood-model.js` the model (shared with training) · `model.json` fitted weights and alert levels · `forecast-merge.js` forecast/observation merge, coverage and staleness checks · `decisions.js` the two-decision log · `protocol.js` tasks by level and person, and the groups the market serves · `counter.js` and `counter-logic.js` the counter rehearsal · `scenarios.js` simulated mornings. Tests: `node --test tests/`.
