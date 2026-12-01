"""Remove what should not be public before anything is written to the site folder."""
from __future__ import annotations

import csv
import hashlib
import io
import re
import secrets
from pathlib import Path

# Workout titles that say nothing personal: app defaults, class names, my program's session names.
PLAIN_TITLE = re.compile(
    r"^(Morning|Lunch|Afternoon|Evening|Night) [A-Z][\w -]*$"
    r"|^\d+ min .+"
    r"|^Peloton - .+"
    r"|.+ · One Body$"
)


def load_salt(path: Path) -> bytes:
    """A random secret kept outside the repo. Created on first use."""
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(secrets.token_hex(32), encoding="utf-8")
    return bytes.fromhex(path.read_text(encoding="utf-8").strip())


def surrogate_ids(values: list[str], salt: bytes, prefix: str = "w") -> dict[str, str]:
    """Map each source id to a keyed hash. Same input and salt give the same id; without the salt it cannot be reversed or guessed."""
    return {value: prefix + hashlib.blake2b(value.encode(), key=salt, digest_size=6).hexdigest() for value in dict.fromkeys(values)}


def round_to_hour(clock: str) -> str:
    """'12:47' -> '13:00'. Anything that is not HH:MM is returned unchanged."""
    hours, _, minutes = clock.partition(":")
    if not (hours.isdigit() and minutes.isdigit()):
        return clock
    rounded = (int(hours) + (1 if int(minutes) >= 30 else 0)) % 24
    return f"{rounded:02d}:00"


def plain_title(title: str, fallback: str) -> str:
    """Keep a workout title only if it is a default, a class or a program session. Otherwise use the sport."""
    return title if PLAIN_TITLE.match(title or "") else f"{fallback} session"


def read_csv(text: str) -> tuple[list[str], list[dict]]:
    reader = csv.DictReader(io.StringIO(text))
    return list(reader.fieldnames or []), list(reader)


def write_csv(columns: list[str], rows: list[dict]) -> str:
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=columns, lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return buffer.getvalue()


def scrub_workout_csv(text: str, id_column: str, time_column: str, id_map: dict[str, str], title_column: str = "activity_name", sport_column: str = "cat") -> str:
    """Swap activity ids for keyed hashes, coarsen start times to the hour, and drop personal titles."""
    columns, rows = read_csv(text)
    for row in rows:
        row[id_column] = id_map[row[id_column]]
        if time_column in row:
            row[time_column] = round_to_hour(row[time_column])
        if title_column in row:
            row[title_column] = plain_title(row[title_column], row.get(sport_column) or "Workout")
    return write_csv(columns, rows)
