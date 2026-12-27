import {
  DatabaseState,
  EquipmentType,
  Exercise,
  ExerciseFeedbackRecord,
  ExperienceLevel,
  MuscleGroup,
  MuscleSorenessEntry,
  RecoveryStatusLabel,
  SubMuscleId,
  SubMuscleRecoverySnapshot,
  WorkoutSession,
} from '../types/fitness';
import { EXERCISES, getExerciseById } from '../data/exercises';
import { roundToPlate } from './progression';

/**
 * Authoritative list of the 21 tracked muscle & sub-muscle targets.
 */
export const ALL_SUB_MUSCLES: { id: SubMuscleId; parentGroup: MuscleGroup; recoveryHours: number }[] = [
  { id: 'Chest', parentGroup: 'Chest', recoveryHours: 72 },
  { id: 'Upper Chest', parentGroup: 'Chest', recoveryHours: 72 },
  { id: 'Middle Chest', parentGroup: 'Chest', recoveryHours: 72 },
  { id: 'Lower Chest', parentGroup: 'Chest', recoveryHours: 72 },
  { id: 'Back', parentGroup: 'Back', recoveryHours: 72 },
  { id: 'Lats', parentGroup: 'Back', recoveryHours: 72 },
  { id: 'Traps', parentGroup: 'Back', recoveryHours: 48 },
  { id: 'Shoulders', parentGroup: 'Shoulders', recoveryHours: 48 },
  { id: 'Front Deltoids', parentGroup: 'Shoulders', recoveryHours: 48 },
  { id: 'Side Deltoids', parentGroup: 'Shoulders', recoveryHours: 48 },
  { id: 'Rear Deltoids', parentGroup: 'Shoulders', recoveryHours: 48 },
  { id: 'Biceps', parentGroup: 'Biceps', recoveryHours: 48 },
  { id: 'Triceps', parentGroup: 'Triceps', recoveryHours: 48 },
  { id: 'Forearms', parentGroup: 'Forearms', recoveryHours: 36 },
  { id: 'Quadriceps', parentGroup: 'Quadriceps', recoveryHours: 72 },
  { id: 'Hamstrings', parentGroup: 'Hamstrings', recoveryHours: 72 },
  { id: 'Glutes', parentGroup: 'Glutes', recoveryHours: 72 },
  { id: 'Calves', parentGroup: 'Calves', recoveryHours: 48 },
  { id: 'Abs', parentGroup: 'Abs', recoveryHours: 36 },
  { id: 'Obliques', parentGroup: 'Abs', recoveryHours: 36 },
  { id: 'Lower Back', parentGroup: 'Back', recoveryHours: 72 },
];

const EXERCISE_SUB_MUSCLE_MAP: Record<string, { primary: SubMuscleId[]; secondary: SubMuscleId[] }> = {
  // Chest
  bb_bench_press: { primary: ['Chest', 'Middle Chest'], secondary: ['Front Deltoids', 'Triceps', 'Lower Chest'] },
  db_flat_bench_press: { primary: ['Chest', 'Middle Chest'], secondary: ['Front Deltoids', 'Triceps', 'Lower Chest'] },
  db_incline_press: { primary: ['Chest', 'Upper Chest'], secondary: ['Front Deltoids', 'Triceps'] },
  cable_chest_fly: { primary: ['Chest', 'Middle Chest'], secondary: ['Front Deltoids'] },
  db_chest_fly: { primary: ['Chest', 'Middle Chest'], secondary: ['Front Deltoids'] },
  machine_chest_press: { primary: ['Chest', 'Middle Chest'], secondary: ['Front Deltoids', 'Triceps'] },
  pushup_weighted: { primary: ['Chest', 'Middle Chest'], secondary: ['Front Deltoids', 'Triceps', 'Abs'] },
  dip_chest: { primary: ['Chest', 'Lower Chest'], secondary: ['Triceps', 'Front Deltoids'] },
  band_chest_fly: { primary: ['Chest', 'Middle Chest'], secondary: ['Front Deltoids'] },

  // Back
  pullup_wide: { primary: ['Back', 'Lats'], secondary: ['Biceps', 'Rear Deltoids', 'Forearms'] },
  assisted_pullup: { primary: ['Back', 'Lats'], secondary: ['Biceps', 'Rear Deltoids', 'Forearms'] },
  lat_pulldown: { primary: ['Back', 'Lats'], secondary: ['Biceps', 'Forearms'] },
  bb_bent_row: { primary: ['Back', 'Lats', 'Traps'], secondary: ['Rear Deltoids', 'Biceps', 'Lower Back', 'Forearms'] },
  seated_cable_row: { primary: ['Back', 'Lats', 'Traps'], secondary: ['Rear Deltoids', 'Biceps', 'Forearms'] },
  db_single_row: { primary: ['Back', 'Lats'], secondary: ['Traps', 'Rear Deltoids', 'Biceps', 'Obliques'] },
  machine_tbar_row: { primary: ['Back', 'Traps', 'Lats'], secondary: ['Rear Deltoids', 'Biceps'] },

  // Shoulders
  bb_overhead_press: { primary: ['Shoulders', 'Front Deltoids'], secondary: ['Side Deltoids', 'Triceps', 'Traps', 'Abs'] },
  db_shoulder_press: { primary: ['Shoulders', 'Front Deltoids'], secondary: ['Side Deltoids', 'Triceps'] },
  db_lateral_raise: { primary: ['Shoulders', 'Side Deltoids'], secondary: ['Traps', 'Forearms'] },
  cable_lateral_raise: { primary: ['Shoulders', 'Side Deltoids'], secondary: ['Traps'] },
  band_face_pull: { primary: ['Shoulders', 'Rear Deltoids'], secondary: ['Traps', 'Back'] },

  // Arms
  db_incline_curl: { primary: ['Biceps'], secondary: ['Forearms'] },
  bb_bicep_curl: { primary: ['Biceps'], secondary: ['Forearms'] },
  db_bicep_curl: { primary: ['Biceps'], secondary: ['Forearms'] },
  db_hammer_curl: { primary: ['Biceps', 'Forearms'], secondary: [] },
  cable_hammer_curl: { primary: ['Biceps', 'Forearms'], secondary: [] },
  cable_tricep_pushdown: { primary: ['Triceps'], secondary: ['Forearms'] },
  overhead_tricep_ext: { primary: ['Triceps'], secondary: [] },
  skull_crusher: { primary: ['Triceps'], secondary: ['Forearms'] },
  wrist_curl_forearm: { primary: ['Forearms'], secondary: [] },
  farmers_walk: { primary: ['Forearms', 'Traps'], secondary: ['Obliques', 'Abs', 'Lower Back', 'Glutes'] },

  // Core
  cable_crunch: { primary: ['Abs'], secondary: ['Obliques'] },
  hanging_leg_raise: { primary: ['Abs'], secondary: ['Obliques', 'Forearms'] },
  plank_weighted: { primary: ['Abs'], secondary: ['Obliques', 'Lower Back', 'Front Deltoids', 'Glutes'] },

  // Legs
  bb_back_squat: { primary: ['Quadriceps', 'Glutes'], secondary: ['Hamstrings', 'Lower Back', 'Abs'] },
  goblet_squat: { primary: ['Quadriceps', 'Glutes'], secondary: ['Abs', 'Lower Back'] },
  leg_press_45: { primary: ['Quadriceps', 'Glutes'], secondary: ['Hamstrings'] },
  bulgarian_split_squat: { primary: ['Quadriceps', 'Glutes'], secondary: ['Hamstrings', 'Obliques'] },
  leg_extension_machine: { primary: ['Quadriceps'], secondary: [] },
  walking_lunge: { primary: ['Quadriceps', 'Glutes'], secondary: ['Hamstrings', 'Calves', 'Obliques'] },
  bb_romanian_deadlift: { primary: ['Hamstrings', 'Glutes'], secondary: ['Lower Back', 'Traps', 'Forearms'] },
  seated_leg_curl: { primary: ['Hamstrings'], secondary: ['Calves'] },
  conventional_deadlift: { primary: ['Hamstrings', 'Glutes', 'Lower Back'], secondary: ['Back', 'Traps', 'Forearms', 'Quadriceps'] },
  bb_hip_thrust: { primary: ['Glutes'], secondary: ['Hamstrings', 'Abs'] },
  standing_calf_raise: { primary: ['Calves'], secondary: [] },

  // Conditioning & Mobility
  kb_burpee_conditioning: { primary: ['Quadriceps', 'Chest', 'Abs'], secondary: ['Front Deltoids', 'Glutes', 'Calves'] },
  incline_treadmill_walk: { primary: ['Glutes', 'Calves'], secondary: ['Hamstrings', 'Quadriceps'] },
  thoracic_mobility_flow: { primary: ['Back', 'Shoulders'], secondary: ['Chest', 'Obliques'] },
  hip_flexor_stretch: { primary: ['Glutes'], secondary: ['Quadriceps', 'Abs'] },
};

export function getSubMusclesForExercise(ex: Exercise): { primary: SubMuscleId[]; secondary: SubMuscleId[] } {
  const mapped = EXERCISE_SUB_MUSCLE_MAP[ex.id];
  if (mapped) return mapped;

  const fallbackPrimary: SubMuscleId[] =
    ex.primaryMuscle === 'Full Body'
      ? ['Quadriceps', 'Chest', 'Back', 'Abs']
      : [ex.primaryMuscle as SubMuscleId];
  const fallbackSecondary: SubMuscleId[] = ex.secondaryMuscles
    .filter((m) => m !== 'Full Body')
    .map((m) => m as SubMuscleId);
  return { primary: fallbackPrimary, secondary: fallbackSecondary };
}

/**
 * Estimates granular recovery across all 21 sub-muscles strictly from recorded
 * sessions, feedback, core trainer logs, and user-reported soreness.
 * Estimates are NOT medical measurements.
 */
export function computeSubMuscleRecoveryMap(
  sessions: WorkoutSession[],
  feedback: ExerciseFeedbackRecord[],
  coreLogs: DatabaseState['coreTrainerLogs'],
  muscleSoreness: Record<string, MuscleSorenessEntry> = {}
): Record<SubMuscleId, SubMuscleRecoverySnapshot> {
  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const sorenessExpiryMs = 72 * 60 * 60 * 1000;

  const map = {} as Record<SubMuscleId, SubMuscleRecoverySnapshot>;
  const painSet = new Set<SubMuscleId>();
  const highIntensityFatigue = new Map<SubMuscleId, number>();

  for (const meta of ALL_SUB_MUSCLES) {
    const soreEntry = muscleSoreness[meta.id] || muscleSoreness[meta.parentGroup];
    const soreValid =
      soreEntry && Number.isFinite(new Date(soreEntry.reportedAt).getTime())
        ? now - new Date(soreEntry.reportedAt).getTime() <= sorenessExpiryMs
        : false;
    map[meta.id] = {
      subMuscle: meta.id,
      parentGroup: meta.parentGroup,
      hoursSinceTrained: null,
      setsLast7Days: 0,
      sorenessLevel: soreValid ? soreEntry.level : 0,
      recoveryScore: 100,
      status: 'READY',
      painFlagged: false,
      note: 'Estimated ready for full training (no recent logged stress).',
    };
  }

  for (const s of sessions) {
    const finishedMs = new Date(s.finishedAt).getTime();
    if (!Number.isFinite(finishedMs)) continue;
    const ageMs = Math.max(0, now - finishedMs);
    const hours = ageMs / (1000 * 60 * 60);

    for (const logged of s.exercises) {
      const ex = getExerciseById(logged.exerciseId);
      if (!ex) continue;
      const workingSets = logged.sets.filter((st) => st.completed && !st.isWarmup);
      if (workingSets.length === 0) continue;

      const avgRir =
        workingSets.reduce((acc, st) => acc + (st.rir ?? 2), 0) / workingSets.length;
      const intensityBoost = avgRir <= 1 ? 1.2 : avgRir >= 4 ? 0.85 : 1.0;

      const subTargets = getSubMusclesForExercise(ex);
      const weighted = [
        ...subTargets.primary.map((sm) => ({ sm, factor: 1.0 })),
        ...subTargets.secondary.map((sm) => ({ sm, factor: 0.45 })),
      ];

      for (const { sm, factor } of weighted) {
        const snap = map[sm];
        if (!snap) continue;
        if (ageMs <= sevenDaysMs) {
          snap.setsLast7Days += workingSets.length * factor;
        }
        if (snap.hoursSinceTrained === null || hours < snap.hoursSinceTrained) {
          snap.hoursSinceTrained = hours;
          snap.lastTrainedAt = s.finishedAt;
        }
        if (ageMs <= 48 * 60 * 60 * 1000) {
          const prevFat = highIntensityFatigue.get(sm) || 0;
          highIntensityFatigue.set(sm, prevFat + (intensityBoost - 1) * 18 * factor);
        }
        if (logged.painReported && ageMs <= sevenDaysMs && factor === 1.0) {
          painSet.add(sm);
        }
        if (
          (logged.recoveryRating === 'poor' || s.overallRecovery === 'poor') &&
          ageMs <= 72 * 60 * 60 * 1000 &&
          factor === 1.0
        ) {
          highIntensityFatigue.set(sm, (highIntensityFatigue.get(sm) || 0) + 18);
        }
      }
    }
  }

  for (const fb of feedback) {
    const ex = getExerciseById(fb.exerciseId);
    if (!ex) continue;
    const ts = new Date(fb.timestamp).getTime();
    if (!Number.isFinite(ts)) continue;
    const ageMs = Math.max(0, now - ts);
    const hours = ageMs / (1000 * 60 * 60);
    const subTargets = getSubMusclesForExercise(ex);

    for (const sm of subTargets.primary) {
      const snap = map[sm];
      if (!snap) continue;
      if (snap.hoursSinceTrained === null || hours < snap.hoursSinceTrained) {
        snap.hoursSinceTrained = hours;
        snap.lastTrainedAt = fb.timestamp;
      }
      if (fb.painReported && ageMs <= sevenDaysMs) {
        painSet.add(sm);
      }
      if (fb.recoveryRating === 'poor' && ageMs <= 72 * 60 * 60 * 1000) {
        highIntensityFatigue.set(sm, (highIntensityFatigue.get(sm) || 0) + 18);
      } else if (fb.difficultyRating >= 5 && ageMs <= 48 * 60 * 60 * 1000) {
        highIntensityFatigue.set(sm, (highIntensityFatigue.get(sm) || 0) + 10);
      }
    }
  }

  const trainerSubMap: Record<string, SubMuscleId[]> = {
    plank: ['Abs', 'Obliques', 'Lower Back'],
    situp: ['Abs'],
    pushup: ['Chest', 'Middle Chest', 'Front Deltoids', 'Triceps'],
    chinup: ['Back', 'Lats', 'Biceps'],
    squat: ['Quadriceps', 'Glutes'],
  };
  for (const cl of coreLogs) {
    const subs = trainerSubMap[cl.trainerId];
    if (!subs) continue;
    const ts = new Date(cl.timestamp).getTime();
    if (!Number.isFinite(ts)) continue;
    const ageMs = Math.max(0, now - ts);
    const hours = ageMs / (1000 * 60 * 60);
    for (const sm of subs) {
      const snap = map[sm];
      if (!snap) continue;
      if (ageMs <= sevenDaysMs) snap.setsLast7Days += Math.max(0.5, cl.setsCompleted * 0.4);
      if (snap.hoursSinceTrained === null || hours < snap.hoursSinceTrained) {
        snap.hoursSinceTrained = hours;
        snap.lastTrainedAt = cl.timestamp;
      }
    }
  }

  for (const meta of ALL_SUB_MUSCLES) {
    const snap = map[meta.id];
    snap.setsLast7Days = Math.round(snap.setsLast7Days * 10) / 10;

    let score = 100;
    if (snap.hoursSinceTrained !== null) {
      score = Math.min(100, Math.round((snap.hoursSinceTrained / meta.recoveryHours) * 100));
    }

    // Weekly volume fatigue deduction
    if (snap.setsLast7Days >= 18) score -= 18;
    else if (snap.setsLast7Days >= 14) score -= 10;

    // Intensity / poor recovery deduction
    score -= Math.round(highIntensityFatigue.get(meta.id) || 0);

    // User-reported soreness deduction
    if (snap.sorenessLevel === 3) score -= 45;
    else if (snap.sorenessLevel === 2) score -= 28;
    else if (snap.sorenessLevel === 1) score -= 12;

    if (painSet.has(meta.id)) {
      snap.painFlagged = true;
      score = Math.min(score, 32);
    }

    snap.recoveryScore = Math.max(5, Math.min(100, score));

    if (snap.painFlagged || snap.recoveryScore < 50 || snap.sorenessLevel === 3) {
      snap.status = 'NEEDS RECOVERY';
      snap.note = snap.painFlagged
        ? 'Pain/discomfort flagged recently — avoid heavy loading and swap to gentle movement.'
        : snap.sorenessLevel >= 2
        ? `High reported soreness (${snap.sorenessLevel}/3). Estimated recovery ${snap.recoveryScore}% (not a medical measurement).`
        : `Recent high volume/fatigue (${snap.setsLast7Days} sets/7d). Consider rest or reduced volume.`;
    } else if (snap.recoveryScore < 80 || snap.sorenessLevel === 1) {
      snap.status = 'MODERATE FATIGUE';
      snap.note =
        snap.hoursSinceTrained !== null
          ? `${Math.round(snap.hoursSinceTrained)}h since trained · ${snap.setsLast7Days} sets/7d. Moderate effort recommended (not medical data).`
          : `Mild soreness noted. Keep 2–3 RIR today (estimate, not medical measurement).`;
    } else {
      snap.status = 'READY';
      snap.note =
        snap.hoursSinceTrained !== null
          ? `${Math.round(snap.hoursSinceTrained)}h since trained · ${snap.setsLast7Days} sets/7d. Estimated ready.`
          : 'No recent logged fatigue — estimated ready for full training.';
    }
  }

  return map;
}

/* ============================================================================
 * SMART EXERCISE SUBSTITUTION ENGINE
 * ============================================================================ */

const CURATED_SUBSTITUTION_PAIRS: Record<string, { id: string; reason: string }[]> = {
  bb_bench_press: [
    { id: 'db_flat_bench_press', reason: 'Closest flat pressing match with dumbbell freedom & joint comfort' },
    { id: 'db_incline_press', reason: 'Matches chest pressing pattern with upper-chest emphasis' },
    { id: 'machine_chest_press', reason: 'Stable fixed-path chest press requiring no barbell or spotter' },
    { id: 'pushup_weighted', reason: 'Bodyweight pressing alternative with full scapular control' },
  ],
  db_flat_bench_press: [
    { id: 'bb_bench_press', reason: 'Higher loading ceiling if a barbell & rack are available' },
    { id: 'machine_chest_press', reason: 'Guided pressing path for steady chest tension' },
    { id: 'pushup_weighted', reason: 'Zero-equipment chest press alternative' },
  ],
  lat_pulldown: [
    { id: 'assisted_pullup', reason: 'Matches vertical lat pull pattern with scalable bodyweight assistance' },
    { id: 'pullup_wide', reason: 'Advanced bodyweight vertical pull alternative' },
    { id: 'db_single_row', reason: 'Dumbbell-only back substitute targeting lats' },
  ],
  cable_chest_fly: [
    { id: 'db_chest_fly', reason: 'Direct dumbbell fly replacement for loaded chest stretch' },
    { id: 'band_chest_fly', reason: 'Constant-tension band fly when cables are unavailable' },
  ],
  leg_press_45: [
    { id: 'goblet_squat', reason: 'Dumbbell-friendly quad & glute compound alternative' },
    { id: 'bb_back_squat', reason: 'Free-weight bilateral squat equivalent' },
    { id: 'bulgarian_split_squat', reason: 'Unilateral quad & glute substitute with lower total load' },
    { id: 'walking_lunge', reason: 'Minimal-equipment dynamic leg substitute' },
  ],
  bb_bicep_curl: [
    { id: 'db_bicep_curl', reason: 'Natural wrist rotation reducing elbow & wrist torque' },
    { id: 'db_hammer_curl', reason: 'Neutral-grip curl emphasizing brachialis & forearms' },
    { id: 'db_incline_curl', reason: 'Deep-stretch dumbbell curl alternative' },
  ],
  cable_hammer_curl: [
    { id: 'db_hammer_curl', reason: 'Exact dumbbell equivalent targeting biceps & brachialis' },
    { id: 'db_bicep_curl', reason: 'Standing supinated dumbbell curl substitute' },
  ],
};

export interface SubstitutionCandidate {
  exercise: Exercise;
  matchScore: number;
  reason: string;
  targetSubMuscles: SubMuscleId[];
}

export function getSmartSubstitutions(
  original: Exercise,
  availableEquipment: EquipmentType[],
  avoidIds: Set<string>,
  experience: ExperienceLevel,
  options?: { ignoreEquipmentFilter?: boolean; maxResults?: number }
): SubstitutionCandidate[] {
  const equipSet = new Set<EquipmentType>(availableEquipment.length > 0 ? availableEquipment : ['Bodyweight']);
  const origSubs = getSubMusclesForExercise(original);
  const origSubSet = new Set<SubMuscleId>(origSubs.primary);
  const maxResults = options?.maxResults ?? 6;

  const isAllowed = (cand: Exercise) => {
    if (cand.id === original.id) return false;
    if (avoidIds.has(cand.id)) return false;
    if (experience === 'beginner' && cand.difficulty === 'advanced') return false;
    if (!options?.ignoreEquipmentFilter) {
      if (
        !equipSet.has(cand.equipment) &&
        cand.equipment !== 'Bodyweight' &&
        cand.equipment !== 'Mobility' &&
        cand.equipment !== 'Stretching'
      ) {
        return false;
      }
    }
    return true;
  };

  const candidates = new Map<string, SubstitutionCandidate>();

  const curated = CURATED_SUBSTITUTION_PAIRS[original.id] || [];
  for (let i = 0; i < curated.length; i++) {
    const ex = getExerciseById(curated[i].id);
    if (!ex || !isAllowed(ex)) continue;
    candidates.set(ex.id, {
      exercise: ex,
      matchScore: 100 - i * 4,
      reason: curated[i].reason,
      targetSubMuscles: getSubMusclesForExercise(ex).primary,
    });
  }

  for (const altId of original.alternatives) {
    if (candidates.has(altId)) continue;
    const ex = getExerciseById(altId);
    if (!ex || !isAllowed(ex)) continue;
    candidates.set(ex.id, {
      exercise: ex,
      matchScore: 86,
      reason: `Direct movement alternative targeting ${ex.primaryMuscle}`,
      targetSubMuscles: getSubMusclesForExercise(ex).primary,
    });
  }

  for (const ex of EXERCISES) {
    if (candidates.has(ex.id) || !isAllowed(ex)) continue;
    if (ex.primaryMuscle !== original.primaryMuscle) continue;
    const exSubs = getSubMusclesForExercise(ex).primary;
    const overlap = exSubs.filter((sm) => origSubSet.has(sm)).length;
    const sameDiffBonus = ex.difficulty === original.difficulty ? 6 : 0;
    const diffEquipBonus = ex.equipment !== original.equipment ? 4 : 0;
    candidates.set(ex.id, {
      exercise: ex,
      matchScore: 60 + overlap * 8 + sameDiffBonus + diffEquipBonus,
      reason: `Same primary muscle (${ex.primaryMuscle}) · ${ex.equipment} · ${ex.difficulty}`,
      targetSubMuscles: exSubs,
    });
  }

  return Array.from(candidates.values())
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, maxResults);
}

/* ============================================================================
 * STRICT MULTI-SESSION DOUBLE PROGRESSION EVALUATOR
 * Never increases weight from a single successful set!
 * ============================================================================ */

export interface ExerciseExposureRecord {
  timestamp: string;
  date: string;
  source: 'session' | 'feedback';
  topWeightKg: number;
  allSetsHitTopReps: boolean;
  allSetsHitMinReps: boolean;
  avgReps: number;
  completedSets: number;
  minRepsCompleted: number;
  avgDifficulty: number; // 1–5
  techniqueClean: boolean;
  painReported: boolean;
  recoveryRating: 'poor' | 'fair' | 'good' | 'great';
}

export function collectExerciseExposures(
  exerciseId: string,
  targetRepsMin: number,
  targetRepsMax: number,
  prescribedSets: number,
  sessions: WorkoutSession[],
  feedbackRecords: ExerciseFeedbackRecord[]
): ExerciseExposureRecord[] {
  const exposures: ExerciseExposureRecord[] = [];

  for (const s of sessions) {
    const match = s.exercises.find((e) => e.exerciseId === exerciseId);
    if (!match) continue;
    const working = match.sets.filter((st) => st.completed && !st.isWarmup && st.reps > 0);
    if (working.length === 0) continue;
    const topWeightKg = Math.max(...working.map((st) => st.weightKg || 0));
    const avgReps = working.reduce((sum, st) => sum + st.reps, 0) / working.length;
    const minRepsCompleted = Math.min(...working.map((st) => st.reps));
    // Convert RIR (typically 0-4) into 1-5 difficulty scale
    const avgRir = working.reduce((sum, st) => sum + (st.rir ?? 2), 0) / working.length;
    const avgDifficulty = Math.min(5, Math.max(1, Math.round(5 - avgRir)));

    exposures.push({
      timestamp: s.finishedAt,
      date: s.finishedAt.slice(0, 10),
      source: 'session',
      topWeightKg,
      allSetsHitTopReps:
        working.length >= Math.max(1, prescribedSets) &&
        working.every((st) => st.reps >= targetRepsMax),
      allSetsHitMinReps: working.every((st) => st.reps >= targetRepsMin),
      avgReps: Math.round(avgReps * 10) / 10,
      completedSets: working.length,
      minRepsCompleted,
      avgDifficulty,
      techniqueClean: true,
      painReported: Boolean(match.painReported),
      recoveryRating: match.recoveryRating || s.overallRecovery || 'good',
    });
  }

  for (const fb of feedbackRecords) {
    if (fb.exerciseId !== exerciseId) continue;
    exposures.push({
      timestamp: fb.timestamp,
      date: fb.date,
      source: 'feedback',
      topWeightKg: fb.actualWeightKg,
      allSetsHitTopReps:
        fb.completedSets >= Math.max(1, prescribedSets) && fb.completedReps >= targetRepsMax,
      allSetsHitMinReps: fb.completedReps >= targetRepsMin,
      avgReps: fb.completedReps,
      completedSets: fb.completedSets,
      minRepsCompleted: fb.completedReps,
      avgDifficulty: fb.difficultyRating,
      techniqueClean: fb.techniqueClean,
      painReported: fb.painReported,
      recoveryRating: fb.recoveryRating,
    });
  }

  // Deduplicate entries logged on the exact same date (prefer richer session/feedback combined)
  exposures.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  const byDate = new Map<string, ExerciseExposureRecord>();
  for (const exp of exposures) {
    const existing = byDate.get(exp.date);
    if (!existing) {
      byDate.set(exp.date, exp);
    } else if (exp.source === 'feedback' && existing.source === 'session') {
      // Merge technique/pain/difficulty from feedback with multi-set accuracy from session
      byDate.set(exp.date, {
        ...existing,
        techniqueClean: existing.techniqueClean && exp.techniqueClean,
        painReported: existing.painReported || exp.painReported,
        recoveryRating:
          exp.recoveryRating === 'poor' || existing.recoveryRating === 'poor'
            ? 'poor'
            : exp.recoveryRating,
        avgDifficulty: exp.avgDifficulty,
      });
    }
  }

  return Array.from(byDate.values()).sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

export interface DoubleProgressionDecision {
  action: 'increase_weight' | 'increase_reps' | 'hold' | 'deload';
  recommendedWeightKg: number;
  repRange: string;
  targetRepsMin: number;
  targetRepsMax: number;
  setsDelta: number;
  restDeltaSec: number;
  targetRirOverride?: number;
  reason: string;
  previousSessionSummary: string;
  nextTargetLabel: string;
  qualifyingCleanStreak: number;
  requiredCleanStreak: number;
  basis: string;
}

const REQUIRED_CLEAN_SESSIONS = 2;

export function getRealisticIncrementKg(exercise: Exercise): number {
  if (
    exercise.equipment === 'Bodyweight' ||
    exercise.equipment === 'Resistance Band' ||
    exercise.equipment === 'Cardio' ||
    exercise.equipment === 'Mobility' ||
    exercise.equipment === 'Stretching'
  ) {
    return 0;
  }
  const isLower =
    exercise.primaryMuscle === 'Quadriceps' ||
    exercise.primaryMuscle === 'Hamstrings' ||
    exercise.primaryMuscle === 'Glutes';
  if (exercise.equipment === 'Barbell') return isLower ? 2.5 : 2.5;
  if (exercise.equipment === 'Dumbbell') return isLower ? 2.5 : 1.0; // small realistic step per dumbbell
  return isLower ? 2.5 : 1.25;
}

export function evaluateMultiSessionDoubleProgression(
  exercise: Exercise,
  minReps: number,
  maxReps: number,
  prescribedSets: number,
  exposures: ExerciseExposureRecord[],
  musclePainFlag: boolean
): DoubleProgressionDecision {
  const latest = exposures[0];
  const step = getRealisticIncrementKg(exercise);
  const previousSessionSummary =
    latest.topWeightKg > 0
      ? `${latest.date}: ${latest.topWeightKg} kg × ${latest.completedSets} sets (avg ${latest.avgReps} reps, effort ${latest.avgDifficulty}/5)`
      : `${latest.date}: BW × ${latest.completedSets} sets (avg ${latest.avgReps} reps, effort ${latest.avgDifficulty}/5)`;

  // SAFETY RULE 1: Pain reported -> immediate stop & load reduction
  if (latest.painReported || musclePainFlag) {
    const safeLoad = step === 0 ? 0 : roundToPlate(latest.topWeightKg * 0.85, 2.5);
    return {
      action: 'deload',
      recommendedWeightKg: safeLoad,
      repRange: `${minReps}-${maxReps}`,
      targetRepsMin: minReps,
      targetRepsMax: maxReps,
      setsDelta: -1,
      restDeltaSec: 30,
      targetRirOverride: 3,
      reason:
        'Progression stopped due to reported pain/discomfort. Never train through pain — load reduced and swap if discomfort persists.',
      previousSessionSummary,
      nextTargetLabel: safeLoad > 0 ? `Pain-free ${safeLoad} kg × ${minReps}-${maxReps}` : `Pain-free gentle variation`,
      qualifyingCleanStreak: 0,
      requiredCleanStreak: REQUIRED_CLEAN_SESSIONS,
      basis: `Safety deload (-15%) from ${latest.topWeightKg} kg after pain flag.`,
    };
  }

  // SAFETY RULE 2: Poor recovery OR sloppy technique -> never increase load
  if (latest.recoveryRating === 'poor' || !latest.techniqueClean) {
    const holdOrTrim =
      step === 0
        ? 0
        : latest.recoveryRating === 'poor'
        ? roundToPlate(latest.topWeightKg * 0.925, 2.5)
        : latest.topWeightKg;
    return {
      action: latest.recoveryRating === 'poor' ? 'deload' : 'hold',
      recommendedWeightKg: holdOrTrim,
      repRange: `${minReps}-${maxReps}`,
      targetRepsMin: minReps,
      targetRepsMax: maxReps,
      setsDelta: latest.recoveryRating === 'poor' ? -1 : 0,
      restDeltaSec: 15,
      targetRirOverride: 3,
      reason: !latest.techniqueClean
        ? `Technique was not clean last session. Hold ${holdOrTrim > 0 ? `${holdOrTrim} kg` : 'current difficulty'} and restore strict form before progressing.`
        : `Recovery rated poor last session. Scaled back slightly to rebuild freshness.`,
      previousSessionSummary,
      nextTargetLabel:
        holdOrTrim > 0 ? `Clean ${holdOrTrim} kg × ${minReps}-${maxReps}` : `Clean form × ${minReps}-${maxReps}`,
      qualifyingCleanStreak: 0,
      requiredCleanStreak: REQUIRED_CLEAN_SESSIONS,
      basis: `Held/adjusted from ${latest.topWeightKg} kg (${!latest.techniqueClean ? 'technique' : 'recovery'}).`,
    };
  }

  // Count consecutive qualifying sessions at the SAME top weight (all working sets hit ceiling cleanly)
  let streak = 0;
  for (const exp of exposures) {
    const sameLoad = Math.abs(exp.topWeightKg - latest.topWeightKg) <= 0.25;
    const cleanTop =
      sameLoad &&
      exp.allSetsHitTopReps &&
      exp.techniqueClean &&
      !exp.painReported &&
      exp.recoveryRating !== 'poor' &&
      exp.avgDifficulty <= 4; // manageable effort with >=1 RIR
    if (cleanTop) {
      streak++;
    } else {
      break;
    }
  }

  // MULTI-SESSION DOUBLE PROGRESSION: Require >= 2 consecutive clean top-rep sessions!
  if (streak >= REQUIRED_CLEAN_SESSIONS) {
    if (step === 0) {
      const nextMin = Math.min(maxReps + 4, Math.floor(latest.minRepsCompleted) + 1);
      return {
        action: 'increase_reps',
        recommendedWeightKg: 0,
        repRange: `${nextMin}-${nextMin + 2}`,
        targetRepsMin: nextMin,
        targetRepsMax: nextMin + 2,
        setsDelta: 0,
        restDeltaSec: 0,
        reason: `Completed all sets at ${maxReps}+ reps across ${streak} consecutive clean sessions. Advance to ${nextMin}–${nextMin + 2} reps or slow the lowering tempo.`,
        previousSessionSummary,
        nextTargetLabel: `BW × ${nextMin}-${nextMin + 2} reps`,
        qualifyingCleanStreak: streak,
        requiredCleanStreak: REQUIRED_CLEAN_SESSIONS,
        basis: `Verified ${streak}/${REQUIRED_CLEAN_SESSIONS} consecutive clean sessions.`,
      };
    }

    const rawNext = latest.topWeightKg + step;
    const nextWeight =
      step >= 2.5 ? roundToPlate(rawNext, 2.5) : Math.round(rawNext * 2) / 2;
    return {
      action: 'increase_weight',
      recommendedWeightKg: nextWeight,
      repRange: `${minReps}-${maxReps}`,
      targetRepsMin: minReps,
      targetRepsMax: maxReps,
      setsDelta: 0,
      restDeltaSec: 0,
      reason: `Earned load increase: completed all working sets at ${maxReps}+ reps across ${streak} consecutive clean sessions with manageable effort. Small jump (+${Math.round((nextWeight - latest.topWeightKg) * 10) / 10} kg) to ${nextWeight} kg.`,
      previousSessionSummary,
      nextTargetLabel: `${nextWeight} kg × ${minReps}-${maxReps} reps`,
      qualifyingCleanStreak: streak,
      requiredCleanStreak: REQUIRED_CLEAN_SESSIONS,
      basis: `Multi-session double progression verified (${streak}/${REQUIRED_CLEAN_SESSIONS} sessions at ${latest.topWeightKg} kg).`,
    };
  }

  // Hit top reps once (streak === 1): hold load & confirm consistency next session!
  if (streak === 1) {
    return {
      action: 'hold',
      recommendedWeightKg: latest.topWeightKg,
      repRange: `${minReps}-${maxReps}`,
      targetRepsMin: minReps,
      targetRepsMax: maxReps,
      setsDelta: 0,
      restDeltaSec: 0,
      reason: `Great work hitting ${maxReps} reps across all sets once! Because Muscle Mania never jumps weight after a single workout, repeat ${latest.topWeightKg > 0 ? `${latest.topWeightKg} kg` : 'this level'} cleanly one more session to unlock the next increase.`,
      previousSessionSummary,
      nextTargetLabel:
        latest.topWeightKg > 0
          ? `Confirm ${latest.topWeightKg} kg × ${prescribedSets}×${maxReps} (${streak}/${REQUIRED_CLEAN_SESSIONS})`
          : `Confirm BW × ${prescribedSets}×${maxReps} (${streak}/${REQUIRED_CLEAN_SESSIONS})`,
      qualifyingCleanStreak: 1,
      requiredCleanStreak: REQUIRED_CLEAN_SESSIONS,
      basis: `Awaiting 2nd consecutive clean top-rep session before increasing weight.`,
    };
  }

  // Performance declined below minimum reps or hit maximal failure effort
  if (!latest.allSetsHitMinReps || latest.avgDifficulty === 5) {
    const trim =
      step > 0 && latest.minRepsCompleted < minReps - 2
        ? roundToPlate(latest.topWeightKg * 0.95, 2.5)
        : latest.topWeightKg;
    const isDeload = trim < latest.topWeightKg;
    return {
      action: isDeload ? 'deload' : 'hold',
      recommendedWeightKg: trim,
      repRange: `${minReps}-${maxReps}`,
      targetRepsMin: minReps,
      targetRepsMax: maxReps,
      setsDelta: 0,
      restDeltaSec: 15,
      targetRirOverride: 2,
      reason: isDeload
        ? `Completed reps dropped well below ${minReps}. Reducing load slightly to ${trim} kg to rebuild clean volume.`
        : `Performance stayed below ${minReps} reps on all sets or felt maximal (5/5). Hold ${trim > 0 ? `${trim} kg` : 'current level'} until every set feels stable.`,
      previousSessionSummary,
      nextTargetLabel:
        trim > 0 ? `Rebuild ${trim} kg × ${minReps}+ reps` : `Rebuild BW × ${minReps}+ reps`,
      qualifyingCleanStreak: 0,
      requiredCleanStreak: REQUIRED_CLEAN_SESSIONS,
      basis: `Adjusted from ${latest.topWeightKg} kg (min ${latest.minRepsCompleted} reps).`,
    };
  }

  // Standard double progression: chase +1 clean rep across all working sets
  const nextRep = Math.min(maxReps, Math.max(minReps, Math.floor(latest.minRepsCompleted) + 1));
  return {
    action: 'increase_reps',
    recommendedWeightKg: latest.topWeightKg,
    repRange: `${nextRep}-${maxReps}`,
    targetRepsMin: nextRep,
    targetRepsMax: maxReps,
    setsDelta: 0,
    restDeltaSec: 0,
    reason: `Keep ${latest.topWeightKg > 0 ? `${latest.topWeightKg} kg` : 'current difficulty'} steady and work toward ${nextRep}–${maxReps} clean reps across every working set before earning a weight jump.`,
    previousSessionSummary,
    nextTargetLabel:
      latest.topWeightKg > 0
        ? `${latest.topWeightKg} kg × ${prescribedSets}×${nextRep}+ reps`
        : `BW × ${prescribedSets}×${nextRep}+ reps`,
    qualifyingCleanStreak: 0,
    requiredCleanStreak: REQUIRED_CLEAN_SESSIONS,
    basis: `Double progression in progress at ${latest.topWeightKg} kg (lowest set ${latest.minRepsCompleted} reps).`,
  };
}
