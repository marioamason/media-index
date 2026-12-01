"""Run the cleaning half.  Usage: python -m pipeline.clean"""
from __future__ import annotations

import json
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pandas as pd

from ..config import REPO_ROOT
from . import aggregate, reconcile
from .artists import attach_artists, daily_table, library_table
from .goodreads import clean_goodreads
from .plays import clean_plays, load_play_activity, skip_rate
from .rules import CleanRules
from .workouts import load_activities, plays_in_workouts, workout_soundtracks

RAW = REPO_ROOT / "raw"
CLEAN = RAW / "clean"


def read_library(path: Path) -> list[dict]:
    with zipfile.ZipFile(path) as archive, archive.open(archive.namelist()[0]) as handle:
        return json.load(handle)


def main() -> None:
    apple = RAW / "apple"
    with ThreadPoolExecutor(max_workers=4) as pool:
        raw_plays = pool.submit(load_play_activity, apple / "Apple Music Play Activity.csv")
        library = pool.submit(read_library, apple / "Apple Music Library Tracks.json.zip")
        daily = pool.submit(pd.read_csv, apple / "Apple Music - Play History Daily Tracks.csv", usecols=["Track Description", "Play Count"])
        activities = pool.submit(load_activities, RAW / "strava" / "activities.csv")
        books = pool.submit(clean_goodreads, RAW / "goodreads" / "goodreads_library_export.csv")

    raw = raw_plays.result()
    plays, funnel = clean_plays(raw)
    plays = attach_artists(plays, library_table(library.result()), daily_table(daily.result()))
    matched = plays_in_workouts(plays, activities.result())
    soundtracks = workout_soundtracks(matched, activities.result())
    totals, by_year = aggregate.headline(plays, skip_rate(raw)), aggregate.yearly(plays)

    CLEAN.mkdir(parents=True, exist_ok=True)
    plays.to_csv(CLEAN / "plays.csv.gz", index=False)
    matched[["activity_id", "min_into_workout", "song", "artist", "skipped"]].to_csv(CLEAN / "workout_plays.csv.gz", index=False)
    soundtracks.to_csv(CLEAN / "workouts.csv.gz", index=False)
    aggregate.heatmap(plays).to_csv(CLEAN / "heatmap.csv", index=False)
    by_year.to_csv(CLEAN / "yearly.csv", index=False)
    (CLEAN / "headline.json").write_text(json.dumps(totals, indent=1), encoding="utf-8")
    (CLEAN / "books.json").write_text(json.dumps(books.result(), ensure_ascii=False), encoding="utf-8")

    base = RAW / "base"
    if base.is_dir():
        sections = {
            "Lifetime": reconcile.reconcile_headline(totals, pd.read_csv(base / "headline.csv").iloc[0].to_dict()),
            "By year": reconcile.reconcile_yearly(by_year, pd.read_csv(base / "yearly.csv")),
            "Workouts": reconcile.reconcile_workouts(matched, soundtracks, pd.read_csv(base / "wk_plays.csv"), pd.read_csv(base / "wk_workouts.csv")),
            "Books": reconcile.reconcile_books(books.result(), json.loads((base / "books.json").read_text(encoding="utf-8"))["books"]),
        }
        sensitivity = reconcile.sensitivity(raw, activities.result(), clean_plays, plays_in_workouts, CleanRules)
        (REPO_ROOT / "docs" / "RECONCILIATION.md").write_text(reconcile.to_markdown(funnel, sections, sensitivity), encoding="utf-8")
    for step, rows in funnel:
        print(f"{rows:>9,}  {step}")


if __name__ == "__main__":
    main()
