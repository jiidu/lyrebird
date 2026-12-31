"""
Writes what analyse.py measured in real music into src/learned/electronic-rhythms.js, or into a file of its own beside it:

    python write_rhythms.py techno=techno.json house=house.json drumAndBass=dnb.json
    python write_rhythms.py techno=techno.json --check techno=lyrebird-techno.json

--check tells how well one half of the artists predicts the beats of the other half, next to how well the songs of
Lyrebird that are given do, and writes nothing. The table is worth using only when it predicts them better.

Clips from somewhere else than the Free Music Archive go into another file, which names its own source:

    python write_rhythms.py trance=trance.json --file trance-rhythms.js --export TRANCE_RHYTHMS --source "..."
"""

import argparse
import json
import math
import textwrap
from pathlib import Path

LEARNED = Path(__file__).parents[3] / "src" / "learned"
FREE_MUSIC_ARCHIVE = (
    "measurements over clips of the Free Music Archive dataset (Defferrard et al., https://github.com/mdeff/fma; "
    "metadata CC BY 4.0, the music under the Creative Commons licences of its artists)."
)
COMMENT_WIDTH = 116
BEATS = range(4)
STEPS = range(16)
BANDS = ("low", "mid", "high")
# A beat that fewer artists than this play is theirs and not the genre's.
MIN_ARTISTS = 8
MIN_SHARE = 0.01
# A beat that is repeated exactly is heard as the same only this often, because soft hits are near the limit of what counts:
# found by giving the analyser songs of Lyrebird whose repeats are known.
REPEATS_HEARD = 0.75
# Keeps a beat that a table has never seen from being impossible when tables are compared.
UNSEEN_SHARE = 0.005

HEADER = """/*
 * Learned: what the beats of electronic music are made of. Written by tools/learn/audio/write_rhythms.py; do not edit.
 *
 * {source}
 * {counts}.
 * Every number is a mean over artists, and a beat that fewer than {artists} of them play is left out.
 *
 * cells: for each beat of a bar, how often each way to fill its four 16ths is heard, in the lows (kick and bass), the
 *   middle (snare, clap, percussion, chords) and the highs (hats).
 * hits: how often each 16th of a bar is heard. accents: how strong it is on the average, where 1 is the mean of the bar.
 * kept: how often a beat is the same as it was a bar earlier. alike: how often it is the same as the beat before it.
 * swing: what tracks delay the 16ths between the eighths by, in 16ths: eight equally common amounts, without the most
 *   extreme tenth at either end. A third would be a triplet.
 */
"""


def cells_of(measures, band, beat, value):
    prefix = f"cells.{band}.{beat}."
    return {name.removeprefix(prefix): value(entry) for name, entry in measures.items() if name.startswith(prefix)}


def learned_cells(measures, band, beat):
    def share(entry):
        return round(entry["mean"], 3) if entry["artistsWithIt"] >= MIN_ARTISTS else 0

    return {cell: weight for cell, weight in cells_of(measures, band, beat, share).items() if weight >= MIN_SHARE}


def table_of(measures):
    def means(name):
        return [round(measures[f"{name}.{step}"]["mean"], 2) for step in STEPS]

    def repeats(name):
        return {band: round(measures[f"cells.{band}.{name}"]["mean"] / REPEATS_HEARD, 2) for band in BANDS}

    return {
        "cells": {band: [learned_cells(measures, band, beat) for beat in BEATS] for band in BANDS},
        "hits": {band: means(f"hits.{band}") for band in BANDS},
        "accents": {band: means(f"accent.{band}") for band in BANDS},
        "kept": repeats("kept"),
        "alike": repeats("alike"),
        # The method hears a straight beat now and then a hair early.
        # The outermost tenths are the habit of a few artists.
        "swing": [max(0, round(delay, 2)) for delay in measures["swing.delayIn16ths"]["deciles"][1:-1]],
    }


def surprise(expected, happened):
    """The bits that it takes to tell a beat that happened to somebody who expects the other table."""
    total = sum(share + UNSEEN_SHARE for share in expected.values())
    return -sum(share * math.log2((expected[cell] + UNSEEN_SHARE) / total) for cell, share in happened.items())


def check(genre, real, own):
    for band in BANDS:
        bits = {"other artists": 0, "Lyrebird": 0}
        for beat in BEATS:
            halves = [cells_of(real, band, beat, lambda entry, n=n: entry["halfMeans"][n]) for n in (0, 1)]
            songs = cells_of(own, band, beat, lambda entry: entry["mean"])
            bits["other artists"] += (surprise(halves[0], halves[1]) + surprise(halves[1], halves[0])) / 2
            bits["Lyrebird"] += (surprise(songs, halves[0]) + surprise(songs, halves[1])) / 2
        described = ", ".join(f"{name} {total:.2f} bits a bar" for name, total in bits.items())
        print(f"{genre} {band}: predicted by {described}")


def named_files(texts):
    return {name: json.loads(Path(path).read_text()) for name, path in (text.split("=", 1) for text in texts)}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("genres", nargs="+", metavar="GENRE=FILE")
    parser.add_argument("--check", nargs="+", default=[], metavar="GENRE=FILE")
    parser.add_argument("--file", default="electronic-rhythms.js", help="the name of the file in src/learned")
    parser.add_argument("--export", default="ELECTRONIC_RHYTHMS", help="the name of the table in it")
    parser.add_argument("--source", default=FREE_MUSIC_ARCHIVE, help="where the clips come from, and their licence")
    options = parser.parse_args()
    reports = named_files(options.genres)
    for name, own in named_files(options.check).items():
        check(name, reports[name]["measures"], own["measures"])
    if options.check:
        return
    tables = {name: table_of(report["measures"]) for name, report in reports.items()}
    counts = ", ".join(f"{name}: {report['kept']} clips by {report['artists']} artists" for name, report in reports.items())
    source = "\n * ".join(textwrap.wrap(f"Source: {options.source}", COMMENT_WIDTH))
    header = HEADER.format(source=source, counts=counts, artists=MIN_ARTISTS)
    LEARNED.mkdir(exist_ok=True)
    output = LEARNED / options.file
    output.write_text(f"{header}\nexport const {options.export} = {json.dumps(tables)};\n")
    print(f"{output}: now run prettier on it")


if __name__ == "__main__":
    main()
