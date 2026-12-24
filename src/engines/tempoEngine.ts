import {
  AdaptiveProgramId,
  DatabaseState,
  Exercise,
  ExperienceLevel,
  TempoGoalMode,
  TempoPhaseKey,
  TempoSessionLog,
} from '../types/fitness';
import {
  AnatomyMuscleId,
  RecoveryZoneColor,
  computeAnatomyRecoveryMap,
} from './muscleAnatomyData';

/* ============================================================================
 * 1. FOUR-PHASE TEMPO NOTATION & CORE TYPES
 * Format: Lift (Concentric) - Top Pause - Lower (Eccentric) - Bottom Pause
 * Example: 2-1-3-0 -> 2s Lift, 1s Hold, 3s Lower, 0s Reset
 * ============================================================================ */

export interface TempoNumbers {
  concentricSec: number; // Phase 1: Lift / Push / Pull
  topPauseSec: number; // Phase 2: Hold contracted position
  eccentricSec: number; // Phase 3: Slowly lower / return
  bottomPauseSec: number; // Phase 4: Reset before next rep
}

export interface TempoSpec extends TempoNumbers {
  notation: string;
  totalRepSec: number;
  goalMode: TempoGoalMode;
  rationale: string;
  safetyCue: string;
  phaseLabels: Record<TempoPhaseKey, string>;
  voiceCues: Record<TempoPhaseKey, string>;
  recoveryAdjusted: boolean;
  isIsometric: boolean;
}

export interface TempoGoalMeta {
  id: TempoGoalMode;
  label: string;
  shortDesc: string;
  guideline: string;
}

export const TEMPO_GOALS: TempoGoalMeta[] = [
  {
    id: 'hypertrophy',
    label: 'Muscle Hypertrophy',
    shortDesc: 'Controlled lift, brief squeeze, steady lowering',
    guideline: 'Targets high muscular tension without needlessly sluggish reps.',
  },
  {
    id: 'strength',
    label: 'Strength',
    shortDesc: 'Crisp powerful lift, controlled return, brief brace',
    guideline: 'Conserves neural energy while keeping the barbell or weight stable.',
  },
  {
    id: 'endurance',
    label: 'Endurance',
    shortDesc: 'Smooth rhythmic pacing with minimal pausing',
    guideline: 'Sustains breathing and steady metabolic rhythm across higher reps.',
  },
  {
    id: 'power',
    label: 'Athletic Power',
    shortDesc: 'Crisp controlled drive, stable reset between reps',
    guideline: 'Prioritizes acceleration quality with controlled lowering — never reckless.',
  },
  {
    id: 'rehab',
    label: 'Rehab / Low-Intensity',
    shortDesc: 'Gentle smooth control with lighter loads',
    guideline: 'Emphasizes pain-free joint control and slow, predictable transitions.',
  },
];

export function formatTempoNotation(t: TempoNumbers): string {
  const c = Math.max(0.5, Math.round(t.concentricSec * 2) / 2);
  const top = Math.max(0, Math.round(t.topPauseSec * 2) / 2);
  const e = Math.max(0.5, Math.round(t.eccentricSec * 2) / 2);
  const bot = Math.max(0, Math.round(t.bottomPauseSec * 2) / 2);
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  return `${fmt(c)}-${fmt(top)}-${fmt(e)}-${fmt(bot)}`;
}

export function parseTempoNotation(raw: string): TempoNumbers {
  const parts = raw
    .trim()
    .split(/[^0-9.]+/)
    .filter(Boolean)
    .map((p) => Number(p));
  if (parts.length >= 4 && parts.slice(0, 4).every((n) => Number.isFinite(n) && n >= 0)) {
    return {
      concentricSec: Math.max(0.5, parts[0] === 0 ? 1 : parts[0]),
      topPauseSec: Math.max(0, parts[1]),
      eccentricSec: Math.max(0.5, parts[2] === 0 ? 1 : parts[2]),
      bottomPauseSec: Math.max(0, parts[3]),
    };
  }
  return { concentricSec: 2, topPauseSec: 0, eccentricSec: 2, bottomPauseSec: 0 };
}

export function tempoTotalSeconds(t: TempoNumbers): number {
  return Math.round((t.concentricSec + t.topPauseSec + t.eccentricSec + t.bottomPauseSec) * 10) / 10;
}

/* ============================================================================
 * 2. EXERCISE-SPECIFIC DEFAULT TEMPOS
 * Explicitly matches requested defaults for Hammer Curl, Biceps Curl,
 * Chest Press, Shoulder Press, Squat, and Lat Pulldown.
 * ============================================================================ */

const EXERCISE_DEFAULT_TEMPOS: Record<string, TempoNumbers> = {
  // Hammer & Biceps Curls: 2-1-3-0
  db_hammer_curl: { concentricSec: 2, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 0 },
  cable_hammer_curl: { concentricSec: 2, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 0 },
  db_bicep_curl: { concentricSec: 2, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 0 },
  bb_bicep_curl: { concentricSec: 2, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 0 },
  db_incline_curl: { concentricSec: 2, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 0 },

  // Chest Presses: 2-0-3-0
  machine_chest_press: { concentricSec: 2, topPauseSec: 0, eccentricSec: 3, bottomPauseSec: 0 },
  db_flat_bench_press: { concentricSec: 2, topPauseSec: 0, eccentricSec: 3, bottomPauseSec: 0 },
  bb_bench_press: { concentricSec: 2, topPauseSec: 0, eccentricSec: 3, bottomPauseSec: 0 },
  db_incline_press: { concentricSec: 2, topPauseSec: 0, eccentricSec: 3, bottomPauseSec: 0 },

  // Shoulder Presses: 2-0-2-0
  db_shoulder_press: { concentricSec: 2, topPauseSec: 0, eccentricSec: 2, bottomPauseSec: 0 },
  bb_overhead_press: { concentricSec: 2, topPauseSec: 0, eccentricSec: 2, bottomPauseSec: 0 },

  // Squats: 2-0-2-0
  bb_back_squat: { concentricSec: 2, topPauseSec: 0, eccentricSec: 2, bottomPauseSec: 0 },
  goblet_squat: { concentricSec: 2, topPauseSec: 0, eccentricSec: 2, bottomPauseSec: 0 },
  leg_press_45: { concentricSec: 2, topPauseSec: 0, eccentricSec: 2, bottomPauseSec: 0 },
  bulgarian_split_squat: { concentricSec: 2, topPauseSec: 0, eccentricSec: 3, bottomPauseSec: 0 },

  // Lat Pulldown & Vertical Pulls: 2-1-2-0
  lat_pulldown: { concentricSec: 2, topPauseSec: 1, eccentricSec: 2, bottomPauseSec: 0 },
  pullup_wide: { concentricSec: 2, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 0 },
  assisted_pullup: { concentricSec: 2, topPauseSec: 1, eccentricSec: 2, bottomPauseSec: 0 },

  // Rows
  bb_bent_row: { concentricSec: 1.5, topPauseSec: 1, eccentricSec: 2, bottomPauseSec: 0 },
  seated_cable_row: { concentricSec: 2, topPauseSec: 1, eccentricSec: 2.5, bottomPauseSec: 0 },
  db_single_row: { concentricSec: 1.5, topPauseSec: 1, eccentricSec: 2.5, bottomPauseSec: 0 },
  machine_tbar_row: { concentricSec: 1.5, topPauseSec: 1, eccentricSec: 2.5, bottomPauseSec: 0 },

  // Raises & Isolations
  db_lateral_raise: { concentricSec: 1.5, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 0 },
  cable_lateral_raise: { concentricSec: 1.5, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 0 },
  band_face_pull: { concentricSec: 1.5, topPauseSec: 1.5, eccentricSec: 2, bottomPauseSec: 0 },
  db_chest_fly: { concentricSec: 2, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 0 },
  cable_chest_fly: { concentricSec: 2, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 0 },
  cable_tricep_pushdown: { concentricSec: 1.5, topPauseSec: 1, eccentricSec: 2.5, bottomPauseSec: 0 },
  overhead_tricep_ext: { concentricSec: 1.5, topPauseSec: 0.5, eccentricSec: 3, bottomPauseSec: 0 },
  skull_crusher: { concentricSec: 2, topPauseSec: 0, eccentricSec: 3, bottomPauseSec: 0 },
  leg_extension_machine: { concentricSec: 1.5, topPauseSec: 1, eccentricSec: 2.5, bottomPauseSec: 0 },
  seated_leg_curl: { concentricSec: 1.5, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 0 },
  standing_calf_raise: { concentricSec: 1.5, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 1 },

  // Hinges / Glutes
  conventional_deadlift: { concentricSec: 1.5, topPauseSec: 0.5, eccentricSec: 2.5, bottomPauseSec: 1 },
  bb_romanian_deadlift: { concentricSec: 1.5, topPauseSec: 0.5, eccentricSec: 3, bottomPauseSec: 0.5 },
  bb_hip_thrust: { concentricSec: 1.5, topPauseSec: 1.5, eccentricSec: 2.5, bottomPauseSec: 0 },

  // Pushes / Core
  pushup_weighted: { concentricSec: 1.5, topPauseSec: 0.5, eccentricSec: 2.5, bottomPauseSec: 0 },
  dip_chest: { concentricSec: 1.5, topPauseSec: 0, eccentricSec: 2.5, bottomPauseSec: 0.5 },
  walking_lunge: { concentricSec: 1.5, topPauseSec: 0, eccentricSec: 2, bottomPauseSec: 0.5 },
  cable_crunch: { concentricSec: 1.5, topPauseSec: 1, eccentricSec: 2.5, bottomPauseSec: 0 },
  hanging_leg_raise: { concentricSec: 1.5, topPauseSec: 1, eccentricSec: 2.5, bottomPauseSec: 0 },
};

export function mapProgramToTempoGoal(programId: AdaptiveProgramId): TempoGoalMode {
  if (programId === 'strength') return 'strength';
  if (programId === 'athletic' || programId === 'nepal_army' || programId === 'nepal_police') return 'power';
  if (programId === 'fat_loss' || programId === 'general_fitness') return 'endurance';
  return 'hypertrophy';
}

export function getBaseDefaultTempo(ex: Exercise): TempoNumbers {
  const mapped = EXERCISE_DEFAULT_TEMPOS[ex.id];
  if (mapped) return { ...mapped };

  const name = ex.name.toLowerCase();
  if (name.includes('hammer curl') || name.includes('curl')) {
    return { concentricSec: 2, topPauseSec: 1, eccentricSec: 3, bottomPauseSec: 0 };
  }
  if (name.includes('chest press') || name.includes('bench press')) {
    return { concentricSec: 2, topPauseSec: 0, eccentricSec: 3, bottomPauseSec: 0 };
  }
  if (name.includes('shoulder press') || name.includes('overhead press')) {
    return { concentricSec: 2, topPauseSec: 0, eccentricSec: 2, bottomPauseSec: 0 };
  }
  if (name.includes('squat')) {
    return { concentricSec: 2, topPauseSec: 0, eccentricSec: 2, bottomPauseSec: 0 };
  }
  if (name.includes('pulldown')) {
    return { concentricSec: 2, topPauseSec: 1, eccentricSec: 2, bottomPauseSec: 0 };
  }
  return parseTempoNotation(ex.tempo || '2-0-2-0');
}

function getPhaseLabelsForExercise(ex: Exercise): {
  phaseLabels: Record<TempoPhaseKey, string>;
  voiceCues: Record<TempoPhaseKey, string>;
} {
  const name = ex.name.toLowerCase();
  const isPull =
    name.includes('pull') || name.includes('row') || name.includes('curl') || name.includes('face pull');
  const isSquat = name.includes('squat') || name.includes('lunge') || name.includes('deadlift') || name.includes('rdl');
  const isPress = name.includes('press') || name.includes('push-up') || name.includes('dip') || name.includes('extension') || name.includes('pushdown');

  if (isPull && name.includes('pulldown')) {
    return {
      phaseLabels: { concentric: 'Pull Down', top_pause: 'Hold Squeeze', eccentric: 'Control Up', bottom_pause: 'Reset' },
      voiceCues: { concentric: 'Pull', top_pause: 'Hold', eccentric: 'Slowly return', bottom_pause: 'Reset' },
    };
  }
  if (isPull) {
    return {
      phaseLabels: { concentric: 'Lift / Pull', top_pause: 'Hold Peak', eccentric: 'Slowly Lower', bottom_pause: 'Reset' },
      voiceCues: { concentric: 'Lift', top_pause: 'Hold', eccentric: 'Slowly lower', bottom_pause: 'Reset' },
    };
  }
  if (isSquat) {
    return {
      phaseLabels: { concentric: 'Drive Up', top_pause: 'Stand Tall', eccentric: 'Lower Down', bottom_pause: 'Reset' },
      voiceCues: { concentric: 'Drive up', top_pause: 'Hold tall', eccentric: 'Slowly lower', bottom_pause: 'Reset' },
    };
  }
  if (isPress) {
    return {
      phaseLabels: { concentric: 'Press Up', top_pause: 'Control Top', eccentric: 'Lower Slow', bottom_pause: 'Reset' },
      voiceCues: { concentric: 'Lift', top_pause: 'Hold', eccentric: 'Slowly lower', bottom_pause: 'Reset' },
    };
  }
  return {
    phaseLabels: { concentric: 'Lift', top_pause: 'Hold', eccentric: 'Slowly Lower', bottom_pause: 'Reset' },
    voiceCues: { concentric: 'Lift', top_pause: 'Hold', eccentric: 'Slowly lower', bottom_pause: 'Reset' },
  };
}

function getMuscleKeyForExercise(ex: Exercise): AnatomyMuscleId {
  const m = ex.primaryMuscle;
  if (m === 'Chest') return 'chest';
  if (m === 'Back') return 'lats';
  if (m === 'Shoulders') return 'front_deltoids';
  if (m === 'Biceps') return 'biceps';
  if (m === 'Triceps') return 'triceps';
  if (m === 'Forearms') return 'forearms';
  if (m === 'Abs') return 'abs';
  if (m === 'Quadriceps') return 'quads';
  if (m === 'Hamstrings') return 'hamstrings';
  if (m === 'Glutes') return 'glutes';
  if (m === 'Calves') return 'calves';
  return 'chest';
}

export function getRecommendedTempo(
  ex: Exercise,
  options?: {
    goalMode?: TempoGoalMode;
    experience?: ExperienceLevel;
    recoveryZone?: RecoveryZoneColor;
    override?: TempoNumbers;
  }
): TempoSpec {
  const isIsometric =
    ex.animationType === 'plank' ||
    ex.tempo.toLowerCase().includes('isometric') ||
    ex.name.toLowerCase().includes('plank');

  const goalMode: TempoGoalMode = options?.goalMode || 'hypertrophy';
  const experience: ExperienceLevel = options?.experience || 'intermediate';
  const recoveryZone: RecoveryZoneColor | undefined = options?.recoveryZone;
  const { phaseLabels, voiceCues } = getPhaseLabelsForExercise(ex);

  if (options?.override) {
    const clean = {
      concentricSec: Math.max(0.5, options.override.concentricSec),
      topPauseSec: Math.max(0, options.override.topPauseSec),
      eccentricSec: Math.max(0.5, options.override.eccentricSec),
      bottomPauseSec: Math.max(0, options.override.bottomPauseSec),
    };
    return {
      ...clean,
      notation: formatTempoNotation(clean),
      totalRepSec: tempoTotalSeconds(clean),
      goalMode,
      rationale: 'Custom tempo selected manually — maintain smooth control throughout every phase.',
      safetyCue: 'Never swing weights or sacrifice posture just to keep up with the timer.',
      phaseLabels,
      voiceCues,
      recoveryAdjusted: false,
      isIsometric,
    };
  }

  if (isIsometric) {
    const iso = { concentricSec: 2, topPauseSec: 4, eccentricSec: 2, bottomPauseSec: 0 };
    return {
      ...iso,
      notation: 'Hold / Brace',
      totalRepSec: tempoTotalSeconds(iso),
      goalMode,
      rationale: 'Isometric exercise — focus on steady diaphragmatic breathing and rigid midline tension.',
      safetyCue: 'Stop the hold immediately if your hips sag or lower back pinches.',
      phaseLabels: { concentric: 'Brace Set', top_pause: 'Hold Steady', eccentric: 'Controlled Exit', bottom_pause: 'Rest' },
      voiceCues: { concentric: 'Brace', top_pause: 'Hold steady', eccentric: 'Slowly release', bottom_pause: 'Reset' },
      recoveryAdjusted: false,
      isIsometric: true,
    };
  }

  const base = getBaseDefaultTempo(ex);
  let t: TempoNumbers = { ...base };
  let rationale = '';
  let safetyCue = 'Never sacrifice form to beat the clock — control every lowering phase without swinging.';
  let recoveryAdjusted = false;

  // Goal-specific adjustment (explicitly NOT recommending ultra-slow reps universally!)
  if (goalMode === 'strength') {
    t = {
      concentricSec: Math.max(1, Math.min(2, base.concentricSec - 0.5)),
      topPauseSec: base.topPauseSec > 0 ? 0.5 : 0,
      eccentricSec: Math.max(2, Math.min(3, base.eccentricSec)),
      bottomPauseSec: 0.5,
    };
    rationale = 'Strength mode keeps the lift crisp and purposeful while lowering under steady control with a brief brace.';
    safetyCue = 'Keep joints stacked and core braced — crisp intent does not mean uncontrolled bouncing.';
  } else if (goalMode === 'endurance') {
    t = {
      concentricSec: Math.max(1, Math.min(1.5, base.concentricSec)),
      topPauseSec: 0,
      eccentricSec: Math.max(1.5, Math.min(2, base.eccentricSec)),
      bottomPauseSec: 0,
    };
    rationale = 'Endurance mode uses smooth, repeatable rhythm so breathing stays steady over higher repetitions.';
    safetyCue = 'Slow down or pause if reps start getting sloppy or rushed.';
  } else if (goalMode === 'power') {
    t = {
      concentricSec: 1,
      topPauseSec: 0,
      eccentricSec: 2,
      bottomPauseSec: 1,
    };
    rationale = 'Athletic power mode pairs a controlled 1s reset and 2s lower with a crisp, explosive-intent drive — never reckless momentum.';
    safetyCue = 'Reset fully for 1s between reps so speed stays athletic and safe.';
  } else if (goalMode === 'rehab') {
    t = {
      concentricSec: 2.5,
      topPauseSec: 1,
      eccentricSec: 3,
      bottomPauseSec: 1,
    };
    rationale = 'Rehab / low-intensity mode slows transitions with light loads to emphasize joint stability and pain-free control.';
    safetyCue = 'Stay strictly inside a pain-free range of motion and stop if sharp discomfort appears.';
  } else {
    // Hypertrophy: uses the exact exercise-specific starting default!
    rationale = 'Exercise-specific hypertrophy tempo balances steady lifting control, brief peak squeeze, and a controlled lowering phase.';
  }

  // Experience adjustment (gentle for beginners)
  if (experience === 'beginner' && goalMode === 'hypertrophy' && t.eccentricSec > 3) {
    t.eccentricSec = 3;
    rationale += ' Simplified slightly for steady beginner learning.';
  }

  // Recovery-aware safety adjustment
  if (recoveryZone === 'RED') {
    t = { concentricSec: 2, topPauseSec: 1, eccentricSec: 2.5, bottomPauseSec: 1 };
    rationale = 'Muscle recovery zone is RED — stop heavy loading. Use pain-free mobility or switch to a fresh muscle group.';
    safetyCue = 'Pain or severe fatigue detected: pause this movement rather than pushing through tempo work.';
    recoveryAdjusted = true;
  } else if (recoveryZone === 'ORANGE') {
    t.topPauseSec = 0;
    t.bottomPauseSec = Math.max(t.bottomPauseSec, 0.5);
    rationale += ' Adjusted with a short reset due to ORANGE fatigue — reduce load and keep 3 clean reps in reserve.';
    recoveryAdjusted = true;
  }

  return {
    ...t,
    notation: formatTempoNotation(t),
    totalRepSec: tempoTotalSeconds(t),
    goalMode,
    rationale,
    safetyCue,
    phaseLabels,
    voiceCues,
    recoveryAdjusted,
    isIsometric: false,
  };
}

export function getTempoForExerciseWithDb(
  ex: Exercise,
  db: DatabaseState,
  goalOverride?: TempoGoalMode
): { spec: TempoSpec; recoveryZone: RecoveryZoneColor } {
  const recMap = computeAnatomyRecoveryMap(db);
  const muscleId = getMuscleKeyForExercise(ex);
  const recoveryZone = recMap[muscleId]?.zone || 'GREEN';
  const goalMode = goalOverride || mapProgramToTempoGoal(db.adaptiveAssessment.programId);
  const spec = getRecommendedTempo(ex, {
    goalMode,
    experience: db.profile.experience,
    recoveryZone,
  });
  return { spec, recoveryZone };
}

/* ============================================================================
 * 3. SYNCHRONIZED PHASE TIMELINE CALCULATOR
 * Maps elapsed rep seconds -> exact phase, label, voice cue, and stickman pose [0..1]
 * ============================================================================ */

export interface TempoPhaseState {
  phaseKey: TempoPhaseKey;
  phaseIndex: number; // 0..3
  phaseLabel: string;
  voiceCue: string;
  positionStage: 'Starting' | 'Lifting' | 'Top' | 'Lowering' | 'Ending';
  phaseDurationSec: number;
  phaseElapsedSec: number;
  secondsLeftInPhase: number;
  phaseProgress: number; // 0..1 within current phase
  repProgress: number; // 0..1 across entire rep
  animPhase: number; // 0 (bottom/start) -> 1 (top/contracted) for StickmanAnimator
}

function easeInOut(t: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)));
}

export function computeTempoPhaseState(elapsedRepSec: number, spec: TempoSpec): TempoPhaseState {
  const total = Math.max(0.5, spec.totalRepSec);
  const t = ((elapsedRepSec % total) + total) % total;

  const p1End = spec.concentricSec;
  const p2End = p1End + spec.topPauseSec;
  const p3End = p2End + spec.eccentricSec;

  if (t < p1End) {
    const dur = Math.max(0.1, spec.concentricSec);
    const prog = t / dur;
    return {
      phaseKey: 'concentric',
      phaseIndex: 0,
      phaseLabel: spec.phaseLabels.concentric,
      voiceCue: spec.voiceCues.concentric,
      positionStage: prog < 0.08 ? 'Starting' : 'Lifting',
      phaseDurationSec: dur,
      phaseElapsedSec: t,
      secondsLeftInPhase: Math.max(0, dur - t),
      phaseProgress: prog,
      repProgress: t / total,
      animPhase: easeInOut(prog),
    };
  }

  if (spec.topPauseSec > 0 && t < p2End) {
    const dur = Math.max(0.1, spec.topPauseSec);
    const local = t - p1End;
    const prog = local / dur;
    return {
      phaseKey: 'top_pause',
      phaseIndex: 1,
      phaseLabel: spec.phaseLabels.top_pause,
      voiceCue: spec.voiceCues.top_pause,
      positionStage: 'Top',
      phaseDurationSec: dur,
      phaseElapsedSec: local,
      secondsLeftInPhase: Math.max(0, dur - local),
      phaseProgress: prog,
      repProgress: t / total,
      animPhase: 1,
    };
  }

  if (t < p3End) {
    const dur = Math.max(0.1, spec.eccentricSec);
    const local = t - p2End;
    const prog = local / dur;
    return {
      phaseKey: 'eccentric',
      phaseIndex: 2,
      phaseLabel: spec.phaseLabels.eccentric,
      voiceCue: spec.voiceCues.eccentric,
      positionStage: prog > 0.92 && spec.bottomPauseSec === 0 ? 'Ending' : 'Lowering',
      phaseDurationSec: dur,
      phaseElapsedSec: local,
      secondsLeftInPhase: Math.max(0, dur - local),
      phaseProgress: prog,
      repProgress: t / total,
      animPhase: 1 - easeInOut(prog),
    };
  }

  const dur = Math.max(0.1, spec.bottomPauseSec);
  const local = t - p3End;
  const prog = Math.min(1, local / dur);
  return {
    phaseKey: 'bottom_pause',
    phaseIndex: 3,
    phaseLabel: spec.phaseLabels.bottom_pause,
    voiceCue: spec.voiceCues.bottom_pause,
    positionStage: 'Ending',
    phaseDurationSec: dur,
    phaseElapsedSec: local,
    secondsLeftInPhase: Math.max(0, dur - local),
    phaseProgress: prog,
    repProgress: t / total,
    animPhase: 0,
  };
}

/* ============================================================================
 * 4. TEMPO CONSISTENCY & ANALYTICS ENGINE
 * ============================================================================ */

export function calculateTempoConsistency(targetRepSec: number, actualDurationsSec: number[]): number {
  if (actualDurationsSec.length === 0 || targetRepSec <= 0) return 100;
  const diffs = actualDurationsSec.map((d) => Math.abs(d - targetRepSec) / targetRepSec);
  const avgErr = diffs.reduce((a, b) => a + b, 0) / diffs.length;
  return Math.max(15, Math.min(100, Math.round((1 - avgErr) * 100)));
}

export interface TempoAnalyticsSummary {
  totalSetsLogged: number;
  totalRepsGuided: number;
  avgConsistencyPct: number;
  avgActualRepSec: number | null;
  avgDifficulty: number | null;
  controlLostCount: number;
  chartSeries: {
    date: string;
    exerciseName: string;
    targetSec: number;
    actualSec: number;
    consistencyPct: number;
    difficulty: number;
  }[];
}

export function computeTempoAnalytics(logs: TempoSessionLog[], exerciseId?: string): TempoAnalyticsSummary {
  const filtered = exerciseId ? logs.filter((l) => l.exerciseId === exerciseId) : logs;
  if (filtered.length === 0) {
    return {
      totalSetsLogged: 0,
      totalRepsGuided: 0,
      avgConsistencyPct: 0,
      avgActualRepSec: null,
      avgDifficulty: null,
      controlLostCount: 0,
      chartSeries: [],
    };
  }

  const totalRepsGuided = filtered.reduce((s, l) => s + l.completedReps, 0);
  const avgConsistencyPct = Math.round(
    filtered.reduce((s, l) => s + l.consistencyPct, 0) / filtered.length
  );
  const withActual = filtered.filter((l) => typeof l.avgActualRepSec === 'number' && l.avgActualRepSec > 0);
  const avgActualRepSec =
    withActual.length > 0
      ? Math.round((withActual.reduce((s, l) => s + (l.avgActualRepSec || 0), 0) / withActual.length) * 10) / 10
      : null;
  const avgDifficulty =
    Math.round((filtered.reduce((s, l) => s + l.difficultyRating, 0) / filtered.length) * 10) / 10;
  const controlLostCount = filtered.filter((l) => l.controlLostReported).length;

  const chartSeries = filtered
    .slice(0, 14)
    .reverse()
    .map((l) => ({
      date: l.date.slice(5),
      exerciseName: l.exerciseName,
      targetSec: l.targetRepSec,
      actualSec: l.avgActualRepSec ?? l.targetRepSec,
      consistencyPct: l.consistencyPct,
      difficulty: l.difficultyRating,
    }));

  return {
    totalSetsLogged: filtered.length,
    totalRepsGuided,
    avgConsistencyPct,
    avgActualRepSec,
    avgDifficulty,
    controlLostCount,
    chartSeries,
  };
}
