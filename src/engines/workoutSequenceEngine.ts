import {
  AdaptiveDailyWorkout,
  AdaptiveExercisePrescription,
  DatabaseState,
  Exercise,
  ExerciseCompletionStatus,
  MuscleGroup,
  MuscleRecoverySnapshot,
  SubMuscleId,
  SubMuscleRecoverySnapshot,
  WorkoutSequenceStage,
  WorkoutSession,
} from '../types/fitness';
import { EXERCISES, getExerciseById } from '../data/exercises';
import {
  ADAPTIVE_PROGRAMS,
  LIMITATION_AVOID_MAP,
  computeAdaptivePrescription,
  computeMuscleRecoveryMap,
} from './adaptiveEngine';
import { computeSubMuscleRecoveryMap } from './muscleIntelligence';
import { estimate1RM, todayISO } from './science';

export type WorkoutDayPresetId =
  | 'today'
  | 'chest'
  | 'back'
  | 'legs'
  | 'shoulders'
  | 'arms'
  | 'push'
  | 'pull'
  | 'full_body';

export interface WorkoutDayPreset {
  id: WorkoutDayPresetId;
  label: string;
  shortLabel: string;
  focusLabel: string;
  primaryMuscles: MuscleGroup[];
  preferredOrder: {
    warmup: string[];
    primaryCompound: string[];
    secondaryCompound: string[];
    isolation: string[];
    bodyweightFinisher: string[];
    cooldown: string[];
  };
}

export const WORKOUT_DAY_PRESETS: WorkoutDayPreset[] = [
  {
    id: 'today',
    label: "Today's Scheduled Plan",
    shortLabel: "Today",
    focusLabel: 'Adaptive Schedule',
    primaryMuscles: [],
    preferredOrder: {
      warmup: ['thoracic_mobility_flow'],
      primaryCompound: [],
      secondaryCompound: [],
      isolation: [],
      bodyweightFinisher: [],
      cooldown: ['hip_flexor_stretch'],
    },
  },
  {
    id: 'chest',
    label: 'Chest Day',
    shortLabel: 'Chest',
    focusLabel: 'Chest + Triceps Support',
    primaryMuscles: ['Chest', 'Triceps'],
    preferredOrder: {
      warmup: ['thoracic_mobility_flow'],
      primaryCompound: ['bb_bench_press', 'db_flat_bench_press', 'machine_chest_press'],
      secondaryCompound: ['db_incline_press', 'dip_chest'],
      isolation: ['cable_chest_fly', 'db_chest_fly', 'band_chest_fly', 'cable_tricep_pushdown'],
      bodyweightFinisher: ['pushup_weighted'],
      cooldown: ['hip_flexor_stretch'],
    },
  },
  {
    id: 'back',
    label: 'Back Day',
    shortLabel: 'Back',
    focusLabel: 'Lats, Upper Back + Biceps Support',
    primaryMuscles: ['Back', 'Biceps'],
    preferredOrder: {
      warmup: ['thoracic_mobility_flow'],
      primaryCompound: ['bb_bent_row', 'pullup_wide', 'lat_pulldown', 'machine_tbar_row'],
      secondaryCompound: ['seated_cable_row', 'db_single_row'],
      isolation: ['band_face_pull', 'db_incline_curl', 'cable_hammer_curl'],
      bodyweightFinisher: ['assisted_pullup', 'hanging_leg_raise'],
      cooldown: ['hip_flexor_stretch'],
    },
  },
  {
    id: 'legs',
    label: 'Leg Day',
    shortLabel: 'Legs',
    focusLabel: 'Quads, Hamstrings, Glutes & Calves',
    primaryMuscles: ['Quadriceps', 'Hamstrings', 'Glutes', 'Calves'],
    preferredOrder: {
      warmup: ['incline_treadmill_walk', 'hip_flexor_stretch'],
      primaryCompound: ['bb_back_squat', 'leg_press_45', 'goblet_squat'],
      secondaryCompound: ['bb_romanian_deadlift', 'bulgarian_split_squat', 'bb_hip_thrust'],
      isolation: ['seated_leg_curl', 'leg_extension_machine', 'standing_calf_raise'],
      bodyweightFinisher: ['walking_lunge', 'plank_weighted'],
      cooldown: ['hip_flexor_stretch'],
    },
  },
  {
    id: 'shoulders',
    label: 'Shoulder Day',
    shortLabel: 'Shoulders',
    focusLabel: 'Anterior, Lateral & Rear Delts',
    primaryMuscles: ['Shoulders', 'Abs'],
    preferredOrder: {
      warmup: ['thoracic_mobility_flow'],
      primaryCompound: ['bb_overhead_press', 'db_shoulder_press'],
      secondaryCompound: ['db_incline_press', 'farmers_walk'],
      isolation: ['db_lateral_raise', 'cable_lateral_raise', 'band_face_pull'],
      bodyweightFinisher: ['plank_weighted'],
      cooldown: ['hip_flexor_stretch'],
    },
  },
  {
    id: 'arms',
    label: 'Arm Day',
    shortLabel: 'Arms',
    focusLabel: 'Biceps, Triceps & Forearms',
    primaryMuscles: ['Biceps', 'Triceps', 'Forearms'],
    preferredOrder: {
      warmup: ['thoracic_mobility_flow'],
      primaryCompound: ['dip_chest', 'skull_crusher'],
      secondaryCompound: ['bb_bicep_curl', 'overhead_tricep_ext'],
      isolation: ['db_hammer_curl', 'cable_tricep_pushdown', 'db_incline_curl', 'wrist_curl_forearm'],
      bodyweightFinisher: ['pushup_weighted'],
      cooldown: ['hip_flexor_stretch'],
    },
  },
  {
    id: 'push',
    label: 'Push Day',
    shortLabel: 'Push',
    focusLabel: 'Chest, Shoulders & Triceps',
    primaryMuscles: ['Chest', 'Shoulders', 'Triceps'],
    preferredOrder: {
      warmup: ['thoracic_mobility_flow'],
      primaryCompound: ['bb_bench_press', 'db_flat_bench_press', 'machine_chest_press'],
      secondaryCompound: ['db_shoulder_press', 'db_incline_press'],
      isolation: ['db_lateral_raise', 'cable_tricep_pushdown', 'cable_chest_fly'],
      bodyweightFinisher: ['pushup_weighted'],
      cooldown: ['hip_flexor_stretch'],
    },
  },
  {
    id: 'pull',
    label: 'Pull Day',
    shortLabel: 'Pull',
    focusLabel: 'Back, Rear Delts & Biceps',
    primaryMuscles: ['Back', 'Biceps', 'Shoulders'],
    preferredOrder: {
      warmup: ['thoracic_mobility_flow'],
      primaryCompound: ['pullup_wide', 'bb_bent_row', 'lat_pulldown'],
      secondaryCompound: ['seated_cable_row', 'db_single_row'],
      isolation: ['band_face_pull', 'db_bicep_curl', 'db_hammer_curl'],
      bodyweightFinisher: ['hanging_leg_raise'],
      cooldown: ['hip_flexor_stretch'],
    },
  },
  {
    id: 'full_body',
    label: 'Full Body Day',
    shortLabel: 'Full Body',
    focusLabel: 'Balanced Compound + Core',
    primaryMuscles: ['Quadriceps', 'Chest', 'Back', 'Shoulders', 'Abs'],
    preferredOrder: {
      warmup: ['thoracic_mobility_flow'],
      primaryCompound: ['bb_back_squat', 'goblet_squat', 'bb_bench_press', 'db_flat_bench_press'],
      secondaryCompound: ['bb_bent_row', 'seated_cable_row', 'db_shoulder_press'],
      isolation: ['db_lateral_raise', 'db_hammer_curl'],
      bodyweightFinisher: ['plank_weighted'],
      cooldown: ['hip_flexor_stretch'],
    },
  },
];

export interface SequenceStageMeta {
  stage: WorkoutSequenceStage;
  order: number;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  dotClass: string;
}

export const STAGE_META_MAP: Record<WorkoutSequenceStage, SequenceStageMeta> = {
  warmup: {
    stage: 'warmup',
    order: 0,
    label: 'Warm-Up & Prep',
    shortLabel: 'WARM-UP',
    description: 'Raise joint temperature, mobility, and neural readiness before loading.',
    badgeClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/35',
    dotClass: 'bg-sky-500',
  },
  primary_compound: {
    stage: 'primary_compound',
    order: 1,
    label: 'Primary Compound',
    shortLabel: 'PRIMARY',
    description: 'Heaviest multi-joint movement performed first while strength and focus peak.',
    badgeClass: 'bg-orange-600/15 text-orange-700 dark:text-orange-300 border-orange-500/40',
    dotClass: 'bg-orange-600',
  },
  secondary_compound: {
    stage: 'secondary_compound',
    order: 2,
    label: 'Secondary Compound',
    shortLabel: 'SECONDARY',
    description: 'Supporting multi-joint angles for balanced muscular stimulus.',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40',
    dotClass: 'bg-amber-500',
  },
  isolation: {
    stage: 'isolation',
    order: 3,
    label: 'Isolation Work',
    shortLabel: 'ISOLATION',
    description: 'Single-joint precision exercises to safely finish target fibers.',
    badgeClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/35',
    dotClass: 'bg-violet-500',
  },
  bodyweight_finisher: {
    stage: 'bodyweight_finisher',
    order: 4,
    label: 'Bodyweight / Core Finisher',
    shortLabel: 'FINISHER',
    description: 'Optional controlled bodyweight or core endurance work at the end.',
    badgeClass: 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/35',
    dotClass: 'bg-teal-500',
  },
  cooldown: {
    stage: 'cooldown',
    order: 5,
    label: 'Cool-Down & Stretch',
    shortLabel: 'COOL-DOWN',
    description: 'Decompress joints, slow heart rate, and restore range of motion.',
    badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
    dotClass: 'bg-emerald-500',
  },
};

export function getStageMeta(stage?: WorkoutSequenceStage): SequenceStageMeta {
  return STAGE_META_MAP[stage || 'secondary_compound'];
}

/**
 * Classifies movement pattern to prevent unnecessary overlapping exercises
 * (e.g., avoid stacking barbell flat bench + dumbbell flat bench + machine press).
 */
function getMovementPatternKey(ex: Exercise): string {
  const id = ex.id;
  if (id === 'bb_bench_press' || id === 'db_flat_bench_press' || id === 'machine_chest_press') {
    return 'horizontal_press_flat';
  }
  if (id === 'db_incline_press') return 'incline_press';
  if (id === 'cable_chest_fly' || id === 'db_chest_fly' || id === 'band_chest_fly') {
    return 'chest_fly';
  }
  if (id === 'bb_overhead_press' || id === 'db_shoulder_press') return 'vertical_press';
  if (id === 'db_lateral_raise' || id === 'cable_lateral_raise') return 'lateral_raise';
  if (id === 'pullup_wide' || id === 'lat_pulldown' || id === 'assisted_pullup') return 'vertical_pull';
  if (id === 'bb_bent_row' || id === 'seated_cable_row' || id === 'db_single_row' || id === 'machine_tbar_row') {
    return 'horizontal_row';
  }
  if (id === 'bb_back_squat' || id === 'leg_press_45' || id === 'goblet_squat') return 'squat_pattern';
  if (id === 'bb_romanian_deadlift' || id === 'conventional_deadlift') return 'hinge_pattern';
  if (id === 'bulgarian_split_squat' || id === 'walking_lunge') return 'lunge_pattern';
  if (id === 'db_bicep_curl' || id === 'bb_bicep_curl' || id === 'db_incline_curl') return 'bicep_curl';
  if (id === 'db_hammer_curl' || id === 'cable_hammer_curl') return 'hammer_curl';
  return `${ex.primaryMuscle}_${ex.id}`;
}

export function classifySequenceStage(
  exercise: Exercise,
  role?: AdaptiveExercisePrescription['role'],
  explicitStage?: WorkoutSequenceStage
): WorkoutSequenceStage {
  if (explicitStage) return explicitStage;
  if (exercise.equipment === 'Mobility') return 'warmup';
  if (exercise.equipment === 'Stretching') return 'cooldown';
  if (exercise.equipment === 'Cardio') {
    return exercise.id === 'incline_treadmill_walk' ? 'warmup' : 'bodyweight_finisher';
  }

  const primaryIds = new Set([
    'bb_bench_press',
    'bb_back_squat',
    'conventional_deadlift',
    'bb_overhead_press',
    'bb_bent_row',
    'pullup_wide',
    'leg_press_45',
    'goblet_squat',
    'db_flat_bench_press',
    'machine_chest_press',
  ]);
  const secondaryIds = new Set([
    'db_incline_press',
    'db_shoulder_press',
    'seated_cable_row',
    'db_single_row',
    'machine_tbar_row',
    'lat_pulldown',
    'bb_romanian_deadlift',
    'bulgarian_split_squat',
    'bb_hip_thrust',
    'dip_chest',
    'skull_crusher',
    'bb_bicep_curl',
    'overhead_tricep_ext',
  ]);
  const finisherIds = new Set([
    'pushup_weighted',
    'assisted_pullup',
    'hanging_leg_raise',
    'plank_weighted',
    'walking_lunge',
    'kb_burpee_conditioning',
  ]);

  if (finisherIds.has(exercise.id)) return 'bodyweight_finisher';
  if (role === 'compound' || primaryIds.has(exercise.id)) return 'primary_compound';
  if (role === 'secondary' || secondaryIds.has(exercise.id)) return 'secondary_compound';
  if (role === 'core' || role === 'conditioning') return 'bodyweight_finisher';
  return 'isolation';
}

function isExerciseAllowed(
  ex: Exercise,
  equipSet: Set<string>,
  avoidSet: Set<string>,
  experience: string
): boolean {
  if (avoidSet.has(ex.id)) return false;
  if (experience === 'beginner' && ex.difficulty === 'advanced') return false;
  if (
    ex.equipment === 'Bodyweight' ||
    ex.equipment === 'Mobility' ||
    ex.equipment === 'Stretching' ||
    ex.equipment === 'Cardio'
  ) {
    return true;
  }
  return equipSet.has(ex.equipment);
}

function buildAvoidSet(db: DatabaseState): Set<string> {
  const avoid = new Set<string>();
  for (const lim of db.adaptiveAssessment.limitations) {
    const list = LIMITATION_AVOID_MAP[lim]?.avoidIds || [];
    for (const id of list) avoid.add(id);
  }
  return avoid;
}

function computeMuscleFatiguePenalty(
  ex: Exercise,
  subMuscleMap: Record<SubMuscleId, SubMuscleRecoverySnapshot>,
  feedbackHistory: DatabaseState['exerciseFeedback']
): { penalty: number; reason: string; recoveryScore: number; recentPain: boolean } {
  const snap = subMuscleMap[ex.primaryMuscle as SubMuscleId];
  const recoveryScore = snap ? snap.recoveryScore : 90;
  const recentPain = feedbackHistory.some(
    (f) => f.exerciseId === ex.id && f.painReported && Date.now() - new Date(f.timestamp).getTime() <= 14 * 86400_000
  );

  let penalty = 0;
  let reason = '';
  if (recentPain) {
    penalty += 40;
    reason = 'Moved lower / load tempered due to recent pain flag.';
  } else if (recoveryScore < 55) {
    penalty += 25;
    reason = `Muscle recovery low (~${recoveryScore}%) — shifted slightly later with extra rest.`;
  } else if (recoveryScore < 75) {
    penalty += 10;
    reason = `Moderate fatigue (~${recoveryScore}%) detected from recent sessions.`;
  }
  return { penalty, reason, recoveryScore, recentPain };
}

export function computeAdaptiveRestRecommendation(
  stage: WorkoutSequenceStage,
  baseRestSec: number,
  options: { avgRpe?: number; painReported?: boolean; recoveryScore?: number } = {}
): { restSec: number; reason: string } {
  if (stage === 'warmup' || stage === 'cooldown') {
    return { restSec: 20, reason: 'Short transition — keep joints warm and breathing steady.' };
  }

  let rest = baseRestSec;
  const notes: string[] = [];

  if (stage === 'primary_compound') {
    rest = Math.max(rest, 120);
    notes.push('Major compound lift');
  } else if (stage === 'secondary_compound') {
    rest = Math.max(rest, 90);
    notes.push('Secondary compound');
  } else if (stage === 'isolation') {
    rest = Math.min(Math.max(rest, 60), 90);
    notes.push('Isolation control');
  } else if (stage === 'bodyweight_finisher') {
    rest = Math.min(Math.max(rest, 45), 75);
    notes.push('Bodyweight finisher');
  }

  if (options.painReported) {
    rest = Math.min(180, rest + 30);
    notes.push('+30s safety pause after discomfort');
  } else if (options.avgRpe !== undefined && options.avgRpe >= 9) {
    rest = Math.min(180, rest + 30);
    notes.push('+30s for high effort (RPE 9–10)');
  } else if (options.recoveryScore !== undefined && options.recoveryScore < 60) {
    rest = Math.min(180, rest + 15);
    notes.push('+15s for residual fatigue');
  }

  return {
    restSec: Math.round(rest / 5) * 5,
    reason: notes.join(' · '),
  };
}

/**
 * Generates an intelligently ordered, non-overlapping 6-stage workout
 * for a chosen Workout Day (Chest, Back, Leg, Shoulder, Arm, Push, Pull, Full Body).
 */
export function buildSmartWorkoutSequence(
  dayId: Exclude<WorkoutDayPresetId, 'today'>,
  db: DatabaseState,
  existingSubMap?: Record<SubMuscleId, SubMuscleRecoverySnapshot>
): AdaptiveDailyWorkout {
  const preset = WORKOUT_DAY_PRESETS.find((p) => p.id === dayId) || WORKOUT_DAY_PRESETS[1];
  const program = ADAPTIVE_PROGRAMS[db.adaptiveAssessment.programId] || ADAPTIVE_PROGRAMS.muscle_building;
  const recoveryMap: Record<MuscleGroup, MuscleRecoverySnapshot> = computeMuscleRecoveryMap(
    db.workoutSessions,
    db.exerciseFeedback,
    db.coreTrainerLogs
  );
  const subMuscleMap =
    existingSubMap ||
    computeSubMuscleRecoveryMap(
      db.workoutSessions,
      db.exerciseFeedback,
      db.coreTrainerLogs,
      db.muscleSoreness
    );

  const equipSet = new Set(db.adaptiveAssessment.availableEquipment);
  const avoidSet = buildAvoidSet(db);
  const usedPatterns = new Set<string>();
  const usedIds = new Set<string>();
  const warnings: string[] = [];

  const pickBest = (
    candidateIds: string[],
    stage: WorkoutSequenceStage,
    maxCount: number,
    allowSamePattern = false
  ): { exercise: Exercise; fatigueNote: string; recoveryScore: number; recentPain: boolean }[] => {
    const scored = candidateIds
      .map((id) => getExerciseById(id))
      .filter((ex): ex is Exercise => Boolean(ex))
      .filter((ex) => !usedIds.has(ex.id) && isExerciseAllowed(ex, equipSet, avoidSet, db.profile.experience))
      .map((ex, idx) => {
        const fat = computeMuscleFatiguePenalty(ex, subMuscleMap, db.exerciseFeedback);
        // Respect experience preference (beginners slightly favor dumbbell/machine stability)
        let diffBonus = 0;
        if (db.profile.experience === 'beginner' && ex.difficulty === 'beginner') diffBonus -= 6;
        if (db.profile.experience === 'advanced' && ex.equipment === 'Barbell') diffBonus -= 4;
        // Prefer user's remembered exercise swaps
        const prefPenalty = idx * 2 + fat.penalty + diffBonus;
        return {
          exercise: ex,
          score: prefPenalty,
          fatigueNote: fat.reason,
          recoveryScore: fat.recoveryScore,
          recentPain: fat.recentPain,
        };
      })
      .sort((a, b) => a.score - b.score);

    const chosen: { exercise: Exercise; fatigueNote: string; recoveryScore: number; recentPain: boolean }[] = [];
    for (const item of scored) {
      if (chosen.length >= maxCount) break;
      const pattern = getMovementPatternKey(item.exercise);
      if (!allowSamePattern && stage !== 'warmup' && stage !== 'cooldown' && usedPatterns.has(pattern)) {
        continue;
      }
      usedIds.add(item.exercise.id);
      if (stage !== 'warmup' && stage !== 'cooldown') usedPatterns.add(pattern);
      chosen.push({
        exercise: item.exercise,
        fatigueNote: item.fatigueNote,
        recoveryScore: item.recoveryScore,
        recentPain: item.recentPain,
      });
    }
    return chosen;
  };

  // Pick each scientific stage in order (avoiding unnecessary overlap)
  const warmupPicks = pickBest(preset.preferredOrder.warmup, 'warmup', 1, true);
  const primaryPicks = pickBest(preset.preferredOrder.primaryCompound, 'primary_compound', 1);
  const secondaryPicks = pickBest(preset.preferredOrder.secondaryCompound, 'secondary_compound', 2);
  const isolationPicks = pickBest(preset.preferredOrder.isolation, 'isolation', 2);
  const finisherPicks = pickBest(preset.preferredOrder.bodyweightFinisher, 'bodyweight_finisher', 1);
  const cooldownPicks = pickBest(preset.preferredOrder.cooldown, 'cooldown', 1, true);

  // Fallback: if equipment limits prevented picking a primary lift, widen to muscle group pool
  if (primaryPicks.length === 0 && secondaryPicks.length === 0) {
    const fallbackIds = EXERCISES.filter((e) => preset.primaryMuscles.includes(e.primaryMuscle)).map((e) => e.id);
    primaryPicks.push(...pickBest(fallbackIds, 'primary_compound', 2));
  }

  const allPicked: {
    exercise: Exercise;
    stage: WorkoutSequenceStage;
    fatigueNote: string;
    recoveryScore: number;
    recentPain: boolean;
  }[] = [
    ...warmupPicks.map((p) => ({ ...p, stage: 'warmup' as const })),
    ...primaryPicks.map((p) => ({ ...p, stage: 'primary_compound' as const })),
    ...secondaryPicks.map((p) => ({ ...p, stage: 'secondary_compound' as const })),
    ...isolationPicks.map((p) => ({ ...p, stage: 'isolation' as const })),
    ...finisherPicks.map((p) => ({ ...p, stage: 'bodyweight_finisher' as const })),
    ...cooldownPicks.map((p) => ({ ...p, stage: 'cooldown' as const })),
  ];

  // Build adaptive prescriptions with history-adjusted weights, reps, sets & rest
  const exercises: AdaptiveExercisePrescription[] = allPicked.map((item, index) => {
    const ex = item.exercise;
    const role: AdaptiveExercisePrescription['role'] =
      item.stage === 'warmup' || item.stage === 'cooldown'
        ? 'conditioning'
        : item.stage === 'primary_compound'
        ? 'compound'
        : item.stage === 'secondary_compound'
        ? 'secondary'
        : item.stage === 'bodyweight_finisher'
        ? 'core'
        : 'isolation';

    const rx = computeAdaptivePrescription(
      ex,
      role,
      program,
      db.profile,
      db.adaptiveAssessment,
      db.workoutSessions,
      db.exerciseFeedback,
      recoveryMap,
      undefined,
      subMuscleMap
    );

    const restAdj = computeAdaptiveRestRecommendation(item.stage, rx.restSec, {
      painReported: item.recentPain,
      recoveryScore: item.recoveryScore,
    });

    // Keep warm-up and cool-down concise & approachable
    const sets =
      item.stage === 'warmup' || item.stage === 'cooldown'
        ? 1
        : item.stage === 'bodyweight_finisher'
        ? 2
        : item.recoveryScore < 55
        ? Math.max(2, rx.sets - 1)
        : rx.sets;

    const repRange =
      item.stage === 'warmup'
        ? '2 min'
        : item.stage === 'cooldown'
        ? '60s/side'
        : rx.repRange;

    const stageMeta = getStageMeta(item.stage);
    const sequenceReason = item.fatigueNote
      ? `${stageMeta.description} ${item.fatigueNote}`
      : stageMeta.description;

    if (item.recentPain) {
      warnings.push(`${ex.name}: Recent pain flagged — load reduced and extra rest added.`);
    } else if (item.recoveryScore < 55 && item.stage !== 'warmup' && item.stage !== 'cooldown') {
      warnings.push(`${ex.primaryMuscle} is still recovering (~${item.recoveryScore}%) — volume trimmed for safety.`);
    }

    return {
      ...rx,
      sets,
      repRange,
      restSec: restAdj.restSec,
      recommendedWeightKg: item.stage === 'warmup' || item.stage === 'cooldown' ? 0 : rx.recommendedWeightKg,
      sequenceStage: item.stage,
      sequenceOrder: index + 1,
      sequenceReason,
      restRecommendationReason: restAdj.reason,
      nextTargetLabel: `${sets}×${repRange}${
        item.stage !== 'warmup' && item.stage !== 'cooldown' && rx.recommendedWeightKg > 0
          ? ` @ ${rx.recommendedWeightKg} kg`
          : ''
      }`,
    };
  });

  const estMinutes = Math.max(
    25,
    Math.round(
      exercises.reduce((sum, e) => {
        if (e.sequenceStage === 'warmup' || e.sequenceStage === 'cooldown') return sum + 4;
        return sum + e.sets * 1.1 + (e.sets * e.restSec) / 60;
      }, 0)
    )
  );

  const uniqueWarnings = Array.from(new Set(warnings)).slice(0, 3);
  const muscleGroups = Array.from(new Set(exercises.map((e) => e.primaryMuscle)));

  return {
    id: `seq_${dayId}_${todayISO()}`,
    date: todayISO(),
    dayIndex: 0,
    programId: db.adaptiveAssessment.programId,
    title: preset.label,
    focusLabel: preset.focusLabel,
    isRecoveryDay: false,
    estimatedMinutes: estMinutes,
    muscleGroups,
    exercises,
    coachBriefing: `Intelligently ordered ${preset.label} routine: Warm-Up → Primary Compound → Secondary Compound → Isolation → Bodyweight/Core → Cool-Down. Filtered for your equipment, limitations, and current muscle recovery with zero unnecessary overlapping patterns.`,
    recoveryWarnings: uniqueWarnings,
    status: 'scheduled',
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Sorts and annotates an existing AdaptiveDailyWorkout (e.g. Today's Schedule or Gemini Proposal)
 * into the scientific 6-stage sequence while keeping user exercise swaps intact.
 */
export function sequenceExistingWorkout(
  workout: AdaptiveDailyWorkout,
  db: DatabaseState,
  existingSubMap?: Record<SubMuscleId, SubMuscleRecoverySnapshot>
): AdaptiveDailyWorkout {
  const alreadySequenced =
    workout.exercises.length > 0 && workout.exercises.every((e) => Boolean(e.sequenceStage));
  if (alreadySequenced) {
    return workout;
  }

  const subMuscleMap =
    existingSubMap ||
    computeSubMuscleRecoveryMap(
      db.workoutSessions,
      db.exerciseFeedback,
      db.coreTrainerLogs,
      db.muscleSoreness
    );

  const enriched = workout.exercises.map((rx) => {
    const meta = getExerciseById(rx.exerciseId);
    const stage = meta ? classifySequenceStage(meta, rx.role, rx.sequenceStage) : 'secondary_compound';
    const fat = meta
      ? computeMuscleFatiguePenalty(meta, subMuscleMap, db.exerciseFeedback)
      : { penalty: 0, reason: '', recoveryScore: 90, recentPain: false };
    const restAdj = computeAdaptiveRestRecommendation(stage, rx.restSec, {
      painReported: fat.recentPain,
      recoveryScore: fat.recoveryScore,
    });
    const stageMeta = getStageMeta(stage);

    return {
      rx: {
        ...rx,
        sequenceStage: stage,
        restSec: restAdj.restSec,
        sequenceReason: fat.reason ? `${stageMeta.description} ${fat.reason}` : stageMeta.description,
        restRecommendationReason: restAdj.reason,
      },
      sortScore: STAGE_META_MAP[stage].order * 100 + fat.penalty,
    };
  });

  enriched.sort((a, b) => a.sortScore - b.sortScore);

  const ordered = enriched.map((item, idx) => ({
    ...item.rx,
    sequenceOrder: idx + 1,
  }));

  // Ensure a gentle warm-up prep item is present at the very front if missing
  const hasWarmup = ordered.some((e) => e.sequenceStage === 'warmup');
  const warmupEx = getExerciseById('thoracic_mobility_flow');
  if (!hasWarmup && warmupEx) {
    ordered.unshift({
      exerciseId: warmupEx.id,
      exerciseName: warmupEx.name,
      primaryMuscle: warmupEx.primaryMuscle,
      secondaryMuscles: warmupEx.secondaryMuscles,
      equipment: warmupEx.equipment,
      role: 'conditioning',
      sequenceStage: 'warmup',
      sequenceOrder: 1,
      sequenceReason: STAGE_META_MAP.warmup.description,
      restRecommendationReason: 'Short transition — keep joints warm.',
      sets: 1,
      repRange: '2 min',
      targetRepsMin: 1,
      targetRepsMax: 1,
      recommendedWeightKg: 0,
      restSec: 20,
      targetRir: 5,
      tempo: 'controlled',
      startingWeightBasis: 'Dynamic preparation before heavy lifting.',
      progressionAction: 'baseline',
      progressionReason: 'Prepares shoulders, spine, and hips before your first working set.',
      preStartCues: warmupEx.execution.slice(0, 3),
    });
    ordered.forEach((e, i) => {
      e.sequenceOrder = i + 1;
    });
  }

  // Ensure cool-down stretch closes the sequence if missing
  const hasCooldown = ordered.some((e) => e.sequenceStage === 'cooldown');
  const cooldownEx = getExerciseById('hip_flexor_stretch');
  if (!hasCooldown && cooldownEx) {
    ordered.push({
      exerciseId: cooldownEx.id,
      exerciseName: cooldownEx.name,
      primaryMuscle: cooldownEx.primaryMuscle,
      secondaryMuscles: cooldownEx.secondaryMuscles,
      equipment: cooldownEx.equipment,
      role: 'conditioning',
      sequenceStage: 'cooldown',
      sequenceOrder: ordered.length + 1,
      sequenceReason: STAGE_META_MAP.cooldown.description,
      restRecommendationReason: 'Breathe slowly and relax into the stretch.',
      sets: 1,
      repRange: '60s/side',
      targetRepsMin: 1,
      targetRepsMax: 1,
      recommendedWeightKg: 0,
      restSec: 20,
      targetRir: 5,
      tempo: 'slow breathe',
      startingWeightBasis: 'Post-workout decompression & mobility recovery.',
      progressionAction: 'baseline',
      progressionReason: 'Slows heart rate and helps restore range of motion after training.',
      preStartCues: cooldownEx.execution.slice(0, 3),
    });
  }

  return {
    ...workout,
    exercises: ordered,
  };
}

export interface CompletionReportExerciseItem {
  exerciseId: string;
  exerciseName: string;
  stage: WorkoutSequenceStage;
  status: ExerciseCompletionStatus;
  completedSets: number;
  requiredSets: number;
  totalReps: number;
  topWeightKg: number;
  volumeKg: number;
  isPR: boolean;
  prValueKg?: number;
}

export interface WorkoutCompletionReportData {
  workoutTitle: string;
  durationSec: number;
  totalSets: number;
  totalReps: number;
  totalVolumeKg: number;
  estimatedCalories: number;
  calorieFormulaNote: string;
  completedExercises: CompletionReportExerciseItem[];
  skippedExercises: CompletionReportExerciseItem[];
  incompleteExercises: CompletionReportExerciseItem[];
  musclesTrained: { muscle: MuscleGroup; sets: number; role: 'Primary' | 'Secondary' }[];
  prsAchieved: WorkoutSession['prsAchieved'];
}

export function buildWorkoutCompletionReport(params: {
  workoutTitle: string;
  exercises: AdaptiveExercisePrescription[];
  setsByEx: Record<string, { weightKg: number; reps: number; completed: boolean }[]>;
  completionStatuses: Record<string, ExerciseCompletionStatus>;
  durationSec: number;
  estimatedCalories: number;
  calorieFormulaNote: string;
  priorSessions: WorkoutSession[];
  prsAchieved: WorkoutSession['prsAchieved'];
}): WorkoutCompletionReportData {
  const completedExercises: CompletionReportExerciseItem[] = [];
  const skippedExercises: CompletionReportExerciseItem[] = [];
  const incompleteExercises: CompletionReportExerciseItem[] = [];
  const muscleMap = new Map<MuscleGroup, { sets: number; isPrimary: boolean }>();

  let totalSets = 0;
  let totalReps = 0;
  let totalVolumeKg = 0;

  const prById = new Map(params.prsAchieved.map((p) => [p.exerciseId, p]));

  for (const rx of params.exercises) {
    const status = params.completionStatuses[rx.exerciseId] || 'PENDING';
    const exSets = params.setsByEx[rx.exerciseId] || [];
    const done = exSets.filter((s) => s.completed);
    const exReps = done.reduce((sum, s) => sum + (s.reps || 0), 0);
    const exVolume = Math.round(done.reduce((sum, s) => sum + (s.weightKg || 0) * (s.reps || 0), 0));
    const topWeightKg = done.length > 0 ? Math.max(...done.map((s) => s.weightKg || 0)) : 0;

    // Check prior session PR if caller didn't compute it
    let isPR = prById.has(rx.exerciseId);
    let prValueKg = prById.get(rx.exerciseId)?.value;
    if (!isPR && done.length > 0 && status !== 'SKIPPED') {
      const priorBest = params.priorSessions.reduce((best, s) => {
        const match = s.exercises.find((e) => e.exerciseId === rx.exerciseId);
        if (!match) return best;
        const mBest = Math.max(
          0,
          ...match.sets.filter((st) => st.completed && st.weightKg > 0 && st.reps > 0).map((st) => estimate1RM(st.weightKg, st.reps))
        );
        return Math.max(best, mBest);
      }, 0);
      const todayBest = Math.max(
        0,
        ...done.filter((st) => st.weightKg > 0 && st.reps > 0).map((st) => estimate1RM(st.weightKg, st.reps))
      );
      if (priorBest > 0 && todayBest > priorBest + 0.5) {
        isPR = true;
        prValueKg = Math.round(todayBest * 10) / 10;
      }
    }

    const row: CompletionReportExerciseItem = {
      exerciseId: rx.exerciseId,
      exerciseName: rx.exerciseName,
      stage: rx.sequenceStage || 'secondary_compound',
      status,
      completedSets: done.length,
      requiredSets: rx.sets,
      totalReps: exReps,
      topWeightKg,
      volumeKg: exVolume,
      isPR,
      prValueKg,
    };

    if (status === 'SKIPPED') {
      skippedExercises.push(row);
      continue;
    }

    if (done.length > 0) {
      totalSets += done.length;
      totalReps += exReps;
      totalVolumeKg += exVolume;

      const prevP = muscleMap.get(rx.primaryMuscle) || { sets: 0, isPrimary: false };
      muscleMap.set(rx.primaryMuscle, { sets: prevP.sets + done.length, isPrimary: true });
      for (const sec of rx.secondaryMuscles) {
        const prevS = muscleMap.get(sec) || { sets: 0, isPrimary: false };
        muscleMap.set(sec, { sets: prevS.sets + Math.max(1, Math.round(done.length * 0.5)), isPrimary: prevS.isPrimary });
      }
    }

    if (status === 'COMPLETED' || done.length >= rx.sets) {
      completedExercises.push({ ...row, status: 'COMPLETED' });
    } else if (done.length > 0) {
      incompleteExercises.push({ ...row, status: 'IN_PROGRESS' });
    } else {
      incompleteExercises.push({ ...row, status: 'PENDING' });
    }
  }

  const musclesTrained = Array.from(muscleMap.entries())
    .map(([muscle, val]) => ({
      muscle,
      sets: val.sets,
      role: (val.isPrimary ? 'Primary' : 'Secondary') as 'Primary' | 'Secondary',
    }))
    .sort((a, b) => b.sets - a.sets);

  return {
    workoutTitle: params.workoutTitle,
    durationSec: params.durationSec,
    totalSets,
    totalReps,
    totalVolumeKg,
    estimatedCalories: params.estimatedCalories,
    calorieFormulaNote: params.calorieFormulaNote,
    completedExercises,
    skippedExercises,
    incompleteExercises,
    musclesTrained,
    prsAchieved: params.prsAchieved,
  };
}
