# Prompt for Codex: what the Flood Desk app does

*Written from the code on `claude/demographic-views` (app/) and `claude/opening-decision` (docs/), 30 Nov 2026. Paste everything below the line into Codex.*

---

You are helping MMHS Team 3 describe **Flood Desk**, a web app for the Garden Market at Evergreen Brick Works (Building 14, beside the Don River). Use only the facts below. If something isn't listed, say you don't know. Don't invent features.

**What it is.** A static web app with no server, no accounts and no keys. It runs in any browser, on a phone or laptop. Everything a person records stays in that browser on that device. Evergreen staff make every real announcement and decision. The app supports one decision before the market opens and logs it.

**Free live data it reads**
- Hourly weather forecast and the last 35 days: Open-Meteo.
- Measured daily rain: Environment Canada stations Toronto City, North York and Pearson.
- River flow every 5 minutes: Water Survey of Canada gauge 02HC024, Don River at Todmorden.
- Official alert status (TRCA flood messages) is **typed in by staff**, with its issue time, and marked as entered by hand.

**The score.** A logistic regression with 15 weather inputs: rain today and tomorrow (the average of four weather models), rain on the two days before, the three-day rain total, a fading total of past rain (0.85 a day, for soaked ground), heaviest hourly rain, snowmelt, warmth, peak humidity, hours above 80% humidity, humidity in the 5 hours before the heaviest rain, pressure swing and season. It estimates whether the Don at Todmorden will **average 20 m³/s or more today or tomorrow**. It is a river-flow risk score. It is **not** the chance of water reaching the shop.

**Levels**
- Normal: under 15%.
- **Watch: 15% or more.** Staff check the site. Opening with samples is the likely choice.
- Warning: 30% or more. Staff choose between samples and closing.
- Flood: the live river is at or above the high-water line. Maya calls STOP.
- Recovery: water is down, staff check the site before normal opening.
- Forecast unavailable: no score is shown. Staff decide from official information and the site.

**Four screens**
1. **Opening.** Toronto time, the official alert card, the river gauge card, a four-item site check (lower lot and path dry, drains clear, exit route checked and guide named, counter surface and liner checked) and the Flood Desk score, which is **hidden and blurred** until the first choice is saved. Below it: the score dial with its main drivers, a 10-day strip, the live gauge chart and the next 48 hours.
2. **Roles.** What each person does at each level, with a "Viewing as" switch, plus a table of what every group sees and does on a normal morning, a watch morning and when selling stops.
3. **Counter.** A rehearsal with 40 seed packets (8 varieties, 5 each): normal display, samples display (one of each variety, orders filled from a staff-approved dry spot), no dry spot (bring one packet per variety), a shopper who buys nothing, and a staff-led STOP. After STOP, handling stock is refused and counted.
4. **Accuracy.** Test results, the humidity-rule comparison, a 30-day check of the model against the river, the morning decision log with its counts, a forecast log, and method and limits.

**The two-choice morning (the fair test)**
1. Maya, the site lead, records **open as usual, open with samples, or close** from the official status and site check alone. This locks.
2. She reveals Flood Desk. The forecast is saved exactly as shown.
3. She records the choice again with a one-line reason. This locks too.
4. Later, in separate fields: the river's daily mean and whether the shop stayed dry or water reached the low ground.

The log counts real and simulated mornings separately. It counts quiet mornings, changed choices, useful earlier changes (more cautious, and water came), unnecessary setups (more cautious on a dry day) and missed events (water came and the final choice was open as usual).

**People in the app**
Maya (site lead), Aisha (vendor), Marcus (event organizer), Jordan (Evergreen staff), Priya (camp or school group leader), and visitors Daniel (parent with young kids), Rose (senior), Sam (wheelchair user) and Lin (still learning English). Visitor instructions are short sentences and never need a phone, an app or a QR code.

**When selling stops.** Maya calls STOP. Stock stays where it is and nobody goes back for it. A named guide leads visitors to the exit staff checked that morning, including a step-free one. Jordan makes the real announcement. Marcus relays the closure only after staff confirm it.

**Rehearsals and replay.** Four made-up mornings need no internet and show a SIMULATED banner: an ordinary morning, showers on wet ground (score 19%, a Watch that stays dry), a staff-led STOP (score 97%, river rising) and a missing forecast. A July 2024 storm replay uses only the forecast issued the day before. If the data are more than 3 hours old, the app shows a warning and points staff back to official information.

**Evidence and limits**
- Inputs chosen with leave-one-year-out testing on 2000–2019, then tested once on 2020–2023 (20 high-flow events).
- Watch flagged 17 of 20 a day ahead, missed 3, and gave 11.0 false-alarm days a year. Warning flagged 14 of 20 a day ahead, 18 by the day.
- With the real forecasts issued at the time, 2024–2026: Watch flagged 15 of 22 a day ahead, 20 of 22 by the day, 14.8 false-alarm days a year.
- That test used the rain that actually fell the next day, so it is a best case. Real forecasts miss some summer cloudbursts.
- The model works by day. A short peak can flood low ground while the daily average stays under 20 m³/s, which is why the live gauge has its own card.
- No field results exist yet. Whether Flood Desk changes useful decisions is what the pilot tests.

**Never claim:** lives saved; that Flood Desk showed a 29% or 7 a.m. Watch on 16 July 2024; that it was ahead of TRCA; or that it predicts water at the shop.
