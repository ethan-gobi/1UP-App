# The opening decision: demo guide

One decision a Garden Market worker can use before opening. Someone watching for 30 seconds should be able to point to the app, the counter and the exit and say who does what.

## Run it

From a clean checkout of `claude/opening-decision`:

```
python -m http.server 8000 -d app
```

Then open <http://localhost:8000/?scenario=watch-dry&reset>. (`npx serve app` also works.) The rehearsal mornings need no internet. Live data and the July 2024 replay do.

`reset` clears the counter rehearsal and simulated mornings saved in this browser; real mornings are never deleted. `stale` makes a simulated morning's data 5 hours old to show the stale-data warning. `record=usual,samples` pre-records both choices for a simulated morning (used for the screenshots). Every simulated morning shows a dashed **SIMULATED** banner, and its log rows are tagged "Simulated".

| Rehearsal | Link | What it exercises |
|---|---|---|
| Ordinary morning | `?scenario=ordinary&reset` | No message, dry week, score under 1%. Open as usual. |
| Watch that stays dry ("Showers on wet ground" in the app, so the name does not give away the score) | `?scenario=watch-dry&reset` | Water Safety statement, score 19% (Watch). Choice changes to samples; enter "stayed dry" later to see an unnecessary setup counted. |
| Staff-led STOP | `?scenario=stop&reset` | Flood Watch issued 6:10 a.m., score 97% (Warning), river 13 m³/s and rising. Maya opens with samples; later, on the Counter screen, she calls STOP, confirms to Marcus, and Marcus relays. |
| Forecast missing | `?scenario=no-forecast&reset` | Rain forecast missing from noon. The app shows "Forecast unavailable", no score, no drivers, and marks the gaps in the 48-hour chart. |
| Stale data | `?scenario=ordinary&reset&stale` | Data 5 hours old: the warning sends staff back to official information and the site check. |

On the **Counter** screen: untick "A nearby dry spot is approved" for the unavailable-reserve case, and press "Leave without buying" for a shopper who buys nothing.

## The three moments

| Moment | Who | In the app |
|---|---|---|
| Before opening | **Maya, site lead** | Opening screen: time in Toronto, official alert status with its source and issue time (marked when entered by hand), the river gauge on its own card, and Flood Desk hidden. She ticks the site check and records **open as usual, open with samples or close**. Then she reveals Flood Desk and records the choice again with a one-line reason. |
| Open with samples | **Aisha, vendor**; **Daniel, visitor with kids** | Counter screen: one sample of each variety on the existing counter, orders filled from the dry spot staff approved. No spot: she brings one packet per variety and tells shoppers what is there. Daniel can buy a packet or leave with nothing. |
| Conditions worsen | **Maya**; the designated guide; **Marcus, event organizer** | Maya calls STOP. Stock stays where it is; handling is refused and counted. The guide leads visitors toward the exit checked that day. Marcus can relay the closure only after Maya confirms it. Evergreen staff control real announcements and directions. |

## Everyone the market serves

The Roles screen has a card for every group, with what they see and do at three moments. Pick a moment, or let the app pick the one today's level belongs to. "Viewing as" switches to any of these people.

| Group | Person | A normal morning | A watch morning | When selling stops |
|---|---|---|---|---|
| Site lead | Maya | Checks alerts and the site, records the choice | Usually opens with samples, names a guide, checks a step-free exit | Stops all selling, tells Evergreen staff |
| Vendors | Aisha | Normal counter | One sample of each kind; orders from the approved dry spot | Steps away from the counter, follows the guide |
| Families with young kids | Daniel | Browse and buy | Point at a sample, or just look | Hold hands, follow the guide, leave the shopping |
| Seniors | Rose | Browse and buy, large-print signs | Ask for a packet, a seat is near the counter | A guide walks at her pace |
| People with mobility needs | Sam | Step-free route as usual | Samples at seated reach, step-free exit checked | The guide takes the step-free exit |
| People still learning English | Lin | Point at what you want | Point, show how many with your fingers | Follow the person in the vest and the arrow |
| Camp and school groups | Priya | Visit as booked, one meeting point | Told the market is open with samples | Count the group, follow Evergreen staff |
| Event organizers | Marcus | Note the decision on bookings | Pass on only what staff confirm | Pass on the closure only after Evergreen staff confirm |
| Evergreen staff | Jordan | Hears the opening choice | Knows which exit was checked | Makes the real announcement, decides when people return |

Visitor lines are short (14 words or fewer per sentence, 8 or fewer for Lin) and never need a phone, an app or a QR code. Tests in `tests/groups.test.mjs` hold the app to that.

## The model in one sentence

Our model uses 15 weather inputs to estimate whether daily average flow at Todmorden will reach 20 m³/s today or tomorrow, and a **river-flow risk score** of 15% triggers our Watch and a staff check. It is not the chance of water reaching the shop.

**Evidence today.** Chosen with leave-one-year-out testing on 2000–2019, then scored once on 2020–2023. Watch flagged 17 of 20 events a day ahead, missed 3 at that lead time, and gave 11.0 false-alarm days a year. That test used the rain that actually fell the following day, so it is a best case. With the real forecasts issued at the time (four weather models averaged), Watch flagged 15 of 22 high-water events in 2024–2026 a day ahead and 20 of 22 by the day, with 14.8 false-alarm days a year. Future accuracy and any added warning time are questions for the pilot.

## Fair test: two decisions for the same morning

1. Record what official messages and the site check alone would lead staff to do. This is locked once saved.
2. Reveal Flood Desk (it is blurred on every screen until step 1 is saved). The forecast is saved exactly as shown. Record the choice again and why.
3. Later, in separate fields: the river's daily mean and what actually happened at the shop. These can be filled in on any later day from the log on the Accuracy screen.

Log quiet mornings as well as storms. The Accuracy screen counts real and simulated mornings separately, and counts useful earlier changes (more cautious and water came), missed events (water came and the final choice was open as usual) and unnecessary setup (more cautious on a dry day). If the app's data are more than 3 hours old it shows the timestamp and points staff back to official information and the site check.

**No hindsight in the replay.** From the decision day on, the July 2024 replay uses only the forecast issued the day before. A missing forecast hour stays missing and the day shows "forecast unavailable"; observed rain is kept separately for the outcome comparison (`app/forecast-merge.js`, `tests/replay.test.mjs`). The previous-day forecast archive has no snow depth, so the last value observed before the morning is carried forward and the app says so.

## Classroom trial targets (targets, not results)

Twelve shoppers try both layouts, six starting with each. Reset the same 40 packets, varieties, prices and pretend spending money every time. Buying nothing counts.

- At a matched STOP, **10 or fewer** sellable packets exposed when the normal setup exposes 40
- The same scripted orders filled
- Median handoff no more than **30 seconds** slower
- **Zero** handling after STOP
- Spending per browser recorded, including zero purchases

If official alerts and an ordinary bin do just as well, we recommend the simpler setup.

## Heritage

The tray sits on a site-approved existing counter, on a loose non-marking liner, with a gap from the brick. Staff check the surface before and after and keep drains and exits clear. The benefit: fewer goods in the path of water and no drilling or scuffing of historic surfaces. An ordinary bin is a fair comparison.

## Budget and timing

- Classroom comparison: **CAD $2,422.46** (the first ask)
- Paid site trial adds **$9,459.13**: $3,807.36 for 72 coding hours, $2,891.16 data and field research, $1,765.54 supervision, participation, transit and payroll costs, $135.15 for 40 real packets with a checkout allowance, and $859.92 field contingency (10%). Both stages: **$11,881.59**.
- A further year of upkeep adds **$5,486.23**, for **$17,367.82** in total.
- The $100,000 competition cap is not our request. Free site access is a planning assumption.

Month 1: site walk and baseline. Months 2–3: shopper trial and dry STOP drill. Months 4–11, subject to site approval and funding: timestamped morning decisions, data checks, staff training and a seasonal review of false alarms and misses. Month 12: decision with staff and vendors. Any revised model is tested on later unseen dates before staff use it. If the year has few high-water events, we report the count and what can actually be learned.

## Screenshots

Both show Saturday 13 June, 7:30 a.m. Toronto time, simulated "Showers on wet ground" morning (the Watch that stays dry).

- [`demo/opening-decision.png`](demo/opening-decision.png): Before opening, Maya sees the official status, the river gauge and the site check; Flood Desk stays hidden until she records her first choice.
- [`demo/two-choices.png`](demo/two-choices.png): The same morning, both choices kept: open as usual from the official status and site check, then open with samples after Flood Desk showed a 19% Watch.
