"""Fail if any tracked text file (or a commit message) contains a term from .banned-terms.

.banned-terms is a local, untracked file with one term per line. No file, no check.
A line that starts with ! is a path to skip, for files where a term is a real name.
Usage: python scripts/check_terms.py            (scan the repo)
       python scripts/check_terms.py MSG_FILE   (scan one commit message file)
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEXT_SUFFIXES = {".py", ".js", ".html", ".css", ".md", ".json", ".csv", ".yml", ".yaml", ".toml", ".txt", ""}


def load_terms() -> list[str]:
    terms_file = ROOT / ".banned-terms"
    if not terms_file.exists():
        return []
    return [line.strip().lower() for line in terms_file.read_text(encoding="utf-8").splitlines() if line.strip()]


def split_terms(lines: list[str]) -> tuple[list[str], set[str]]:
    """Separate banned terms from skipped paths (lines starting with !)."""
    skipped = {line[1:].strip() for line in lines if line.startswith("!")}
    return [line for line in lines if not line.startswith("!")], skipped


def tracked_files() -> list[Path]:
    listed = subprocess.run(["git", "ls-files", "-co", "--exclude-standard"], cwd=ROOT, capture_output=True, text=True, check=True)
    return [ROOT / name for name in listed.stdout.splitlines() if (ROOT / name).suffix in TEXT_SUFFIXES]


def find_hits(paths: list[Path], terms: list[str]) -> list[str]:
    hits = []
    for path in paths:
        try:
            lowered = path.read_text(encoding="utf-8").lower()
        except (UnicodeDecodeError, OSError):
            continue
        hits.extend(f"{path.relative_to(ROOT) if path.is_relative_to(ROOT) else path}: '{term}'" for term in terms if term in lowered)
    return hits


def main() -> int:
    terms, skipped = split_terms(load_terms())
    if not terms:
        return 0
    paths = [Path(sys.argv[1])] if len(sys.argv) > 1 else [p for p in tracked_files() if p.relative_to(ROOT).as_posix().lower() not in skipped]
    hits = find_hits(paths, terms)
    for hit in hits:
        print(hit)
    return 1 if hits else 0


if __name__ == "__main__":
    raise SystemExit(main())
