# Brick Works Flood Desk (app)

A static web app. No build step, no server, no keys. Host the `app/` folder anywhere free (Vercel with the root `vercel.json`, GitHub Pages, Netlify). On your computer: `python -m http.server 8000 -d app` (or `npx serve app`) and open the printed address. Add `?scenario=watch-dry&reset` for a simulated rehearsal morning that needs no internet. See [docs/OPENING-DECISION.md](../docs/OPENING-DECISION.md) for the demo.

## Screens

- **Opening** (main): one decision before the Garden Market opens. The time in Toronto, the official alert status with its source and issue time (entered by hand, and marked as such), the river gauge on its own card, a site check, and Flood Desk's river-flow risk score, hidden until Maya records her first choice. She records open as usual, open with samples or close, reveals Flood Desk, and records the choice again with a reason. River reading and shop outcome are added later. Below: the 10-day strip, the live gauge and the next 48 hours.
- **Roles**: what Maya, Aisha, Marcus and Daniel do at each level, including STOP. Rehearsal only; Evergreen staff control real announcements and directions.
- **Counter**: the lift-off display on the existing counter, a sale on the spot, an unavailable dry spot, a shopper who buys nothing, and a staff-led STOP with zero handling after it.
- **Accuracy**: held-out scores, the humidity-rule test, the morning decision log with its counts, a 30-day check against the river and a forecast log.

**Replay July 2024 storm** reloads the app with the forecast issued the day before 16 July 2024. Forecast gaps show "forecast unavailable" instead of falling back to the rain that fell.

## Live data (all free, CORS-enabled)

| What | Source |
|---|---|
| Hourly forecast and the last 35 days | Open-Meteo forecast API |
| Measured daily rain | Environment Canada climate stations Toronto City, North York, Pearson (`api.weather.gc.ca`) |
| River flow every 5 minutes | Water Survey of Canada real-time gauge 02HC024 Don River at Todmorden (`api.weather.gc.ca`) |

## Files

`app.js` screens and charts · `flood-model.js` the model (shared with training) · `model.json` fitted weights and alert levels · `forecast-merge.js` forecast/observation merge, coverage and staleness checks · `decisions.js` the two-decision log · `protocol.js` tasks by level and person · `counter.js` and `counter-logic.js` the counter rehearsal · `scenarios.js` simulated mornings. Tests: `node --test tests/`.
