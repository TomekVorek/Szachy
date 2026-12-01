// Lightweight Web Audio API sound effects (no external audio assets required)

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) {
      audioCtx = new Ctor();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.08,
  delay = 0
) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playMoveSound(enabled: boolean) {
  if (!enabled) return;
  playTone(320, 0.07, 'triangle', 0.07);
}

export function playCaptureSound(enabled: boolean) {
  if (!enabled) return;
  playTone(220, 0.06, 'square', 0.05);
  playTone(150, 0.09, 'triangle', 0.08, 0.03);
}

export function playCheckSound(enabled: boolean) {
  if (!enabled) return;
  playTone(587.33, 0.1, 'triangle', 0.08);
  playTone(880, 0.14, 'triangle', 0.07, 0.06);
}

export function playSuccessSound(enabled: boolean) {
  if (!enabled) return;
  playTone(523.25, 0.11, 'sine', 0.08, 0);
  playTone(659.25, 0.11, 'sine', 0.08, 0.08);
  playTone(783.99, 0.18, 'sine', 0.09, 0.16);
}

export function playErrorSound(enabled: boolean) {
  if (!enabled) return;
  playTone(260, 0.12, 'triangle', 0.07, 0);
  playTone(210, 0.16, 'triangle', 0.07, 0.09);
}

export function playVictoryFanfare(enabled: boolean) {
  if (!enabled) return;
  playTone(523.25, 0.12, 'triangle', 0.09, 0);
  playTone(659.25, 0.12, 'triangle', 0.09, 0.1);
  playTone(783.99, 0.12, 'triangle', 0.09, 0.2);
  playTone(1046.5, 0.28, 'sine', 0.1, 0.3);
}
