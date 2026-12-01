"""House rules for text the site shows. My site uses no em dashes."""
from __future__ import annotations

import re

EM_DASH = "\u2014"
_EM_DASH_WITH_SPACES = re.compile(r"[ \t]*\u2014[ \t]*")


def no_em_dashes(text: str, joiner: str) -> str:
    """Replace every em dash, and the spaces around it, with the joiner."""
    return _EM_DASH_WITH_SPACES.sub(joiner, text)
