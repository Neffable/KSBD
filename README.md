# Kill Six Billion Demons TTRPG

Working repository for a fan tabletop RPG set in the world of *Kill Six Billion Demons* by Abbadon (Tom Bloom).

The knowledge base website is published at https://ksbd.neffable.au/, a custom domain set in the repository's Pages settings. The old address, https://neffable.github.io/KSBD/, redirects there.

## Contents

- `docs/`: the website source.
  - `docs/lore/`: the lore section, one page per topic, plus `places/` (the place guide), `seven.md` (the Seven Black Kings), `characters/` (one page per person, with `others.md` for minor figures) and `glossary.md`. These pages are the living version of the lore bible: edit them here.
  - `docs/lore/research/`: the "Sources" pages, which pull in the research notes from `research/notes/`. They are left out of site search.
  - `docs/rules/`: placeholder for the TTRPG rules.
- `research/lore-bible.md`: the original single-file lore bible the lore pages were split from, kept as a research snapshot.
- `research/notes/`: the topic research notes, with inline sources. The site shows these directly, so edit them here.
- `research/design-notes.md`: game-design ideas for the future rules. Not published: the lore site is purely informational, so design suggestions go here, not in `docs/` or `research/notes/`.
- `patch-notes/`: what's new, shown behind Patch notes on the app's title screen. Every pull request a player would notice adds one new file. See `patch-notes/README.md`.
- `art/`: the art collection to draw from, sorted into sections. Not published: pictures chosen for a page are copied to `docs/assets/art/`, shrunk and credited. See `art/README.md`.
- `docs/dev/` (developer resources: notes on other games) and `docs/rules/to-do.md` (developers' to-do): for us, not for readers. They're listed under `draft_docs` in `mkdocs.yml`, so they're never published; `mkdocs serve` shows them at `/dev/` and `/rules/to-do/`.
- `mkdocs.yml`, `hooks/`: site configuration.
  - `spoiler_tags.py`: book tags such as `[B4]` become badges, red from Book 4 onward.
  - `citations.py`: source citations and outside links are kept in the Markdown but hidden on the site.
  - `glossary_links.py`: the first mention of each glossary term on a page links to its entry. To add a term, add a `### Term { data-aliases="Term|terms" }` entry to `docs/lore/glossary.md`. For a person, add `data-page="characters/name.md"` after the aliases, and mentions link to their character page instead.

The comic is unfinished (Book 6 is still updating), so late-story lore may change.

## Working on the site

```sh
pip install -r requirements.txt
mkdocs serve
```

Then open http://127.0.0.1:8000/. Every push to `main` rebuilds and publishes the site through GitHub Actions (`.github/workflows/pages.yml`).
