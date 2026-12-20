"""Keep the published pages free of source citations and outside links.

The Markdown sources keep every citation and URL, so the research trail stays
in the repository. On the rendered site:

* parenthetical citations made only of outside links, such as "(Fandom: Atru)",
  are removed;
* " — [source]" citations are removed, at the end of a list item or before
  the full stop of a sentence;
* "Source:" / "Sources:" paragraphs made only of outside links are removed;
* table cells made only of outside links are emptied, and a table column that
  ends up empty everywhere (like "Key sources") is dropped;
* other "Sources: ..." runs of links, and bare URLs in parentheses, are removed;
* any other outside link is shown as plain text.
"""
import re

# Link text may hold inline tags but never another link, so a match can't run
# across paragraphs from one outside link to a later one.
TEXT = r"(?:(?!</?a[\s>]).)*?"
LINK = rf'<a href="https?://[^"]*"[^>]*>{TEXT}</a>'
SEP = r'(?:\s*(?:[;,]|and|via|also)\s*)'
# A cited link may carry a short note, as in "[Fandom: Throne](...) (seats)".
ITEM = rf"{LINK}(?:\s*\([^()<]{{1,40}}\))?"
LINKS = rf"{ITEM}(?:{SEP}*{ITEM})*"

PAREN = re.compile(rf"\s*\(\s*(?:[Ss]ources?:\s*)?{LINKS}\s*\.?\s*\)", re.DOTALL)
INLINE_SOURCES = re.compile(rf"\s*[Ss]ources?:\s*{LINKS}\s*\.?", re.DOTALL)
BARE_URL = re.compile(r"\s*\(https?://[^)\s]+\)")
SOURCE_PARA = re.compile(
    rf"<p>\s*[Ss]ources?(?: for [^:<]*)?:\s*{LINKS}\s*\.?\s*</p>", re.DOTALL
)
DASH = re.compile(
    rf"\s*[—–]\s*{LINKS}(?:{SEP}[^<]{{0,60}}?)?\s*\.?(?=\s*</(?:li|p)>)", re.DOTALL
)
# " — [source]." in the middle of a paragraph or list item.
# After a sentence that already ended ("use. — [source]. Next"), the
# citation's own full stop goes too.
DASH_MID = re.compile(rf"(?:(?<=\.)\s*[—–]\s*{LINKS}\.(?=\s|<)|\s*[—–]\s*{LINKS}(?=[.;](?:\s|<)))", re.DOTALL)
LINK_RE = re.compile(rf'<a href="https?://[^"]*"[^>]*>({TEXT})</a>', re.DOTALL)
ONLY_LINKS = re.compile(rf"^\s*(?:{LINKS})?\s*[.;,]?\s*$", re.DOTALL)
TABLE = re.compile(r"<table>.*?</table>", re.DOTALL)
ROW = re.compile(r"<tr>(.*?)</tr>", re.DOTALL)
CELL = re.compile(r"(<t([hd])[^>]*>)(.*?)(</t\2>)", re.DOTALL)


def _clean_table(table):
    rows = [[list(c.groups()) for c in CELL.finditer(r)] for r in ROW.findall(table)]
    if not rows:
        return table
    width = max(len(r) for r in rows)
    for row in rows:
        for cell in row:
            if cell[1] == "d" and ONLY_LINKS.match(cell[2]):
                cell[2] = ""
    body = [r for r in rows if any(c[1] == "d" for c in r)]
    drop = {
        i
        for i in range(width)
        if body and all(i >= len(r) or not r[i][2].strip() for r in body)
    }
    it = iter(rows)

    def row_sub(m):
        row = next(it)
        return "<tr>" + "".join(
            f"{a}{inner}{close}"
            for i, (a, _, inner, close) in enumerate(row)
            if i not in drop
        ) + "</tr>"

    return ROW.sub(row_sub, table)


def on_page_content(html, **kwargs):
    html = SOURCE_PARA.sub("", html)
    html = PAREN.sub("", html)
    html = DASH.sub("", html)
    html = DASH_MID.sub("", html)
    html = INLINE_SOURCES.sub("", html)
    html = BARE_URL.sub("", html)
    html = TABLE.sub(lambda m: _clean_table(m.group(0)), html)
    return LINK_RE.sub(r"\1", html)
