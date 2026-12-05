# Flood forecast: how it was built and how good it is

## The question

Will the Don River at Todmorden (Water Survey of Canada gauge 02HC024, just upstream of the Brick Works) average **20 m³/s or more today or tomorrow**? That happened on 178 days from 2000 to 2023, about 7 days a year. The July 2013 flood averaged 53 m³/s.

Official daily flows stop at the end of 2023, so that is where labelled history ends.

## Data (free, no keys)

- **Rain:** daily totals from Environment Canada stations Toronto City (6158355), North York (615S001) and Pearson (6158733, then 6158731), averaged.
- **Other weather:** Open-Meteo historical archive (ERA5) at 43.75 N, 79.37 W, the middle of the Don watershed: hourly humidity, rain intensity, temperature, pressure, snow depth.
- **River:** Water Survey of Canada daily mean discharge, 02HC024.

The first version used grid rain only. It missed most summer floods because the grid smooths out cloudbursts: it shows 12 mm on 8 July 2013, when Pearson measured 126 mm. Switching to station rain fixed most of that.

## Model

Logistic regression, 15 inputs: rain today and tomorrow, rain the two days before, the three-day rain total (yesterday, today and tomorrow, square-rooted; added 1 Dec 2026, see "Honest evaluation"), a fading total of past rain (0.85 per day, a stand-in for soil saturation), heaviest hourly rain, snowmelt, warmth, peak humidity, hours above 80% humidity, humidity in the 5 hours before the heaviest rain, pressure swing, and season. Soil-moisture fields were tried and dropped because archive and live-forecast soil values sit on different scales.

Trained on 2000 to 2015. Alert levels chosen on 2016 to 2019. Scored once on 2020 to 2023, which the model never saw. The shipped weights in `app/model.json` are refit on 2000 to 2023.

## Results on 2020 to 2023 (20 high-water events)

First run, 14-input model, rain that actually fell. Superseded by "Honest evaluation" below.

| Alert level | Events flagged a day ahead | Flagged by the day itself | False-alarm days a year |
|---|---|---|---|
| Watch (15%) | 16 of 20 | 20 of 20 | 13.3 |
| Warning (30%) | 13 of 20 | 18 of 20 | 5.3 |

AUC 0.963. Day-by-day accuracy 97.7% at the best single cut-off (35%), but a "never warn" rule gets 97.0%, so plain accuracy flatters any model here. Event counts are the honest measure.

Training used the rain that actually fell the next day, as if the forecast were perfect. In daily use the model depends on Open-Meteo's rain forecast, so expect somewhat worse, especially for summer thunderstorms.

Adding yesterday's river flow raised AUC to 0.970 but did not catch more events at Watch or Warning, so the app ships the weather-only model and shows the live gauge on its own card.

## Honest evaluation (1 December 2026)

The table above is one test on 20 events, with the rain that actually fell standing in for tomorrow's forecast. Both make it look better than daily use. This check asks how good the model really is, and whether one change makes it better, without tuning on the 20 events. Run it with `node model/honest-eval.mjs`.

**How it was kept honest.** All choices were made with leave-one-year-out testing on 2000-2019: each year is scored by a model trained on the other 19, which gives 131 events instead of 20. Only after the change was frozen were two sealed periods scored, once: 2020-2023 (the 20 events above) and 1990-1999 (69 events no earlier work had touched). The Watch line stayed at 15% throughout, and changes were compared at the same false-alarm rate, because lowering the bar catches more events by raising more false alarms.

**The change.** One new input, the square root of the three-day rain total. The old inputs take the log of each day's rain separately, so a storm that splits across midnight looked smaller than it was. Other ideas tested and dropped because they did not help: two-day totals, 3-hour rain bursts, rain on snow, frozen ground, temperature, yesterday's river flow, grid rain, and a boosted-tree model.

Watch (15%), events flagged a day ahead, with the rain that actually fell:

| Test | Old model | New model |
|---|---|---|
| 2000-2019, leave one year out | 91 of 131 (69%), 16.8 false-alarm days/yr | **104 of 131 (79%)**, 14.3/yr |
| Same, at a matched 13 false-alarm days a year | 87 of 131 | **103 of 131** |
| Sealed 2020-2023 (trained 2000-2019) | 17 of 20, 13.0/yr | **17 of 20**, 11.0/yr |
| Sealed 1990-1999 (trained 2000-2019) | 36 of 69 (52%), 12.3/yr | **48 of 69 (70%)**, 11.4/yr |
| Warning (30%), sealed 2020-2023 | 12 of 20 | **14 of 20** |

On the 20 deck events the new model scores the same 17 of 20, with two fewer false-alarm days a year. The old model also scores 17 now, not 16, because Environment Canada has revised some of its rain and flow records since the first run; one event flipped with no change to the model. Trained on 2000-2015 as in the original split, the new model happens to catch 19 of 20, but trained on four more years it catches 17. A two-event swing from the training window alone shows that 20 events cannot separate 17 from 19, so **19 of 20 is not a number to quote**. The steady result is about 4 events in 5 a day ahead, across 220 events in three separate periods.

**With real forecasts.** Open-Meteo keeps the forecasts it issued from 2024 on. Official river flows stop at 2023, so high water for 2024-2026 comes from TRCA's Todmorden level gauge: a daily mean of 78.09 m matches 20 m³/s on 2016-2019 (2 wrong days of about 1,400), and rebuilds 19 of the 20 events of 2020-2023 on the right day. 22 events, January 2024 to November 2026, shipped weights:

| Rain fed to the model for today and tomorrow | Old model | New model |
|---|---|---|
| Station rain that actually fell | 18 of 22 ahead | 21 of 22 ahead |
| Weather-model grid rain that actually fell | 13 of 22 | 12 of 22 |
| **Real forecast**, tomorrow issued about a day before | 10 of 22 ahead, 20 by the day, 15.5/yr | **11 of 22 ahead, 18 by the day, 17.3/yr** |
| Real forecast, tomorrow issued about two days before | 8 of 22 | 10 of 22 |
| **Average of four weather models** (Canada GEM, US GFS, ECMWF, German ICON), tomorrow issued about a day before | 15 of 22 ahead, 22 by the day, 18.7/yr | **15 of 22 ahead, 20 by the day, 14.8/yr** |

The app now uses that four-model average for today onward. The average was chosen before it was scored, as the standard way to combine forecasts; the single best model was not picked from this table, and the four-model average beat the single default forecast in each of 2024, 2025 and 2026 on its own. With it, the model flags about 2 in 3 high-water events a full day ahead and about 9 in 10 by the day itself. With the single default forecast it was about half.

Further inputs tried on 2000-2019 after this and dropped, because none moved the leave-one-year-out score by more than one event: station snow on the ground, snow loss, yesterday's high temperature, rain on snow, other soil-wetness decay rates (0.7, 0.9, 0.95), 30-day rain, and season-by-rain terms. A neighbourhood maximum of forecast rain over nine nearby points caught 18 of 22 but raised false alarms to 41 days a year, so it was not used. Most of the loss comes before forecast error: grid rain that really fell already drops the score to 12 or 13 of 22, because a weather model spreads a cloudburst over a wide square while the station gauges catch it. A model trained on grid rain did no better (11 of 22). The next gain would come from better rain inputs for today and tomorrow, such as radar nowcasts or the TRCA rain gauges for the same day, not from more model tuning.

## The 75% humidity rule

Same test period, same question (high water today or tomorrow, 44 such days):

| Rule | Caught | False alarms | Days right |
|---|---|---|---|
| Humidity over 75% | 44 of 44 | 1,255 | 14.0% |
| Humidity over 80% | 44 of 44 | 1,145 | 21.6% |
| Over 75% in the 5 h before the heaviest rain | 37 of 44 | 336 | 76.5% |
| 20 mm of rain or more | 14 of 44 | 12 | 97.1% |
| This model at 35% | 27 of 44 | 16 | 97.7% |

Humidity passed 75% on 89% of all days from 2000 to 2023. It catches every flood because it is almost always on. A model trained on humidity alone (AUC 0.81) flags only 7 of 20 events a day ahead, with 44 false-alarm days a year. Humidity just before rain carries a little signal, so the model keeps it as an input, but rain does the real work.

## After 2023

Checked by hand with measured rain: the day before the 16 July 2024 flood scored 95% (Warning). The day before 17 August 2024 scored 28% (Watch). The day before 2 September 2026 scored 16% (Watch, just over the line).

## Limits

- A daily average can stay under 20 m³/s while a short peak still floods the low ground. The live gauge card shows 5-minute readings for that reason.
- The model works by day, so it cannot promise an exact 5-hour lead. The hourly chart and the live gauge cover the last hours.
- The rain forecast is the weakest link: with real forecasts the day-ahead catch falls to about 2 in 3 using four averaged models, and about half with one (see "Honest evaluation").

## Retrain

`node model/train.mjs` (Node 18+, open internet). It downloads the data, prints the scores, and rewrites `app/model.json` and `model/results.json`.
