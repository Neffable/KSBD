"""Render book tags like [B4] or [B3–B6, heavy spoilers] as styled badges.

Tags from Book 4 onward get a "late" style so readers can spot late-story spoilers.
"""
import re

TAG = re.compile(r"\[B([1-6])(?:[–-]B?([1-6]))?(, heavy spoilers)?\](?!\()")
FENCE = re.compile(r"^(```|~~~)")


def _badge(m):
    first = int(m.group(1))
    last = int(m.group(2) or first)
    late = max(first, last) >= 4
    cls = "book-tag book-tag--late" if late else "book-tag"
    title = "Late-story spoiler" if late else "Book where this first appears"
    return f'<span class="{cls}" title="{title}">{m.group(0)[1:-1]}</span>'


def on_page_markdown(markdown, **kwargs):
    out, in_fence = [], False
    for line in markdown.split("\n"):
        if FENCE.match(line.strip()):
            in_fence = not in_fence
        out.append(line if in_fence else TAG.sub(_badge, line))
    return "\n".join(out)
