"""Goodreads library export -> the book rows the site uses."""
from __future__ import annotations

import re
from pathlib import Path

import pandas as pd

SERIES = re.compile(r"^(?P<title>.*?)\s*\((?P<series>[^()]+?),?\s*#(?P<number>[\d.]+)\)\s*$")


def split_series(full_title: str) -> tuple[str, str, str]:
    """'Valor (The Faithful and the Fallen, #2)' -> ('Valor', 'The Faithful and the Fallen', '2')."""
    match = SERIES.match(full_title)
    if not match:
        return full_title, "", ""
    return match["title"], match["series"].strip(), match["number"]


def _date(value: object) -> str:
    return "" if pd.isna(value) else str(value).replace("/", "-")


def _whole(value: object) -> int | None:
    return None if pd.isna(value) else int(value)


def clean_goodreads(path: Path) -> list[dict]:
    """One dict per book. Genre is not in the export, so it is not invented here."""
    export = pd.read_csv(path)
    books = []
    for row in export.to_dict("records"):
        full_title = str(row["Title"]).strip()
        title, series, number = split_series(full_title)
        year = row["Original Publication Year"] if pd.notna(row["Original Publication Year"]) else row["Year Published"]
        books.append({
            "id": int(row["Book Id"]),
            "title": title,
            "full_title": full_title,
            "author": str(row["Author"]).strip(),
            "series": series,
            "series_no": number,
            "shelf": row["Exclusive Shelf"],
            "rating": int(row["My Rating"]),
            "date_read": _date(row["Date Read"]),
            "date_added": _date(row["Date Added"]),
            "pages": _whole(row["Number of Pages"]),
            "year_pub": _whole(year),
            "binding": "" if pd.isna(row["Binding"]) else row["Binding"],
            "read_count": int(row["Read Count"]),
            "review": bool(pd.notna(row["My Review"]) and str(row["My Review"]).strip()),
        })
    return books
