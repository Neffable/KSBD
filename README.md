# Kill Six Billion Demons TTRPG

Working repository for a fan tabletop RPG set in the world of *Kill Six Billion Demons* by Abbadon (Tom Bloom).

The knowledge base website is published at https://neffable.github.io/KSBD/.

## Contents

- `docs/`: the website source.
  - `docs/lore/`: the lore section, one page per topic. These pages are the living version of the lore bible: edit them here.
  - `docs/lore/research/`: pages that pull in the topic research notes from `research/notes/`.
  - `docs/rules/`: placeholder for the TTRPG rules.
- `research/lore-bible.md`: the original single-file lore bible the lore pages were split from, kept as a research snapshot.
- `research/notes/`: the topic research notes, with inline sources. The site shows these directly, so edit them here.
- `mkdocs.yml`, `hooks/`: site configuration. Book tags such as `[B4]` are turned into badges, and tags from Book 4 onward are shown in red as late-story spoilers.

The comic is unfinished (Book 6 is still updating), so late-story lore may change.

## Working on the site

```sh
pip install -r requirements.txt
mkdocs serve
```

Then open http://127.0.0.1:8000/KSBD/. Every push to `main` rebuilds and publishes the site through GitHub Actions (`.github/workflows/pages.yml`).
