"""Merge the Goodreads base file with books saved on the page (re-imports and hand-added titles)."""
from __future__ import annotations

from .ingest import Collections


def saved_book_rows(collections: Collections) -> tuple[list[dict], str | None]:
    """Rebuild the saved book list from its chunked documents. Returns (rows, saved date)."""
    docs = collections.get("books", {})
    meta = docs.get("meta")
    if not meta:
        return [], None
    rows: list[dict] = []
    for index in range(int(meta.get("chunks", 0))):
        part = docs.get(f"part-{index}")
        if part is None:
            raise ValueError(f"books/meta promises {meta['chunks']} parts but part-{index} is missing")
        rows.extend(part.get("rows", []))
    if meta.get("count") not in (None, len(rows)):
        raise ValueError(f"books/meta says {meta['count']} books but the parts hold {len(rows)}")
    return rows, meta.get("at")


def merge_books(base: dict, collections: Collections) -> dict:
    """Saved rows win over base rows with the same id; base rows missing from the save are kept."""
    saved, saved_at = saved_book_rows(collections)
    if not saved:
        return base
    by_id = {row["id"]: row for row in base.get("books", [])}
    by_id.update({row["id"]: row for row in saved})
    merged = dict(base)
    merged["books"] = list(by_id.values())
    merged["source"] = f"Goodreads library export plus books added on the page, saved {saved_at}"
    return merged
