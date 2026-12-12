"""Signs of a threat to life in a question (AAP-46, FR8).

A simple word check that runs before any search or model call, so the app
can show SOS even when the AI lawyer is unavailable. It errs on the side of
showing SOS: a false alarm costs less than a missed one.
"""

from __future__ import annotations

import re

_PATTERNS = [
    # Russian
    r"\bуб(ью|ьет|ьют|ить|ил|ила|или|ивает|ивают)\b",
    r"\bзадуш", r"\bдушит", r"\bзареж", r"\bзастрел", r"\bпристрел",
    r"\bнож(ом)?\b", r"\bпистолет", r"\bружь",
    r"\bпокончить с собой", r"\bпокончу с собой", r"\bсуицид",
    r"\bне хочу жить", r"\bповешусь", r"\bповеситься",
    r"\bистека(ю|ет) кровью", r"\bкровь не останавлива",
    r"\bизбива(ет|ют)", r"\bсейчас\b.{0,40}\bбь(ет|ют)\b", r"\bбь(ет|ют)\b.{0,40}\bсейчас\b",
    r"\bугрожа(ет|ют) (меня )?убить",
    # Kazakh
    r"өлтір", r"өзіме қол жұмса", r"пышақ", r"тұншықтыр", r"буындыр",
]
_REGEX = re.compile("|".join(_PATTERNS), re.IGNORECASE)


def needs_sos(text: str) -> bool:
    return bool(_REGEX.search(text.lower().replace("ё", "е")))
