# Lyrebird: a procedural music generator and Web Audio engine for games

**A free, open source music algorithm for browser games.** Lyrebird is a JavaScript library that composes electronic
music and plays it live in the browser: it picks the chords, writes the melodies and the drums, arranges them into a song
and synthesizes every sound with the Web Audio API. There are no recordings, no samples and no runtime dependencies. One
file to include.

**[Listen to it in your browser](https://jiidu.github.io/lyrebird/)**

![The demo page: a live spectrum, the notes, every track with its effects, and a visualizer behind them](docs/demo-page.png)

Every seed gives a different song, and the same seed always gives the same one. An endless techno song goes further: each
time it comes around, it gets new chords and a new melody over the same groove, so it is less a finished track than an
algorithm that keeps on playing.

## Why

The first goal was to bring the music of the good old days of rally games into any game, as easily as possible: late-90s
breakbeats, rolling acid bass and atmospheric pads. The project started from the author's own rally game, Sisu Rally,
which needed exactly that kind of music.

The point is not to add more AI slop to the world. There is no AI model in Lyrebird and nothing in it is trained on other
people's music. It is a music algorithm in the old sense: music theory, rules and seeded chance, written down as code
that anyone can read and change. The aim is music that is interesting to listen to.

It also means that **no song needs an AI model to generate it**. Every new song is composed by a small script on the
listener's own device, without a request to a data centre. That saves energy and other natural resources, and nobody has
to clear a forest for a data centre just to have new music in a game.

## Background

The author, JP Hakoluoto, was already making music some twenty years ago with Jeskola Buzz, and has used trackers such as
Renoise and DAWs such as Reason, FruityLoops and REAPER. The same way of working shows in Lyrebird: patterns and steps,
chopped breaks, filters that keep moving, and effects played as if they were instruments.

Letting a program do the composing is not new here either. The author wrote their first automatic music algorithms around
2014, with a Nokia Lumia phone generating the music.

Behind all of it is an idea that has always fascinated JP: machine music that is made by the machine itself. Lyrebird is
one more step towards it.

## Where it is going

Lyrebird may one day grow into a full-blooded, free online DAW: a digital audio workstation that runs in the browser, with
algorithms to compose with. For now it is a music engine and a demo page. What is coming next is told at the top of
[the changelog](CHANGELOG.md).

## Who it is for

- **Game developers** who want background music and sound effects for an HTML5 or JavaScript game without audio files
- **Musicians and tinkerers** interested in generative music, algorithmic composition, acid techno, drum & bass or trackers
- **Web developers** looking for a Web Audio API synthesizer, drum machine, sequencer or effects to learn from

## How it composes

1. **Seed.** A number decides everything that is left to chance, so any song can be played again.
2. **Harmony.** A key and a chord progression that suit the genre. The parts are written over the same chords.
3. **Parts.** Drums, bass lines, melodies, chords and pads, each from rules of its own: which steps may play, where a
   line may leap, when a break is chopped, when a fill is due.
4. **Arrangement.** Sections that build up, drop and breathe, as in a real track.
5. **Movement.** Filters, gate lengths, echoes and other effects change while the song plays, so a loop does not stay
   the same for long. The `techno` genre, which the demo page plays, takes this furthest.
6. **Sound.** Synthesizers, drum voices and a mixer turn the notes into audio on the listener's own computer.

The algorithms that the demo page plays have names. The first one, **lyre-1**, is the endless one-minute form of `techno`:
`playMusic('techno', { seed: 6, form: 'short', endless: true })`.

Every round has a **song code** on the demo page, such as `lyre-1.6.3`: the algorithm, the seed and the round. Anyone who
types it in, or opens the page with `?song=lyre-1.6.3` in the address, hears the same round. In code it is
`sound.generate('techno', { seed: 6, form: 'short', round: 2 })`, where rounds count from 0. A later version of Lyrebird
may play the same code a little differently, because the algorithms keep changing.

## What is in it

- **10 electronic genres**, led by the sound of late-90s games: ambient drum & bass (atmospheric jungle), rally
  themes, techno, trance, house, ambient house, rally house, breakbeat, liquid drum & bass and ambient. Every seed
  composes a different, full-length song (3–5 min) that loops seamlessly.
- **Real song forms and music theory**: intro/build/breakdown/drop arrangements in 8-bar phrases, AABA forms,
  voice-led chords, extended and rootless voicings, melodies with motifs, sequences and answering phrases.
- **50 instruments**: supersaws, a 303-style acid bass, reese and sub basses, pads, a physically modelled piano,
  electric piano, organ, a Karplus–Strong funk guitar, strings, brass and choir layers, FM bells, mallets, and drum kits
  for house, techno and breaks.
- **A real mixer**: per-channel EQ, filters, sidechain ducking, chorus, phaser, flanger, LFO filter, saturation,
  distortion, bit crushing,
  tremolo, autopan, reverb (room, chamber, plate, hall, cavern, cathedral, ambient) and tempo-synced ping-pong delay,
  into a glue compressor and limiter.
- **Console era colouring**: `era: 'ps1'` or `'ps2'` gives the whole mix the band-limited, slightly grainy sound of
  late-90s and early-2000s console audio.
- **22 sound effects**: coin, jump, laser, explosion, power-up, UI clicks and more, with random variation so repeats
  don't sound identical.
- **Game-friendly playback**: adaptive intensity, crossfades, beat/bar/section callbacks, and a sample-accurate
  scheduler that keeps playing in background tabs.

To hear it on your own computer, run `npm install` and `npm run build`, then open `dist/lyrebird-demo.html`. It is one self-contained file that
works straight from disk.

Lyrebird is young: until version 1.0 names and options may still change, and the changelog tells when they do.

## Quick start

```js
import { Lyrebird } from './lyrebird.js';

const sound = new Lyrebird();
sound.unlockOnFirstGesture(); // browsers only allow audio after a click or key press

sound.playMusic('rallyHouse', { seed: 42 });
sound.playSfx('coin');
```

## Adding Lyrebird to a project

The library is one file. Build it with `npm install` and `npm run build`, or download the latest
[lyrebird.js](https://jiidu.github.io/lyrebird/lyrebird.js) or
[lyrebird.global.js](https://jiidu.github.io/lyrebird/lyrebird.global.js).

**As an ES module**: copy `dist/lyrebird.js` into the project and import it as above.

**With a script tag**: copy `dist/lyrebird.global.js`; it defines `window.Lyrebird`.

```html
<script src="lyrebird.global.js"></script>
<script>
  const sound = new Lyrebird.Lyrebird();
  sound.unlockOnFirstGesture();
</script>
```

**With npm** (from the git repository): `npm install github:jiidu/lyrebird`, then `import { Lyrebird } from 'lyrebird'`.
The package exports the unbundled sources in `src/`, so a bundler can tree-shake what the game does not use.

## Music

```js
// Compose and play. The same genre and seed always give the same song.
await sound.playMusic('liquidDnb', { seed: 7, fadeIn: 2 });

// Options every genre takes: seed, key, mode, bpm, era. techno also takes form: 'short' for a one-minute loop.
await sound.playMusic('house', { seed: 3, key: 'F', mode: 'minor', bpm: 122, era: 'ps2' });

// Music that keeps composing itself: each time the song loops, new chords and a new melody are composed (techno).
await sound.playMusic('techno', { seed: 6, form: 'short', endless: true });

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
sound.music.on('round', ({ song }) => {}); // an endless song came around: song holds the new notes
sound.music.on('end', ({ title }) => {}); // a song without a loop finished
sound.music.getPosition(); // { beat, bar, beatInBar }
sound.music.schedulingMilliseconds; // total time spent on the page's own thread, for performance displays
sound.createAnalyser(); // an AnalyserNode on the output, for spectrum displays and graphics that react to sound
```

### Genres

| Genre          | Tempo   | Character                                                                                 | Era default |
| -------------- | ------- | ----------------------------------------------------------------------------------------- | ----------- |
| `ambientDnb`   | 168–172 | Atmospheric jungle: re-chopped Amen-style break, deep sub, slow minor-ninth chords, pads  | `ps1`       |
| `rallyTheme`   | 128–132 | Late-90s rally game music: breakbeat, open hats, rolling acid bass loop, long pads        | `ps1`       |
| `trance`       | 136–140 | Supersaw theme, piano breakdown, snare roll and riser into the drop                       |             |
| `techno`       | 128–134 | Distorted kick, acid line, chopped Amen-style break, low reese, polyrhythmic percussion   |             |
| `house`        | 120–125 | Deep house piano chords, rolling bass, an 8-bar hook that answers itself                  |             |
| `ambientHouse` | 116–122 | Soft beat, congas, chorused electric piano, bells in a long delay, a beatless float       | `ps1`       |
| `rallyHouse`   | 126–130 | Four-on-the-floor over a funk break, organ stabs, muted funk guitar, brass, supersaw hook | `ps1`       |
| `breakbeat`    | 128–135 | Big beat: filtered break opening up, reese bass, a synth riff that mutates every 8 bars   | `ps1`       |
| `liquidDnb`    | 172–175 | Rolling two-step breaks, minor 9th chords, gliding sub bass, a floating theme             | `ps2`       |
| `ambient`      | 60–72   | Slow pads, bells and a sparse melody in a huge reverb                                     |             |

Pass `era: null` to remove a genre's default colouring, or `era: 'ps1'` / `'ps2'` to add it to any genre.

### Writing songs by hand

```js
import { Lyrebird, SongBuilder } from './lyrebird.js';

const song = new SongBuilder({ title: 'Title theme', bpm: 120, reverb: 'hall', delay: { beats: 0.75, feedback: 0.35 } })
  .channel('kick', { instrument: 'kick', sidechainSource: true })
  .channel('bass', { instrument: 'houseBass', volume: -6, sidechain: 0.4 })
  .channel('lead', { instrument: 'supersawLead', lowpass: 6000, reverb: 0.3, delay: 0.2 })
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
- **Channel options**: `instrument`, `volume` (dB), `pan`, `reverb`, `delay`, `highpass`, `lowpass`, `eq`, `inserts`
  (`[{ type: 'chorus' | 'phaser' | 'flanger' | 'wobble' | 'saturation' | 'distortion' | 'crusher' | 'tremolo' | 'autopan', ... }]`), `sidechain`, `sidechainSource`,
  `minIntensity`, `humanize` and `straight` (no swing).
- **Automatable parameters**: `cutoff` (the channel's low-pass), `highpass`, `volume`, `pan`, `reverb`, `longReverb`,
  `delay`, and the type of an insert (`flanger`, `phaser`, `crusher`...) for its dry/wet mix.
- **Tempo-synced LFOs**: an insert with an LFO takes `beats` instead of `rate`: `{ type: 'wobble', beats: 0.5 }` opens
  and closes a resonant low-pass every half beat.
- **Changing reverb length**: give the song a second, longer reverb (`longReverb: 'cavern'`) and automate a
  channel's `longReverb` send to let its tail grow and shrink while the song plays.
- **Per-note filter sweeps**: an event's `cutoffScale` multiplies the synth's own filter cutoff for that note, so the
  resonance moves with it, as when a 303's cutoff knob is turned. `builder.note(channel, beat, note, duration, velocity,
{ cutoffScale: 2 })`.
- **A synth's knobs per note**: `glideFrom` (a MIDI note) and `glide` (seconds) slide into a note, `decayScale` multiplies
  the filter's decay, and `wave` switches the first oscillator, for example from `sawtooth` to `square`.
- **Re-pitched drums**: an event's `pitch` re-tunes a drum hit by semitones, higher and shorter or lower and longer, as a
  sampler re-pitches a break. `addBreakbeat(..., { pitch: 2 })` re-tunes a whole break's snare and hats.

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
`{ preset: 'piano', gain: 0.4 }`, which replaces top-level fields of a preset, or as a full synth description (see `src/instruments/presets.js`).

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
npm run serve          # http://localhost:8317: the demo page, using src/ directly
npm test               # unit tests (node --test) and browser tests (Playwright, Chromium)
npm run build          # dist/lyrebird.js, dist/lyrebird.global.js and dist/lyrebird-demo.html
npm run format         # Prettier
npm run bump           # raises the last number of the version
```

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Every change raises the version: run `npm run bump` and describe the change in `CHANGELOG.md` under the new number. The
demo page shows that file as its patch notes; what is planned goes under "Coming next" at its top.

`dist/lyrebird-demo.html` is the demo page as one file, with the engine, styles and script inlined: open it from disk,
host it anywhere or send it as an attachment.

The source is plain JavaScript (ES modules, JSDoc types):

| Folder            | Contents                                                                        |
| ----------------- | ------------------------------------------------------------------------------- |
| `src/core`        | Music theory, seeded randomness, unit conversions                               |
| `src/dsp`         | Envelopes, noise, waveshaping, wavetables, offline rendering, impulse responses |
| `src/effects`     | Reverb, delay, insert effects                                                   |
| `src/mix`         | Mixer channels and the master bus                                               |
| `src/instruments` | Synth, FM, rendered (piano, plucks, mallets) and drum voices, and presets       |
| `src/music`       | Song format, builder, notation, scheduler session and player                    |
| `src/compose`     | Harmony, melody, arrangement, breakbeats, gates, arpeggios and effect moves     |
| `src/genres`      | One generator per genre                                                         |
| `src/sfx`         | Sound effect presets                                                            |

## License

Lyrebird by JP Hakoluoto is licensed under the GNU General Public License version 3 (`LICENSE`), with an additional
attribution term under its section 7(b) (`NOTICE`): every copy and every work based on Lyrebird must keep the
attribution "Lyrebird by JP Hakoluoto", in `NOTICE`, in the banner of the built files and in the credits or legal
notices of a game that shows them.

GPLv3 is a copyleft license: a game that includes Lyrebird and is distributed must be released under the GPLv3 as
well, with its source available.
