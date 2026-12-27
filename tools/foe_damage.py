"""Set the bonus damage every foe has for its Tier: python3 tools/foe_damage.py 2

A foe's damage bonus is Tier + 1 (give or take 1 or 2 for its type and role), plus this many times its
Tier. The stat blocks print the total, so nothing is added at the table. This changes the number everywhere it's
written:
- every stat block, in docs/rules/foes.md and docs/rules/compendium
- the table in foes.md, and the rules for changing a foe's Tier (foes.md, compendium/index.md, play.md)
- FOE_BONUS in docs/assets/play.js (saved enemies and fights follow it) and in tools/combat-sim/sim.py

With no number it says what the bonus is now. Afterwards, check by hand: the bruiser's Strike in
docs/rules/learn.md, the win rates in foes.md and compendium/encounters.md (tools/combat-sim/table.py targets),
and the numbers tools/play-fights/enemies.js and monsters.js expect.
"""
import glob
import re
import sys

APP, SIM = 'docs/assets/play.js', 'tools/combat-sim/sim.py'
ROMAN = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6}
BLOCK = re.compile(r'(\*\(?(?:Beyond the scale \(counts as )?Tier ([IV]+)\b[^\n]*?\bDamage \+)(\d+)')


def swap(path, *pairs):
    """Replace each pattern, which must be there exactly once."""
    text = open(path, encoding='utf-8').read()
    for pattern, new in pairs:
        text, n = re.subn(pattern, new, text)
        if n != 1:
            sys.exit(f'{path}: expected one match for {pattern!r}, found {n}. Nothing is written to this file.')
    open(path, 'w', encoding='utf-8').write(text)


def main():
    old = int(re.search(r'var FOE_BONUS = (\d+)', open(APP, encoding='utf-8').read())[1])
    if len(sys.argv) < 2:
        print(f"Foes' bonus damage is {old} x their Tier.")
        return
    new = int(sys.argv[1])
    blocks = 0
    for path in ['docs/rules/foes.md'] + sorted(glob.glob('docs/rules/compendium/*.md')):
        text = open(path, encoding='utf-8').read()
        text, n = BLOCK.subn(lambda m: m[1] + str(int(m[3]) + (new - old) * ROMAN[m[2]]), text)
        if n != len(re.findall(r'To hit \+\d+, Damage \+', text)):
            sys.exit(f'{path}: a stat block whose Tier this script can\'t read. Nothing is written to this file.')
        open(path, 'w', encoding='utf-8').write(text)
        blocks += n
    each = new + 1  # what one Tier more is worth
    tiers = f'{each} × Tier' if new else 'Tier'
    swap('docs/rules/foes.md', (r'(?m)^\| \*\*Damage bonus\*\* \|.*$', f'| **Damage bonus** | {tiers} + 1 | {tiers} + 1 | {tiers} + 2 | {tiers} |'))
    swap('docs/rules/compendium/index.md', (r'1 to hit, \d+ damage and', f'1 to hit, {each} damage and'),
         (r'its bonus to hit drops by 1 and its damage by \d+', f'its bonus to hit drops by 1 and its damage by {new}'))
    swap('docs/rules/play.md', (r'\+\d+ damage a Tier', f'+{each} damage a Tier'))
    swap(APP, (r'var FOE_BONUS = \d+', f'var FOE_BONUS = {new}'))
    swap(SIM, (r'(?m)^FOE_BONUS = \d+', f'FOE_BONUS = {new}'))
    print(f"Foes' bonus damage: {old} x Tier before, {new} x Tier now, in {blocks} stat blocks.")


if __name__ == '__main__':
    main()
