"""Match my watch titles to IMDb's public non-commercial datasets.

Source: https://developer.imdb.com/non-commercial-datasets/  (personal, non-commercial use).
Information courtesy of IMDb (https://www.imdb.com). Used with permission.
"""
from __future__ import annotations

import re
import shutil
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pandas as pd

BASE_URL = "https://datasets.imdbws.com/"
FILES = ("title.basics.tsv.gz", "title.ratings.tsv.gz", "title.crew.tsv.gz", "title.episode.tsv.gz", "name.basics.tsv.gz")
# Which IMDb title types each of my kinds may match.
KIND_TYPES = {
    "Movie": ("movie", "tvMovie", "video", "tvSpecial"),
    "Series": ("tvSeries", "tvMiniSeries"),
    "Anime": ("tvSeries", "tvMiniSeries", "movie"),
}
ALL_TYPES = sorted({title_type for types in KIND_TYPES.values() for title_type in types})
CHUNK_ROWS = 500_000
# A match is 'strong' when it is the only candidate or clearly the best-known one.
STRONG_VOTE_RATIO = 5
MIN_VOTES = 200
# How I write titles in my own list: "Paradise S2", "The Bear Final Season", "Suspiria (1977)".
SEASON_SUFFIX = re.compile(r"\s+(?:S\d+|Season\s+\d+|Final Season|Part\s+\d+)$", re.IGNORECASE)
STATED_YEAR = re.compile(r"\s+\(((?:19|20)\d\d)\)$")


def split_my_title(title: str) -> tuple[str, int | None]:
    """'Suspiria (1977)' -> ('Suspiria', 1977); 'Paradise S2' -> ('Paradise', None)."""
    title = SEASON_SUFFIX.sub("", title.strip())
    year = STATED_YEAR.search(title)
    if year:
        return title[: year.start()], int(year.group(1))
    return title, None


def download(cache_dir: Path, files: tuple[str, ...] = FILES) -> None:
    """Fetch any dataset file that is not already in the cache."""
    cache_dir.mkdir(parents=True, exist_ok=True)

    def fetch(name: str) -> None:
        target = cache_dir / name
        if target.exists():
            return
        partial = target.with_suffix(".part")
        with urllib.request.urlopen(BASE_URL + name, timeout=120) as response, partial.open("wb") as handle:
            shutil.copyfileobj(response, handle)
        partial.rename(target)

    with ThreadPoolExecutor(max_workers=len(files)) as pool:
        list(pool.map(fetch, files))


def title_key(titles: pd.Series) -> pd.Series:
    """Lower-case, '&' to 'and', punctuation out, single spaces. 'Se7en!' and 'se7en' compare equal."""
    cleaned = titles.fillna("").str.casefold().str.replace("&", " and ", regex=False)
    cleaned = cleaned.str.replace(r"[^\w\s]", "", regex=True).str.replace(r"\s+", " ", regex=True)
    return cleaned.str.strip()


def read_tsv(path: Path, columns: list[str], chunksize: int | None = None):
    return pd.read_csv(path, sep="\t", usecols=columns, na_values="\\N", dtype="string", quoting=3, chunksize=chunksize)


def find_candidates(basics_path: Path, wanted_keys: set[str], wanted_ids: set[str] = frozenset()) -> pd.DataFrame:
    """Scan title.basics once. Keep rows whose title matches a wanted key, or whose id I named myself."""
    columns = ["tconst", "titleType", "primaryTitle", "originalTitle", "startYear", "runtimeMinutes", "genres"]
    kept = []
    for chunk in read_tsv(basics_path, columns, CHUNK_ROWS):
        named = chunk[chunk["tconst"].isin(wanted_ids)]
        kept.append(named.assign(key="id:" + named["tconst"]))
        chunk = chunk[chunk["titleType"].isin(ALL_TYPES)]
        primary, original = title_key(chunk["primaryTitle"]), title_key(chunk["originalTitle"])
        by_primary = chunk[primary.isin(wanted_keys)].assign(key=primary)
        by_original = chunk[original.isin(wanted_keys) & ~primary.isin(wanted_keys)].assign(key=original)
        kept += [by_primary, by_original]
    found = pd.concat(kept, ignore_index=True)
    found["startYear"] = pd.to_numeric(found["startYear"], errors="coerce")
    found["runtimeMinutes"] = pd.to_numeric(found["runtimeMinutes"], errors="coerce")
    return found


def choose_match(request: dict, candidates: pd.DataFrame) -> dict | None:
    """Pick one IMDb title for one of mine, or none.

    Rules, in order: the type must fit my kind; it cannot be newer than the year I watched it;
    it must be from the year I wrote, if I wrote one; if my list already has a release year and a
    candidate is within a year of it, only those stay; it needs MIN_VOTES votes; the candidate with
    the most votes wins. The match is 'strong' when it is the only candidate left or has
    STRONG_VOTE_RATIO times the votes of the runner-up.
    """
    pool = candidates[candidates["titleType"].isin(KIND_TYPES.get(request["kind"], ALL_TYPES))]
    if pd.notna(request.get("stated_year")):
        pool = pool[pool["startYear"] == request["stated_year"]]
    hint = request.get("year_hint")
    if pd.notna(hint) and (pool["startYear"].sub(hint).abs() <= 1).any():
        pool = pool[pool["startYear"].sub(hint).abs() <= 1]
    watched_year = request.get("watched_year")
    if pd.notna(watched_year):
        pool = pool[pool["startYear"].isna() | (pool["startYear"] <= watched_year)]
    pool = pool[pool["votes"] >= MIN_VOTES].sort_values("votes", ascending=False)
    if pool.empty:
        return None
    best = pool.iloc[0]
    runner_up_votes = pool["votes"].iat[1] if len(pool) > 1 else 0
    strong = len(pool) == 1 or best["votes"] >= STRONG_VOTE_RATIO * runner_up_votes
    return {
        "imdb_id": best["tconst"],
        "imdb_title": best["primaryTitle"],
        "type": best["titleType"],
        "year": None if pd.isna(best["startYear"]) else int(best["startYear"]),
        "runtime_minutes": None if pd.isna(best["runtimeMinutes"]) else int(best["runtimeMinutes"]),
        "genres": [] if pd.isna(best["genres"]) else best["genres"].split(","),
        "rating": float(best["rating"]),
        "votes": int(best["votes"]),
        "match": "strong" if strong else "weak",
    }


def match_titles(requests: list[dict], cache_dir: Path, overrides: dict[str, str] | None = None) -> dict[str, dict]:
    """requests: [{'id', 'title', 'kind', 'watched_year'?}]. Returns {id: match} for titles that matched.

    overrides maps one of my ids straight to an IMDb id, for titles the rules get wrong.
    """
    overrides = overrides or {}
    wanted = pd.DataFrame(requests)
    parts = wanted["title"].map(split_my_title)
    wanted["key"] = title_key(parts.str[0])
    wanted["stated_year"] = parts.str[1]
    candidates = find_candidates(cache_dir / "title.basics.tsv.gz", set(wanted["key"]), set(overrides.values()))

    ratings = read_tsv(cache_dir / "title.ratings.tsv.gz", ["tconst", "averageRating", "numVotes"])
    ratings = ratings.rename(columns={"averageRating": "rating", "numVotes": "votes"}).astype({"rating": "float", "votes": "int"})
    candidates = candidates.merge(ratings, on="tconst", how="inner")
    by_key = {key: group for key, group in candidates.groupby("key")}

    matches = {}
    for request in wanted.to_dict("records"):
        named = by_key.get("id:" + overrides.get(request["id"], ""))
        if named is not None:
            matches[request["id"]] = {**choose_match({"kind": None}, named.assign(votes=named["votes"].clip(lower=MIN_VOTES))), "match": "named by me"}
        elif request["key"] in by_key:
            match = choose_match(request, by_key[request["key"]])
            if match:
                matches[request["id"]] = match
    add_directors(matches, cache_dir)
    add_episode_counts(matches, cache_dir)
    return matches


def add_directors(matches: dict[str, dict], cache_dir: Path) -> None:
    chosen = {match["imdb_id"] for match in matches.values()}
    crew = pd.concat(chunk[chunk["tconst"].isin(chosen)] for chunk in read_tsv(cache_dir / "title.crew.tsv.gz", ["tconst", "directors"], CHUNK_ROWS))
    director_ids = crew.dropna(subset=["directors"]).set_index("tconst")["directors"].str.split(",")
    needed = {name_id for ids in director_ids for name_id in ids}
    names = pd.concat(chunk[chunk["nconst"].isin(needed)] for chunk in read_tsv(cache_dir / "name.basics.tsv.gz", ["nconst", "primaryName"], CHUNK_ROWS))
    name_of = names.set_index("nconst")["primaryName"].to_dict()
    for match in matches.values():
        ids = director_ids.get(match["imdb_id"], [])
        match["directors"] = [name_of[name_id] for name_id in ids if name_id in name_of]


def add_episode_counts(matches: dict[str, dict], cache_dir: Path) -> None:
    series = {match["imdb_id"] for match in matches.values() if match["type"] in KIND_TYPES["Series"]}
    columns = ["tconst", "parentTconst", "seasonNumber"]
    episodes = pd.concat(chunk[chunk["parentTconst"].isin(series)] for chunk in read_tsv(cache_dir / "title.episode.tsv.gz", columns, CHUNK_ROWS))
    episodes["seasonNumber"] = pd.to_numeric(episodes["seasonNumber"], errors="coerce")
    summary = episodes.groupby("parentTconst").agg(episodes=("tconst", "size"), seasons=("seasonNumber", "max"))
    for match in matches.values():
        if match["imdb_id"] in summary.index:
            row = summary.loc[match["imdb_id"]]
            match["episodes"] = int(row["episodes"])
            match["seasons"] = None if pd.isna(row["seasons"]) else int(row["seasons"])
