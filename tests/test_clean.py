import pandas as pd

from pipeline.clean.artists import attach_artists, daily_table, library_table
from pipeline.clean.goodreads import split_series
from pipeline.clean.plays import clean_plays, skip_rate
from pipeline.clean.rules import CleanRules
from pipeline.clean.workouts import plays_in_workouts, workout_soundtracks


def event(event_id, start, played_ms, song="Song A", **extra):
    row = {"event_id": str(event_id), "event_type": "PLAY_END", "started_utc": start, "legacy_utc": None, "utc_offset_s": -18000.0,
           "song": song, "album": "Album", "played_ms": played_ms, "media_ms": 200_000.0, "end_reason": "NATURAL_END_OF_TRACK",
           "device": "IPHONE", "played_from": "ALBUM", "media_type": "AUDIO"}
    return {**row, **extra}


def frame(*rows):
    return pd.DataFrame(list(rows))


def test_only_closing_audio_events_of_30_seconds_survive():
    raw = frame(
        event(1, "2026-01-01T12:00:00Z", 60_000),
        event(2, "2026-01-01T12:05:00Z", 29_999, song="Too short"),
        event(3, "2026-01-01T12:10:00Z", 60_000, song="Start row", event_type="PLAY_START"),
        event(4, "2026-01-01T12:15:00Z", 60_000, song="Video", media_type="VIDEO"),
        event(5, "2026-01-01T12:20:00Z", 60_000, song="Old export row", event_type=None),
    )
    plays, funnel = clean_plays(raw)
    assert list(plays["song"]) == ["Song A", "Old export row"]
    assert funnel[0] == ("raw event rows", 5) and funnel[-1][1] == 2


def test_duplicate_event_ids_count_once():
    raw = frame(event(1, "2026-01-01T12:00:00Z", 60_000), event(1, "2026-01-01T12:00:00Z", 60_000))
    assert len(clean_plays(raw)[0]) == 1


def test_duration_is_capped_at_track_length():
    raw = frame(event(1, "2026-01-01T12:00:00Z", 9_000_000))
    assert clean_plays(raw)[0]["played_ms"].iat[0] == 200_000


def test_same_song_on_two_speakers_is_one_play():
    raw = frame(event(1, "2026-01-01T12:00:00Z", 180_000, device="HOMEPOD"), event(2, "2026-01-01T12:00:05Z", 180_000, device="APPLETV"))
    assert len(clean_plays(raw)[0]) == 1


def test_overlapping_different_songs_do_not_double_count_time():
    raw = frame(event(1, "2026-01-01T12:00:00Z", 120_000), event(2, "2026-01-01T12:01:00Z", 120_000, song="Song B"))
    plays, _ = clean_plays(raw)
    assert len(plays) == 2 and plays["counted_ms"].sum() == 180_000


def test_local_time_uses_the_recorded_offset_and_fills_gaps():
    raw = frame(event(1, "2026-01-01T03:00:00Z", 60_000), event(2, "2026-01-01T04:00:00Z", 60_000, song="Song B", utc_offset_s=None))
    plays, _ = clean_plays(raw)
    assert [str(value) for value in plays["played_at"]] == ["2025-12-31 22:00:00", "2025-12-31 23:00:00"]


def test_skip_rate_counts_short_skips():
    raw = frame(event(1, "2026-01-01T12:00:00Z", 60_000), event(2, "2026-01-01T12:02:00Z", 4_000, song="Song B", end_reason="TRACK_SKIPPED_FORWARDS"))
    assert skip_rate(raw) == 50.0


def test_room_and_ears():
    raw = frame(event(1, "2026-01-01T12:00:00Z", 60_000, device="HOMEPOD"), event(2, "2026-01-01T13:00:00Z", 60_000, song="Song B"))
    assert list(clean_plays(raw)[0]["listening"]) == ["room", "ears"]


def test_artist_match_prefers_album_then_title_then_history():
    plays = pd.DataFrame({"song": ["Intro", "Intro", "Only Once", "From History", "Unknown"], "album": ["Album X", "Album Y", "Whatever", "", ""]})
    library = library_table([
        {"Title": "Intro", "Album": "Album X", "Artist": "Artist X", "Genre": "R&B/Soul"},
        {"Title": "Intro", "Album": "Album Z", "Artist": "Artist Z", "Genre": "Pop"},
        {"Title": "Only Once", "Album": "Other", "Artist": "Solo", "Genre": "Jazz"},
    ])
    daily = daily_table(pd.DataFrame({"Track Description": ["Big Name - From History", "Small Name - From History", "Somebody - Intro"], "Play Count": [9, 1, 3]}))
    out = attach_artists(plays, library, daily)
    assert list(out["artist"].fillna("")) == ["Artist X", "Somebody", "Solo", "Big Name", ""]
    assert list(out["artist_source"]) == ["library album", "daily history", "library title", "daily history", ""]


def test_interval_join_and_soundtrack_summary():
    activities = pd.DataFrame({"activity_id": ["a1", "a2"], "start": pd.to_datetime(["2026-01-01 06:00", "2026-01-01 18:00"]), "elapsed_sec": [3600, 1800]})
    activities["end"] = activities["start"] + pd.to_timedelta(activities["elapsed_sec"], unit="s")
    plays = pd.DataFrame({
        "played_at": pd.to_datetime(["2026-01-01 05:59:00", "2026-01-01 06:10:00", "2026-01-01 06:59:59", "2026-01-01 07:00:00", "2026-01-01 18:05:00"]),
        "song": list("ABCDE"), "artist": ["X", "X", "Y", "Y", None], "played_ms": [60_000] * 5, "skipped": [False, True, False, False, False],
    })
    matched = plays_in_workouts(plays, activities)
    assert list(matched["song"]) == ["B", "C", "E"] and list(matched["activity_id"]) == ["a1", "a1", "a2"]
    assert matched["min_into_workout"].iat[0] == 10.0
    padded = plays_in_workouts(plays, activities, CleanRules(workout_padding_seconds=120))
    assert list(padded["song"]) == ["A", "B", "C", "D", "E"]
    summary = workout_soundtracks(matched, activities).set_index("activity_id")
    assert summary.loc["a1", "tracks"] == 2 and summary.loc["a1", "skip_pct"] == 50.0 and summary.loc["a1", "music_pct"] == 3.3


def test_series_is_split_from_the_title():
    assert split_series("Valor (The Faithful and the Fallen, #2)") == ("Valor", "The Faithful and the Fallen", "2")
    assert split_series("Wuthering Heights (Case Studies in Contemporary Criticism)") == ("Wuthering Heights (Case Studies in Contemporary Criticism)", "", "")
