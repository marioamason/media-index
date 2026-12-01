"""Look up each book's subjects on Open Library and map them to one of my shelf genres.

Source: https://openlibrary.org/developers/api  (open data).
"""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

SEARCH_URL = "https://openlibrary.org/search.json"
USER_AGENT = "media-index (personal reading stats; https://github.com/marioamason/media-index)"
MAX_WORKERS = 4
RETRIES = 4
CLASSIC_BEFORE = 1950

# First rule that matches wins, so the specific genres sit above the general ones.
GENRE_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("Horror", ("horror", "ghost stories", "vampires", "zombies")),
    ("Sci-fi", ("science fiction", "dystopia", "space opera", "cyberpunk", "time travel")),
    ("Fantasy", ("fantasy", "magic", "dragons", "mythology")),
    ("Crime", ("mystery", "crime", "detective", "thriller", "suspense", "murder")),
    ("Romance", ("romance", "love stories")),
    ("Memoir", ("memoir", "autobiograph", "biography")),
)
FICTION_WORDS = ("fiction", "novel", "stories")


def genre_from_subjects(subjects: list[str], year_published: int | None) -> str:
    """One genre from a list of subjects, or '' when there are no subjects to go on."""
    lowered = [subject.casefold() for subject in subjects]
    if not lowered:
        return ""
    is_fiction = any(word in subject for subject in lowered for word in FICTION_WORDS)
    for genre, keywords in GENRE_RULES:
        if genre == "Memoir" and is_fiction:
            continue
        if any(keyword in subject for subject in lowered for keyword in keywords):
            return genre
    if not is_fiction:
        return "Nonfiction"
    if year_published and year_published < CLASSIC_BEFORE:
        return "Classic"
    return "Literary fiction"


def fetch_subjects(title: str, author: str, opener=urllib.request.urlopen) -> list[str] | None:
    """Subjects of the best Open Library match for a title and author. None when nothing matched."""
    query = urllib.parse.urlencode({"title": title, "author": author, "fields": "key,subject", "limit": 1})
    request = urllib.request.Request(f"{SEARCH_URL}?{query}", headers={"User-Agent": USER_AGENT})
    for attempt in range(RETRIES):
        try:
            with opener(request, timeout=30) as response:
                docs = json.load(response).get("docs", [])
            return docs[0].get("subject", []) if docs else None
        except urllib.error.HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504):
                raise
        except (urllib.error.URLError, TimeoutError):
            pass
        time.sleep(2 ** attempt)
    return None


def match_books(books: list[dict], opener=urllib.request.urlopen) -> dict[str, dict]:
    """books: [{'id', 'title', 'author', 'year_pub'}]. Returns {id: {'genre', 'subjects'}} for matched books."""
    def lookup(book: dict) -> tuple[str, dict | None]:
        subjects = fetch_subjects(book["title"].split(":")[0], book["author"], opener)
        if subjects is None:
            return str(book["id"]), None
        return str(book["id"]), {"genre": genre_from_subjects(subjects, book.get("year_pub")), "subjects": subjects[:12]}

    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        return {book_id: result for book_id, result in pool.map(lookup, books) if result is not None}
