# Media Index

Eleven years of what I listen to, watch, read and train to, in one static site.

**Live site:** https://marioamason.github.io/media-index/

- 685,850 raw Apple Music player events, cleaned to about 330,000 plays (2015-07 to 2026-10)
- 6,242 Strava workouts joined to the songs that played during them
- My watch log (movies, series, anime) with my ratings
- My Goodreads shelves

Every number is mine. There is no server and no tracking. The site is plain HTML, D3 and JSON.

## How it is built

```
raw/apple, raw/strava, raw/goodreads     the exports as they arrived        never in this repo
        |
pipeline/clean      raw events -> one row per play, artist match, workout join
        |
raw/clean           tidy row-level tables                                   never in this repo
        |
pipeline/enrich     public facts for my titles and books -> enrichment/
        |
pipeline/build      merge my own log, privacy pass, public facts -> site/data
        |
site/               the page and the only data that is published
```

### 1. Clean (`pipeline/clean`)

The Apple file has one row per player event and 145 columns, including IP addresses and device ids. Only 13 columns are read. Rules live in `pipeline/clean/rules.py`:

| Step | Rows left |
| --- | ---: |
| Raw event rows | 685,850 |
| Audio events that close a play | 453,504 |
| With a start time and a song name | 448,242 |
| Played 30 seconds or more | 333,346 |
| After merging the same song on two devices | 330,835 |

- Play length is capped at track length. Local time uses the UTC offset Apple stored with each play.
- Listening time is counted once when two devices overlap.
- Play Activity has no artist column. Artists come from my library file (song and album), then the daily history file. 98.5% of plays get an artist.
- Plays are matched to workouts with a sorted interval join (binary search per play).

`docs/RECONCILIATION.md` compares the rebuilt totals with the numbers the site shows today, and shows how the counts move at 10, 30 and 60 seconds.

### 2. Enrich (`pipeline/enrich`)

Runtime, genres, year, user rating and directors come from IMDb's non-commercial datasets, matched by title, type and year. Where a title has no IMDb match, the AI-supplied value is kept and labeled. Book genres are AI-assisted tags, with Open Library subjects for books that had none. Results and a match report are in `enrichment/`.

### 3. Build (`pipeline/build.py`)

Merges what I logged by hand, then runs the privacy pass and writes `site/data/`:

- Strava activity ids become keyed hashes (BLAKE2 with a secret salt that never leaves my machine).
- No clock times are published. Every timestamp is cut to its day, the workout start-time column is dropped, and the time-of-day word comes off default titles ("Afternoon Run" becomes "Run"). A test fails if a clock time reaches `site/data/`.
- Workout titles I typed myself are replaced with the sport. Default titles, class names and program session names stay.
- Only an allow-list of my saved collections is published.
- House style: no em dashes, and dates as year-month-day. The build rewrites the data to match, and tests check the page, the scripts and the data.

## How AI was used

I used Claude to supplement the data and to help with some of the documentation.

- Data: genre tags for books, one-line descriptions of watchlist titles, mood groupings, and runtime, genre and score for titles that have no IMDb match.
- Every such value is labeled. `facts_source`, `rating_source`, `audience_source` and `genre_source` say `IMDb`, `Open Library` or `AI` on each row.
- The site itself makes no AI calls.

## Run it

```
python -m pip install pandas pytest
python -m pytest -q             # 32 tests, no data needed
python -m pipeline.clean        # needs raw/
python -m pipeline.enrich       # needs internet
python -m pipeline.build        # needs raw/
python -m http.server -d site   # open http://localhost:8000
```

A short write-up of the project and what it shows is in `docs/CASE_STUDY.md`.

## Notes

- Changes a visitor makes on the page stay in their browser tab and reset on reload.
- The site's summary files still come from an earlier cleaning pass. The rebuilt tables land within about 1% of them. Moving the site onto the rebuilt tables is the next step.
- The fonts in `site/fonts` are not open source. Do not reuse them.
- Information courtesy of IMDb (https://www.imdb.com). Used with permission.
