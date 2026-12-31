"""
Checks analyse.py with beats whose rhythm is known: python test_analyse.py
"""

import tempfile
import unittest
import wave
from pathlib import Path

import numpy as np

from analyse import RATE, analyse

SECONDS = 24
FULL_SWING_16THS = 1 / 3
# A window of 23 ms hears an onset a little early or late.
SWING_TOLERANCE = 0.08
TECHNO = {"kick": [0, 4, 8, 12], "clap": [4, 12], "hat": range(16)}
TWO_STEP = {"kick": [0, 10], "clap": [4, 12], "hat": range(16)}


def hit(kind, noise):
    times = np.arange(int(0.15 * RATE)) / RATE
    if kind == "kick":
        return np.sin(2 * np.pi * (50 * times + 4 * (1 - np.exp(-times * 40)))) * np.exp(-times * 25)
    sound = noise[: len(times)]
    if kind == "clap":
        # Differences of neighbours would leave only treble; a running mean keeps the middle.
        return np.convolve(sound, np.ones(8) / 8, "same") * np.exp(-times * 35)
    return np.diff(sound, append=0) * np.exp(-times * 90) * 0.3


def write_beat(path, pattern, bpm, swing=0.0, late_start=0.4):
    noise = np.random.default_rng(1).normal(size=RATE)
    samples = np.zeros(SECONDS * RATE)
    step_seconds = 60 / bpm / 4
    times = np.arange(len(samples)) / RATE
    samples += 0.15 * np.sin(2 * np.pi * 55 * times)
    for step in range(int((SECONDS - late_start - 0.5) / step_seconds)):
        start = int((late_start + (step + swing * FULL_SWING_16THS * (step % 2)) * step_seconds) * RATE)
        for kind, steps in pattern.items():
            if step % 16 in steps:
                sound = hit(kind, noise)
                samples[start : start + len(sound)] += 0.4 * sound
    data = (np.clip(samples, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes(data.tobytes())


class AnalyseTest(unittest.TestCase):
    def measure(self, pattern, bpm, bpm_range, beat, **options):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "beat.wav"
            write_beat(path, pattern, bpm, **options)
            return analyse(path, bpm_range, beat)

    def expect_hits(self, result, band, steps):
        heard = [step for step in range(16) if result[f"hits.{band}.{step}"] > 0.5]
        self.assertEqual(heard, steps)

    def test_finds_the_tempo_and_the_steps_of_a_straight_beat(self):
        for start in (0.1, 0.4, 1.3):
            result = self.measure(TECHNO, 131.5, (118, 150), "four", late_start=start)
            self.assertAlmostEqual(result["bpm"], 131.5, delta=0.1)
            self.expect_hits(result, "low", TECHNO["kick"])
            self.expect_hits(result, "high", list(range(16)))
            self.assertAlmostEqual(result["swing.delayIn16ths"], 0, delta=SWING_TOLERANCE)

    def test_finds_the_bar_of_a_two_step_beat(self):
        for start in (0.1, 0.9):
            result = self.measure(TWO_STEP, 174, (155, 185), "two-step", late_start=start)
            self.assertAlmostEqual(result["bpm"], 174, delta=0.1)
            self.expect_hits(result, "low", TWO_STEP["kick"])

    def test_measures_swing(self):
        for swing in (0.35, 0.7, 1.0):
            result = self.measure(TECHNO, 128, (112, 135), "four", swing=swing)
            self.assertAlmostEqual(result["swing.delayIn16ths"], swing * FULL_SWING_16THS, delta=SWING_TOLERANCE)

    def test_discards_another_tempo(self):
        self.assertIn("discarded", self.measure(TECHNO, 100, (118, 150), "four"))


if __name__ == "__main__":
    unittest.main()
