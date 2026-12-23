# Contributing to Lyrebird

Thank you for wanting to help. Bug reports, ideas, new sounds and code are all welcome. Be kind and stay on the subject.

## Reporting a bug or suggesting something

Open an issue. If the music itself is wrong, add the **song code** from the demo page (such as `lyre-1.6.3`) and the
version number: with them anyone can hear exactly what you heard.

## Changing the code

You need Node.js 22 or newer.

```sh
npm install
npx playwright install chromium   # once, for the browser tests
npm run serve                     # http://localhost:8317: the demo page, using src/ directly
npm run build                     # the browser tests also open the built page
npm test
```

1. Fork the repository and make a branch from `dev`.
2. Make one logical change per commit. Say in the message what changed and why.
3. Run `npm run format`, `npm run build` and `npm test`.
4. Run `npm run bump` and describe the change under the new version in `CHANGELOG.md`. The demo page shows that file as its
   patch notes, so write it for listeners and users too.
5. Open a pull request to `dev`.

### What fits in

- Lyrebird concentrates on techno and drum and bass for now. Please open an issue before working on another genre.
- Everything is synthesized: no samples, recordings or copied melodies.
- No runtime dependencies.
- Readable code: descriptive names, named constants, short functions, and comments that tell why.
- The same seed always composes the same song. Use the `random` that a generator gets, never `Math.random()`, for
  anything that decides which notes play.
- All parts of a song play notes of the same key and chord.
- Everything is written in English.

## License of your contribution

Lyrebird is licensed under the GPLv3 with an attribution term (see `LICENSE` and `NOTICE`). By contributing you agree that
your work is published under the same terms, and that you have the right to give it.
