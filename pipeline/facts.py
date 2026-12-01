"""Fill descriptive fields from public sources first, AI-supplied values second, and label which.

Public facts (enrichment/) win wherever a title matched. Where nothing matched, the value that was
supplied with AI help is kept and marked, so every field says where it came from. For book genres
the order is reversed: the AI tag was made per book, the Open Library genre comes from keyword rules.
Fields I typed in myself (titles, dates, my ratings) are never touched.
"""
from __future__ import annotations

import json
from pathlib import Path

SERIES_TYPES = {"tvSeries", "tvMiniSeries"}
MAX_DIRECTORS_SHOWN = 2
PUBLIC, AI = "IMDb", "AI"


def load_matches(enrichment_dir: Path, name: str) -> dict[str, dict]:
    path = enrichment_dir / name
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def total_minutes(match: dict) -> int | None:
    """A film's runtime, or episode runtime times episode count for a series."""
    runtime = match.get("runtime_minutes")
    if runtime is None:
        return None
    if match["type"] in SERIES_TYPES:
        return runtime * match["episodes"] if match.get("episodes") else None
    return runtime


def watchlist_row(row: dict, match: dict | None) -> dict:
    if match is None:
        has_rating = row.get("rating") is not None
        return {**row, "rating_source": "AI estimate" if has_rating else "", "facts_source": AI}
    return {
        **row,
        "year": match["year"] or row.get("year"),
        "minutes": total_minutes(match) or row.get("minutes"),
        "episodes": match.get("episodes") or row.get("episodes"),
        "seasons": match.get("seasons") or row.get("seasons"),
        "rating": match["rating"],
        "rating_source": PUBLIC,
        "genres": ", ".join(match["genres"]) or row.get("genres", ""),
        "matched": f"{match['imdb_title']} ({match['year']})" if match["year"] else match["imdb_title"],
        "confidence": "low" if match["match"] == "weak" else "high",
        "facts_source": PUBLIC,
    }


def watched_row(row: dict, match: dict | None) -> dict:
    if match is None:
        return {**row, "facts_source": AI}
    return {**row, "genres": ", ".join(match["genres"]) or row.get("genres", ""), "minutes": total_minutes(match) or row.get("minutes"), "facts_source": PUBLIC}


def meta_row(row: dict, match: dict | None) -> dict:
    if match is None:
        return {**row, "audience_source": "AI estimate" if row.get("audience") is not None else ""}
    directors = match.get("directors") or []
    return {"id": row["id"], "audience": match["rating"], "director": ", ".join(directors[:MAX_DIRECTORS_SHOWN]) or row.get("director"), "audience_source": PUBLIC}


def apply_title_facts(watched: list[dict], watchlist: list[dict], watched_meta: list[dict], matches: dict[str, dict]) -> tuple[list[dict], list[dict], list[dict]]:
    """Returns (watched, watchlist, watched_meta) with a source label on every row."""
    meta_by_id = {row["id"]: row for row in watched_meta}
    new_watched = [watched_row(row, matches.get(row["id"])) for row in watched]
    new_watchlist = [watchlist_row(row, matches.get(row["id"])) for row in watchlist]
    meta = [meta_row(meta_by_id.get(row["id"], {"id": row["id"], "audience": None, "director": None}), matches.get(row["id"])) for row in watched]
    return new_watched, new_watchlist, meta


def book_row(book: dict, match: dict | None) -> dict:
    if book.get("genre"):
        return {**book, "genre_source": AI}
    looked_up = (match or {}).get("genre", "")
    return {**book, "genre": looked_up, "genre_source": "Open Library" if looked_up else ""}


def apply_book_facts(books: dict, matches: dict[str, dict]) -> dict:
    rows = [book_row(book, matches.get(str(book["id"]))) for book in books["books"]]
    note = "Genres are AI-assisted tags. Books without a tag use Open Library subjects."
    return {**books, "books": rows, "genre_note": note}


def year_hints(watchlist: list[dict]) -> dict[str, int]:
    """Release years already on my list, used to tell a remake from the original when matching."""
    return {row["id"]: int(row["year"]) for row in watchlist if row.get("year")}
