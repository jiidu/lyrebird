# Teaching the algorithms

The scripts in this folder study real music and write what they learn into `src/learned/`. They are run by hand during
development. Lyrebird itself never runs them, and it never needs the data.

## Rules

- **The algorithm composes.** What is learned are probabilities and measurements that the genres draw from with their seeded
  `random`. No model generates music, at build time or in the browser.
- **Only what many share.** A pattern is kept only when it occurs in the music of several performers, and no table remembers
  enough notes in a row to give back a melody.
- **Real music only.** Data that another program has generated teaches nothing about how people play.
- **The data stays out of the repository**, in `~/lyrebird-datasets` or the folder in `LYREBIRD_DATASETS`.
- **Measured on music it has not seen.** Part of the performers are left out of the teaching, and a learned table has to
  predict them better than the rule that it replaces.
- **Listeners decide.** Ratings of the demo page weigh more than statistics when the two disagree.
- Every file in `src/learned/` is written by a script, names its source and licence at the top, and stays small.

## Sources
