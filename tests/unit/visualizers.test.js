import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandomScene } from '../../demo/stage/scenes/random.js';

test('the random visualizer shows another scene every four bars and keeps it in between', () => {
  const drawn = [];
  const scenes = ['rally', 'dancer', 'tunnel'].map(name => () => ({ draw: () => drawn.push(name) }));
  const random = createRandomScene(scenes);
  const phrases = 40;
  for (let beat = 0; beat < phrases * 16; beat++) {
    random.draw(null, { isPlaying: true, beat, seconds: 0 });
  }
  for (let phrase = 0; phrase < phrases; phrase++) {
    const shown = drawn.slice(phrase * 16, (phrase + 1) * 16);
    assert.equal(new Set(shown).size, 1, 'one scene for the whole phrase');
    assert.notEqual(shown[0], drawn[phrase * 16 - 1], 'never the same scene twice in a row');
  }
});
