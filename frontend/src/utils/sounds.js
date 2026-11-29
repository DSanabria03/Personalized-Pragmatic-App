// "Sound effects" in Settings: a short, soft chime when the child finds a secret message.
// Made with the browser's Web Audio, so there is no sound file to load.
let context = null;

export function playChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    context = context || new Ctx();
    const now = context.currentTime;
    [523.25, 659.25, 783.99].forEach((frequency, i) => {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      const start = now + i * 0.12;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.6);
      osc.connect(gain).connect(context.destination);
      osc.start(start);
      osc.stop(start + 0.65);
    });
  } catch {
    /* no sound is fine */
  }
}
