// Pure Web Audio winter holiday chimes triggered only from user gestures when sound is enabled.

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, startDelay: number, duration: number, type: OscillatorType, gainPeak: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + startDelay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playHolidayChime(kind: 'unwrap' | 'draw' | 'dropout' | 'repair' | 'spark', enabled: boolean): void {
  if (!enabled) return;
  switch (kind) {
    case 'unwrap':
      // Bright crystalline winter chord (C5 - E5 - G5 - B5)
      playTone(523.25, 0, 0.45, 'triangle', 0.07);
      playTone(659.25, 0.08, 0.5, 'triangle', 0.065);
      playTone(783.99, 0.16, 0.55, 'sine', 0.07);
      playTone(987.77, 0.24, 0.7, 'sine', 0.055);
      break;
    case 'draw':
      playTone(587.33, 0, 0.25, 'sine', 0.05);
      playTone(880, 0.1, 0.35, 'triangle', 0.06);
      playTone(1174.66, 0.2, 0.45, 'sine', 0.05);
      break;
    case 'dropout':
      // Soft descending minor bell cue
      playTone(440, 0, 0.35, 'sine', 0.055);
      playTone(349.23, 0.15, 0.48, 'sine', 0.045);
      break;
    case 'repair':
      // Santa sleigh-bell flourish (G5 - B5 - D6 - G6)
      playTone(783.99, 0, 0.32, 'triangle', 0.065);
      playTone(987.77, 0.09, 0.36, 'triangle', 0.065);
      playTone(1174.66, 0.18, 0.45, 'sine', 0.07);
      playTone(1567.98, 0.28, 0.65, 'sine', 0.055);
      break;
    case 'spark':
      playTone(1046.5, 0, 0.18, 'sine', 0.03);
      break;
  }
}
