# Lyrebird: a procedural music generator and Web Audio engine

[![Tests](https://github.com/jiidu/lyrebird/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/jiidu/lyrebird/actions/workflows/test.yml)
[![License: GPLv3](https://img.shields.io/badge/license-GPLv3-d9a514.svg)](LICENSE)
![Runtime dependencies: none](https://img.shields.io/badge/runtime%20dependencies-none-d9a514.svg)
![Samples: none](https://img.shields.io/badge/samples-none-d9a514.svg)

**A free, open source music algorithm.** Lyrebird is a JavaScript library that composes electronic
music, trance, psytrance and rally house with more genres to come, and plays it live in the browser: it picks the chords, writes the
melodies and the drums, arranges them into a song and synthesizes every sound with the Web Audio API. There are no
recordings, no samples and no runtime dependencies. One file to include.

**[Listen to it in your browser](https://jiidu.github.io/lyrebird/)**

More by me: [Jiidu's Workshop](https://jiidu.github.io/workshop/).

![The demo page: a live spectrum, the notes, every track with its effects, and a visualizer behind them](docs/demo-page.png)

Every seed gives a different song, and the same seed always gives the same one. An endless song goes further: each
time it comes around, it gets new chords and a new melody over the same groove, so it is less a finished track than an
algorithm that keeps on playing.

## Why

The first goal was to bring the music of the good old days of rally games into any game, as easily as possible: late-90s
breakbeats, rolling acid bass and atmospheric pads. The project started from the author's own rally game, Sisu Rally,
which needed exactly that kind of music.

The point is not to add more AI slop to the world. **AI does not make the music that you hear: an algorithm does, and the
algorithm has been taught with AI and real music.** Before a release, machine learning and measurements go through recordings
and transcriptions of real players, and look for what a style is made of: how a drummer places the notes, where a bass line
steps next, how long a phrase breathes. What they find is written into Lyrebird as small tables of probabilities next to its
music theory and rules, as code that anyone can read and change. No recording and no melody of anyone else's is in it. Seeded
chance and those rules then compose every song anew. The aim is music that is interesting to listen to.

What has been learned, from which data and under which licence is told in [tools/learn](tools/learn/README.md).

It also means that **no song needs an AI model to generate it**, even though AI has helped to teach the algorithm. Every new
song is composed by a small script on the listener's own device, without a request to a data centre. That saves energy and
other natural resources, and nobody has to clear a forest for a data centre just to have new music.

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

- **Listeners** who want new music that never runs out
- **Musicians and tinkerers** interested in generative music, algorithmic composition, acid techno or trackers
- **Developers** who want background music and sound effects for a website, an app or a game without audio files
- **Web developers** looking for a Web Audio API synthesizer, drum machine, sequencer or effects to learn from

## How it composes

1. **Seed.** A number decides everything that is left to chance, so any song can be played again.
2. **Harmony.** A key and a chord progression that suit the genre. The parts are written over the same chords.
3. **Parts.** Drums, bass lines, melodies, chords and pads, each from rules of its own: which steps may play, where a
   line may leap, when a break is chopped, when a fill is due.
4. **Arrangement.** Sections that build up, drop and breathe, as in a real track.
5. **Movement.** Filters, gate lengths, attacks and releases, echoes and other effects change while the song plays, so a loop does not stay
   the same for long.
6. **Sound.** Synthesizers, drum voices and a mixer turn the notes into audio on the listener's own computer.

The algorithms that the demo page plays have names. **lyre-1** is the endless one-minute form of `techno`:
`playMusic('techno', { seed: 6, form: 'short', endless: true })`. **lyre-2** is the same for `drumAndBass`,
**lyre-3** for `liquidDrumAndBass`, **lyre-4** for `hardstyle`, **lyre-5** for `trance`, **lyre-6** for
`rallyHouse`, **lyre-7** for `psytrance`, **lyre-8** for `hipHop` and **lyre-9** for `jazz`. The taught versions go on from
there: **lyre-10** is `jazzV2`, **lyre-11** `hipHopV2`, **lyre-12** `hardstyleV2`,
**lyre-13** `tranceV2`, **lyre-14** `psytranceV2`, **lyre-15** `technoV2`, **lyre-16** `drumAndBassV2`,
**lyre-17** `liquidDrumAndBassV2` and **lyre-18** `rallyHouseV2`. The menu keeps lyre-1, lyre-3, lyre-4 and most of the taught versions
under "Work in progress" until they sound better. The page opens with
lyre-6. In both groups the genres with the most good ratings come first;
`npm run ratings` counts the ratings again from the GitHub issues.

Every round has a **song code** on the demo page, such as `lyre-1.6.3`: the algorithm, the seed and the round. Anyone who
types it in, or opens the page with `?song=lyre-1.6.3` in the address, hears the same round. In code it is
`sound.generate('techno', { seed: 6, form: 'short', round: 2 })`, where rounds count from 0. A later version of Lyrebird
may play the same code a little differently, because the algorithms keep changing.

## What is in it

- **Techno.** Three kicks that never skip a beat, rolling and driving basses that an acid line visits, chopped breakbeats, growling reese
  bass, dub stabs, lead hooks and ambient moments with a low sequence, at 128–134 bpm. Every seed composes a different song, about five minutes long or, in the
  short form, about one minute.
- **Drum and bass.** Two-step beats with ghost notes and a chopped break on top, and a clean sub under a rolling
  or a dark bass that stays close to one note, and dark held chords, at 172–176 bpm.
- **Liquid drum and bass.** The same beats with warm basses under electric piano, pads and choir, and a short hook.
- **Hardstyle.** Long distorted kicks tuned to the chords, a reverse bass between short ones, screeches, and a melody that
  the breakdown introduces and the climax plays on wide saws.
- **Trance.** Dark and hypnotic, for a club: a driven bass between the kicks, a low sequence that circles the root while its
  filter opens, echoing stabs, gated chords and a slow, low melody.
- **Psychedelic trance.** Trance's faster, stranger sibling: three bass notes between every two kicks, sequences
  that drift against the beat, and zaps that dissolve in the echo.
- **Rally house.** The house music of PlayStation-era rally games: a shuffled 909 beat, a bouncing bass, piano and synth
  stabs over deep minor chords, a chopped break, and the sound of the console itself.
- **Hip hop.** Boom bap at 86–94 bpm: a heavy, swinging kick and snare under a two-bar loop of dusty minor chords, with a
  held layer and a low, dark riff in the chorus.
- **Jazz.** A small combo at 134–158 bpm: a walking double bass, a swinging ride and brushes, short chords, and soloists on
  trumpet, saxophone, vibraphone, piano or guitar who take turns with a theme and phrases that answer each other.
- **Taught versions (v2).** Genres with "(v2)" in their name have learned from real music (see [tools/learn](tools/learn/README.md)),
  and the originals stay beside them, unchanged. In `jazzV2` the soloists, the bass and the drums play as recorded players do.
  In `hipHopV2` a drummer taught by human ones plays, straight or swinging, and no two bars are quite the same.
  `hardstyleV2` is arranged and balanced as recorded hardstyle is, with a kick that rests between parts.
  `tranceV2` and `psytranceV2` draw their hats, percussion, bass and sequence from what is heard on each 16th of real tracks,
  and their whole songs last six to eight minutes. `technoV2`, `drumAndBassV2`, `liquidDrumAndBassV2` and `rallyHouseV2` take
  their rhythms, the balance of their spectrum and their ducking from measurements of real tracks.
- **Endless music**: the short form composes itself anew every time it comes around, and a song code brings any round back.
- **Song structure and music theory**: builds, breakdowns and peaks, chords that move smoothly from one to the next, and
  every part in the same key and chord.
- **Movement**: filter sweeps, changing gate lengths, attacks and releases, an arpeggiator that changes speed, acid lines that glide between
  notes, and echoes and reverbs thrown on single hits.
- **A real mixer**: per-channel EQ, filters, sidechain ducking, chorus, vibrato, phaser, flanger, LFO filter, saturation,
  distortion, bit crushing, tremolo, autopan, reverb (room, chamber, plate, hall, cavern, cathedral, ambient) and
  tempo-synced ping-pong delay, into a glue compressor and limiter.
- **Interactive playback**: adaptive intensity, crossfades, callbacks for beats, bars, sections and new rounds, and a
  sample-accurate scheduler that keeps playing in background tabs.

The project is at the stage of building the algorithm and listening to how it sounds. There are nine genres at the
moment, and more will be added as their algorithms are ready. The engine also has sound effects and more instruments
than they use, but nobody has tuned them by ear yet.

To hear it on your own computer, run `npm install` and `npm run build`, then open `dist/lyrebird-demo.html`. It is one
self-contained file that works straight from disk.

Lyrebird is young: until version 1.0 names and options may still change, and the changelog tells when they do.

## Quick start

```js
import { Lyrebird } from './lyrebird.js';

const sound = new Lyrebird();
sound.unlockOnFirstGesture(); // browsers only allow audio after a click or key press

sound.playMusic('techno', { seed: 6, form: 'short', endless: true });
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
The package exports the unbundled sources in `src/`, so a bundler can tree-shake what the project does not use.

## Music

```js
// Compose and play. The same seed always gives the same song.
await sound.playMusic('techno', { seed: 7, fadeIn: 2 });
await sound.playMusic('drumAndBass', { seed: 7 });

// Options: seed, key, mode, bpm, era, and form: 'short' for a one-minute loop.
await sound.playMusic('techno', { seed: 3, key: 'F', mode: 'minor', bpm: 130, form: 'short' });

// Music that keeps composing itself: each time the song loops, new chords and a new melody are composed.
await sound.playMusic('techno', { seed: 6, form: 'short', endless: true });

// Change songs with a crossfade, for example when the race starts.
await sound.playMusic('techno', { seed: 9, crossfade: 2 });

// Thin the arrangement out in menus or calm moments: 0 leaves only the core parts, 1 plays everything.
sound.setIntensity(0.3, 2);

// Change the tempo while the music plays; the pitch stays.
sound.setTempo(140);

sound.stopMusic({ fadeOut: 1.5 });
```

To save a song as a file, render it: `encodeWav(await renderSong(song, { tempo: 140 }))` gives the bytes of a WAV file.

`sound.generate('techno', options)` returns the song data without playing it, and `sound.playMusic(song)` plays song data.

### Callbacks

```js
sound.music.on('beat', ({ beat, bar }) => {}); // every beat, when it is heard
sound.music.on('bar', ({ beat, bar }) => {}); // every bar
sound.music.on('marker', ({ beat, name }) => {}); // a section starts: 'groove', 'peak', 'ambient', …
sound.music.on('round', ({ song }) => {}); // an endless song came around: song holds the new notes
sound.music.on('end', ({ title }) => {}); // a song without a loop finished
sound.music.getPosition(); // { beat, bar, beatInBar }
sound.music.schedulingMilliseconds; // total time spent on the page's own thread, for performance displays
sound.createAnalyser(); // an AnalyserNode on the output, for spectrum displays and graphics that react to sound
```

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
npm run lint           # ESLint: unused code, misspelt names and other mistakes
npm run bump           # raises the last number of the version
```

Every change raises the version: run `npm run bump` and describe the change in `CHANGELOG.md` under the new number. The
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
| `src/music`       | Song format, builder, drum patterns, scheduler session and player               |
| `src/compose`     | Harmony, arrangement, basslines, breaks, leads, arpeggios and effect moves      |
| `src/genres`      | One generator per genre                                                         |
| `src/sfx`         | Sound effect presets                                                            |

## Contributing

Ideas, code and media are all welcome! I make my projects in the hope that others will enjoy them and find them useful too, so feel free to join in. See [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

## License

Lyrebird by [JP Hakoluoto](https://github.com/jiidu) is licensed under the GNU General Public License version 3 (`LICENSE`), with an additional
attribution term under its section 7(b) (`NOTICE`): every copy and every work based on Lyrebird must keep the
attribution "Lyrebird by JP Hakoluoto", in `NOTICE`, in the banner of the built files and in the credits or legal
notices of a program that shows them.

GPLv3 is a copyleft license: a program that includes Lyrebird and is distributed must be released under the GPLv3 as
well, with its source available.
