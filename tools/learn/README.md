# Teaching the algorithms

The scripts in this folder study real music and write what they learn into `src/learned/`. They are run by hand during
development. Lyrebird itself never runs them, and it never needs the data.

A genre that has been taught is a new one beside the original, with "(v2)" in its name. The original composes the same songs as
before, so anything taught in a shared module has to be asked for with an option.

## Rules

- **The algorithm composes.** What is learned are probabilities and measurements that the genres draw from with their seeded
  `random`. No model generates music, at build time or in the browser.
- **Only what many share.** A pattern is kept only when it occurs in the music of several performers, and no table remembers
  enough notes in a row to give back a melody.
- **Machine-made music may teach too, if it is good.** Its licence has to allow it, and it is checked before use: varied, free of
  errors and true to its style. It is kept apart from recordings of people: the source is named as generated, and where the two
  disagree, the music that people made weighs more.
- **The data stays out of the repository**, in `~/lyrebird-datasets` or the folder in `LYREBIRD_DATASETS`.
- **Measured on music it has not seen.** Part of the performers are left out of the teaching, and a learned table has to
  predict them better than the rule that it replaces.
- **What real music teaches is followed in full.** It is not thinned out or simplified on a guess about what listeners want, not
  even where an older rule did so. Only limits that prevent mistakes stay, such as the range of an instrument. Ratings given to
  the taught version may still change it.
- Every file in `src/learned/` is written by a script, names its source and licence at the top, and stays small.

## Sources

- **Weimar Jazz Database** (Jazzomat Research Project, ODbL 1.0), transcriptions of recorded solos:
  - `node tools/learn/jazz-solos.js` learns the rhythms, runs, phrase lengths, rests, melodic moves and legato of the soloists
    of Jazz (v2) from 170 swing solos by 60 performers.
  - `node tools/learn/jazz-bass.js` learns its walking bass from 85 of the recordings, with 41 bassists.
- **Groove MIDI Dataset** (Google LLC, CC BY 4.0), human drummers on an electronic kit:
  - `node tools/learn/jazz-drums.js` learns the ride, hat foot, snare and kick of Jazz (v2) from 11 recordings by 4 drummers. So
    few players make this the thinnest of the jazz tables.
  - `node tools/learn/drum-grooves.js` learns the drums of Hip hop (v2) from 25 recordings by 3 drummers, and the variation of
    breaks that are played by hand from 55 funk recordings by 4 drummers. Grooves that several drummers were given to play are
    left out. The variation of the breaks did not predict unseen drummers better than the written pattern did.
- **Netlabels on the Internet Archive**, 8 hardstyle tracks by 7 artists under Creative Commons licences or in the public domain:
  too few to learn from, so Hardstyle (v2) follows only the tempo, the arrangement and the balance that at least 5 of the
  artists share. The numbers are in `src/genres/hardstyle-v2.js`.
- **Ektoplazm and the netlabel collections of the Internet Archive** (tracks under their artists' Creative Commons licences):
  the rhythms, tempos, levels and forms of Trance (v2) and Psychedelic trance (v2), from about 80 tracks each by 59 and 76
  artists. `audio/cut_tracks.py` cuts the clips, `audio/analyse.py` and `audio/write_rhythms.py` learn the rhythms, and
  `audio/analyse_form.py` measures how whole tracks are built. Only means over many artists are kept.
- **FMA, the dataset of the Free Music Archive** (Defferrard et al., https://github.com/mdeff/fma; tracks under their artists'
  Creative Commons licences): the rhythms, balance and ducking of Techno (v2), from 80 clips by 66 artists, Rally house (v2),
  from 92 clips of house by 58, and Drum and bass (v2) and its liquid sibling, from 75 clips by 58.
- **Examined and left out:** WaivOps EDM-HSE, whose labels do not tell when the drums hit, WaivOps NRG-CP, whose usable
  progressions are close to the ones that Lyrebird has, and MTG-Jamendo, which is only for research and academic use.

## Learning from audio

It takes ffmpeg and a Python environment outside the repository with numpy, scipy and librosa.

1. Fetch clips with `audio/fetch_fma.py` and measure them with `audio/analyse.py`. Both have `--help`.
2. Render Lyrebird's own songs: `node tools/learn/audio/render_songs.js technoV2 FOLDER 12`, and measure them in the same way.
3. Compare: `python tools/learn/audio/write_rhythms.py techno=real.json --check techno=own.json`.
4. Write the table with all its genres at once: `write_rhythms.py techno=... house=... drumAndBass=...`, and run Prettier.
