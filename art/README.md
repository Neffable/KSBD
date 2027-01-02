# Art collection

Source pictures for the website and the play app. This folder sits outside `docs/`, so the website build doesn't publish it.

## Where things go

- `characters/`: one or more pictures per person, such as `solomon-david-1.jpg`
- `peoples/`: whole races and the gods who made them, such as `four-peoples-1.jpg`
- `martial-arts/`: a panel showing the style in use, such as `ki-rata-1.jpg`
- `places/`: scenery and fight backgrounds
- `foes/`: angels, devils, guild thugs and monsters
- `items/`: weapons, relics and Keys

## Adding pictures

- Name files in lower case with dashes, for what they show, and number them if there are several.
- If you have a page with and without its text, add both and end the text one in `-text`. The site uses the clean one.
- Keep the largest version you have. Pictures can be shrunk later but not sharpened.
- To upload in the browser, open a section, then choose **Add file > Upload files**. GitHub takes up to 25 MB per file this way.

## Using a picture on the site

Copy only the chosen picture to `docs/assets/art/`, shrink it there, and credit the artist in plain text on the page. Leave the original here.

Site pictures are cropped by `tools/crop_art.py`: add the picture and its crop box there, then run it.

## Credits

The comic's art is by Abbadon (Tom Bloom), from *Kill Six Billion Demons*. Anything by someone else needs a line below with the file name and the artist.

### Other artists

- `characters/drowned-postman.svg`: drawn in code by Claude for the ready-made story *Forty Years Late*.
- `characters/sabat.svg`, `characters/wick.svg` and `characters/sweeper.svg`: drawn in code by Claude for the ready-made story *The Long Way Round*.
