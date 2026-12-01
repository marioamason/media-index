"""Remove what should not be public before anything is written to the site folder."""
from __future__ import annotations

import csv
import hashlib
import io
import re
import secrets
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

# Workout titles that say nothing personal: app defaults, class names, my program's session names.
PLAIN_TITLE = re.compile(
    r"^(Morning|Lunch|Afternoon|Evening|Night) [A-Z][\w -]*$"
    r"|^\d+ min .+"
    r"|^Peloton - .+"
    r"|.+ · One Body$"
)
# Strava's default titles open with the time of day ("Afternoon Run"). That word goes.
TIME_OF_DAY = re.compile(r"^(Morning|Lunch|Afternoon|Evening|Night) (?=[A-Z])")
# A date followed by a clock time, with or without seconds and a UTC marker or offset.
CLOCK_TIME = re.compile(r"(\d{4}-\d{2}-\d{2})[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?")


def load_salt(path: Path) -> bytes:
    """A random secret kept outside the repo. Created on first use."""
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(secrets.token_hex(32), encoding="utf-8")
    return bytes.fromhex(path.read_text(encoding="utf-8").strip())


def surrogate_ids(values: list[str], salt: bytes, prefix: str = "w") -> dict[str, str]:
    """Map each source id to a keyed hash. Same input and salt give the same id; without the salt it cannot be reversed or guessed."""
    return {value: prefix + hashlib.blake2b(value.encode(), key=salt, digest_size=6).hexdigest() for value in dict.fromkeys(values)}


def _day_of(stamp: re.Match, home: ZoneInfo) -> str:
    """The calendar day of one timestamp. Stamps that carry a UTC marker or offset are moved to my timezone first."""
    if not stamp.group(2):
        return stamp.group(1)
    moment = datetime.fromisoformat(stamp.group(0).replace(" ", "T").replace("Z", "+00:00"))
    return moment.astimezone(home).date().isoformat()


def dates_only(text: str, home_timezone: str) -> str:
    """Cut every timestamp in a file down to its day, so nothing published says what time of day I did something."""
    home = ZoneInfo(home_timezone)
    return CLOCK_TIME.sub(lambda stamp: _day_of(stamp, home), text)


def clock_times(text: str) -> list[str]:
    """Every timestamp that still carries a clock time. The build refuses to finish if this is not empty."""
    return [stamp.group(0) for stamp in CLOCK_TIME.finditer(text)]


def plain_title(title: str, fallback: str) -> str:
    """Keep a workout title only if it is a default, a class or a program session, minus any time-of-day word. Otherwise use the sport."""
    if not PLAIN_TITLE.match(title or ""):
        return f"{fallback} session"
    return TIME_OF_DAY.sub("", title)


def read_csv(text: str) -> tuple[list[str], list[dict]]:
    reader = csv.DictReader(io.StringIO(text))
    return list(reader.fieldnames or []), list(reader)


def write_csv(columns: list[str], rows: list[dict]) -> str:
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=columns, lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return buffer.getvalue()


def scrub_workout_csv(text: str, id_column: str, id_map: dict[str, str], dropped_columns: tuple[str, ...] = (), title_column: str = "activity_name", sport_column: str = "cat") -> str:
    """Swap activity ids for keyed hashes, drop the listed columns (the start time), and clean the titles."""
    columns, rows = read_csv(text)
    kept = [column for column in columns if column not in dropped_columns]
    for row in rows:
        row[id_column] = id_map[row[id_column]]
        if title_column in row:
            row[title_column] = plain_title(row[title_column], row.get(sport_column) or "Workout")
    return write_csv(kept, [{column: row[column] for column in kept} for row in rows])
