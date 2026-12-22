# Lyrebird

A sound engine for browser games: music and sound effects that are composed and synthesized live with the Web Audio
API. There are no samples or recordings, and no runtime dependencies. One file to include.

- **11 genres**: trance, techno, house, ambient house, rally house, showroom jazz-fusion (`granTurismo`), breakbeat,
  liquid drum & bass, classical, ambient and chiptune. Every seed composes a different, full-length song (1.5–5 min)
  that loops seamlessly.
- **Real song forms and music theory**: intro/verse/break/drop arrangements in 8-bar phrases, rondo and AABA forms,
  functional harmony with cadences, voice-led chords, rootless jazz voicings, key changes, melodies with motifs,
  sequences and answering phrases.
- **75 instruments**: supersaws, acid, reese and sub basses, pads, a physically modelled piano, electric piano,
  Karplus–Strong guitars and harp, strings, woodwinds, brass, choir, mallets and bells, organs, sax, finger and slap
  bass, chip voices, and drum kits for house, techno, breaks, jazz and 8-bit.
- **A real mixer**: per-channel EQ, filters, sidechain ducking, chorus, saturation, bit crushing, tremolo, autopan,
  reverb (room, chamber, plate, hall, cathedral, ambient) and tempo-synced ping-pong delay, into a glue compressor and
  limiter.
- **Console era colouring**: `era: 'ps1'` or `'ps2'` gives the whole mix the band-limited, slightly grainy sound of
  late-90s and early-2000s console audio.
- **22 sound effects**: coin, jump, laser, explosion, power-up, UI clicks and more, with random variation so repeats
  don't sound identical.
- **Game-friendly playback**: adaptive intensity, crossfades, beat/bar/section callbacks, and a sample-accurate
  scheduler that keeps playing in background tabs.

Open `demo/index.html` (see [Development](#development)) to hear the demo tracks and try every genre, sound effect and
instrument.

## Quick start

```js
import { Lyrebird } from './lyrebird.js';

const sound = new Lyrebird();
sound.unlockOnFirstGesture(); // browsers only allow audio after a click or key press

sound.playMusic('rallyHouse', { seed: 42 });
sound.playSfx('coin');
```

## Adding Lyrebird to a project

**As an ES module**: copy `dist/lyrebird.js` into the project and import it as above.

**With a script tag**: copy `dist/lyrebird.global.js`; it defines `window.Lyrebird`.

```html
<script src="lyrebird.global.js"></script>
<script>
  const sound = new Lyrebird.Lyrebird();
  sound.unlockOnFirstGesture();
</script>
```

**With npm** (from the git repository): `npm install <repository url>`, then `import { Lyrebird } from 'lyrebird'`.
The package exports the unbundled sources in `src/`, so a bundler can tree-shake what the game does not use.

## Music

```js
// Compose and play. The same genre and seed always give the same song.
await sound.playMusic('liquidDnb', { seed: 7, fadeIn: 2 });

// Options every genre takes: seed, key, mode, bpm, era.
await sound.playMusic('house', { seed: 3, key: 'F', mode: 'minor', bpm: 122, era: 'ps2' });

// Classical takes an ensemble and can be a waltz.
await sound.playMusic('classical', { ensemble: 'orchestra', waltz: true });

// Change songs with a crossfade, for example when the race starts.
await sound.playMusic('breakbeat', { seed: 9, crossfade: 2 });

// Thin the arrangement out in menus or calm moments: 0 leaves only the core parts, 1 plays everything.
sound.setIntensity(0.3, 2);

sound.stopMusic({ fadeOut: 1.5 });
```

`sound.generate(genre, options)` returns the song data without playing it, and `sound.playMusic(song)` plays song data.

### Callbacks

```js
sound.music.on('beat', ({ beat, bar }) => {}); // every beat, when it is heard
sound.music.on('bar', ({ beat, bar }) => {}); // every bar
sound.music.on('marker', ({ beat, name }) => {}); // a section starts: 'intro', 'drop', 'break', …
sound.music.on('end', ({ title }) => {}); // a song without a loop finished
sound.music.getPosition(); // { beat, bar, beatInBar }
```

### Genres

| Genre          | Tempo   | Character                                                                                | Era default |
| -------------- | ------- | ---------------------------------------------------------------------------------------- | ----------- |
| `trance`       | 136–140 | Supersaw theme, piano breakdown, snare roll and riser into the drop                      |             |
| `techno`       | 128–134 | Distorted kick and rumble, polyrhythmic percussion, evolving acid line                   |             |
| `house`        | 120–125 | Deep house piano chords, rolling bass, an 8-bar hook that answers itself                 |             |
| `ambientHouse` | 116–122 | Soft beat, congas, chorused electric piano, bells in a long delay, a beatless float      | `ps1`       |
| `rallyHouse`   | 126–130 | Four-on-the-floor over a funk break, organ stabs, funk guitar, brass hits, hook lead     | `ps1`       |
| `granTurismo`  | 96–116  | Showroom jazz-fusion: rootless 9th/13th chords, slap or finger bass, sax, key change     | `ps2`       |
| `breakbeat`    | 128–135 | Big beat: filtered break opening up, reese bass, a synth riff that mutates every 8 bars  | `ps1`       |
| `liquidDnb`    | 172–175 | Rolling two-step breaks, minor 9th chords, gliding sub bass, a floating theme            | `ps2`       |
| `classical`    | 76–92   | Rondo (ABACA) with modulations, for piano, string quartet or small orchestra, or a waltz |             |
| `ambient`      | 60–72   | Slow pads, bells and a sparse melody in a huge reverb                                    |             |
| `chiptune`     | 140–160 | AABA form with pulse-wave lead, fast arpeggios, triangle bass and noise drums            |             |

Pass `era: null` to remove a genre's default colouring, or `era: 'ps1'` / `'ps2'` to add it to any genre.

### Writing songs by hand

```js
import { Lyrebird, SongBuilder } from './lyrebird.js';

const song = new SongBuilder({ title: 'Title theme', bpm: 120, reverb: 'hall', delay: { beats: 0.75, feedback: 0.35 } })
  .channel('kick', { instrument: 'kick', sidechainSource: true })
  .channel('bass', { instrument: 'houseBass', volume: -6, sidechain: 0.4 })
  .channel('lead', { instrument: { preset: 'supersawLead', cutoff: 3000 }, reverb: 0.3, delay: 0.2 })
  .pattern('kick', 0, 'X...X...X...X...', { bars: 8 })
  .sequence('bass', 0, 'A1/0.5 r/0.5 A2/0.5 r/0.5 G1/0.5 r/0.5 G2/0.5 r/0.5')
  .sequence('lead', 16, 'E5/1 D5/0.5 C5/0.5 [A4,E5]/2')
  .automate('lead', 0, 'cutoff', 400)
  .automate('lead', 0, 'cutoff', 12000, 16) // a 16-beat filter sweep
  .marker(16, 'theme')
  .build({ lengthBeats: 32, loopStartBeat: 0 });

sound.playMusic(song);
```

- **Notes**: `'C4/1'` is C4 for one beat, `r/0.5` a half-beat rest, `[C4,E4,G4]/2` a chord.
- **Patterns**: 16 steps per bar. `X` full, `x` strong, `o` medium and `g` ghost hits; `.` is silence.
- **Channel options**: `instrument`, `volume` (dB), `pan`, `reverb`, `delay`, `highpass`, `cutoff`, `eq`, `inserts`
  (`[{ type: 'chorus' | 'saturation' | 'crusher' | 'tremolo' | 'autopan', ... }]`), `sidechain`, `sidechainSource`,
  `minIntensity`, `humanize` and `straight` (no swing).
- **Automatable parameters**: `cutoff`, `highpass`, `volume`, `pan`, `reverb` and `delay`.

Song data is plain JSON, so songs can be saved, edited and loaded.

## Sound effects and instruments

```js
sound.playSfx('explosion');
sound.playSfx('jump', { pitch: 3, pan: -0.5 }); // three semitones up, to the left
sound.playNote('piano', 'C4', { duration: 1, velocity: 0.7 });
sound.playNote('marimba', 64);

sound.setVolume('music', 0.5); // 'master', 'music' or 'sfx', 0–1
```

`listInstruments()` and `Object.keys(SFX_PRESETS)` list the names. An instrument can also be given as
`{ preset: 'acid', cutoff: 600, resonance: 14 }`, or as a full synth description (see `src/instruments/presets.js`).

## Rendering to audio files

```js
import { renderSong, renderSfx, encodeWav, generateSong } from './lyrebird.js';

const buffer = await renderSong(generateSong('trance', { seed: 1 }), { seconds: 60 });
const wavBytes = encodeWav(buffer); // an ArrayBuffer with a 16-bit stereo WAV file
```

Rendering runs faster than real time in an `OfflineAudioContext`.

## Browser support

Any browser with the Web Audio API: current Chrome, Edge, Firefox and Safari. Audio starts only after a user gesture;
`unlockOnFirstGesture()` handles that.

## Development

```sh
npm install
npm run serve          # http://localhost:8317: the demo site, using src/ directly
npm test               # unit tests (node --test) and browser tests (Playwright, Chromium)
npm run build          # dist/lyrebird.js, dist/lyrebird.global.js and the website in dist/site/
npm run format         # Prettier
```

`dist/site/` is a self-contained static website with the demo tracks, ready to upload to any static host.

The source is plain JavaScript (ES modules, JSDoc types):

| Folder            | Contents                                                                        |
| ----------------- | ------------------------------------------------------------------------------- |
| `src/core`        | Music theory, seeded randomness, unit conversions                               |
| `src/dsp`         | Envelopes, noise, waveshaping, wavetables, offline rendering, impulse responses |
| `src/effects`     | Reverb, delay, insert effects                                                   |
| `src/mix`         | Mixer channels and the master bus                                               |
| `src/instruments` | Synth, FM, rendered (piano, plucks, mallets) and drum voices, and presets       |
| `src/music`       | Song format, builder, notation, scheduler session and player                    |
| `src/compose`     | Harmony, melody, arrangement and breakbeat helpers                              |
| `src/genres`      | One generator per genre                                                         |
| `src/sfx`         | Sound effect presets                                                            |

## License

MIT
