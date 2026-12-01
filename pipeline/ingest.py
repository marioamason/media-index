"""Read the raw inputs: the base data files and the newest export of my saved changes."""
from __future__ import annotations

import json
from pathlib import Path

Collections = dict[str, dict[str, dict]]


def list_base_files(base_dir: Path) -> list[Path]:
    """Return every base data file, sorted so builds are repeatable."""
    if not base_dir.is_dir():
        raise FileNotFoundError(f"Base data folder not found: {base_dir}")
    return sorted(path for path in base_dir.iterdir() if path.suffix in {".json", ".csv"})


def read_json(path: Path) -> object:
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def newest_export(additions_dir: Path) -> Path | None:
    """Pick the most recent export file by name (names carry the export date)."""
    if not additions_dir.is_dir():
        return None
    exports = sorted(additions_dir.glob("media-index-export-*.json"))
    return exports[-1] if exports else None


def load_collections(export_path: Path | None) -> Collections:
    """Load saved collections from an export. No export means no additions, not an error."""
    if export_path is None:
        return {}
    payload = read_json(export_path)
    collections = payload.get("collections") if isinstance(payload, dict) else None
    if not isinstance(collections, dict):
        raise ValueError(f"{export_path.name} has no 'collections' object")
    for name, docs in collections.items():
        if not isinstance(docs, dict):
            raise ValueError(f"Collection '{name}' in {export_path.name} is not an object of documents")
    return collections
