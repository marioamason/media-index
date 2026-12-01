"""Apple Music Play Activity -> one row per real play.

The raw file has one row per player event (start, end, lyric display) and 145 columns, among them
IP addresses, coordinates and device identifiers. Only the columns named in COLUMNS are ever read.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from .rules import CleanRules

COLUMNS = {
    "Event ID": "event_id",
    "Event Type": "event_type",
    "Event Start Timestamp": "started_utc",
    "Event Timestamp": "legacy_utc",
    "UTC Offset In Seconds": "utc_offset_s",
    "Song Name": "song",
    "Album Name": "album",
    "Play Duration Milliseconds": "played_ms",
    "Media Duration In Milliseconds": "media_ms",
    "End Reason Type": "end_reason",
    "Device Type": "device",
    "Container Type": "played_from",
    "Media Type": "media_type",
}


def load_play_activity(path: Path) -> pd.DataFrame:
    """Read only the columns the build needs, under short names."""
    raw = pd.read_csv(path, usecols=list(COLUMNS), dtype={"Event ID": "string"}, low_memory=False)
    return raw.rename(columns=COLUMNS)


def _local_time(frame: pd.DataFrame) -> pd.Series:
    """UTC start plus the offset Apple recorded for that play. Missing offsets borrow the nearest play's."""
    offset = frame["utc_offset_s"].ffill().bfill()
    return (frame["started"] + pd.to_timedelta(offset, unit="s")).dt.tz_localize(None)


def _counted_ms(frame: pd.DataFrame) -> pd.Series:
    """Milliseconds of each play not already covered by an earlier one (two speakers count once)."""
    covered_until = frame["ended"].cummax().shift()
    fresh_start = frame["started"].where(covered_until.isna() | (frame["started"] >= covered_until), covered_until)
    return (frame["ended"] - fresh_start).dt.total_seconds().mul(1000).clip(lower=0).round()


def closing_events(raw: pd.DataFrame, rules: CleanRules) -> pd.DataFrame:
    """Audio rows that close a play, whatever their length."""
    closes_a_play = raw["event_type"].eq(rules.end_event)
    if rules.keep_blank_event_type:
        closes_a_play |= raw["event_type"].isna()
    return raw[closes_a_play & raw["media_type"].eq("AUDIO")]


def skip_rate(raw: pd.DataFrame, rules: CleanRules | None = None) -> float:
    """Share of started songs I skipped, in percent. Short plays count here, since most skips are short."""
    rules = rules or CleanRules()
    events = closing_events(raw, rules)
    events = events[events["song"].notna()]
    return round(100 * events["end_reason"].isin(rules.skip_reasons).mean(), 1)


def clean_plays(raw: pd.DataFrame, rules: CleanRules | None = None) -> tuple[pd.DataFrame, list[tuple[str, int]]]:
    """Apply every rule in order. Returns the plays and a funnel of (step, rows left)."""
    rules = rules or CleanRules()
    funnel: list[tuple[str, int]] = [("raw event rows", len(raw))]

    frame = closing_events(raw, rules).copy()
    funnel.append(("audio events that close a play", len(frame)))

    frame["started"] = pd.to_datetime(frame["started_utc"].fillna(frame["legacy_utc"]), utc=True, format="ISO8601", errors="coerce")
    frame = frame[frame["started"].notna() & frame["song"].notna()]
    funnel.append(("with a start time and a song name", len(frame)))

    frame = frame.drop_duplicates("event_id")
    funnel.append(("after dropping repeated event ids", len(frame)))

    played = frame["played_ms"].clip(lower=0)
    has_length = frame["media_ms"] > 0
    frame["played_ms"] = played.where(~has_length, np.minimum(played, frame["media_ms"]))
    frame = frame[frame["played_ms"] >= rules.min_play_ms].sort_values("started", kind="stable")
    funnel.append((f"played {rules.min_play_ms // 1000} seconds or more", len(frame)))

    frame["ended"] = frame["started"] + pd.to_timedelta(frame["played_ms"], unit="ms")
    previous_end = frame.groupby("song")["ended"].transform(lambda ends: ends.cummax().shift())
    frame = frame[~(frame["started"] < previous_end)]
    funnel.append(("after merging the same song on two devices", len(frame)))

    frame["played_at"] = _local_time(frame)
    frame["counted_ms"] = _counted_ms(frame)
    frame["skipped"] = frame["end_reason"].isin(rules.skip_reasons)
    frame["listening"] = np.where(frame["device"].isin(rules.room_devices), "room", "ears")
    columns = ["started", "played_at", "song", "album", "played_ms", "counted_ms", "skipped", "end_reason", "device", "listening", "played_from"]
    return frame[columns].reset_index(drop=True), funnel
