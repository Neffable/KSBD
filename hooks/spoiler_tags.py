"""Render book tags like [B4] or [B3–B6, heavy spoilers] as styled badges.

Tags from Book 4 onward get a "late" style so readers can spot late-story spoilers.
[BW] marks lore that comes only from Broken Worlds, the creator's 2017 RPG.
"""
import re

from markdown.extensions.toc import slugify

TAG = re.compile(r"\[B(?:([1-6])(?:[–-]B?([1-6]))?(, heavy spoilers)?|(W))\](?!\()")
FENCE = re.compile(r"^(```|~~~)")
HEADING = re.compile(r"^(#{1,6})\s+(.*?)\s*$")


def _badge(m):
    if m.group(4):
        return (
            '<span class="book-tag book-tag--bw" '
            'title="From Broken Worlds, the creator\'s 2017 RPG">BW</span>'
        )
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
        if in_fence:
            out.append(line)
            continue
        heading = HEADING.match(line)
        if heading and TAG.search(line) and "{" not in line:
            # Keep the tag out of the anchor and the table of contents.
            level, text = heading.groups()
            plain = re.sub(r"\s+", " ", TAG.sub("", text)).strip()
            line = (
                f"{level} {TAG.sub(_badge, text)} "
                f'{{ #{slugify(plain, "-")} data-toc-label="{plain}" }}'
            )
        out.append(TAG.sub(_badge, line))
    return "\n".join(out)
