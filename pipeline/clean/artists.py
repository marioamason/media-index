"""Attach an artist and genre to each play.

Play Activity has no artist column. Two other files in the export do: my library (title, album,
artist, genre) and the daily play history ("Artist - Song"). Matching is by name, most specific first.
"""
from __future__ import annotations

import pandas as pd


def _key(values: pd.Series) -> pd.Series:
    return values.fillna("").str.casefold().str.strip()


def library_table(tracks: list[dict]) -> pd.DataFrame:
    """One row per library track with the fields used for matching."""
    frame = pd.DataFrame(tracks)[["Title", "Album", "Artist", "Genre"]].rename(columns=str.lower)
    frame = frame[frame["title"].notna() & frame["artist"].notna()]
    return frame.assign(song_key=_key(frame["title"]), album_key=_key(frame["album"]))


def daily_table(daily: pd.DataFrame) -> pd.DataFrame:
    """Split 'Artist - Song' into its parts and total the plays per pair."""
    parts = daily["Track Description"].dropna().str.split(" - ", n=1, expand=True)
    frame = pd.DataFrame({"artist": parts[0], "title": parts[1], "plays": daily.loc[parts.index, "Play Count"].fillna(0)})
    frame = frame[frame["title"].notna()]
    totals = frame.assign(song_key=_key(frame["title"])).groupby(["song_key", "artist"], as_index=False)["plays"].sum()
    return totals.sort_values("plays", ascending=False)


def attach_artists(plays: pd.DataFrame, library: pd.DataFrame, daily: pd.DataFrame) -> pd.DataFrame:
    """Add artist, genre and artist_source ('library album', 'library title', 'daily history' or '')."""
    plays = plays.assign(song_key=_key(plays["song"]), album_key=_key(plays["album"]))

    by_album = library.drop_duplicates(["song_key", "album_key"]).set_index(["song_key", "album_key"])[["artist", "genre"]]
    one_artist = library.groupby("song_key")["artist"].nunique().eq(1)
    by_title = library[library["song_key"].map(one_artist)].drop_duplicates("song_key").set_index("song_key")[["artist", "genre"]]
    by_history = daily.drop_duplicates("song_key").set_index("song_key")["artist"]
    genre_of_artist = library.groupby("artist")["genre"].agg(lambda genres: genres.mode().iat[0] if genres.notna().any() else None)

    pair_index = pd.MultiIndex.from_frame(plays[["song_key", "album_key"]])
    from_album = by_album.reindex(pair_index).set_axis(plays.index)
    from_title = by_title.reindex(plays["song_key"]).set_axis(plays.index)
    from_history = by_history.reindex(plays["song_key"]).set_axis(plays.index)

    artist = from_album["artist"].fillna(from_title["artist"]).fillna(from_history)
    source = pd.Series("", index=plays.index)
    source[from_history.notna()] = "daily history"
    source[from_title["artist"].notna()] = "library title"
    source[from_album["artist"].notna()] = "library album"
    genre = from_album["genre"].fillna(from_title["genre"]).fillna(artist.map(genre_of_artist))
    return plays.assign(artist=artist, genre=genre, artist_source=source).drop(columns=["song_key", "album_key"])
