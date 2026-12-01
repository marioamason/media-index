"""Small summary tables computed from the cleaned plays."""
from __future__ import annotations

import pandas as pd

HOUR_MS = 3_600_000


def headline(plays: pd.DataFrame, skip_rate: float) -> dict:
    """Lifetime totals. skip_rate comes from all started songs, not only the plays kept."""
    days = plays["played_at"].dt.normalize()
    return {
        "hours": round(plays["counted_ms"].sum() / HOUR_MS, 1),
        "plays": len(plays),
        "songs": plays[["song", "artist"]].fillna("").drop_duplicates().shape[0],
        "artists": plays["artist"].nunique(),
        "first_play": str(days.min().date()),
        "last_play": str(days.max().date()),
        "days_listened": days.nunique(),
        "total_days": (days.max() - days.min()).days + 1,
        "skip_rate": skip_rate,
        "artist_coverage": round(100 * plays["artist"].notna().mean(), 1),
        "genre_coverage": round(100 * plays["genre"].notna().mean(), 1),
    }


def yearly(plays: pd.DataFrame) -> pd.DataFrame:
    """Per calendar year, in local time."""
    by_year = plays.groupby(plays["played_at"].dt.year.rename("year"))
    table = by_year.agg(
        hours=("counted_ms", lambda ms: round(ms.sum() / HOUR_MS, 1)),
        plays=("song", "size"),
        artists=("artist", "nunique"),
        days=("played_at", lambda at: at.dt.normalize().nunique()),
    )
    return table.reset_index()


def heatmap(plays: pd.DataFrame) -> pd.DataFrame:
    """Hours by weekday (0 = Monday) and hour of day, per year and for all years."""
    frame = pd.DataFrame({"year": plays["played_at"].dt.year.astype(str), "dow": plays["played_at"].dt.dayofweek, "hr": plays["played_at"].dt.hour, "ms": plays["counted_ms"]})
    per_year = frame.groupby(["year", "dow", "hr"], as_index=False)["ms"].sum()
    all_years = frame.groupby(["dow", "hr"], as_index=False)["ms"].sum().assign(year="All")
    table = pd.concat([all_years, per_year], ignore_index=True)
    table["hours"] = (table["ms"] / HOUR_MS).round(1)
    return table[["year", "dow", "hr", "hours"]]
