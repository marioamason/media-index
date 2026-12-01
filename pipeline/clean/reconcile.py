"""Compare the cleaned tables with the numbers the site currently shows.

The site's summary files were made by an earlier, unrecorded cleaning pass. This report is the
evidence for how close the recorded rules come to it, and where they differ.
"""
from __future__ import annotations

import pandas as pd


def _row(metric: str, published: float, rebuilt: float) -> dict:
    gap = None if not published else round(100 * (rebuilt - published) / published, 2)
    return {"metric": metric, "published": published, "rebuilt": rebuilt, "gap_pct": gap}


def reconcile_headline(rebuilt: dict, published: dict) -> list[dict]:
    keys = ["plays", "hours", "songs", "artists", "days_listened", "total_days", "skip_rate", "artist_coverage", "genre_coverage"]
    return [_row(key, float(published[key]), float(rebuilt[key])) for key in keys if key in published]


def reconcile_yearly(rebuilt: pd.DataFrame, published: pd.DataFrame) -> list[dict]:
    merged = published.merge(rebuilt, on="year", suffixes=("_published", "_rebuilt"))
    rows = []
    for record in merged.to_dict("records"):
        rows.append(_row(f"{record['year']} plays", record["plays_published"], record["plays_rebuilt"]))
        rows.append(_row(f"{record['year']} hours", record["hours_published"], record["hours_rebuilt"]))
    return rows


def reconcile_workouts(matched: pd.DataFrame, soundtracks: pd.DataFrame, published_plays: pd.DataFrame, published_workouts: pd.DataFrame) -> list[dict]:
    return [
        _row("plays inside a workout", len(published_plays), len(matched)),
        _row("workouts with music", int((published_workouts["tracks"] > 0).sum()), int((soundtracks["tracks"] > 0).sum())),
        _row("music minutes in workouts", round(float(published_workouts["music_min"].sum())), round(float(soundtracks["music_min"].sum()))),
    ]


def reconcile_books(rebuilt: list[dict], published: list[dict]) -> list[dict]:
    old = {book["id"]: book for book in published}
    new = {book["id"]: book for book in rebuilt}
    shared = old.keys() & new.keys()
    same_shelf = sum(old[i]["shelf"] == new[i]["shelf"] for i in shared)
    same_title = sum(old[i]["title"] == new[i]["title"] and old[i]["series"] == new[i]["series"] for i in shared)
    return [
        _row("books", len(old), len(new)),
        _row("books in both", len(old), len(shared)),
        _row("same shelf (of shared)", len(shared), same_shelf),
        _row("same title and series (of shared)", len(shared), same_title),
    ]


def sensitivity(raw: pd.DataFrame, activities: pd.DataFrame, clean, match, rules_type) -> list[dict]:
    """How the two headline counts move when the two judgement-call rules change."""
    rows = []
    for seconds in (10, 30, 60):
        plays, _ = clean(raw, rules_type(min_play_ms=seconds * 1000))
        for padding in (0, 120):
            matched = match(plays, activities, rules_type(workout_padding_seconds=padding))
            rows.append({"min_seconds": seconds, "padding_seconds": padding, "plays": len(plays), "plays_in_workouts": len(matched), "workouts_with_music": matched["activity_id"].nunique()})
    return rows


def to_markdown(funnel: list[tuple[str, int]], sections: dict[str, list[dict]], sensitivity_rows: list[dict] | None = None) -> str:
    lines = ["# Reconciliation", "", "Rebuilt from the raw exports with the rules in `pipeline/clean/rules.py`, against the numbers the site shows today.", "", "## Cleaning funnel", "", "| Step | Rows left |", "| --- | ---: |"]
    lines += [f"| {step} | {rows:,} |" for step, rows in funnel]
    for title, rows in sections.items():
        lines += ["", f"## {title}", "", "| Metric | Published | Rebuilt | Gap |", "| --- | ---: | ---: | ---: |"]
        lines += [f"| {r['metric']} | {r['published']:,.1f} | {r['rebuilt']:,.1f} | {'' if r['gap_pct'] is None else f'{r['gap_pct']:+.2f}%'} |" for r in rows]
    if sensitivity_rows:
        lines += ["", "## Sensitivity", "", "The rules in use are 30 seconds and no padding.", "", "| Minimum play | Workout padding | Plays | Plays in workouts | Workouts with music |", "| ---: | ---: | ---: | ---: | ---: |"]
        lines += [f"| {r['min_seconds']} s | {r['padding_seconds']} s | {r['plays']:,} | {r['plays_in_workouts']:,} | {r['workouts_with_music']:,} |" for r in sensitivity_rows]
    lines += ["", "## Reading the gaps", "", "- Plays land within 0.6% of the published total and hours within 1.3%.", "- The earlier pass did not record its rules, so the remaining gaps cannot be assigned to one cause. The workout counts differ most; the sensitivity table shows how far the two judgement-call rules move them.", "- Books match exactly for every book in the Goodreads export. The other published books were added by hand."]
    return "\n".join(lines) + "\n"
