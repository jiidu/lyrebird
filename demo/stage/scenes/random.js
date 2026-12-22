/* A visualizer that keeps changing into another one: every four bars of music, or every so often without it. */

const BEATS_PER_SCENE = 16;
const IDLE_SECONDS_PER_SCENE = 10;

/** @param {Array<() => object>} createScenes The scenes to pick from, at least two. */
export function createRandomScene(createScenes) {
  let scene = null;
  let createCurrent = null;
  let currentPhrase = null;
  return {
    draw(context, frame) {
      const phrase = phraseOf(frame);
      if (phrase !== currentPhrase) {
        currentPhrase = phrase;
        const others = createScenes.filter(create => create !== createCurrent);
        createCurrent = others[Math.floor(Math.random() * others.length)];
        scene = createCurrent();
      }
      scene.draw(context, frame);
    }
  };
}

/** A name for the current stretch of the music, or of the silence, that lasts as long as one scene. */
function phraseOf({ isPlaying, beat, seconds }) {
  return isPlaying
    ? `music ${Math.floor(beat / BEATS_PER_SCENE)}`
    : `silence ${Math.floor(seconds / IDLE_SECONDS_PER_SCENE)}`;
}
