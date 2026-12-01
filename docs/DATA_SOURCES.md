# Data sources

| Data | Source | Notes |
| --- | --- | --- |
| Listening (plays, skips, devices, hours) | Apple Music privacy export, Oct 2026 | Cleaning rules in `pipeline/clean/rules.py`. |
| Artist and genre of each play | Apple Music library file, then daily play history | Matched by song and album name. |
| Workouts | Strava | Joined to plays by time. Before publishing: ids become keyed hashes, start times are removed (dates only, no time-of-day words in titles), titles I typed myself are replaced with the sport. |
| Shows watched during workouts | Apple TV app viewing in the Apple export | Other apps are not in it. |
| Watch log | My own list | Title, type, platform, date finished, my rating out of 10. |
| Runtime, genres, year, user rating, directors, episode counts | IMDb non-commercial datasets, else AI | Matched by title, type and year. Rows say which in `facts_source`, `rating_source` and `audience_source`. See `enrichment/REPORT.md` for weak and missing matches. |
| One-line descriptions of watchlist titles (`hook`) | AI | Written with Claude. |
| Books | Goodreads library export plus books I added by hand | Hand-added books have ids from 990000001. |
| Book genres | AI-assisted tags, else Open Library subjects | `genre_source` says which. Open Library subjects are grouped by the rules in `pipeline/enrich/openlibrary.py`. |

Information courtesy of IMDb (https://www.imdb.com). Used with permission.

## Curation

| File | What it is |
| --- | --- |
| `vibes.json` | Mood groupings of my watchlist, drafted with AI help. |
| `directors.json` | A viewing-order list by director, drafted with AI help. Film years in it have not been checked against IMDb yet. |
