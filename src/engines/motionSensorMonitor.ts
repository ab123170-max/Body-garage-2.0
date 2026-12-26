/**
 * Real DeviceMotion (accelerometer + gyroscope) rep-candidate detector.
 *
 * IMPORTANT HONESTY & PRIVACY GUARANTEES:
 * - Phone sensors alone CANNOT reliably identify arbitrary gym exercises.
 * - Detected counts are ALWAYS surfaced as "candidate reps (needs confirmation)"
 *   and never auto-complete a set without explicit user confirmation.
 * - Uses low-frequency throttled sampling to keep battery usage low.
 * - Runs 100% on-device with zero network uploads.
 */

export type MotionSupportState = 'supported' | 'permission_required' | 'unsupported';

export interface MotionMonitorSnapshot {
  running: boolean;
  candidateReps: number;
  confidence: 'low' | 'medium' | 'none';
  signalMagnitude: number; // smoothed dynamic accel (m/s^2)
  note: string;
}

const SUPPORTED_MOTION_KEYWORDS = [
  'curl',
  'squat',
  'push-up',
  'pushup',
  'press',
  'raise',
  'row',
  'lunge',
  'dip',
  'crunch',
  'calf',
  'pull',
];

export function isExerciseMotionSupported(exerciseName: string): boolean {
  const lower = exerciseName.toLowerCase();
  return SUPPORTED_MOTION_KEYWORDS.some((kw) => lower.includes(kw));
}

export function getMotionSupportState(): MotionSupportState {
  if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
    return 'unsupported';
  }
  const dm = window.DeviceMotionEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  if (typeof dm.requestPermission === 'function') {
    return 'permission_required';
  }
  return 'supported';
}

export async function requestMotionPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return false;
  const dm = window.DeviceMotionEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  if (typeof dm.requestPermission !== 'function') return true;
  try {
    const res = await dm.requestPermission();
    return res === 'granted';
  } catch {
    return false;
  }
}

export interface MotionDetectorController {
  stop: () => void;
  reset: () => void;
}

/**
 * Pure step processor for unit-testing hysteresis peak/valley rep cycle detection.
 */
export class MotionRepCycleDetector {
  private gravityBaseline = 9.81;
  private smoothedDynamic = 0;
  private inPeak = false;
  private lastRepMs = 0;
  private candidateReps = 0;
  private peakHistory: number[] = [];

  processSample(ax: number, ay: number, az: number, timestampMs: number): {
    repDetected: boolean;
    candidateReps: number;
    smoothedDynamic: number;
    confidence: 'low' | 'medium' | 'none';
  } {
    const totalMag = Math.sqrt(ax * ax + ay * ay + az * az);
    // Very slow gravity baseline removes static ~9.81 m/s² without chasing rep peaks
    this.gravityBaseline = this.gravityBaseline * 0.985 + totalMag * 0.015;
    const rawDynamic = Math.abs(totalMag - this.gravityBaseline);
    this.smoothedDynamic = this.smoothedDynamic * 0.55 + rawDynamic * 0.45;

    const HIGH_THRESHOLD = 1.65;
    const LOW_THRESHOLD = 0.65;
    const MIN_CYCLE_MS = 850; // avoids double-counting jitter / shaking

    let repDetected = false;
    if (!this.inPeak && this.smoothedDynamic >= HIGH_THRESHOLD) {
      this.inPeak = true;
      this.peakHistory.push(this.smoothedDynamic);
      if (this.peakHistory.length > 6) this.peakHistory.shift();
    } else if (this.inPeak && this.smoothedDynamic <= LOW_THRESHOLD) {
      this.inPeak = false;
      if (timestampMs - this.lastRepMs >= MIN_CYCLE_MS) {
        this.lastRepMs = timestampMs;
        this.candidateReps += 1;
        repDetected = true;
      }
    }

    let confidence: 'low' | 'medium' | 'none' = 'none';
    if (this.candidateReps > 0) {
      const avg = this.peakHistory.reduce((a, b) => a + b, 0) / Math.max(1, this.peakHistory.length);
      const variance =
        this.peakHistory.reduce((a, b) => a + Math.pow(b - avg, 2), 0) /
        Math.max(1, this.peakHistory.length);
      confidence = this.candidateReps >= 2 && variance < 1.2 ? 'medium' : 'low';
    }

    return {
      repDetected,
      candidateReps: this.candidateReps,
      smoothedDynamic: Math.round(this.smoothedDynamic * 100) / 100,
      confidence,
    };
  }

  reset() {
    this.smoothedDynamic = 0;
    this.inPeak = false;
    this.lastRepMs = 0;
    this.candidateReps = 0;
    this.peakHistory = [];
  }
}

export function startMotionSensorMonitor(
  exerciseName: string,
  onSnapshot: (snap: MotionMonitorSnapshot) => void
): MotionDetectorController {
  const detector = new MotionRepCycleDetector();
  let lastEmitMs = 0;
  let lastSampleMs = 0;

  const supportedForEx = isExerciseMotionSupported(exerciseName);
  const note = supportedForEx
    ? 'Keep phone securely strapped/held. Motion cycles are estimates only — confirm reps before saving.'
    : 'This exercise has limited phone-sensor reliability. Use manual confirmation or opt-in camera mode.';

  const handler = (event: DeviceMotionEvent) => {
    const now = Date.now();
    // Battery-friendly ~10 Hz throttle
    if (now - lastSampleMs < 95) return;
    lastSampleMs = now;

    const acc = event.accelerationIncludingGravity;
    if (!acc || acc.x === null || acc.y === null || acc.z === null) return;

    const res = detector.processSample(acc.x || 0, acc.y || 0, acc.z || 0, now);
    if (res.repDetected || now - lastEmitMs >= 300) {
      lastEmitMs = now;
      onSnapshot({
        running: true,
        candidateReps: res.candidateReps,
        confidence: res.confidence,
        signalMagnitude: res.smoothedDynamic,
        note,
      });
    }
  };

  window.addEventListener('devicemotion', handler, { passive: true });
  onSnapshot({
    running: true,
    candidateReps: 0,
    confidence: 'none',
    signalMagnitude: 0,
    note,
  });

  return {
    stop: () => window.removeEventListener('devicemotion', handler),
    reset: () => {
      detector.reset();
      onSnapshot({
        running: true,
        candidateReps: 0,
        confidence: 'none',
        signalMagnitude: 0,
        note,
      });
    },
  };
}
