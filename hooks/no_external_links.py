"""Render links to sites outside the knowledge base as plain text.

Source citations stay in the Markdown (so the research trail is kept in the
repository), but the published pages only link within the site.
"""
import re

EXTERNAL_LINK = re.compile(r'<a href="https?://[^"]*"[^>]*>(.*?)</a>', re.DOTALL)


def on_page_content(html, **kwargs):
    return EXTERNAL_LINK.sub(r"\1", html)
