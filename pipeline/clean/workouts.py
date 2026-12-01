"""Match plays to workouts by time, then summarise each workout's soundtrack."""
from __future__ import annotations

import numpy as np
import pandas as pd

from .rules import CleanRules

ACTIVITY_COLUMNS = ["activity_id", "cat", "sport_type", "date", "time", "activity_name", "elapsed_sec", "miles", "pace_min_mi", "effort"]


def load_activities(path) -> pd.DataFrame:
    """Strava activities with a local start and end time."""
    frame = pd.read_csv(path, usecols=ACTIVITY_COLUMNS, dtype={"activity_id": "string"})
    frame["start"] = pd.to_datetime(frame["date"] + " " + frame["time"].fillna("00:00"))
    frame["end"] = frame["start"] + pd.to_timedelta(frame["elapsed_sec"], unit="s")
    return frame.sort_values("start", kind="stable").reset_index(drop=True)


def plays_in_workouts(plays: pd.DataFrame, activities: pd.DataFrame, rules: CleanRules | None = None) -> pd.DataFrame:
    """Interval join. A play belongs to the latest workout that started before it and had not ended.

    Workouts are sorted by start, so one binary search per play finds the candidate: O(P log W)
    for P plays and W workouts, against P x W for a naive cross join.
    """
    rules = rules or CleanRules()
    padding = np.timedelta64(rules.workout_padding_seconds, "s")
    starts = activities["start"].to_numpy() - padding
    ends = activities["end"].to_numpy() + padding
    played_at = plays["played_at"].to_numpy()

    candidate = np.searchsorted(starts, played_at, side="right") - 1
    inside = (candidate >= 0) & (played_at < ends[np.clip(candidate, 0, None)])
    matched = plays[inside].copy()
    rows = candidate[inside]
    matched["activity_id"] = activities["activity_id"].to_numpy()[rows]
    minutes_in = (played_at[inside] - activities["start"].to_numpy()[rows]) / np.timedelta64(1, "m")
    matched["min_into_workout"] = np.round(np.clip(minutes_in, 0, None), 1)
    return matched


def workout_soundtracks(matched: pd.DataFrame, activities: pd.DataFrame) -> pd.DataFrame:
    """Per workout: tracks, minutes of music, share of the workout with music, skip share, top artist."""
    grouped = matched.groupby("activity_id")
    summary = grouped.agg(tracks=("song", "size"), music_min=("played_ms", lambda ms: round(ms.sum() / 60000, 1)), skip_pct=("skipped", lambda s: round(100 * s.mean(), 1)))
    top_artist = matched.dropna(subset=["artist"]).groupby("activity_id")["artist"].agg(lambda names: names.mode().iat[0])
    out = activities.merge(summary.join(top_artist.rename("top_artist")), on="activity_id", how="left")
    out[["tracks", "music_min"]] = out[["tracks", "music_min"]].fillna(0)
    out["music_pct"] = (100 * out["music_min"] * 60 / out["elapsed_sec"]).clip(upper=100).round(1)
    return out.drop(columns=["start", "end"])
