# Media Index: case study

I turned eleven years of my own media and training data into one static site: every Apple Music play, every Strava workout and the songs that played during it, my watch log and my Goodreads shelves.

## The question

Streaming apps show a yearly recap. I wanted the row-level answer: what do I actually listen to, when, on which device, and what plays while I train? That needs the raw event log, and a join no export gives you.

## The data

| Source | Raw | After cleaning |
| --- | ---: | ---: |
| Apple Music Play Activity | 685,850 event rows, 145 columns | 330,835 plays, 13 columns read |
| Strava | 6,242 activities | 3,018 with music, 30,318 plays inside a workout |
| Watch log | my own list plus what I log day to day | 270 finished, 1,625 on the watchlist |
| Goodreads | 724 books in the export | 772 with books I added by hand |

## What I built

1. **Cleaning.** Written rules turn player events into plays: closing events only, 30 seconds or more, play length capped at track length, repeated event ids dropped, the same song on two speakers counted once, local time from the UTC offset stored with each play.
2. **Entity matching.** The play log has no artist column. Artists come from two other files in the export, matched by song and album name. 98.5% of plays get an artist.
3. **Interval join.** Plays are matched to workouts by time with a sorted binary search, O(P log W) instead of P x W.
4. **Enrichment.** Titles are matched to IMDb's public datasets by name, type and year. The job runs in CI because the datasets are several gigabytes.
5. **Privacy pass.** Raw files never enter the repo. Activity ids are keyed hashes, clock times are removed everywhere (dates only), personal workout titles are removed, and only an allow-list of saved data is published.
6. **Site.** Plain HTML, D3 and canvas. No server, no tracking.

## Results

- Rebuilt totals land within 0.6% (plays) and 1.3% (hours) of the numbers the earlier version of the site showed. `docs/RECONCILIATION.md` has the full comparison.
- A sensitivity table shows how the counts move when the two judgement calls change: 364,425 plays at a 10-second minimum, 330,835 at 30, 299,901 at 60.
- 32 automated tests, one or more per cleaning rule, run on every push.

## What this project shows

- **Data cleaning at event level**, with every rule written down, tested, and counted in a funnel.
- **Matching records without shared keys**: artists by name, titles by name, type, year and vote count, with a manual override file for the cases rules get wrong.
- **Algorithm choice**: an interval join sized for 330,000 plays against 6,000 workouts.
- **Validation**: reconciliation against a previous pipeline, and sensitivity analysis instead of a single unexplained number.
- **Privacy engineering**: reading only needed columns, keyed hashing, coarsening, free-text removal, allow-lists, and tests that fail if private data reaches the output.
- **Testing and CI/CD** with pytest and GitHub Actions.
- **Data visualisation** in D3 and canvas, usable on a phone and a tablet.
- **Plain reporting of limits**, below.

## Limits

- The site's summary files still come from the earlier cleaning pass. Moving it onto the rebuilt tables is in progress.
- Workout matches differ most from the earlier pass (30,318 against 34,578). The earlier rules were not recorded, so I report the gap instead of tuning to it.
- Title matching by name picks the wrong film for some remakes. Corrections live in `enrichment/overrides.json`.
- Apple's TV viewing data covers the Apple TV app only.

## How AI was used

I used Claude to supplement the data (genre tags, one-line descriptions, values for titles with no IMDb match) and to help with some of the documentation. Every AI-supplied value is labeled in the data.
