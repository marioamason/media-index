"""Every decision the build makes lives here, so the rest of the code has no magic values."""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class BuildConfig:
    """Paths and rules for one build."""

    base_dir: Path = REPO_ROOT / "raw" / "base"
    additions_dir: Path = REPO_ROOT / "raw" / "additions"
    output_dir: Path = REPO_ROOT / "site" / "data"
    enrichment_dir: Path = REPO_ROOT / "enrichment"
    salt_path: Path = REPO_ROOT / "raw" / ".salt"

    # Saved collections that are baked into the published snapshot as they are.
    public_collections: tuple[str, ...] = ("booklog", "reading", "wrank", "shelves", "marathons", "queue")
    # Saved collections that are folded into data files by a merge step instead.
    merged_collections: tuple[str, ...] = ("books", "log")
    # Fields removed from published collections (where a book came from is nobody's business).
    dropped_fields: tuple[tuple[str, str], ...] = (("booklog", "source"),)
    # Everything else in an export is left out (private, or belongs to a page this build does not have).

    # Base files this build does not publish because no page in it reads them.
    unpublished_files: frozenset[str] = frozenset(
        {"recs.json", "picks.json", "outside.json", "run_songs.json", "library.json", "library_albums.json"}
    )

    # Workout rows: column holding the source activity id, and columns that are not published (the start time).
    workout_files: tuple[str, ...] = ("wk_workouts.csv", "wk_plays.csv")
    workout_id_column: str = "activity_id"
    workout_dropped_columns: tuple[str, ...] = ("time",)

    # Every published timestamp is cut to its day in this timezone. No clock times leave the build.
    home_timezone: str = "America/Chicago"

    # Em dashes in the data are swapped out: a comma in files that hold sentences, a middle dot in names and labels.
    em_dash_joiner: str = " \u00b7 "
    em_dash_sentence_joiner: str = ", "
    sentence_files: frozenset[str] = frozenset({"watchlist.json", "watched.json"})

    max_workers: int = 8
    extra: dict = field(default_factory=dict)
