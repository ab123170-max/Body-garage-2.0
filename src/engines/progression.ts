import { CompletedSet, Exercise, WorkoutSession } from '../types/fitness';
import { estimate1RM } from './science';

export interface OverloadRecommendation {
  action: 'increase_weight' | 'increase_reps' | 'hold' | 'deload' | 'baseline';
  suggestedWeightKg: number;
  suggestedReps: string;
  headline: string;
  reason: string;
  estimated1RM: number;
  lastVolumeKg: number;
  lastBestWeightKg: number;
  lastBestReps: number;
  lastDate?: string;
}

export function parseTargetRepRange(repString: string): { min: number; max: number } {
  const nums = repString.match(/\d+/g)?.map(Number) || [8, 12];
  if (nums.length >= 2) return { min: nums[0], max: nums[1] };
  return { min: nums[0], max: nums[0] };
}

export function roundToPlate(kg: number, step = 2.5): number {
  return Math.max(0, Math.round(kg / step) * step);
}

/**
 * Analyzes prior workout history for an exercise and produces a safe, evidence-based
 * progressive overload recommendation. Never increases load when pain or poor recovery
 * is flagged.
 */
export function getOverloadRecommendation(
  exercise: Exercise,
  targetReps: string,
  sessions: WorkoutSession[],
  hypertrophyMode: boolean
): OverloadRecommendation {
  const range = parseTargetRepRange(targetReps || exercise.defaultReps);

  // Gather chronological occurrences (most recent first)
  const history = sessions
    .slice()
    .sort((a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime())
    .map((session) => {
      const entry = session.exercises.find((e) => e.exerciseId === exercise.id);
      if (!entry) return null;
      const workingSets = entry.sets.filter((s) => s.completed && !s.isWarmup && s.reps > 0);
      if (workingSets.length === 0) return null;
      return {
        date: session.finishedAt,
        sets: workingSets,
        painReported: Boolean(entry.painReported),
        recoveryRating: entry.recoveryRating || session.overallRecovery,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (history.length === 0) {
    return {
      action: 'baseline',
      suggestedWeightKg: 0,
      suggestedReps: `${range.min}-${range.max}`,
      headline: 'Establish baseline',
      reason: 'Log your first working sets with ~2 reps in reserve (RIR) to unlock automated overload targets.',
      estimated1RM: 0,
      lastVolumeKg: 0,
      lastBestWeightKg: 0,
      lastBestReps: 0,
    };
  }

  const latest = history[0];
  const bestSet = latest.sets.reduce((best, s) => {
    const rm = estimate1RM(s.weightKg, s.reps);
    return rm > estimate1RM(best.weightKg, best.reps) ? s : best;
  }, latest.sets[0]);

  const topWeight = Math.max(...latest.sets.map((s) => s.weightKg));
  const avgRepsAtTop =
    latest.sets.filter((s) => s.weightKg === topWeight).reduce((sum, s) => sum + s.reps, 0) /
    Math.max(1, latest.sets.filter((s) => s.weightKg === topWeight).length);
  const avgRir =
    latest.sets.reduce((sum, s) => sum + (Number.isFinite(s.rir) ? s.rir : 2), 0) /
    latest.sets.length;
  const lastVolumeKg = latest.sets.reduce((sum, s) => sum + s.weightKg * s.reps, 0);
  const best1RM = estimate1RM(bestSet.weightKg, bestSet.reps);

  // Safety rule 1: Pain reported -> recommend deload / technique reset
  if (latest.painReported) {
    const reduced = roundToPlate(topWeight * 0.85, 2.5);
    return {
      action: 'deload',
      suggestedWeightKg: reduced,
      suggestedReps: `${range.min}-${range.max}`,
      headline: 'Deload for joint safety',
      reason: 'Pain was logged in your previous session. Reduce load by ~15%, control eccentric tempo, or swap to an alternative movement.',
      estimated1RM: best1RM,
      lastVolumeKg,
      lastBestWeightKg: topWeight,
      lastBestReps: bestSet.reps,
      lastDate: latest.date,
    };
  }

  // Safety rule 2: Poor recovery -> hold load or slight volume reduction
  if (latest.recoveryRating === 'poor') {
    const held = roundToPlate(topWeight * 0.925, 2.5);
    return {
      action: 'deload',
      suggestedWeightKg: held,
      suggestedReps: `${range.min}`,
      headline: 'Recovery-adjusted load',
      reason: 'Previous recovery was rated poor. Hold back slightly (-5 to -8%) and prioritize sleep, hydration, and crisp technique today.',
      estimated1RM: best1RM,
      lastVolumeKg,
      lastBestWeightKg: topWeight,
      lastBestReps: bestSet.reps,
      lastDate: latest.date,
    };
  }

  // Check if user hit ceiling of rep range across working sets with healthy RIR
  const allHitMax = latest.sets.every((s) => s.reps >= range.max);
  const anyBelowMin = latest.sets.some((s) => s.reps < range.min);

  if (anyBelowMin) {
    return {
      action: 'hold',
      suggestedWeightKg: topWeight,
      suggestedReps: `${range.min}-${range.max}`,
      headline: 'Consolidate weight',
      reason: `Previous sets dipped below ${range.min} reps. Maintain ${topWeight} kg until all sets reach the target range with solid form.`,
      estimated1RM: best1RM,
      lastVolumeKg,
      lastBestWeightKg: topWeight,
      lastBestReps: bestSet.reps,
      lastDate: latest.date,
    };
  }

  const isLowerOrCompound =
    exercise.primaryMuscle === 'Quadriceps' ||
    exercise.primaryMuscle === 'Hamstrings' ||
    exercise.primaryMuscle === 'Glutes' ||
    exercise.equipment === 'Barbell';

  const increment = exercise.equipment === 'Bodyweight' ? 0 : isLowerOrCompound ? 2.5 : 1.25;

  if (allHitMax && (avgRir >= 1 || !hypertrophyMode)) {
    const nextWeight =
      exercise.equipment === 'Bodyweight' ? topWeight : roundToPlate(topWeight + Math.max(increment, 2.5), 2.5);
    return {
      action: exercise.equipment === 'Bodyweight' ? 'increase_reps' : 'increase_weight',
      suggestedWeightKg: nextWeight,
      suggestedReps: exercise.equipment === 'Bodyweight' ? `${range.max + 1}-${range.max + 2}` : `${range.min}-${range.max}`,
      headline: exercise.equipment === 'Bodyweight' ? 'Add reps or load' : `Progress to ${nextWeight} kg`,
      reason: hypertrophyMode
        ? `Hit the top of ${range.min}-${range.max} reps last session. Add load and drop back to ${range.min} reps for continuous double progression.`
        : `All working sets reached ${range.max} reps cleanly. Ready for a small progressive overload jump.`,
      estimated1RM: best1RM,
      lastVolumeKg,
      lastBestWeightKg: topWeight,
      lastBestReps: bestSet.reps,
      lastDate: latest.date,
    };
  }

  // Double progression: add 1 rep toward ceiling before increasing load
  const nextRepTarget = Math.min(range.max, Math.round(avgRepsAtTop) + 1);
  return {
    action: 'increase_reps',
    suggestedWeightKg: topWeight,
    suggestedReps: `${nextRepTarget}-${range.max}`,
    headline: `Aim for ${nextRepTarget} reps`,
    reason: `Keep load steady at ${topWeight} kg and chase +1 controlled rep per set with 3-second eccentric tempo.`,
    estimated1RM: best1RM,
    lastVolumeKg,
    lastBestWeightKg: topWeight,
    lastBestReps: bestSet.reps,
    lastDate: latest.date,
  };
}

/**
 * Evaluates whether a finished session achieved any new Personal Records (e1RM or max weight or max volume).
 */
export function detectSessionPRs(
  currentSetsByExercise: { exerciseId: string; exerciseName: string; sets: CompletedSet[] }[],
  priorSessions: WorkoutSession[]
): { exerciseId: string; exerciseName: string; metric: string; value: number }[] {
  const prs: { exerciseId: string; exerciseName: string; metric: string; value: number }[] = [];

  for (const curr of currentSetsByExercise) {
    const validCurr = curr.sets.filter((s) => s.completed && !s.isWarmup && s.reps > 0);
    if (validCurr.length === 0) continue;

    let priorMax1RM = 0;
    let priorMaxWeight = 0;

    for (const session of priorSessions) {
      const match = session.exercises.find((e) => e.exerciseId === curr.exerciseId);
      if (!match) continue;
      for (const s of match.sets) {
        if (!s.completed || s.isWarmup) continue;
        priorMax1RM = Math.max(priorMax1RM, estimate1RM(s.weightKg, s.reps));
        priorMaxWeight = Math.max(priorMaxWeight, s.weightKg);
      }
    }

    const currMax1RM = Math.max(...validCurr.map((s) => estimate1RM(s.weightKg, s.reps)));
    const currMaxWeight = Math.max(...validCurr.map((s) => s.weightKg));

    if (priorMax1RM > 0 && currMax1RM > priorMax1RM + 0.4) {
      prs.push({
        exerciseId: curr.exerciseId,
        exerciseName: curr.exerciseName,
        metric: 'Est. 1RM',
        value: currMax1RM,
      });
    } else if (priorMaxWeight > 0 && currMaxWeight > priorMaxWeight) {
      prs.push({
        exerciseId: curr.exerciseId,
        exerciseName: curr.exerciseName,
        metric: 'Max Weight',
        value: currMaxWeight,
      });
    }
  }

  return prs;
}

/**
 * Checks if user should consider a scheduled deload week (based on recent high volume or poor recovery streaks).
 */
export function assessDeloadStatus(sessions: WorkoutSession[]): {
  recommendDeload: boolean;
  message: string;
} {
  const recent = sessions
    .slice()
    .sort((a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime())
    .slice(0, 6);

  if (recent.length < 3) {
    return { recommendDeload: false, message: 'Keep building training momentum with consistent progressive overload.' };
  }

  const poorCount = recent.filter((s) => s.overallRecovery === 'poor').length;
  const painCount = recent.filter((s) => s.exercises.some((e) => e.painReported)).length;

  if (painCount >= 2 || poorCount >= 2) {
    return {
      recommendDeload: true,
      message: 'Multiple recent sessions reported fatigue or discomfort. Schedule a 5–7 day deload week at 60% volume and RPE 6.',
    };
  }

  if (recent.length >= 6) {
    const fourWeeksAgo = Date.now() - 28 * 24 * 60 * 60 * 1000;
    const highFreqSessions = sessions.filter((s) => new Date(s.finishedAt).getTime() > fourWeeksAgo).length;
    if (highFreqSessions >= 22) {
      return {
        recommendDeload: true,
        message: 'High 4-week training density detected. A planned hypertrophy deload week helps resensitize muscles and spare joints.',
      };
    }
  }

  return { recommendDeload: false, message: 'Recovery trend looks stable. Stay within 1–2 RIR on compound lifts.' };
}
