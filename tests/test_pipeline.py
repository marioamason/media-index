import csv
import json
import re

import pytest

from pipeline.books import merge_books
from pipeline.build import build, build_snapshot
from pipeline.config import BuildConfig
from pipeline.privacy import TIME_OF_DAY, clock_times, dates_only, plain_title, scrub_workout_csv, surrogate_ids
from pipeline.style import EM_DASH, no_em_dashes
from pipeline.watch import merge_watch


def test_saved_books_win_and_new_ones_are_added():
    base = {"source": "x", "books": [{"id": 1, "title": "A", "rating": 0}, {"id": 2, "title": "B", "rating": 3}]}
    saved = {"books": {"meta": {"chunks": 1, "count": 2, "at": "2026-11-15"},
                       "part-0": {"rows": [{"id": 1, "title": "A", "rating": 4}, {"id": 9, "title": "New", "rating": 5}]}}}
    merged = merge_books(base, saved)
    assert {row["id"]: row["rating"] for row in merged["books"]} == {1: 4, 2: 3, 9: 5}


def test_missing_book_part_is_an_error():
    saved = {"books": {"meta": {"chunks": 2, "count": 1}, "part-0": {"rows": [{"id": 1}]}}}
    with pytest.raises(ValueError):
        merge_books({"books": []}, saved)


def test_no_saved_books_returns_base_unchanged():
    base = {"books": [{"id": 1}]}
    assert merge_books(base, {}) is base


def test_watch_log_moves_titles_between_lists_latest_entry_wins():
    watched = [{"id": "w1", "title": "Old", "kind": "Movie", "platform": "Max", "rating": 7, "status": "Finished"}]
    watchlist = [{"id": "l1", "title": "Queued", "kind": "Series", "platform": "Hulu", "minutes": 400, "genres": "Drama", "list": "Watchlist"}]
    log = {"log": {
        "l1": {"title": "Queued", "list": "Finished", "date": "2026-11-02", "my_rating": "8", "at": "2026-11-02T10:00"},
        "n-new-1": {"title": "Brand New", "list": "Watchlist", "at": "2026-11-03T10:00", "genres": ["Horror", "Sci-fi"]},
        "w1": {"title": "Old", "list": "Watching", "at": "2026-11-04T10:00"},
    }}
    new_watched, new_list = merge_watch(watched, watchlist, log)
    finished = {row["id"]: row for row in new_watched}
    queued = {row["id"]: row for row in new_list}
    assert finished["l1"]["rating"] == 8.0 and finished["l1"]["month"] == "2026-11" and finished["l1"]["minutes"] == 400
    assert "w1" not in finished and queued["w1"]["list"] == "Watching"
    assert queued["n-new-1"]["genres"] == "Horror, Sci-fi" and queued["n-new-1"]["platform"] == "Unknown"


def test_removed_entry_drops_title_from_watchlist():
    _, new_list = merge_watch([], [{"id": "l1", "title": "X"}], {"log": {"l1": {"list": "Removed", "at": "1"}}})
    assert new_list == []


def test_timestamps_are_cut_to_the_day_in_my_timezone():
    text = '{"at":"2026-11-23T03:52:30.584Z","seen":"2026-10-24 18:57","start":"2023-05-16 01:54:53.514000","day":"2026-11-30","length":"11:59"}'
    cut = dates_only(text, "America/Chicago")
    assert cut == '{"at":"2026-11-22","seen":"2026-10-24","start":"2023-05-16","day":"2026-11-30","length":"11:59"}'
    assert clock_times(text) == ["2026-11-23T03:52:30.584Z", "2026-10-24 18:57", "2023-05-16 01:54:53.514000"]
    assert clock_times(cut) == []


def test_workout_ids_are_keyed_hashes_and_start_time_is_dropped():
    ids = surrogate_ids(["987", "123", "987"], salt=b"a" * 32)
    assert set(ids) == {"987", "123"} and ids["987"] != ids["123"] and all(len(value) == 13 for value in ids.values())
    assert ids == surrogate_ids(["123", "987"], salt=b"a" * 32)
    assert ids["987"] != surrogate_ids(["987"], salt=b"b" * 32)["987"]
    out = scrub_workout_csv("activity_id,time,miles\n987,06:42,3.1\n123,18:05,5\n", "activity_id", ids, dropped_columns=("time",))
    assert out == f"activity_id,miles\n{ids['987']},3.1\n{ids['123']},5\n"


def test_personal_workout_titles_are_replaced():
    assert plain_title("Afternoon Weight Training", "Lift") == "Weight Training"
    assert plain_title("Night Run", "Run") == "Run"
    assert plain_title("45 min Hip Hop Ride with Alex Toussaint", "Ride") == "45 min Hip Hop Ride with Alex Toussaint"
    assert plain_title("Peloton - 37 min Just Ride", "Ride") == "Peloton - 37 min Just Ride"
    assert plain_title("Heavy Press · Week 00 · One Body", "Lift") == "Heavy Press · Week 00 · One Body"
    assert plain_title("saw someone at the gym again", "Lift") == "Lift session"
    assert plain_title("", "Run") == "Run session"


def test_snapshot_only_holds_public_collections():
    config = BuildConfig()
    snapshot = build_snapshot({"libby": {"state": {}}, "reading": {"a": {}}, "log": {"x": {}}, "booklog": {"b": {"title": "T", "source": "somewhere"}}}, config)
    assert sorted(snapshot["collections"]) == ["booklog", "reading"]
    assert snapshot["collections"]["booklog"]["b"] == {"title": "T"}


def test_full_build_on_tiny_inputs(tmp_path):
    base, additions, out = tmp_path / "base", tmp_path / "additions", tmp_path / "out"
    base.mkdir(); additions.mkdir()
    (base / "books.json").write_text(json.dumps({"source": "s", "books": [{"id": 1, "title": "A"}]}))
    (base / "watched.json").write_text("[]")
    (base / "watchlist.json").write_text(json.dumps([{"id": "l1", "title": "Q", "kind": "Movie", "platform": "Max"}]))
    (base / "wk_workouts.csv").write_text("activity_id,cat,time,activity_name\n555,Run,09:31,a private note\n")
    (base / "watched_meta.json").write_text("[]")
    (base / "wk_plays.csv").write_text("activity_id,track\n555,Song\n")
    (base / "recs.json").write_text("[]")
    (base / "yearly.csv").write_text("year,hours\n2026,10\n")
    (base / "headline.csv").write_text("plays,longest_session_start\n5,2023-05-16 01:54:53.514000\n")
    (additions / "media-index-export-2026-12-01.json").write_text(json.dumps({"collections": {
        "log": {"l1": {"list": "Finished", "date": "2026-11-30", "my_rating": 9, "at": "a"}},
        "libby": {"state": {"holds": ["private"]}},
        "reading": {"r1": {"title": "Now", "at": "2026-11-23T03:52:30.584Z"}},
    }}))
    summary = build(BuildConfig(base_dir=base, additions_dir=additions, output_dir=out, enrichment_dir=tmp_path / "enrichment", salt_path=tmp_path / "salt"))
    assert summary["watched"] == 1 and summary["watchlist"] == 0 and summary["workouts"] == 1
    assert not (out / "recs.json").exists() and (out / "yearly.csv").exists()
    assert "555" not in (out / "wk_workouts.csv").read_text() + (out / "wk_plays.csv").read_text()
    assert "private note" not in (out / "wk_workouts.csv").read_text() and "Run session" in (out / "wk_workouts.csv").read_text()
    assert "private" not in (out / "snapshot.json").read_text()
    assert "09:31" not in (out / "wk_workouts.csv").read_text() and "time" not in (out / "wk_workouts.csv").read_text().splitlines()[0]
    assert (out / "headline.csv").read_text() == "plays,longest_session_start\n5,2023-05-16\n"
    assert json.loads((out / "snapshot.json").read_text())["collections"]["reading"]["r1"]["at"] == "2026-11-22"


def test_published_data_holds_no_clock_times_or_time_of_day_titles():
    """Runs against the data folder that is committed, so CI fails if a clock time is ever published."""
    data_dir = BuildConfig().output_dir
    for path in sorted(data_dir.iterdir()):
        assert clock_times(path.read_text(encoding="utf-8")) == [], path.name
    workouts = (data_dir / "wk_workouts.csv").read_text(encoding="utf-8").splitlines()
    assert "time" not in workouts[0].split(",")
    assert not any(TIME_OF_DAY.match(row["activity_name"]) for row in csv.DictReader(workouts))


def test_em_dashes_become_a_joiner():
    assert no_em_dashes("Invite Me \u2014 Brent Faiyaz", " \u00b7 ") == "Invite Me \u00b7 Brent Faiyaz"
    assert no_em_dashes("save \u2014 or destroy \u2014 the world", ", ") == "save, or destroy, the world"
    assert no_em_dashes("line one\u2014\nline two", ", ") == "line one, \nline two"


def test_site_holds_no_em_dashes():
    """Page, scripts and data, as committed. My site rule: no em dashes."""
    site = BuildConfig().output_dir.parent
    for path in [site / "index.html", *sorted((site / "js").glob("*.js")), *sorted((site / "data").iterdir())]:
        assert EM_DASH not in path.read_text(encoding="utf-8"), path.name


def test_site_shows_dates_as_year_month_day():
    """No date format in the scripts pairs a month name with a day or a year."""
    site = BuildConfig().output_dir.parent
    month_name_with_day_or_year = re.compile(r"utcFormat\('[^']*%[bB][^']*%-?[dYy]")
    for path in sorted((site / "js").glob("*.js")):
        assert not month_name_with_day_or_year.search(path.read_text(encoding="utf-8")), path.name
    assert "toLocaleDateString('en-US', opt)" not in (site / "js" / "shelves.js").read_text(encoding="utf-8")
    written_out_date = re.compile(r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* (\d{1,2}\b|(19|20)\d{2})")
    for path in [site / "index.html", *sorted((site / "js").glob("*.js"))]:
        assert not written_out_date.search(path.read_text(encoding="utf-8")), path.name
