# Teaching the algorithms

The scripts in this folder study real music and write what they learn into `src/learned/`. They are run by hand during
development. Lyrebird itself never runs them, and it never needs the data.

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
