/* The tempo slider: changes the speed of the music while it plays. The button beside it brings back the song's own. */

/**
 * @param {{slider:HTMLInputElement, resetButton:HTMLElement, onChange:(bpm:number) => void}} options
 *   onChange is called while the visitor changes the tempo, not when show() does.
 */
export function createTempoControl({ slider, resetButton, onChange }) {
  let ownBpm = Number(slider.value);

  function update() {
    resetButton.textContent = `${slider.value} bpm`;
    resetButton.disabled = Number(slider.value) === ownBpm;
  }

  slider.addEventListener('input', () => {
    update();
    onChange(Number(slider.value));
  });
  resetButton.addEventListener('click', () => {
    slider.value = String(ownBpm);
    update();
    onChange(ownBpm);
  });

  return {
    /** The tempo that is chosen, in beats per minute. */
    get bpm() {
      return Number(slider.value);
    },
    /** Moves the slider as if the visitor had; it stops at its ends. */
    set(bpm) {
      slider.value = String(bpm);
      update();
    },
    /** Sets the tempo to that of another song. */
    show(song) {
      ownBpm = song.bpm;
      slider.value = String(ownBpm);
      update();
    }
  };
}
