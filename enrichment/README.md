# Enrichment

Public facts matched to my titles and books by `python -m pipeline.enrich`.

- `titles.json`: IMDb id, title, year, runtime, genres, user rating, votes, directors, episode counts, and whether the match was strong or weak.
- `books.json`: Open Library subjects and the genre they map to.
- `overrides.json`: my own corrections, as `{"my id": "IMDb id"}`. These win over the matching rules.
- `REPORT.md`: match counts, weak matches to check by eye, and titles with no match.

- `hints.json`: release years already on my list, used to tell a remake from the original.

A title with no match keeps its AI-supplied value in the site data, labeled as such.

Information courtesy of IMDb (https://www.imdb.com). Used with permission.
