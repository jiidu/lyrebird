"""Checks analyse_form.py against a track whose form is known: python -m unittest test_analyse_form.py"""

import tempfile
import unittest
import wave
from pathlib import Path

import numpy as np

from analyse import RATE
from analyse_form import analyse_form

BPM = 140
BEAT_SECONDS = 60 / BPM
OPENING_BARS = 8
BREAK = (64, 80)
LAST_KICK_BAR = 120
BARS = 128


def kick():
    times = np.arange(int(0.2 * RATE)) / RATE
    return np.sin(2 * np.pi * (55 * times + 4 * (1 - np.exp(-times * 40)))) * np.exp(-times * 14)


def hat(random):
    times = np.arange(int(0.05 * RATE)) / RATE
    return np.diff(random.normal(size=len(times) + 1)) * np.exp(-times * 90) * 0.2


def write_track(path):
    random = np.random.default_rng(1)
    track = np.zeros(int((BARS * 4 + 1) * BEAT_SECONDS * RATE))
    for beat in range(BARS * 4):
        bar = beat // 4
        if OPENING_BARS <= bar < LAST_KICK_BAR and not BREAK[0] <= bar < BREAK[1]:
            add(track, kick(), beat)
        add(track, hat(random), beat + 0.5)
    with wave.open(str(path), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes((np.clip(track, -1, 1) * 32767).astype("<i2").tobytes())


def add(track, sound, beat):
    start = int(beat * BEAT_SECONDS * RATE)
    track[start : start + len(sound)] += sound


class FormTest(unittest.TestCase):
    def test_finds_the_parts_without_a_kick(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "track.wav"
            write_track(path)
            form = analyse_form(path, (130, 160))
        self.assertAlmostEqual(form["bpm"], BPM, delta=0.05)
        self.assertAlmostEqual(form["beatlessStartBars"], OPENING_BARS, delta=1)
        self.assertEqual(form["breaks"], 1)
        self.assertAlmostEqual(form["longestBreakBars"], BREAK[1] - BREAK[0], delta=1)
        self.assertAlmostEqual(form["beatlessEndBars"], BARS - LAST_KICK_BAR, delta=1.5)
        self.assertLess(form["missingKicksPer16Bars"], 0.5)


if __name__ == "__main__":
    unittest.main()
