# Next

Status on 2026-12-01.

## Done

- Cleaning half (`pipeline/clean`): 685,850 raw events to 330,835 plays, artist match, workout join, Goodreads.
- Reconciliation against the site's earlier numbers (`docs/RECONCILIATION.md`): plays +0.54%, hours -1.26%.
- Public facts (`pipeline/enrich`): 1,683 of 1,895 titles matched on IMDb (1,577 strong). AI-supplied values are kept and labeled for the other 212.
- My saved additions merged (export of 2026-12-01): 270 finished titles, 1,625 on the watchlist, 772 books.
- Privacy pass: keyed-hash activity ids, dates only with no clock times, personal workout titles removed, allow-listed collections.
- Site rules: no em dashes anywhere in the page, scripts or data; dates shown as year-month-day. Both are tested.

## To do, in order

1. Fill `enrichment/overrides.json` for unmatched and weak titles (`enrichment/REPORT.md`). Most misses are my shorthand ("HotD S3", "Godfather II", "Witcher").
2. Move the site onto the rebuilt tables: write the remaining summary files (monthly, top lists, artists, tracks, views) from `raw/clean` so `raw/base` is no longer needed.
3. Clean `Video Play Activity.csv` into the TV tables the same way.
4. Check the film years in `directors.json` against IMDb.
5. Take the Libby card off the Books page. It has no data in the public build.
6. Rewrite the page scripts as modules (29 files with globals today).
7. Replace the trial font files in `site/fonts` with licensed ones.
8. Set the repository variable `PUBLISH_SITE` to `true` to turn on the Pages deploy, then point data.maritheblank.com at it.
