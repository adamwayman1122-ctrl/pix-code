// Built-in alert sounds, synthesised so there are no audio files to license or ship.
let ctx;

function note(at, freq, length, { type = 'sine', gain = 0.5, to } = {}) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + length);
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(gain, at + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(amp);
  osc.start(at);
  osc.stop(at + length + 0.05);
  return amp;
}

const SOUNDS = {
  coins: (t) => [[0, 988], [0.08, 1319], [0.2, 988], [0.28, 1319], [0.4, 1568]].map(([d, f]) => note(t + d, f, 0.35, { type: 'square', gain: 0.18 })),
  chime: (t) => [[0, 784], [0.15, 1047], [0.3, 1319]].map(([d, f]) => note(t + d, f, 0.9)),
  fanfare: (t) => [[0, 523, 0.18], [0.16, 659, 0.18], [0.32, 784, 0.18], [0.48, 1047, 0.9], [0.48, 784, 0.9], [0.48, 659, 0.9]].map(([d, f, l]) => note(t + d, f, l, { type: 'triangle', gain: 0.4 })),
  pop: (t) => [note(t, 300, 0.14, { to: 900, gain: 0.7 })],
};

/** Plays a custom file or a built-in sound. Returns a function that stops it. */
export function playSound({ sound, media, volume }) {
  const level = volume / 100;
  if (media?.sound) {
    const audio = new Audio(media.sound);
    audio.volume = level;
    audio.play().catch(() => {});
    return () => audio.pause();
  }
  if (!SOUNDS[sound] || !level) return () => {};
  ctx ??= new AudioContext();
  ctx.resume().catch(() => {});
  const master = ctx.createGain();
  master.gain.value = level;
  master.connect(ctx.destination);
  SOUNDS[sound](ctx.currentTime + 0.02).forEach((n) => n.connect(master));
  return () => master.disconnect();
}
