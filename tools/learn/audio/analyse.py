"""
Measures the rhythm and the sound of a folder of audio files, and sums the folder up in one JSON file.

Needs ffmpeg, and Python with numpy and scipy (keep the virtual environment outside the repository):

    python analyse.py FOLDER --bpm 120 145 --beat four --out techno.json

--bpm is the range of tempos that belong to the genre. A clip whose tempo is outside it, or not steady, is discarded.
--beat tells how to find the first step of a bar: "four" for a kick on every beat, "two-step" for drum and bass.

Real music and songs of Lyrebird (see render_songs.js) go through the same measurements, so that what the method gets
wrong, it gets wrong in both. The result holds only medians and quartiles over the whole folder: nothing of a single
track. Clips are named <track>_<artist>, and an artist counts once however many clips there are.
"""

import argparse
import json
import subprocess
import sys
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from itertools import product
from pathlib import Path

import numpy as np
from scipy.signal import stft

RATE = 44100
HOP = 256
WINDOW = 1024
FRAMES_PER_SECOND = RATE / HOP
STEPS = 16
STEPS_PER_BEAT = 4
MIN_SECONDS = 15
SILENCE = 1e-4
# Stevens's power law: loudness grows about as the cube root of power.
LOUDNESS_EXPONENT = 0.3

# Where a kick, a snare or clap, and hats are heard best, in Hz.
ONSET_BANDS = {"low": (30, 130), "mid": (200, 2500), "high": (6000, 15000)}
SPECTRUM_BANDS = {
    "20-60": (20, 60),
    "60-120": (60, 120),
    "120-300": (120, 300),
    "300-1k": (300, 1000),
    "1k-3k": (1000, 3000),
    "3k-6k": (3000, 6000),
    "6k-12k": (6000, 12000),
    "12k-15k": (12000, 15000),
}
SPECTRUM_WINDOW = 8192

# Tempos that are searched, whatever the genre: a clip belongs to the genre only when its best tempo does.
SEARCHED_BPM = (60, 200)
BPM_STEP = 0.02
# The strengths of the beat, the eighths and the 16ths in the score of a tempo.
TEMPO_HARMONICS = {1: 1.0, 2: 1.0, 4: 1.0}
# The best tempo within the range has to reach this share of the best tempo anywhere, and stand out from the rest.
MIN_SHARE_OF_BEST = 0.9
MIN_TEMPO_CONTRAST = 5.0
# How much of the onsets fall on the grid of 16ths: 0 is anywhere, 1 is exactly on it.
MIN_GRID_FIT = 0.12

# What the bars of each kind of beat are lined up with: the steps with a kick, and those with a snare or a clap.
BEATS = {"four": ([0, 4, 8, 12], [4, 12]), "two-step": ([0, 10], [4, 12])}
# Every way to fill the four steps of a beat.
CELLS = {"".join("x" if hit else "." for hit in cell): cell for cell in product((False, True), repeat=STEPS_PER_BEAT)}
# A step is a hit when it is at least this strong next to the strong steps of the same clip.
HIT_SHARE = 0.4
STRONG_PERCENTILE = 95
# Later than this many 16ths, an offbeat would belong to the next step.
SWING_SEARCH = (-0.15, 0.45)
SWING_GRID = 0.01


def decode(path):
    command = ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(RATE), "-"]
    raw = subprocess.run(command, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2)


def band_powers(mono, bands, window, hop):
    frequencies, _, spectrum = stft(mono, RATE, nperseg=window, noverlap=window - hop, boundary=None, padded=False)
    power = np.abs(spectrum) ** 2
    return {name: power[(frequencies >= low) & (frequencies < high)].sum(axis=0) for name, (low, high) in bands.items()}


def onset_strength(power):
    """
    How much louder a band gets from one moment to the next. The power is compressed about as the ear does it: in decibels
    every ripple of a held bass would count as much as a kick, and as it is only the loudest hits would count at all.
    """
    level = (power / (np.percentile(power, 95) + 1e-12)) ** LOUDNESS_EXPONENT
    return np.concatenate([[0], np.maximum(level[2:] - level[:-2], 0), [0]])


def pulse_strength(onsets, frequencies):
    """How strongly the onsets repeat at each frequency (Hz), as a share of all onsets."""
    times = np.arange(len(onsets)) / FRAMES_PER_SECOND
    centred = onsets - onsets.mean()
    return np.array([abs(np.dot(centred, np.exp(-2j * np.pi * f * times))) for f in frequencies]) / onsets.sum()


def find_tempo(onsets, bpm_range):
    """The steady tempo of a clip within a range, or None with the reason why there is no such tempo."""
    coarse = np.arange(SEARCHED_BPM[0], SEARCHED_BPM[1], 0.25)

    def score(bpms):
        return sum(weight * pulse_strength(onsets, bpms / 60 * n) for n, weight in TEMPO_HARMONICS.items())

    scores = score(coarse)
    inside = (coarse >= bpm_range[0]) & (coarse <= bpm_range[1])
    best = coarse[inside][np.argmax(scores[inside])]
    # Half and double tempo are the same music written in another way, so they do not speak against the best one.
    related = np.any([np.abs(coarse / best - ratio) < 0.03 for ratio in (0.5, 1, 2)], axis=0)
    if scores[inside].max() < MIN_SHARE_OF_BEST * scores[~related].max():
        return None, "tempo outside the genre"
    if scores[inside].max() < MIN_TEMPO_CONTRAST * np.median(scores):
        return None, "no steady beat"
    fine = np.arange(best - 0.5, best + 0.5, BPM_STEP)
    return float(fine[np.argmax(score(fine))]), None


def grid_phase(onsets, step_frames):
    """Where in a step the onsets gather, as a share of a step, and how tightly they do."""
    turns = np.exp(-2j * np.pi * np.arange(len(onsets)) / step_frames)
    centre = np.dot(onsets, turns) / onsets.sum()
    return (-np.angle(centre) / (2 * np.pi)) % 1, abs(centre)


def steps_of(onsets, start_frame, step_frames):
    """The strongest onset around each step, as whole bars of 16 steps."""
    count = int((len(onsets) - start_frame) / step_frames - 0.5)
    # From just before a step to where a swung one falls.
    reach = np.arange(-int(0.25 * step_frames), int(0.45 * step_frames) + 1)
    centres = (start_frame + np.arange(count) * step_frames).round().astype(int)
    values = onsets[np.clip(centres[:, None] + reach, 0, len(onsets) - 1)].max(axis=1)
    return values[: count // STEPS * STEPS].reshape(-1, STEPS)


def first_step(bars, beat):
    """How many steps to turn the bars, so that their kicks and snares fall where those of the beat do."""
    kicks, snares = BEATS[beat]

    def fit(turn):
        low, mid = (np.roll(bars[band].mean(axis=0), -turn) for band in ("low", "mid"))
        return low[kicks].mean() / (low.mean() + SILENCE) + mid[snares].mean() / (mid.mean() + SILENCE)

    return max(range(STEPS), key=fit)


def beat_cells(hits):
    """
    What the beats of a bar consist of. A cell is one beat written as four steps, such as "x.x."; the measures tell how
    often each occurs on each beat of the bar, how often a beat is the same as it was a bar earlier (kept), and how often
    it is the same as the beat before it in the bar (alike).
    """
    beats = hits.reshape(len(hits), STEPS // STEPS_PER_BEAT, STEPS_PER_BEAT)
    measures = {
        f"{beat}.{name}": (beats[:, beat] == cell).all(axis=1).mean()
        for beat in range(beats.shape[1])
        for name, cell in CELLS.items()
    }
    measures["kept"] = (beats[1:] == beats[:-1]).all(axis=2).mean()
    measures["alike"] = (beats[:, 1:] == beats[:, :-1]).all(axis=2).mean()
    return measures


def offbeat_delay(onsets, start_frame, step_frames):
    """How late the steps between the eighths are, in 16ths: 0 is straight, a third is a triplet."""
    delays = np.arange(*SWING_SEARCH, SWING_GRID)
    pairs = int((len(onsets) - start_frame) / (2 * step_frames)) - 1
    frames = start_frame + (2 * np.arange(pairs)[:, None] + delays[None, :]) * step_frames
    positions = np.arange(len(onsets))
    even = np.interp(np.maximum(frames, 0), positions, onsets).mean(axis=0)
    odd = np.interp(frames + step_frames, positions, onsets).mean(axis=0)
    if odd.max() < HIT_SHARE * even.max():
        return None
    return float(delays[odd.argmax()] - delays[even.argmax()])


def pumping_depth(power, start_frame, step_frames):
    """How far the middle of the sound sinks after the start of a beat and comes back before the next one, in decibels."""
    beat_frames = STEPS_PER_BEAT * step_frames
    beats = int((len(power) - start_frame) / beat_frames) - 1
    phases = (np.arange(STEPS) + 0.5) / STEPS
    frames = (start_frame + (np.arange(beats)[:, None] + phases) * beat_frames).astype(int)
    level = np.median(10 * np.log10(power[frames] + 1e-12), axis=0)
    # The first quarter of a beat holds the click of the kick itself.
    return float(level[STEPS // 2 :].max() - level[STEPS // 8 : STEPS // 2].min())


def dynamics(samples):
    mono = samples.mean(axis=1)
    rms = np.sqrt(np.mean(samples**2))
    blocks = mono[: len(mono) // RATE * RATE].reshape(-1, RATE)
    levels = 20 * np.log10(np.sqrt((blocks**2).mean(axis=1)) + 1e-6)
    return {
        "rmsDb": 20 * np.log10(rms),
        "crestDb": 20 * np.log10(np.abs(samples).max() / rms),
        "loudnessRangeDb": np.percentile(levels, 95) - np.percentile(levels, 10),
    }


def analyse(path, bpm_range, beat):
    """The measurements of one file, or the reason why it is discarded."""
    try:
        samples = decode(path)
    except subprocess.CalledProcessError:
        return {"discarded": "cannot be decoded"}
    if len(samples) < MIN_SECONDS * RATE or np.sqrt(np.mean(samples**2)) < SILENCE:
        return {"discarded": "too short or silent"}
    mono = samples.mean(axis=1)
    side = (samples[:, 0] - samples[:, 1]) / 2
    powers = band_powers(mono, {**ONSET_BANDS, "body": (300, 3000)}, WINDOW, HOP)
    onsets = {band: onset_strength(powers[band]) for band in ONSET_BANDS}
    together = sum(onsets[band] / (onsets[band].mean() + SILENCE) for band in ONSET_BANDS)
    bpm, reason = find_tempo(together, bpm_range)
    if reason:
        return {"discarded": reason}
    step_frames = 60 / bpm / STEPS_PER_BEAT * FRAMES_PER_SECOND
    # The steps on the eighths tell where the grid is; those between them may be swung.
    phase, _ = grid_phase(together, 2 * step_frames)
    _, fit = grid_phase(together, step_frames)
    if fit < MIN_GRID_FIT:
        return {"discarded": "onsets off the grid"}
    start = phase * 2 * step_frames
    bars = {band: steps_of(onsets[band], start, step_frames) for band in ONSET_BANDS}
    turn = first_step(bars, beat)
    start += turn * step_frames
    bars = {band: steps_of(onsets[band], start, step_frames) for band in ONSET_BANDS}

    result = {"bpm": bpm, "gridFit": fit, **{f"dynamics.{name}": value for name, value in dynamics(samples).items()}}
    for band, steps in bars.items():
        hits = steps > HIT_SHARE * np.percentile(steps, STRONG_PERCENTILE)
        strengths = steps.mean(axis=0) / (steps.mean() + SILENCE)
        for step in range(STEPS):
            result[f"hits.{band}.{step}"] = hits[:, step].mean()
            result[f"accent.{band}.{step}"] = strengths[step]
        result.update({f"cells.{band}.{name}": share for name, share in beat_cells(hits).items()})
        result[f"hitsPerBar.{band}"] = hits.sum(axis=1).mean()
        # How many of the 16 steps change from one bar to the next.
        result[f"stepsChangedPerBar.{band}"] = (hits[1:] != hits[:-1]).sum(axis=1).mean()
    delay = offbeat_delay(onsets["high"], start, step_frames)
    if delay is not None:
        result["swing.delayIn16ths"] = delay
    result["pumpingDb"] = pumping_depth(powers["body"], start, step_frames)

    spectrum = band_powers(mono, SPECTRUM_BANDS, SPECTRUM_WINDOW, SPECTRUM_WINDOW // 2)
    totals = {band: power.sum() for band, power in spectrum.items()}
    everything = sum(totals.values())
    for band, total in totals.items():
        result[f"spectrumDb.{band}"] = 10 * np.log10(total / everything + 1e-9)
    # The brightness of each bar, and how much it moves.
    bar_frames = step_frames * STEPS * HOP / (SPECTRUM_WINDOW // 2)
    centres = np.array([np.sqrt(low * high) for low, high in SPECTRUM_BANDS.values()])
    matrix = np.array(list(spectrum.values()))
    count = int(matrix.shape[1] / bar_frames)
    per_bar = np.array([matrix[:, int(n * bar_frames) : int((n + 1) * bar_frames)].sum(axis=1) for n in range(count)])
    levels = 10 * np.log10(per_bar / per_bar.sum(axis=1, keepdims=True) + 1e-9)
    octaves = (np.sqrt(per_bar) @ np.log2(centres)) / np.sqrt(per_bar).sum(axis=1)
    result["movement.brightnessOctaves"] = octaves.std()
    result["movement.spectrumDbPerBar"] = np.abs(np.diff(levels[:, :-1], axis=0)).mean()
    above_bass = {"above": (200, 15000)}
    side_power, mid_power = (band_powers(part, above_bass, WINDOW, HOP)["above"].sum() for part in (side, mono))
    result["widthDb"] = 10 * np.log10(side_power / mid_power + 1e-6)
    return {name: float(value) for name, value in result.items()}


def summarise(results):
    """Quartiles over artists: each artist is the median of their clips."""
    by_artist = defaultdict(list)
    for artist, result in results:
        by_artist[artist].append(result)
    names = sorted({name for _, result in results for name in result})
    summary = {}
    for name in names:
        values = [
            np.median([clip[name] for clip in clips if name in clip])
            for clips in by_artist.values()
            if any(name in clip for clip in clips)
        ]
        low, middle, high = np.percentile(values, [25, 50, 75])
        # Two halves of the artists tell whether a measure can be trusted, and one half can check what the other teaches.
        halves = [values[::2], values[1::2] or values]
        summary[name] = {
            "median": round(float(middle), 3),
            "quartiles": [round(float(low), 3), round(float(high), 3)],
            "mean": round(float(np.mean(values)), 3),
            "deciles": [round(float(value), 3) for value in np.percentile(values, range(5, 100, 10))],
            "halfMedians": [round(float(np.median(half)), 3) for half in halves],
            "halfMeans": [round(float(np.mean(half)), 4) for half in halves],
            "artistsWithIt": int(np.count_nonzero(values)),
        }
    return summary, len(by_artist)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folders", type=Path, nargs="+")
    parser.add_argument("--bpm", type=float, nargs=2, required=True, metavar=("LOW", "HIGH"))
    parser.add_argument("--beat", choices=BEATS, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--workers", type=int, default=4)
    options = parser.parse_args()
    files = sorted(path for folder in options.folders for path in folder.iterdir() if path.suffix in (".mp3", ".wav"))
    if not files:
        sys.exit("No audio files")
    with ProcessPoolExecutor(options.workers) as pool:
        jobs = [pool.submit(analyse, path, options.bpm, options.beat) for path in files]
        results = [(path.stem.split("_")[-1], job.result()) for path, job in zip(files, jobs)]
    kept = [(artist, result) for artist, result in results if "discarded" not in result]
    discarded = Counter(result["discarded"] for _, result in results if "discarded" in result)
    if not kept:
        sys.exit(f"Every file was discarded: {dict(discarded)}")
    summary, artists = summarise(kept)
    report = {"files": len(files), "kept": len(kept), "artists": artists, "discarded": discarded, "measures": summary}
    options.out.write_text(json.dumps(report, indent=1) + "\n")
    print(f"{options.out}: kept {len(kept)} of {len(files)} files by {artists} artists; discarded {dict(discarded)}")


if __name__ == "__main__":
    main()
