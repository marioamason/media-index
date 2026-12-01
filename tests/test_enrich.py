import gzip
import io
import json

from pipeline.enrich import imdb, openlibrary
from pipeline.facts import apply_book_facts, apply_title_facts, total_minutes


def write_tsv(path, header, rows):
    with gzip.open(path, "wt", encoding="utf-8") as handle:
        handle.write("\t".join(header) + "\n")
        handle.writelines("\t".join(row) + "\n" for row in rows)


def imdb_fixture(folder):
    write_tsv(folder / "title.basics.tsv.gz", ["tconst", "titleType", "primaryTitle", "originalTitle", "isAdult", "startYear", "endYear", "runtimeMinutes", "genres"], [
        ["tt1", "movie", "Parasite", "Gisaengchung", "0", "2019", "\\N", "132", "Drama,Thriller"],
        ["tt2", "movie", "Parasite", "Parasite", "0", "1982", "\\N", "85", "Horror,Sci-Fi"],
        ["tt3", "tvSeries", "Severance", "Severance", "0", "2022", "\\N", "50", "Drama,Mystery"],
        ["tt4", "movie", "Severance", "Severance", "0", "2006", "\\N", "96", "Comedy,Horror"],
        ["tt5", "movie", "Twin", "Twin", "0", "2020", "\\N", "90", "Drama"],
        ["tt6", "movie", "Twin", "Twin", "0", "2021", "\\N", "95", "Drama"],
        ["tt7", "tvEpisode", "Parasite", "Parasite", "0", "2020", "\\N", "40", "Drama"],
        ["tt8", "movie", "Future Film", "Future Film", "0", "2027", "\\N", "100", "Drama"],
    ])
    write_tsv(folder / "title.ratings.tsv.gz", ["tconst", "averageRating", "numVotes"], [
        ["tt1", "8.5", "900000"], ["tt2", "4.0", "3000"], ["tt3", "8.7", "300000"], ["tt4", "6.5", "40000"],
        ["tt5", "6.0", "1000"], ["tt6", "6.1", "900"], ["tt7", "9.9", "50"], ["tt8", "7.0", "500"],
    ])
    write_tsv(folder / "title.crew.tsv.gz", ["tconst", "directors", "writers"], [["tt1", "nm1", "nm1"], ["tt3", "\\N", "nm2"]])
    write_tsv(folder / "name.basics.tsv.gz", ["nconst", "primaryName"], [["nm1", "Bong Joon Ho"], ["nm2", "Someone Else"]])
    write_tsv(folder / "title.episode.tsv.gz", ["tconst", "parentTconst", "seasonNumber", "episodeNumber"], [
        ["e1", "tt3", "1", "1"], ["e2", "tt3", "1", "2"], ["e3", "tt3", "2", "1"], ["e4", "tt9", "1", "1"],
    ])


def test_title_matching_rules(tmp_path):
    imdb_fixture(tmp_path)
    requests = [
        {"id": "a", "title": "Parasite", "kind": "Movie", "watched_year": 2020},
        {"id": "b", "title": "severance!", "kind": "Series", "watched_year": None},
        {"id": "c", "title": "Twin", "kind": "Movie", "watched_year": None},
        {"id": "d", "title": "Not On IMDb", "kind": "Movie", "watched_year": None},
        {"id": "e", "title": "Future Film", "kind": "Movie", "watched_year": 2026},
    ]
    matches = imdb.match_titles(requests, tmp_path)
    assert matches["a"]["imdb_id"] == "tt1" and matches["a"]["match"] == "strong" and matches["a"]["directors"] == ["Bong Joon Ho"]
    assert matches["b"]["imdb_id"] == "tt3" and matches["b"]["episodes"] == 3 and matches["b"]["seasons"] == 2
    assert matches["c"]["imdb_id"] == "tt5" and matches["c"]["match"] == "weak"
    assert "d" not in matches and "e" not in matches


def test_original_title_also_matches(tmp_path):
    imdb_fixture(tmp_path)
    matches = imdb.match_titles([{"id": "a", "title": "Gisaengchung", "kind": "Movie", "watched_year": None}], tmp_path)
    assert matches["a"]["imdb_id"] == "tt1"


def test_series_minutes_are_runtime_times_episodes():
    assert total_minutes({"type": "tvSeries", "runtime_minutes": 50, "episodes": 3}) == 150
    assert total_minutes({"type": "tvSeries", "runtime_minutes": 50}) is None
    assert total_minutes({"type": "movie", "runtime_minutes": 132}) == 132


def test_unmatched_titles_keep_ai_values_and_say_so():
    watched = [{"id": "h1", "title": "Seen", "kind": "Movie", "rating": 8.0, "genres": "Drama", "minutes": 111}]
    watchlist = [{"id": "w1", "title": "Queued", "list": "Watchlist", "kind": "Movie", "platform": "Max", "rating": 7.7, "rating_source": "RT audience", "hook": "One line.", "minutes": 99, "genres": "Drama"}]
    meta = [{"id": "h1", "audience": 7.1, "director": "Someone"}]
    new_watched, new_list, new_meta = apply_title_facts(watched, watchlist, meta, {})
    assert new_watched[0]["genres"] == "Drama" and new_watched[0]["facts_source"] == "AI" and new_watched[0]["rating"] == 8.0
    assert new_list[0]["rating"] == 7.7 and new_list[0]["rating_source"] == "AI estimate" and new_list[0]["hook"] == "One line."
    assert new_meta == [{"id": "h1", "audience": 7.1, "director": "Someone", "audience_source": "AI estimate"}]


def test_matched_titles_take_public_values_and_keep_the_hook():
    match = {"imdb_id": "tt1", "imdb_title": "Parasite", "type": "movie", "year": 2019, "runtime_minutes": 132, "genres": ["Drama", "Thriller"], "rating": 8.5, "votes": 9, "match": "strong", "directors": ["Bong Joon Ho"]}
    watched, watchlist, meta = apply_title_facts(
        [{"id": "h1", "title": "Parasite", "kind": "Movie", "rating": 9.0, "genres": "Guess", "minutes": 1}],
        [{"id": "w1", "title": "Parasite", "list": "Watchlist", "kind": "Movie", "platform": "Max", "hook": "One line.", "rating": 1.0}],
        [{"id": "h1", "audience": 1.0, "director": "Wrong"}], {"h1": match, "w1": match})
    assert watched[0]["genres"] == "Drama, Thriller" and watched[0]["minutes"] == 132 and watched[0]["rating"] == 9.0 and watched[0]["facts_source"] == "IMDb"
    assert watchlist[0]["rating"] == 8.5 and watchlist[0]["rating_source"] == "IMDb" and watchlist[0]["hook"] == "One line." and watchlist[0]["matched"] == "Parasite (2019)"
    assert meta[0] == {"id": "h1", "audience": 8.5, "director": "Bong Joon Ho", "audience_source": "IMDb"}


def test_year_already_on_my_list_picks_the_right_remake(tmp_path):
    imdb_fixture(tmp_path)
    matches = imdb.match_titles([{"id": "a", "title": "Parasite", "kind": "Movie", "watched_year": None, "year_hint": 1982}, {"id": "b", "title": "Parasite", "kind": "Movie", "watched_year": None, "year_hint": 1950}], tmp_path)
    assert matches["a"]["imdb_id"] == "tt2" and matches["b"]["imdb_id"] == "tt1"


def test_genre_rules():
    genre = openlibrary.genre_from_subjects
    assert genre(["Horror fiction", "Fiction"], 2020) == "Horror"
    assert genre(["Science fiction", "Fantasy"], 2020) == "Sci-fi"
    assert genre(["Biography", "Chefs"], 2000) == "Memoir"
    assert genre(["Fiction", "Biography"], 2000) == "Literary fiction"
    assert genre(["England, fiction"], 1847) == "Classic"
    assert genre(["History", "Economics"], 2011) == "Nonfiction"
    assert genre([], 2011) == ""


def test_book_lookup_uses_the_first_search_hit():
    def fake_open(request, timeout):
        assert "title=Dune" in request.full_url and request.headers["User-agent"].startswith("media-index")
        return io.BytesIO(json.dumps({"docs": [{"key": "/works/OL1W", "subject": ["Science fiction", "Deserts"]}]}).encode())
    matches = openlibrary.match_books([{"id": 7, "title": "Dune: Deluxe", "author": "Frank Herbert", "year_pub": 1965}], opener=fake_open)
    assert matches == {"7": {"genre": "Sci-fi", "subjects": ["Science fiction", "Deserts"]}}


def test_book_genre_prefers_the_ai_tag_then_open_library():
    out = apply_book_facts({"books": [{"id": 1, "genre": "Horror"}, {"id": 2, "genre": ""}, {"id": 3, "genre": ""}]}, {"1": {"genre": "Fantasy"}, "2": {"genre": "Crime"}})
    assert [(book["genre"], book["genre_source"]) for book in out["books"]] == [("Horror", "AI"), ("Crime", "Open Library"), ("", "")]


def test_my_title_shorthand_is_understood():
    assert imdb.split_my_title("Suspiria (1977)") == ("Suspiria", 1977)
    assert imdb.split_my_title("Paradise S2") == ("Paradise", None)
    assert imdb.split_my_title("The Bear Final Season") == ("The Bear", None)
    assert imdb.split_my_title("1917") == ("1917", None)
    assert imdb.split_my_title("Blade Runner 2049") == ("Blade Runner 2049", None)


def test_stated_year_and_named_ids_beat_the_vote_rule(tmp_path):
    imdb_fixture(tmp_path)
    requests = [
        {"id": "a", "title": "Parasite (1982)", "kind": "Movie", "watched_year": None},
        {"id": "b", "title": "Severance S2", "kind": "Series", "watched_year": None},
        {"id": "c", "title": "Twin", "kind": "Movie", "watched_year": None},
    ]
    matches = imdb.match_titles(requests, tmp_path, overrides={"c": "tt6"})
    assert matches["a"]["imdb_id"] == "tt2"
    assert matches["b"]["imdb_id"] == "tt3"
    assert matches["c"]["imdb_id"] == "tt6" and matches["c"]["match"] == "named by me"
