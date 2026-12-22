let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function beep(freq: number, durationSec: number, volume = 0.08, delay = 0, type: OscillatorType = 'triangle') {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + delay + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + delay);
  osc.stop(ctx.currentTime + delay + durationSec + 0.02);
}

export type SoundEvent =
  | 'workout_start'
  | 'set_complete'
  | 'rest_tick'
  | 'rest_complete'
  | 'workout_finish'
  | 'achievement'
  | 'tap';

export function playSound(event: SoundEvent, enabled: boolean) {
  if (!enabled) return;
  try {
    switch (event) {
      case 'workout_start':
        beep(392, 0.12, 0.09, 0);
        beep(523.25, 0.18, 0.1, 0.11);
        break;
      case 'set_complete':
        beep(587.33, 0.11, 0.08, 0);
        beep(783.99, 0.14, 0.07, 0.08);
        break;
      case 'rest_tick':
        beep(880, 0.05, 0.04, 0, 'sine');
        break;
      case 'rest_complete':
        beep(659.25, 0.12, 0.1, 0);
        beep(659.25, 0.12, 0.1, 0.15);
        beep(987.77, 0.28, 0.1, 0.3);
        break;
      case 'workout_finish':
        beep(523.25, 0.14, 0.09, 0);
        beep(659.25, 0.14, 0.09, 0.12);
        beep(783.99, 0.16, 0.09, 0.24);
        beep(1046.5, 0.35, 0.1, 0.38);
        break;
      case 'achievement':
        beep(659.25, 0.12, 0.09, 0);
        beep(880, 0.16, 0.09, 0.1);
        beep(1174.66, 0.32, 0.1, 0.22);
        break;
      case 'tap':
      default:
        beep(440, 0.035, 0.03, 0, 'sine');
        break;
    }
  } catch {
    // Audio playback safely ignored if browser blocks autoplay
  }
}

export function triggerHaptic(pattern: number | number[], enabled: boolean) {
  if (!enabled) return;
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Vibration API unavailable on desktop browsers
  }
}

export function speakCue(text: string, enabled: boolean) {
  if (!enabled) return;
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.volume = 0.85;
      window.speechSynthesis.speak(utterance);
    }
  } catch {
    // SpeechSynthesis unavailable
  }
}
