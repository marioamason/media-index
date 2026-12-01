"""Run the lookups.  Usage: python -m pipeline.enrich

Reads the published title and book lists, writes enrichment/titles.json, enrichment/books.json
and enrichment/REPORT.md. Needs open internet access; the dataset files are cached in raw/public/.
"""
from __future__ import annotations

import json
from datetime import date

from ..config import REPO_ROOT
from . import imdb, openlibrary

SITE_DATA = REPO_ROOT / "site" / "data"
OUT = REPO_ROOT / "enrichment"
IMDB_CACHE = REPO_ROOT / "raw" / "public" / "imdb"


def title_requests() -> list[dict]:
    hints_path = OUT / "hints.json"
    hints = json.loads(hints_path.read_text(encoding="utf-8")) if hints_path.exists() else {}
    watched = json.loads((SITE_DATA / "watched.json").read_text(encoding="utf-8"))
    watchlist = json.loads((SITE_DATA / "watchlist.json").read_text(encoding="utf-8"))
    requests = [{"id": row["id"], "title": row["title"], "kind": row["kind"], "watched_year": int(row["date"][:4]) if row.get("date") else None} for row in watched]
    requests += [{"id": row["id"], "title": row["title"], "kind": row["kind"], "watched_year": None} for row in watchlist]
    return [{**request, "year_hint": hints.get(request["id"])} for request in requests]


def book_requests() -> list[dict]:
    books = json.loads((SITE_DATA / "books.json").read_text(encoding="utf-8"))["books"]
    return [{"id": book["id"], "title": book["title"], "author": book["author"], "year_pub": book.get("year_pub")} for book in books]


def main() -> None:
    OUT.mkdir(exist_ok=True)
    titles, books = title_requests(), book_requests()

    imdb.download(IMDB_CACHE)
    overrides_path = OUT / "overrides.json"
    overrides = json.loads(overrides_path.read_text(encoding="utf-8")) if overrides_path.exists() else {}
    title_matches = imdb.match_titles(titles, IMDB_CACHE, overrides)
    book_matches = openlibrary.match_books(books)

    (OUT / "titles.json").write_text(json.dumps(title_matches, ensure_ascii=False, indent=0, sort_keys=True), encoding="utf-8")
    (OUT / "books.json").write_text(json.dumps(book_matches, ensure_ascii=False, indent=0, sort_keys=True), encoding="utf-8")

    strong = sum(match["match"] in ("strong", "named by me") for match in title_matches.values())
    unmatched = [request["title"] for request in titles if request["id"] not in title_matches]
    weak = [f"{request['title']} -> {title_matches[request['id']]['imdb_title']} ({title_matches[request['id']]['year']})" for request in titles if title_matches.get(request["id"], {}).get("match") == "weak"]
    report = [
        "# Enrichment report", "", f"Run on {date.today().isoformat()}.", "",
        "| | Asked | Matched | Strong |", "| --- | ---: | ---: | ---: |",
        f"| Titles (IMDb) | {len(titles)} | {len(title_matches)} | {strong} |",
        f"| Books (Open Library) | {len(books)} | {len(book_matches)} | |", "",
        "## Weak title matches to check by eye", "", *[f"- {line}" for line in weak], "",
        "## Titles with no match", "", *[f"- {title}" for title in unmatched], "",
    ]
    (OUT / "REPORT.md").write_text("\n".join(report), encoding="utf-8")
    print(f"titles {len(title_matches)}/{len(titles)} (strong {strong}), books {len(book_matches)}/{len(books)}")


if __name__ == "__main__":
    main()
