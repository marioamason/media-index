"""Apply my saved watch-log entries to the watched and watchlist files.

Each log entry moves one title between lists. Entries are applied oldest first, so the latest
entry for a title decides where it ends up. The rules mirror what the page did at runtime.
"""
from __future__ import annotations

from .ingest import Collections

COPIED_FIELDS = ("title", "kind", "platform", "minutes", "genres", "hook", "episodes")
OPEN_LISTS = {"Watching", "Watchlist"}
CLOSED_LISTS = {"Finished", "Did not finish"}


def _new_title(entry_id: str, title: str | None) -> dict:
    return {
        "id": entry_id, "title": title, "kind": "Movie", "platform": "Unknown", "minutes": None,
        "genres": "", "rating": None, "rating_source": "", "hook": "", "released": True,
        "episodes": None, "matched": title,
    }


def _stated_fields(entry: dict) -> dict:
    fields = {key: entry[key] for key in COPIED_FIELDS if entry.get(key) not in (None, "")}
    if isinstance(fields.get("genres"), list):
        fields["genres"] = ", ".join(fields["genres"])
    if "title" in fields:
        fields["title"] = str(fields["title"])
    return fields


def _finished_row(entry_id: str, entry: dict, fields: dict, source: dict) -> dict:
    date = entry.get("date") or ""
    rating = entry.get("my_rating")
    return {
        "id": entry_id,
        "title": fields.get("title") or source.get("title"),
        "kind": fields.get("kind") or source.get("kind"),
        "platform": fields.get("platform") or source.get("platform") or "Unknown",
        "date": date,
        "month": date[:7],
        "rating": None if rating in (None, "") else float(rating),
        "status": entry["list"],
        "genres": fields.get("genres") or source.get("genres") or "",
        "minutes": fields.get("minutes") or source.get("minutes"),
    }


def merge_watch(watched_rows: list[dict], list_rows: list[dict], collections: Collections) -> tuple[list[dict], list[dict]]:
    """Return (watched, watchlist) with every saved log entry applied."""
    watched = {row["id"]: dict(row) for row in watched_rows}
    watchlist = {row["id"]: dict(row) for row in list_rows}
    entries = [{**data, "id": doc_id} for doc_id, data in collections.get("log", {}).items()]

    for entry in sorted(entries, key=lambda item: item.get("at") or ""):
        entry_id = entry["id"]
        base = watchlist.get(entry_id) or watched.get(entry_id) or _new_title(entry_id, entry.get("title"))
        fields = _stated_fields(entry)
        target = entry.get("list")
        if target in OPEN_LISTS:
            previous = watchlist.get(entry_id) or base
            matched = previous.get("matched") or fields.get("title") or previous.get("title")
            watchlist[entry_id] = {**previous, **fields, "list": target, "matched": matched}
            watched.pop(entry_id, None)
        elif target in CLOSED_LISTS:
            source = watchlist.pop(entry_id, None) or base
            watched[entry_id] = _finished_row(entry_id, entry, fields, source)
        elif target == "Removed":
            watchlist.pop(entry_id, None)
    return list(watched.values()), list(watchlist.values())
