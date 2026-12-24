import { AlarmSoundId } from '../types/fitness';

let activeCtx: AudioContext | null = null;
let alarmLoopId: number | null = null;
let vibrateLoopId: number | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!activeCtx || activeCtx.state === 'closed') {
      activeCtx = new AudioCtx();
    }
    if (activeCtx.state === 'suspended') {
      activeCtx.resume().catch(() => {});
    }
    return activeCtx;
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  volume: number,
  delaySec: number,
  type: OscillatorType = 'triangle'
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + delaySec);
  const clamped = Math.max(0.02, Math.min(1, volume)) * 0.4;
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + delaySec);
  gain.gain.exponentialRampToValueAtTime(clamped, ctx.currentTime + delaySec + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delaySec + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + delaySec);
  osc.stop(ctx.currentTime + delaySec + durationSec + 0.03);
}

export const ALARM_SOUND_OPTIONS: { id: AlarmSoundId; label: string; desc: string }[] = [
  { id: 'wake_siren', label: 'Bright Wake-Up', desc: 'Energetic rising alarm burst' },
  { id: 'workout_pulse', label: 'Workout Pulse', desc: 'Strong rhythmic double-pulse' },
  { id: 'meal_chime', label: 'Meal Chime', desc: 'Warm three-note dining chime' },
  { id: 'water_drop', label: 'Hydration Drop', desc: 'Crisp double water tone' },
  { id: 'sleep_bell', label: 'Calm Sleep Bell', desc: 'Soft resonant wind-down bell' },
  { id: 'gentle_ping', label: 'Gentle Alert', desc: 'Subtle single check-in tone' },
];

export function playAlarmPatternOnce(soundId: AlarmSoundId, volume = 0.85) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    switch (soundId) {
      case 'wake_siren':
        playTone(ctx, 740, 0.18, volume, 0, 'square');
        playTone(ctx, 987, 0.18, volume, 0.2, 'square');
        playTone(ctx, 1175, 0.24, volume, 0.4, 'square');
        playTone(ctx, 987, 0.18, volume, 0.72, 'triangle');
        playTone(ctx, 1318, 0.35, volume, 0.92, 'square');
        break;
      case 'workout_pulse':
        playTone(ctx, 523.25, 0.14, volume, 0, 'sawtooth');
        playTone(ctx, 659.25, 0.14, volume, 0.16, 'sawtooth');
        playTone(ctx, 783.99, 0.22, volume, 0.34, 'sawtooth');
        playTone(ctx, 1046.5, 0.3, volume, 0.62, 'triangle');
        break;
      case 'meal_chime':
        playTone(ctx, 523.25, 0.28, volume, 0, 'triangle');
        playTone(ctx, 659.25, 0.28, volume, 0.26, 'triangle');
        playTone(ctx, 783.99, 0.48, volume, 0.52, 'sine');
        break;
      case 'water_drop':
        playTone(ctx, 620, 0.12, volume, 0, 'sine');
        playTone(ctx, 930, 0.16, volume, 0.14, 'sine');
        playTone(ctx, 1240, 0.22, volume, 0.32, 'sine');
        break;
      case 'sleep_bell':
        playTone(ctx, 392, 0.65, volume * 0.75, 0, 'sine');
        playTone(ctx, 587.33, 0.75, volume * 0.65, 0.35, 'sine');
        break;
      case 'gentle_ping':
      default:
        playTone(ctx, 660, 0.18, volume * 0.8, 0, 'sine');
        playTone(ctx, 880, 0.26, volume * 0.75, 0.2, 'sine');
        break;
    }
  } catch {
    // Ignore autoplay restriction silently
  }
}

export function startLoopingAlarm(soundId: AlarmSoundId, volume: number, vibrationEnabled: boolean) {
  stopLoopingAlarm();
  playAlarmPatternOnce(soundId, volume);
  alarmLoopId = window.setInterval(() => {
    playAlarmPatternOnce(soundId, volume);
  }, 2400);

  if (vibrationEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([350, 150, 350, 150, 500]);
      vibrateLoopId = window.setInterval(() => {
        try {
          navigator.vibrate([350, 150, 350]);
        } catch {
          // Ignore
        }
      }, 2600);
    } catch {
      // Vibration unavailable
    }
  }
}

export function stopLoopingAlarm() {
  if (alarmLoopId !== null) {
    window.clearInterval(alarmLoopId);
    alarmLoopId = null;
  }
  if (vibrateLoopId !== null) {
    window.clearInterval(vibrateLoopId);
    vibrateLoopId = null;
  }
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(0);
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore
  }
}

export function speakAlarmAnnouncement(text: string, volume = 0.9, enabled = true) {
  if (!enabled) return;
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.96;
      u.pitch = 1.0;
      u.volume = Math.max(0.1, Math.min(1, volume));
      window.speechSynthesis.speak(u);
    }
  } catch {
    // SpeechSynthesis unavailable
  }
}

export type BrowserNotificationState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserNotificationState(): BrowserNotificationState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationState> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    const res = await Notification.requestPermission();
    return res;
  } catch {
    return Notification.permission;
  }
}

export function sendSystemNotification(title: string, body: string, tag: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {
      body,
      tag,
      requireInteraction: true,
    });
    return true;
  } catch {
    return false;
  }
}
