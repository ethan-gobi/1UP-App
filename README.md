# Yellow Zone Flood Warning App

The flood warning app for the Evergreen Brick Works Yellow Zone pilot (1UP): one opening decision for the Garden Market, a samples-only counter and a staff-led STOP.

- Simple plan: [docs/PLAN-SIMPLE.md](docs/PLAN-SIMPLE.md)
- Detailed plan: [docs/PLAN-DETAILED.md](docs/PLAN-DETAILED.md)

## The app

[`app/`](app/README.md) is the Brick Works Flood Desk. Its first screen is one opening decision for the Garden Market: the official alert status, a site check, the river gauge and Flood Desk's river-flow risk score, with both of Maya's choices recorded. It also rehearses the samples-only counter and a staff-led STOP. Static, free to host. Demo guide: [docs/OPENING-DECISION.md](docs/OPENING-DECISION.md).

```
python -m http.server 8000 -d app
```

Open <http://localhost:8000/?scenario=watch-dry&reset>. Tests: `node --test tests/`.

[`model/`](model/README.md) explains how the forecast was built and tested, including the 75% humidity rule.
