"""The app's patch notes: patch-notes/*.md, one file per change (see its README),
gathered by day for the title screen (docs/assets/play-notes.js)."""

import datetime
import html
import os
import re

SECTIONS = ("App", "Rules", "Martial arts", "Fixes")


class PatchNoteError(Exception):
    pass


def _inline(text):
    text = html.escape(text, quote=False)
    text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text)
    return re.sub(r"\*(.+?)\*", r"<i>\1</i>", text)


def _read(path):
    """{section: [item, ...]} of one file."""
    name, out, at = os.path.basename(path), {}, None
    with open(path, encoding="utf-8") as fh:
        for n, line in enumerate(fh, 1):
            line = line.rstrip()
            if not line:
                continue
            if line.startswith("## "):
                at = line[3:].strip()
                if at not in SECTIONS:
                    raise PatchNoteError(f"patch-notes/{name}:{n}: heading '{at}' isn't one of {', '.join(SECTIONS)}")
            elif line.startswith("- ") and at:
                out.setdefault(at, []).append(_inline(line[2:].strip()))
            else:
                raise PatchNoteError(f"patch-notes/{name}:{n}: expected '- ' under a '## ' heading (see patch-notes/README.md)")
    if not out:
        raise PatchNoteError(f"patch-notes/{name}: no notes in it")
    return out


def load(folder):
    """[{"d": "2026-12-30", "s": [["App", [html, ...]], ...]}, ...], newest day first."""
    days = {}
    for name in sorted(os.listdir(folder)):
        if name == "README.md" or not name.endswith(".md"):
            continue
        try:
            day = datetime.date.fromisoformat(name[:10]).isoformat()
        except ValueError:
            day = None
        if not day or not re.fullmatch(r"(-[\w-]+)?\.md", name[10:]):
            raise PatchNoteError(f"patch-notes/{name}: name it like 2026-12-30-map-cards.md")
        for section, items in _read(os.path.join(folder, name)).items():
            days.setdefault(day, {}).setdefault(section, []).extend(items)
    return [{"d": d, "s": [[s, days[d][s]] for s in SECTIONS if s in days[d]]} for d in sorted(days, reverse=True)]
