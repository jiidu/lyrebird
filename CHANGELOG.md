# Changelog

## 0.1.0

First version. Lyrebird by JP Hakoluoto, licensed under the GPLv3 with an attribution term (see `NOTICE`).

- Music engine: lookahead scheduler, song format, `SongBuilder`, note and drum pattern notation, looping, crossfades,
  adaptive intensity, and beat, bar, marker and end callbacks.
- Mixer: per-channel EQ, filters, sidechain ducking, inserts (chorus, phaser, flanger, saturation, crusher, tremolo, autopan), reverb
  and delay sends, an optional second, longer reverb whose sends can be automated, and a master bus with glue
  compression and limiting. PS1 and PS2 era colouring.
- An analyser tap on the output and a scheduling time counter, for spectrum and performance displays.
- 50 instruments: subtractive and FM synths with per-note filter sweeps, re-pitchable drums, a modelled piano, Karplus–Strong plucks, modal
  mallets and bells, drum kits and transition effects.
- Composition: genre chord progressions, voice leading, rootless voicings, rule-based melodies with motifs and
  variations, and real song forms.
- 10 electronic genres: ambient drum & bass, rally theme, trance, techno, house, ambient house, rally house, breakbeat,
  liquid drum & bass and ambient.
- 22 sound effects with random variation.
- Offline rendering and WAV export.
- A demo page with a demo track, play, stop and seeking, a live spectrum, notes and tracks, and a performance meter,
  built into one self-contained HTML file.
