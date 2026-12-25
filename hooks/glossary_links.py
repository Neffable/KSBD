"""Link the first mention of each glossary term on a page to its glossary entry.

Terms come from docs/lore/glossary.md. Each entry is a level-3 heading with
its spellings in a data-aliases attribute, for example:

    ### Atum { data-aliases="Atum|atum" }

An entry for a person can add data-page="characters/name.md" (relative to
docs/lore/). Mentions of that person then link to their character page
instead of the glossary entry.

Matching is case-sensitive and whole-word. Text inside headings, links and
code is left alone, and a term is not linked on the page its entry points to.
"""
import html
import posixpath
import re

from markdown.extensions.toc import slugify

GLOSSARY_SRC = "lore/glossary.md"
GLOSSARY_URL = "lore/glossary/"
# Overview pages that are mostly link tables; glossary links there are noise.
SKIP_PAGES = {GLOSSARY_SRC, "lore/index.md", "lore/research/index.md", "rules/character-sheet.md", "rules/quick-reference.md", "rules/creator.md", "app/creator.md"}
# Developer resources for games set outside KSBD. Their words (Guilder,
# Incubus, Shadow Arts...) mean something else there, so leave them unlinked.
SKIP_PREFIXES = ("dev/icon/", "dev/exalted-essence/", "dev/exalted-3e/")
ENTRY = re.compile(
    r'^### (.+?) \{ data-aliases="([^"]+)"(?: data-page="([^"]+)")? \}\n\n(.+?)(?=\n\n|\Z)', re.M | re.S
)
MD_LINK = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")
SKIP_TAGS = {"a", "code", "pre", "script", "style", "h1", "h2", "h3", "h4", "h5", "h6", "button", "label"}
TAG = re.compile(r"<(/?)([a-zA-Z0-9]+)[^>]*?(/?)>")

_terms = {}  # alias -> (key, url, tooltip, target page src paths)
_pattern = None


def on_config(config, **kwargs):
    global _pattern
    _terms.clear()
    path = posixpath.join(config["docs_dir"], GLOSSARY_SRC)
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    for title, aliases, page_md, body in ENTRY.findall(text):
        anchor = slugify(title, "-")
        targets = {
            posixpath.normpath(posixpath.join("lore", t.split("#")[0]))
            for _, t in MD_LINK.findall(body)
            if t.endswith(".md") or ".md#" in t
        }
        if page_md:
            src = posixpath.normpath(posixpath.join("lore", page_md))
            targets = {src}
            url = src[: -len("index.md")] if src.endswith("index.md") else src[:-3] + "/"
        else:
            url = GLOSSARY_URL + "#" + anchor
        first = re.split(r"(?<=\.)\s", MD_LINK.sub(r"\1", body).replace("*", ""))[0]
        for alias in aliases.split("|"):
            _terms[alias] = (anchor, url, first, targets)
    if _terms:
        alts = sorted(_terms, key=len, reverse=True)
        _pattern = re.compile(r"(?<![\w-])(" + "|".join(map(re.escape, alts)) + r")(?![\w-])")
    return config


def on_page_content(content, page, **kwargs):
    src = page.file.src_uri
    if _pattern is None or src in SKIP_PAGES or src.startswith(SKIP_PREFIXES):
        return content
    # Work with root-anchored paths so relpath never falls back to the build
    # machine's working directory (the home page's url is "", which used to
    # turn into "/" and produce links like /home/runner/work/...).
    page_url = "/" + page.url.lstrip("/")
    page_dir = page_url if page_url.endswith("/") else posixpath.dirname(page_url) + "/"
    done = set()
    out, skip = [], 0

    def link(m):
        alias = m.group(1)
        key, url, tip, targets = _terms[alias]
        if key in done or src in targets:
            return alias
        done.add(key)
        path, _, frag = url.partition("#")
        href = posixpath.relpath("/" + path, page_dir) + "/"
        if frag:
            href += "#" + frag
        return (
            f'<a class="glossary-term" href="{href}" '
            f'title="{html.escape(tip, quote=True)}">{alias}</a>'
        )

    pos = 0
    for m in TAG.finditer(content):
        chunk = content[pos:m.start()]
        out.append(chunk if skip else _pattern.sub(link, chunk))
        closing, name, selfclose = m.group(1), m.group(2).lower(), m.group(3)
        if name in SKIP_TAGS and not selfclose:
            skip += -1 if closing else 1
            skip = max(skip, 0)
        out.append(m.group(0))
        pos = m.end()
    tail = content[pos:]
    out.append(tail if skip else _pattern.sub(link, tail))
    return "".join(out)
