/*
 * Gaps: here and there a part leaves out a few notes, a beat or the end of a bar, as a player or a
 * producer with a mute button would. The loop stays the same but its rhythm keeps shifting.
 */

const BEATS_PER_BAR = 4;
/** The first bar of every phrase plays in full, so that the groove is always stated before it is broken. */
const PHRASE_BARS = 8;
const MAX_DROPPED_NOTES = 3;
const TAIL_BEATS = 2;

/** What can be left out of a bar. Each returns the notes to drop; the downbeat always plays. */
const GAPS = {
  notes: (notes, random) => random.shuffle(notes).slice(0, random.int(1, MAX_DROPPED_NOTES)),
  beat: (notes, random) => {
    const silentBeat = random.int(1, BEATS_PER_BAR - 1);
    return notes.filter(note => Math.floor(note.beat % BEATS_PER_BAR) === silentBeat);
  },
  tail: notes => notes.filter(note => note.beat % BEATS_PER_BAR >= BEATS_PER_BAR - TAIL_BEATS)
};

/**
 * Removes notes from parts that are already written.
 * @param {object} builder
 * @param {object} options
 * @param {Object<string, {chance:number, gaps:string[], keepEveryFourth?:boolean}>} options.parts Per channel: how
 *   likely a bar gets a gap and the kinds to pick from (keys of GAPS). keepEveryFourth leaves every fourth
 *   bar alone, for parts that have their fills there.
 * @param {number} options.totalBars
 * @param {object} options.random
 */
export function addGaps(builder, { parts, totalBars, random }) {
  const dropped = new Set();
  for (const [channel, { chance, gaps, keepEveryFourth = false }] of Object.entries(parts)) {
    const notes = builder.song.events.filter(event => event.channel === channel);
    for (let bar = 0; bar < totalBars; bar++) {
      const isKept = bar % PHRASE_BARS === 0 || (keepEveryFourth && (bar + 1) % BEATS_PER_BAR === 0);
      if (isKept || !random.chance(chance)) {
        continue;
      }
      const start = bar * BEATS_PER_BAR;
      const afterDownbeat = notes.filter(note => note.beat > start && note.beat < start + BEATS_PER_BAR);
      GAPS[random.pick(gaps)](afterDownbeat, random).forEach(note => dropped.add(note));
    }
  }
  builder.song.events = builder.song.events.filter(event => !dropped.has(event));
  Object.keys(parts).forEach(channel => removeBrokenSlides(builder, channel));
}

/** A slide needs the note it comes from: after a gap the next note starts at its own pitch. */
function removeBrokenSlides(builder, channel) {
  const notes = builder.song.events.filter(event => event.channel === channel).sort((a, b) => a.beat - b.beat);
  notes.forEach((note, index) => {
    const previous = notes[index - 1];
    if (note.glideFrom !== undefined && !(previous && previous.beat + previous.duration >= note.beat)) {
      delete note.glideFrom;
    }
  });
}
