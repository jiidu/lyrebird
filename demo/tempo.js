/* The tempo slider: changes the speed of the music while it plays. The button beside it brings back the song's own. */

/**
 * @param {{slider:HTMLInputElement, resetButton:HTMLElement, onChange:(bpm:number) => void,
 *   onSettled:() => void}} options onChange is called while the visitor changes the tempo, not when show() does, and
 *   onSettled when the slider is let go.
 */
export function createTempoControl({ slider, resetButton, onChange, onSettled }) {
  let ownBpm = Number(slider.value);

  function update() {
    resetButton.textContent = `${slider.value} bpm`;
    resetButton.disabled = Number(slider.value) === ownBpm;
  }

  slider.addEventListener('input', () => {
    update();
    onChange(Number(slider.value));
  });
  slider.addEventListener('change', onSettled);
  resetButton.addEventListener('click', () => {
    slider.value = String(ownBpm);
    update();
    onChange(ownBpm);
    onSettled();
  });

  return {
    /** The tempo that is chosen, in beats per minute. */
    get bpm() {
      return Number(slider.value);
    },
    get isChanged() {
      return Number(slider.value) !== ownBpm;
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
