/*
 * An arpeggiator whose speed knob keeps moving: it breaks a chord into single notes and changes how many it
 * plays per beat while it runs.
 */

/** Notes per beat: eighths, eighth triplets, sixteenths, sixteenth triplets and thirty-seconds. */
const DEFAULT_RATES = [2, 3, 4, 6, 8];
const NOTE_SHARE = 0.7;
const ACCENTED_VELOCITY = 1;
const VELOCITY = 0.8;
const SEMITONES_PER_OCTAVE = 12;

/** Orders in which the chord, continued an octave up, is walked through. */
const WALKS = [
  notes => [...notes, ...notes.map(midi => midi + SEMITONES_PER_OCTAVE)],
  notes => [...notes, ...notes.map(midi => midi + SEMITONES_PER_OCTAVE)].reverse(),
  notes => [...notes, notes[0] + SEMITONES_PER_OCTAVE, ...notes.slice(1).reverse()]
];

/**
 * Plays chords as arpeggios. Every note carries arpRate, the notes per beat, for displays.
 * @param {object} builder
 * @param {object} options
 * @param {string} options.channel
 * @param {number} options.startBeat
 * @param {number} options.beats
 * @param {(beat:number) => number[]} options.chordNotesAt The voiced chord at a beat.
 * @param {object} options.random
 * @param {number[]} [options.rates] The speeds to change between, in notes per beat.
 * @param {number} [options.level] Scales the velocities, 0-1.
 */
export function addRateArp(
  builder,
  { channel, startBeat, beats, chordNotesAt, random, rates = DEFAULT_RATES, level = 1 }
) {
  const walk = random.pick(WALKS);
  let position = 0;
  let rate = null;
  for (let beat = startBeat; beat < startBeat + beats; beat++) {
    rate = random.pick(rates.filter(candidate => candidate !== rate));
    const notes = walk(chordNotesAt(beat));
    for (let step = 0; step < rate; step++) {
      const velocity = level * (step === 0 ? ACCENTED_VELOCITY : VELOCITY);
      const midi = notes[position % notes.length];
      builder.note(channel, beat + step / rate, midi, NOTE_SHARE / rate, velocity, { arpRate: rate });
      position++;
    }
  }
}
