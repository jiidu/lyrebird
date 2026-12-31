"""
Cuts a 30-second clip out of each full track of a source, so that analyse.py can measure whole tracks and the clips of the
Free Music Archive alike:

    python cut_tracks.py SOURCE GENRE FOLDER

SOURCE is a folder with a tracks.csv (file, artist, genre, beat_strength, verdict...). The clips come from the same places
of a track as those that render_songs.js takes from songs of Lyrebird. Tracks whose beat is hard to hear are left out.
"""

import argparse
import csv
import re
import subprocess
from pathlib import Path

CLIP_SECONDS = 30
CLIP_PLACES = (0.3, 0.4, 0.5, 0.6, 0.7)
# Found by comparing measured tempos with the labels of the tracks: weaker beats than this gave wrong ones.
MIN_BEAT_STRENGTH = 0.15


def tracks_of(source, genre):
    """The tracks of a genre whose beat is clear, in a fixed order."""
    with open(source / "tracks.csv", newline="") as file:
        rows = [row for row in csv.DictReader(file) if row["genre"] == genre]
    return [row for row in rows if float(row["beat_strength"] or 0) >= MIN_BEAT_STRENGTH]


def artist_name(row):
    """The artist in letters and digits only, since analyse.py reads it from the end of the file name."""
    return re.sub(r"[^a-z0-9]", "", row["artist"].lower()) or "unknown"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", type=Path)
    parser.add_argument("genre")
    parser.add_argument("folder", type=Path)
    options = parser.parse_args()
    options.folder.mkdir(parents=True, exist_ok=True)
    tracks = tracks_of(options.source, options.genre)
    for index, row in enumerate(tracks):
        start = float(row["seconds"]) * CLIP_PLACES[index % len(CLIP_PLACES)] - CLIP_SECONDS / 2
        output = options.folder / f"{index}_{artist_name(row)}.wav"
        command = ["ffmpeg", "-v", "error", "-y", "-ss", f"{start:.2f}", "-t", str(CLIP_SECONDS)]
        subprocess.run([*command, "-i", str(options.source / row["file"]), str(output)], check=True)
    print(f"{len(tracks)} clips of {options.genre} in {options.folder}")


if __name__ == "__main__":
    main()
