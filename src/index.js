/* Lyrebird public API. */

export { VERSION } from './version.js';
export { Lyrebird } from './engine.js';
export { generateSong, createRoundComposer, GENRES } from './genres/index.js';
export { SongBuilder } from './music/song-builder.js';
export { MusicPlayer } from './music/player.js';
export { parseNotes, parsePattern } from './music/notation.js';
export { createInstrument, listInstruments } from './instruments/index.js';
export { INSTRUMENT_PRESETS } from './instruments/presets.js';
export { SFX_PRESETS } from './sfx/sfx.js';
export { REVERB_PRESETS } from './effects/reverb.js';
export { channelSetting } from './mix/channel.js';
export { INSERT_TYPES } from './effects/inserts.js';
export { renderSong, renderSfx, encodeWav } from './offline.js';
export { noteToMidi, midiToNoteName, midiToFrequency, createKey, parseRoman, SCALES } from './core/theory.js';
export { generateMelody } from './compose/melody.js';
export { PROGRESSIONS, chordTimeline } from './compose/harmony.js';
