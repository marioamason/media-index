"""Every cleaning rule in one place. Change a rule here and every number downstream moves with it."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CleanRules:
    # A play counts once it has run this long.
    min_play_ms: int = 30_000
    # Rows that close a play. Exports before mid-2016 have no event type at all, so blanks are kept.
    end_event: str = "PLAY_END"
    keep_blank_event_type: bool = True
    # End reasons that mean I chose to leave the song early.
    skip_reasons: frozenset[str] = frozenset({"TRACK_SKIPPED_FORWARDS", "MANUALLY_SELECTED_PLAYBACK_OF_A_DIFF_ITEM"})
    # Devices that play into a room. Everything else is treated as headphones.
    room_devices: frozenset[str] = frozenset({"HOMEPOD", "APPLETV", "THIRD_PARTY_TV"})
    # A workout window is stretched by this much on both sides before plays are matched to it.
    workout_padding_seconds: int = 0
    # Gap that ends a listening session.
    session_gap_minutes: int = 30
