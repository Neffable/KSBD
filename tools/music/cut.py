"""Cut a piece of music into short MP3s that docs/assets/play-music.js plays back to
back as an endless loop, so a phone never has to hold the whole piece in memory.

usage: python3 tools/music/cut.py <original.mp3> <name> <start> <first hit> <loop hit> [about how long a piece is]

Times are in seconds in the original. The music plays from <start>. The ending is left
to ring out, and the opening comes in under it so that <first hit> lands at <loop hit>:
on the beat, after the last big hit. Needs ffmpeg and numpy. It writes
docs/assets/music/<name>-00.mp3 and so on, and <name>-loop.mp3, which is piece 00 with
the ending ringing over it; then put the numbers it prints into TRACKS in play-music.js.

What's there now (all by Scott Buckley, CC BY 4.0, from www.scottbuckley.com.au):
  cut.py Juggernaut.mp3 juggernaut 1.6 1.929 213.16
  cut.py sb_goliath.mp3 goliath 0.6 0.80 372.85
  cut.py sb_beyondthesewalls.mp3 beyond-these-walls 1.1 1.43 408.48
  cut.py sb_sanctuary.mp3 sanctuary 0.85 1.15 241.2
"""
import pathlib
import subprocess
import sys

import numpy as np

RATE, EXTRA = 44100, 0.4  # each piece runs on this long, for play-music.js to fade across
OUT = pathlib.Path(__file__).resolve().parents[2] / "docs/assets/music"


def main(src, name, start, first, again, about=15.0):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    music = np.frombuffer(raw, np.float32).reshape(-1, 2)
    at = lambda s: int(round(s * RATE))
    turn = again - first  # one time round
    n = max(2, round(turn / about))
    piece, more = turn / n, at(EXTRA)
    tail = music[at(start + turn):]
    if len(tail) > at(piece):
        sys.exit("the ending rings on for longer than one piece: use longer ones")
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob(f"{name}-*.mp3"):
        old.unlink()

    def save(which, x):
        p = OUT / f"{name}-{which}.mp3"
        tags = ["-metadata", "artist=Scott Buckley", "-metadata", f"title={name.replace('-', ' ').title()}", "-metadata", "copyright=CC BY 4.0, www.scottbuckley.com.au"]
        subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-", *tags, "-b:a", "128k", str(p)], input=np.clip(x, -1, 1).astype(np.float32).tobytes(), check=True)

    for i in range(n):
        a = at(start + i * piece)
        save(f"{i:02d}", music[a:a + at(piece) + more])
    loop = music[at(start):at(start) + at(piece) + more].copy()
    loop[:len(tail)] += tail
    save("loop", loop)
    size = sum(p.stat().st_size for p in OUT.glob(f"{name}-*.mp3"))
    print(f"{name}: {{ n: {n}, len: {piece:.5f} }}  one time round {turn:.2f} s, {size / 1e6:.1f} MB, loudest {np.abs(loop).max():.2f}")


main(*sys.argv[1:3], *map(float, sys.argv[3:]))
