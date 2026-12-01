"""Build the published data folder.  Usage: python -m pipeline.build"""
from __future__ import annotations

import json
import shutil
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from .books import merge_books
from .config import BuildConfig
from .facts import apply_book_facts, apply_title_facts, load_matches, year_hints
from .ingest import Collections, list_base_files, load_collections, newest_export, read_json
from .privacy import clock_times, dates_only, load_salt, read_csv, scrub_workout_csv, surrogate_ids
from .style import EM_DASH, no_em_dashes
from .watch import merge_watch


def write_json(path: Path, payload: object) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def build_snapshot(collections: Collections, config: BuildConfig) -> dict:
    """Keep only the saved collections this build is allowed to publish."""
    published = {name: dict(collections[name]) for name in config.public_collections if name in collections}
    for name, field in config.dropped_fields:
        if name in published:
            published[name] = {doc_id: {key: value for key, value in doc.items() if key != field} for doc_id, doc in published[name].items()}
    return {"collections": published}


def workout_id_map(config: BuildConfig) -> dict[str, str]:
    """One id mapping shared by every workout file, so joins between them still work."""
    source_ids: list[str] = []
    for name in config.workout_files:
        _, rows = read_csv((config.base_dir / name).read_text(encoding="utf-8"))
        source_ids.extend(row[config.workout_id_column] for row in rows)
    return surrogate_ids(source_ids, load_salt(config.salt_path))


def finish_file(path: Path, config: BuildConfig) -> None:
    """Last pass over one published file: dates only, no em dashes. Stops the build if either rule is still broken."""
    joiner = config.em_dash_sentence_joiner if path.name in config.sentence_files else config.em_dash_joiner
    text = no_em_dashes(dates_only(path.read_text(encoding="utf-8"), config.home_timezone), joiner)
    leftovers = clock_times(text)
    if leftovers:
        raise ValueError(f"{path.name} still holds clock times, for example {leftovers[0]}")
    if EM_DASH in text:
        raise ValueError(f"{path.name} still holds an em dash")
    path.write_text(text, encoding="utf-8")


def build(config: BuildConfig | None = None) -> dict[str, int]:
    """Run every step and return a small summary of what was written."""
    config = config or BuildConfig()
    collections = load_collections(newest_export(config.additions_dir))
    base_files = [path for path in list_base_files(config.base_dir) if path.name not in config.unpublished_files]
    handled = {"books.json", "watched.json", "watchlist.json", "watched_meta.json", *config.workout_files}

    if config.output_dir.exists():
        shutil.rmtree(config.output_dir)
    config.output_dir.mkdir(parents=True)

    passthrough = [path for path in base_files if path.name not in handled]
    with ThreadPoolExecutor(max_workers=config.max_workers) as pool:
        list(pool.map(lambda path: shutil.copyfile(path, config.output_dir / path.name), passthrough))

    books = merge_books(read_json(config.base_dir / "books.json"), collections)
    books = apply_book_facts(books, load_matches(config.enrichment_dir, "books.json"))
    write_json(config.output_dir / "books.json", books)

    watched, watchlist = merge_watch(
        read_json(config.base_dir / "watched.json"), read_json(config.base_dir / "watchlist.json"), collections
    )
    title_matches = load_matches(config.enrichment_dir, "titles.json")
    config.enrichment_dir.mkdir(parents=True, exist_ok=True)
    write_json(config.enrichment_dir / "hints.json", year_hints(watchlist))
    watched, watchlist, watched_meta = apply_title_facts(watched, watchlist, read_json(config.base_dir / "watched_meta.json"), title_matches)
    write_json(config.output_dir / "watched.json", watched)
    write_json(config.output_dir / "watchlist.json", watchlist)
    write_json(config.output_dir / "watched_meta.json", watched_meta)

    id_map = workout_id_map(config)
    for name in config.workout_files:
        scrubbed = scrub_workout_csv(
            (config.base_dir / name).read_text(encoding="utf-8"),
            config.workout_id_column, id_map, config.workout_dropped_columns,
        )
        (config.output_dir / name).write_text(scrubbed, encoding="utf-8")

    snapshot = build_snapshot(collections, config)
    write_json(config.output_dir / "snapshot.json", snapshot)

    published = sorted(config.output_dir.iterdir())
    with ThreadPoolExecutor(max_workers=config.max_workers) as pool:
        list(pool.map(lambda path: finish_file(path, config), published))

    return {
        "files_written": len(list(config.output_dir.iterdir())),
        "books": len(books.get("books", [])),
        "watched": len(watched),
        "watchlist": len(watchlist),
        "workouts": len(id_map),
        "titles_from_imdb": sum(row["facts_source"] == "IMDb" for row in watched + watchlist),
        "titles_from_ai": sum(row["facts_source"] == "AI" for row in watched + watchlist),
        "book_genres_ai": sum(book["genre_source"] == "AI" for book in books["books"]),
        "book_genres_open_library": sum(book["genre_source"] == "Open Library" for book in books["books"]),
        "saved_collections_published": len(snapshot["collections"]),
    }


if __name__ == "__main__":
    for key, value in build().items():
        print(f"{key}: {value}")
