"""
Measures how whole tracks of dance music are built: where the beat rests, for how long, and how the sound moves meanwhile.

    python analyse_form.py SOURCE GENRE --bpm 130 160 --out form.json [--source SOURCE ...]

SOURCE is a folder with a tracks.csv, as for cut_tracks.py, or a folder of WAV files with whole songs of Lyrebird. As in
analyse.py, an artist counts once, and the result only tells how the tracks are on the whole.
"""

import argparse
import json
import subprocess
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from analyse import FRAMES_PER_SECOND, HOP, ONSET_BANDS, RATE, WINDOW, band_powers, find_tempo, grid_phase
from analyse import onset_strength, pulse_strength
from cut_tracks import artist_name, tracks_of

BEATS_PER_BAR = 4
TEMPO_CLIP_SECONDS = 60
# The tempo of a whole track has to be this exact, or its last bars would drift off the grid.
FINE_BPM = np.arange(-0.15, 0.15, 0.002)
# A beat has its kick when the lows jump at least this much, next to the strong kicks of the same track.
KICK_SHARE = 0.4
STRONG_PERCENTILE = 90
# How far from the grid a kick may be, as a share of a beat.
KICK_REACH = 0.12
# A single kick within a rest, or a missing one within a beat, does not end it.
SMOOTHED_BEATS = 5
# Shorter rests are fills, longer ones are parts of the track.
SHORTEST_BREAK_BARS = 4
# A track whose kick is heard on fewer beats than this has another kind of beat, or was heard wrong.
MIN_KICK_SHARE = 0.35
BANDS = {"low": (30, 130), "middle": (300, 3000), "high": (6000, 15000)}
PARTS_OF_BREAK = 4
PARTS_OF_TRACK = 10
SECTION_WINDOW_BARS = 4
CHANGE_DB = 2.0


def decode_mono(path):
    command = ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-"]
    return np.frombuffer(subprocess.run(command, capture_output=True, check=True).stdout, dtype=np.float32)


def runs(flags):
    """The stretches of equal flags as (flag, start, end)."""
    edges = [0, *(np.flatnonzero(np.diff(flags.astype(int))) + 1), len(flags)]
    return [(bool(flags[start]), start, end) for start, end in zip(edges[:-1], edges[1:])]


def beat_grid(onsets, bpm_range):
    together = sum(band / (band.mean() + 1e-9) for band in onsets.values())
    middle = len(together) // 2
    half = int(TEMPO_CLIP_SECONDS * FRAMES_PER_SECOND / 2)
    bpm, reason = find_tempo(together[middle - half : middle + half], bpm_range)
    if reason:
        return None, reason
    candidates = bpm + FINE_BPM
    bpm = candidates[np.argmax(pulse_strength(onsets["low"], candidates / 60))]
    beat_frames = 60 / bpm * FRAMES_PER_SECOND
    phase, _ = grid_phase(onsets["low"], beat_frames)
    return (phase * beat_frames, beat_frames), None


def kicks_on_beats(low_onsets, start, beat_frames):
    count = int((len(low_onsets) - start) / beat_frames)
    reach = np.arange(-int(KICK_REACH * beat_frames), int(KICK_REACH * beat_frames) + 1)
    centres = (start + np.arange(count) * beat_frames).round().astype(int)
    strengths = low_onsets[np.clip(centres[:, None] + reach, 0, len(low_onsets) - 1)].max(axis=1)
    return strengths > KICK_SHARE * np.percentile(strengths, STRONG_PERCENTILE)


def smooth(flags):
    padded = np.pad(flags.astype(float), SMOOTHED_BEATS // 2, mode="edge")
    return np.convolve(padded, np.ones(SMOOTHED_BEATS) / SMOOTHED_BEATS, mode="valid") > 0.5


def levels_per_beat(powers, start, beat_frames, count):
    edges = (start + np.arange(count + 1) * beat_frames).astype(int)
    return {
        band: 10 * np.log10(np.array([power[a:b].mean() for a, b in zip(edges[:-1], edges[1:])]) + 1e-9)
        for band, power in powers.items()
    }


def section_lengths(levels, count):
    """The bars between clear changes of the sound."""
    bars = count // BEATS_PER_BAR
    matrix = np.array([level[: bars * BEATS_PER_BAR].reshape(bars, BEATS_PER_BAR).mean(axis=1) for level in levels.values()])
    window = SECTION_WINDOW_BARS
    change = np.zeros(bars)
    for bar in range(window, bars - window):
        before, after = matrix[:, bar - window : bar].mean(axis=1), matrix[:, bar : bar + window].mean(axis=1)
        change[bar] = np.abs(after - before).mean()
    peaks = [
        bar
        for bar in range(window, bars - window)
        if change[bar] >= CHANGE_DB and change[bar] == change[bar - window : bar + window + 1].max()
    ]
    return list(np.diff(peaks))


def analyse_form(path, bpm_range):
    samples = decode_mono(path)
    powers = band_powers(samples, {**ONSET_BANDS, "middle": BANDS["middle"]}, WINDOW, HOP)
    grid, reason = beat_grid({band: onset_strength(powers[band]) for band in ONSET_BANDS}, bpm_range)
    if reason:
        return {"discarded": reason}
    start, beat_frames = grid
    has_kick = kicks_on_beats(onset_strength(powers["low"]), start, beat_frames)
    if has_kick.mean() < MIN_KICK_SHARE:
        return {"discarded": "no steady kick"}
    beating = smooth(has_kick)
    levels = levels_per_beat({band: powers[band] for band in BANDS}, start, beat_frames, len(beating))
    # The level of the parts with a beat, which everything else is compared with.
    usual = {band: np.median(level[beating]) for band, level in levels.items()}
    stretches = runs(beating)
    first = next(a for flag, a, _ in stretches if flag)
    last = max(b for flag, _, b in stretches if flag)
    inside = [(a, b) for flag, a, b in stretches if not flag and a > first and b < last]
    breaks = [(a, b) for a, b in inside if b - a >= SHORTEST_BREAK_BARS * BEATS_PER_BAR]
    bars = len(beating) / BEATS_PER_BAR
    result = {
        "bpm": 60 * FRAMES_PER_SECOND / beat_frames,
        "bars": bars,
        "seconds": len(samples) / RATE,
        "beatlessStartBars": first / BEATS_PER_BAR,
        "beatlessEndBars": (len(beating) - last) / BEATS_PER_BAR,
        "breaks": len(breaks),
        "breakShare": sum(b - a for a, b in breaks) / len(beating),
        "missingKicksPer16Bars": (~has_kick[beating]).sum() / beating.sum() * 64,
        "breakBars": [(b - a) / BEATS_PER_BAR for a, b in breaks],
        "sectionBars": section_lengths(levels, len(beating)),
    }
    if breaks:
        a, b = max(breaks, key=lambda stretch: stretch[1] - stretch[0])
        result["longestBreakBars"] = (b - a) / BEATS_PER_BAR
        result["longestBreakAt"] = (a + b) / 2 / len(beating)
        for band in BANDS:
            for index, part in enumerate(np.array_split(levels[band][a:b], PARTS_OF_BREAK)):
                result[f"break.{band}.{index}"] = part.mean() - usual[band]
            result[f"afterBreak.{band}"] = levels[band][b : b + 32].mean() - levels[band][max(0, a - 32) : a].mean()
    for band in BANDS:
        for index, part in enumerate(np.array_split(np.arange(len(beating)), PARTS_OF_TRACK)):
            heard = levels[band][part][beating[part]]
            if len(heard) >= 8:
                result[f"track.{band}.{index}"] = np.median(heard) - usual[band]
    return result


def summarise(results):
    by_artist = defaultdict(list)
    for artist, result in results:
        by_artist[artist].append(result)
    names = sorted({name for _, result in results for name in result})
    summary = {}
    for name in names:
        if name in ("breakBars", "sectionBars"):
            # Every artist weighs the same, however many breaks their tracks have.
            weights = Counter()
            for clips in by_artist.values():
                lengths = [round(length / 4) * 4 for clip in clips for length in clip.get(name, [])]
                for length in lengths:
                    weights[length] += 1 / len(lengths)
            total = sum(weights.values())
            summary[name] = {str(length): round(weights[length] / total, 3) for length in sorted(weights)}
            continue
        values = [
            np.median([clip[name] for clip in clips if name in clip])
            for clips in by_artist.values()
            if any(name in clip for clip in clips)
        ]
        quartiles = [round(float(value), 2) for value in np.percentile(values, [10, 25, 50, 75, 90])]
        summary[name] = {"percentiles10to90": quartiles, "artists": len(values)}
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("sources", type=Path, nargs="+")
    parser.add_argument("--genre", required=True)
    parser.add_argument("--bpm", type=float, nargs=2, required=True, metavar=("LOW", "HIGH"))
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--workers", type=int, default=3)
    options = parser.parse_args()
    files = []
    for source in options.sources:
        if (source / "tracks.csv").exists():
            files += [(artist_name(row), source / row["file"]) for row in tracks_of(source, options.genre)]
        else:
            files += [(path.stem, path) for path in sorted(source.glob("*.wav"))]
    with ProcessPoolExecutor(options.workers) as pool:
        jobs = [pool.submit(analyse_form, path, options.bpm) for _, path in files]
        results = [(artist, job.result()) for (artist, _), job in zip(files, jobs)]
    kept = [(artist, result) for artist, result in results if "discarded" not in result]
    discarded = Counter(result["discarded"] for _, result in results if "discarded" in result)
    artists = len({artist for artist, _ in kept})
    report = {"files": len(files), "kept": len(kept), "artists": artists, "discarded": discarded, "measures": summarise(kept)}
    options.out.write_text(json.dumps(report, indent=1) + "\n")
    print(f"{options.out}: kept {len(kept)} of {len(files)} tracks by {artists} artists; discarded {dict(discarded)}")


if __name__ == "__main__":
    main()
