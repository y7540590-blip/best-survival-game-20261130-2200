// Embervale — tiny synthesized sound effects. No audio files: every sound is
// an oscillator shaped by the Web Audio API, so the game loads nothing at all.

let ctx = null;
let muted = false;

/** Create the audio context on the first user gesture (browsers require one). */
export function ensureAudio() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const t0 = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, lowpass) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  src.start();
}

export const sfx = {
  chop() { noiseBurst(0.09, 0.35, 900); tone(140, 0.08, 'triangle', 0.25, 70); },
  mine() { tone(520, 0.06, 'square', 0.12, 300); noiseBurst(0.05, 0.2, 2400); },
  pickup() { tone(660, 0.09, 'sine', 0.22, 990); },
  eat() { tone(420, 0.1, 'sine', 0.2, 300); tone(560, 0.08, 'sine', 0.15, 420); },
  craft() { tone(330, 0.12, 'triangle', 0.22, 495); tone(495, 0.14, 'triangle', 0.18, 660); },
  build() { noiseBurst(0.18, 0.3, 700); tone(220, 0.16, 'triangle', 0.2, 110); },
  hurt() { tone(180, 0.22, 'sawtooth', 0.25, 70); },
  wolfDie() { tone(300, 0.3, 'sawtooth', 0.2, 60); },
  wolfHowl() { tone(520, 0.7, 'sine', 0.1, 780); tone(780, 0.5, 'sine', 0.07, 1040); },
  dawn() { tone(392, 0.25, 'sine', 0.16, 523); tone(523, 0.3, 'sine', 0.14, 659); },
  dusk() { tone(330, 0.3, 'sine', 0.14, 220); },
  gameOver() { tone(392, 0.4, 'triangle', 0.2, 196); tone(262, 0.7, 'triangle', 0.18, 131); },
  denied() { tone(160, 0.12, 'square', 0.12, 120); },
  // Soft rain patter: a short filtered noise wash, called once a second while it rains.
  rain() { noiseBurst(0.5, 0.05, 1600); },
  // A campfire's crackle: two quick pops at random pitch.
  crackle() { noiseBurst(0.04, 0.12, 3000); tone(900 + Math.random() * 600, 0.04, 'square', 0.05, 500); },
};
