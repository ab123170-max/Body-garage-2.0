import { getProgramById, TRANSFORM_6DAY_PROGRAM_ID, WORKOUT_PROGRAMS } from '../data/programs';
import { getExerciseById } from '../data/exercises';
import {
  CompletedSet,
  DatabaseState,
  Exercise,
  MuscleGroup,
  ProgramDay,
  ProgramExerciseSlot,
  UserProfile,
  WorkoutProgram,
  WorkoutSession,
} from '../types/fitness';
import { getOverloadRecommendation, OverloadRecommendation, parseTargetRepRange } from './progression';
import { LastSessionSnapshot } from './workoutMemoryEngine';
import { todayISO } from './science';

/** Returns 0 for Monday through 6 for Sunday. */
export function getTodayWeekdayMonIndex(date: Date = new Date()): number {
  const jsDay = date.getDay(); // 0=Sun..6=Sat
  return jsDay === 0 ? 6 : jsDay - 1;
}

/** True when a program's 7 days map directly to Monday–Sunday. */
export function isCalendarLockedProgram(program: WorkoutProgram): boolean {
  return program.id === TRANSFORM_6DAY_PROGRAM_ID && program.days.length === 7;
}

export function isCardioOrMobilityExercise(ex: Exercise | undefined): boolean {
  if (!ex) return false;
  return (
    ex.equipment === 'Cardio' ||
    ex.id === 'incline_treadmill_walk' ||
    ex.id === 'thoracic_mobility_flow' ||
    ex.id === 'hip_flexor_stretch'
  );
}

export function isCompoundExercise(ex: Exercise | undefined): boolean {
  if (!ex || isCardioOrMobilityExercise(ex)) return false;
  return (
    ex.secondaryMuscles.length >= 2 ||
    ex.id === 'bb_bench_press' ||
    ex.id === 'db_flat_bench_press' ||
    ex.id === 'bb_decline_bench_press' ||
    ex.id === 'db_incline_press' ||
    ex.id === 'machine_chest_press' ||
    ex.id === 'bb_bent_row' ||
    ex.id === 'pullup_wide' ||
    ex.id === 'lat_pulldown' ||
    ex.id === 'bb_overhead_press' ||
    ex.id === 'db_shoulder_press' ||
    ex.id === 'bb_back_squat' ||
    ex.id === 'leg_press_45' ||
    ex.id === 'bb_romanian_deadlift' ||
    ex.id === 'bb_hip_thrust' ||
    ex.id === 'close_grip_bench_press'
  );
}

/**
 * Adapts a planned exercise slot's sets, rest period, and RIR according to experience
 * level and fat-loss recovery safety while keeping cardio/mobility single-set slots intact.
 */
export function adaptSlotForProfile(
  slot: ProgramExerciseSlot,
  profile?: Pick<UserProfile, 'experience' | 'primaryGoal'>
): ProgramExerciseSlot {
  if (!profile || slot.sets <= 1) return slot;
  const ex = getExerciseById(slot.exerciseId);
  if (isCardioOrMobilityExercise(ex)) return slot;

  if (profile.experience === 'beginner') {
    return {
      ...slot,
      sets: Math.max(2, slot.sets - (slot.sets >= 3 ? 1 : 0)),
      restSec: slot.restSec > 0 ? slot.restSec + 15 : 0,
      intensityRir: Math.max(2, slot.intensityRir),
    };
  }

  if (profile.experience === 'advanced' && profile.primaryGoal !== 'fat_loss' && isCompoundExercise(ex)) {
    return {
      ...slot,
      sets: Math.min(5, slot.sets + 1),
    };
  }

  return slot;
}

/**
 * Single canonical key for edited future workout plan days.
 * Editing a future plan day NEVER touches historical WorkoutSession records.
 */
export function makeProgramDayKey(programId: string, programDayId: string): string {
  return `${programId}__${programDayId}`;
}

/**
 * Returns the effective ProgramDay applying any user-edited future plan overrides
 * while preserving original program/day/exercise IDs.
 */
export function getEffectiveProgramDay(
  programId: string,
  day: ProgramDay,
  customProgramDays?: Record<string, ProgramDay>
): ProgramDay {
  const key = makeProgramDayKey(programId, day.id);
  const override = customProgramDays?.[key];
  if (!override || !Array.isArray(override.slots) || override.slots.length === 0) {
    return day;
  }
  const validSlots = override.slots.filter((s) => Boolean(getExerciseById(s.exerciseId)));
  if (validSlots.length === 0) return day;
  return {
    ...day,
    ...override,
    id: day.id,
    dayNumber: day.dayNumber,
    slots: validSlots,
  };
}

/**
 * Returns the effective WorkoutProgram with any edited future days merged in.
 * Used identically by HomeView, WorkoutView, TodayWorkoutShowcase, and TrainerView.
 */
export function getEffectiveProgram(
  programId: string,
  customProgramDays?: Record<string, ProgramDay>
): WorkoutProgram {
  const base = getProgramById(programId);
  if (!customProgramDays) return base;
  return {
    ...base,
    days: base.days.map((d) => getEffectiveProgramDay(base.id, d, customProgramDays)),
  };
}

/**
 * Returns whether a given program day has custom user edits saved.
 */
export function isProgramDayCustomized(
  programId: string,
  programDayId: string,
  customProgramDays?: Record<string, ProgramDay>
): boolean {
  return Boolean(customProgramDays?.[makeProgramDayKey(programId, programDayId)]);
}

/**
 * Unified draft builder used by Home, Workout Planner, and Trainer so every launch
 * passes the exact same exercise IDs, order, sets, reps, and rest intervals.
 */
export function buildSyncedTrainerDraft(
  program: WorkoutProgram,
  day: ProgramDay,
  profile?: Pick<UserProfile, 'experience' | 'primaryGoal'>
) {
  const seen = new Set<string>();
  const exerciseIds: string[] = [];
  const targetRepsByEx: Record<string, string> = {};
  const targetSetsByEx: Record<string, number> = {};
  const restSecByEx: Record<string, number> = {};

  for (const rawSlot of day.slots) {
    if (!getExerciseById(rawSlot.exerciseId) || seen.has(rawSlot.exerciseId)) continue;
    const slot = adaptSlotForProfile(rawSlot, profile);
    seen.add(slot.exerciseId);
    exerciseIds.push(slot.exerciseId);
    targetRepsByEx[slot.exerciseId] = slot.reps;
    targetSetsByEx[slot.exerciseId] = slot.sets;
    restSecByEx[slot.exerciseId] = slot.restSec;
  }

  return {
    programId: program.id,
    programDayId: day.id,
    title: day.title,
    exerciseIds,
    targetRepsByEx,
    targetSetsByEx,
    restSecByEx,
  };
}

/**
 * Formats an exercise's previous completed reps into a clean breakdown like "12, 12, 10, 8".
 */
export function formatPreviousRepsList(snapshot: LastSessionSnapshot | null): string {
  if (!snapshot || !snapshot.record?.setDetails?.length) return '—';
  return snapshot.record.setDetails.map((s) => s.reps).join(', ');
}

export interface SafeOverloadResult extends OverloadRecommendation {
  holdReason?: 'recovery' | 'pain' | 'incomplete_reps' | null;
  weightIncreased: boolean;
}

/**
 * Smart weekly overload guard:
 * Retrieves previous training records and only recommends increasing weight when
 * BOTH previous performance (hit rep target) AND recovery (no pain, good/great recovery) justify it.
 */
export function computeSafeOverloadRecommendation(
  exercise: Exercise,
  targetReps: string,
  sessions: WorkoutSession[],
  hypertrophyMode: boolean,
  currentRecovery: 'poor' | 'fair' | 'good' | 'great' = 'good'
): SafeOverloadResult {
  const base = getOverloadRecommendation(exercise, targetReps, sessions, hypertrophyMode);

  // Locate most recent session that actually logged this exercise
  const lastLogged = sessions.find((s) =>
    s.exercises.some((e) => e.exerciseId === exercise.id && e.sets.some((st) => st.completed))
  );
  const lastEntry = lastLogged?.exercises.find((e) => e.exerciseId === exercise.id);

  if (!lastEntry || !lastLogged) {
    return { ...base, holdReason: null, weightIncreased: false };
  }

  const lastWorkingSets = lastEntry.sets.filter((st) => st.completed && !st.isWarmup);
  const lastTopWeight = lastWorkingSets.reduce((m, s) => Math.max(m, s.weightKg), 0);
  const lastHadPain = Boolean(lastEntry.painReported);
  const lastPoorRecovery =
    lastEntry.recoveryRating === 'poor' ||
    lastEntry.recoveryRating === 'fair' ||
    lastLogged.overallRecovery === 'poor' ||
    currentRecovery === 'poor' ||
    currentRecovery === 'fair';

  if (lastHadPain) {
    return {
      ...base,
      action: 'deload',
      suggestedWeightKg: Math.max(0, Math.round(lastTopWeight * 0.9 * 2) / 2),
      headline: 'Hold / Reduce Load (Pain Logged)',
      reason: 'Last session reported discomfort on this movement. Maintain clean form at a lighter load before adding weight.',
      holdReason: 'pain',
      weightIncreased: false,
    };
  }

  if (lastPoorRecovery && base.suggestedWeightKg > lastTopWeight && lastTopWeight > 0) {
    return {
      ...base,
      action: 'hold',
      suggestedWeightKg: lastTopWeight,
      headline: 'Maintain Previous Weight (Recovery)',
      reason: 'Recovery was rated fair or poor. Keep weight steady and focus on crisp technique rather than forcing an increase.',
      holdReason: 'recovery',
      weightIncreased: false,
    };
  }

  // Only suggest upward progression if user actually reached top of target rep range on average
  const range = parseTargetRepRange(targetReps);
  const avgReps = lastWorkingSets.length
    ? lastWorkingSets.reduce((sum, s) => sum + s.reps, 0) / lastWorkingSets.length
    : 0;
  if (lastTopWeight > 0 && base.suggestedWeightKg > lastTopWeight && avgReps < range.max) {
    return {
      ...base,
      action: 'hold',
      suggestedWeightKg: lastTopWeight,
      suggestedReps: `${Math.min(range.max, Math.round(avgReps) + 1)}`,
      headline: 'Match Weight · Build Reps First',
      reason: `Last session averaged ${Math.round(avgReps)} reps (target ${range.min}-${range.max}). Add reps before increasing weight.`,
      holdReason: 'incomplete_reps',
      weightIncreased: false,
    };
  }

  return {
    ...base,
    holdReason: null,
    weightIncreased: lastTopWeight > 0 && base.suggestedWeightKg > lastTopWeight,
  };
}

export interface PlanCompletionRowInput {
  exerciseId: string;
  sets: CompletedSet[];
  skipped?: boolean;
}

export interface PlanCompletionSummary {
  planned: number;
  completed: number;
  skipped: number;
  remaining: number;
  completionPct: number;
}

/**
 * Computes plan completion strictly from explicit user confirmation.
 * An exercise is ONLY marked completed when at least 1 set has completed === true.
 */
export function computePlanCompletion(rows: PlanCompletionRowInput[]): PlanCompletionSummary {
  const planned = rows.length;
  let completed = 0;
  let skipped = 0;

  for (const r of rows) {
    const hasConfirmedSet = r.sets.some((s) => s.completed);
    if (hasConfirmedSet) {
      completed += 1;
    } else if (r.skipped) {
      skipped += 1;
    }
  }

  const remaining = Math.max(0, planned - completed - skipped);
  const completionPct = planned > 0 ? Math.round((completed / planned) * 100) : 0;
  return { planned, completed, skipped, remaining, completionPct };
}

/**
 * Sanitizes slots when saving an edited future workout plan day.
 * Removes invalid or duplicate exercise IDs and clamps sets/rest safely.
 */
export function sanitizePlanSlots(slots: ProgramExerciseSlot[]): ProgramExerciseSlot[] {
  const seen = new Set<string>();
  const out: ProgramExerciseSlot[] = [];
  for (const s of slots) {
    if (!getExerciseById(s.exerciseId) || seen.has(s.exerciseId)) continue;
    seen.add(s.exerciseId);
    out.push({
      ...s,
      sets: Math.max(1, Math.min(12, Math.round(Number(s.sets) || 3))),
      reps: (s.reps || '8-12').trim() || '8-12',
      restSec: Math.max(0, Math.min(600, Math.round(Number(s.restSec) || 60))),
      intensityRir: Math.max(0, Math.min(5, Math.round(Number(s.intensityRir) || 2))),
    });
  }
  return out;
}

export interface WeeklyVolumeGuardResult {
  totalPlannedLiftSets: number;
  setsByMuscle: Record<string, number>;
  overLimitMuscles: string[];
  poorRecoveryRecent: boolean;
  status: 'optimal' | 'caution' | 'high';
  headline: string;
  detail: string;
}

/**
 * Evaluates weekly resistance volume per muscle group plus recent recovery ratings
 * to keep fat-loss training productive without excessive fatigue.
 */
export function getWeeklyVolumeGuard(db: DatabaseState): WeeklyVolumeGuardResult {
  const program = getEffectiveProgram(db.settings.activeProgramId, db.customProgramDays);
  const setsByMuscle: Record<string, number> = {};
  let totalPlannedLiftSets = 0;

  for (const day of program.days) {
    if (day.isRecovery) continue;
    for (const rawSlot of day.slots) {
      const ex = getExerciseById(rawSlot.exerciseId);
      if (!ex || isCardioOrMobilityExercise(ex)) continue;
      const slot = adaptSlotForProfile(rawSlot, db.profile);
      totalPlannedLiftSets += slot.sets;
      const muscle: MuscleGroup = ex.primaryMuscle;
      setsByMuscle[muscle] = (setsByMuscle[muscle] || 0) + slot.sets;
    }
  }

  const ceiling = db.profile.primaryGoal === 'fat_loss' ? 18 : 22;
  const overLimitMuscles = Object.entries(setsByMuscle)
    .filter(([, count]) => count > ceiling)
    .map(([m]) => m);

  const recentPoor = db.workoutSessions
    .slice(0, 3)
    .filter((s) => s.overallRecovery === 'poor').length;
  const poorRecoveryRecent = recentPoor >= 2;

  if (poorRecoveryRecent) {
    return {
      totalPlannedLiftSets,
      setsByMuscle,
      overLimitMuscles,
      poorRecoveryRecent: true,
      status: 'high',
      headline: 'Recovery Guard Active',
      detail: '2+ recent sessions rated poor recovery. Keep loads steady, reduce 1 set per lift if fatigued, and prioritize sleep & Sunday recovery.',
    };
  }

  if (overLimitMuscles.length > 0) {
    return {
      totalPlannedLiftSets,
      setsByMuscle,
      overLimitMuscles,
      poorRecoveryRecent: false,
      status: 'caution',
      headline: `Trim Volume: ${overLimitMuscles.join(', ')}`,
      detail: `Planned direct sets exceed ${ceiling}/week for a deficit cut. Stay at 1–2 RIR or remove 1 set on secondary movements.`,
    };
  }

  return {
    totalPlannedLiftSets,
    setsByMuscle,
    overLimitMuscles: [],
    poorRecoveryRecent: false,
    status: 'optimal',
    headline: 'Volume Balanced for Fat Loss',
    detail: `${totalPlannedLiftSets} weekly resistance sets scheduled across 6 days with Sunday recovery to preserve muscle cleanly.`,
  };
}

/**
 * Dashboard synchronization summary connecting Plan → Session → History → Next Plan.
 */
export function getSyncedDashboardSnapshot(db: DatabaseState) {
  const hasMatchedProgram = WORKOUT_PROGRAMS.some((p) => p.id === db.settings.activeProgramId);
  const activeProgram = getEffectiveProgram(db.settings.activeProgramId, db.customProgramDays);
  const calendarLocked = isCalendarLockedProgram(activeProgram);
  const dayIdx = activeProgram.days.length
    ? calendarLocked
      ? getTodayWeekdayMonIndex()
      : db.settings.activeProgramDayIndex % activeProgram.days.length
    : 0;
  const todayDay = activeProgram.days[dayIdx] || null;
  const nextIdx = activeProgram.days.length ? (dayIdx + 1) % activeProgram.days.length : 0;
  const nextScheduledDay = activeProgram.days[nextIdx] || null;

  const today = todayISO();
  const todaySessions = db.workoutSessions.filter(
    (s) => (s.finishedAt || s.startedAt || '').slice(0, 10) === today
  );
  const lastSession = db.workoutSessions[0] || null;

  return {
    hasMatchedProgram,
    activeProgram,
    calendarLocked,
    todayDayIndex: dayIdx,
    todayDay,
    nextScheduledDay,
    todaySessions,
    lastSession,
    isTodayCompleted: todaySessions.length > 0,
  };
}
