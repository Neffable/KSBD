# Patch notes

What the app shows behind **Patch notes** on its title screen. `hooks/patch_notes.py` reads this folder when the site is built.

**Every pull request that a player would notice adds one new file here.** Never add to someone else's file: one file per change means two pull requests can't conflict.

- **Name:** the day and a few words, such as `2026-12-30-map-cards.md`. For today's date use `TZ=Australia/Perth date +%F`. The same day's files are shown together.
- **Inside:** one or more of the headings below, each with a list. One line per item, in plain words, saying what's different for the player. `**bold**` and `*italic*` work, links don't.

```markdown
## App
- Point at a hex to see what its ground does, in large numbers.

## Fixes
- Mathra's Strikes now use The Line.
```

| Heading | For |
| --- | --- |
| `## App` | Screens, sounds, pictures, new ways to play |
| `## Rules` | Combat, Disciplines, foes, gear and balance |
| `## Martial arts` | The styles' trees |
| `## Fixes` | Things that were broken |

Leave out what no player sees: tests, fight simulations, clean-up, notes for developers. The build stops with a message if a file is laid out some other way.
