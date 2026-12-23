import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandomScene } from '../../demo/stage/scenes/random.js';
import { createTunnelScene } from '../../demo/stage/scenes/tunnel.js';

test('the random visualizer shows another scene every four bars and keeps it in between', () => {
  const drawn = [];
  const scenes = ['rally', 'plasma', 'tunnel'].map(name => () => ({ draw: () => drawn.push(name) }));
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

/** The corners of every ring over two seconds, with the pulse and the levels that each frame gets. */
function flyThroughTunnel(musicAt) {
  const corners = [];
  const context = {
    fillRect() {},
    beginPath() {},
    closePath() {},
    stroke() {},
    lineTo: (x, y) => corners.push([x, y])
  };
  const scene = createTunnelScene();
  for (let frame = 0; frame < 120; frame++) {
    scene.draw(context, { width: 800, height: 450, seconds: frame / 60, elapsed: 1 / 60, ...musicAt(frame) });
  }
  return corners;
}

test('the tunnel flies on steadily, whatever the kick and the bass do', () => {
  const silence = { pulse: 0, levels: { bass: 0, middle: 0, treble: 0 } };
  const kick = { pulse: 1, levels: { bass: 1, middle: 1, treble: 1 } };
  const pounding = flyThroughTunnel(frame => (frame % 30 < 5 ? kick : silence));
  assert.deepEqual(
    pounding,
    flyThroughTunnel(() => silence)
  );
});
