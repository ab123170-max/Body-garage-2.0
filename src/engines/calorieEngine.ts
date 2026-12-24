import {
  ActivityRecord,
  AthleteCategory,
  AthletePerformanceLevel,
  CalorieCategory,
  CalorieConfidenceLabel,
  CalorieRecord,
  CoreTrainerLog,
  DatabaseState,
  PerformanceRecord,
  RecoveryRecord,
  RunningSession,
  WeeklyAnalyticsRecord,
  WorkoutSession,
} from '../types/fitness';
import { getExerciseById } from '../data/exercises';
import { calculateBMR, lastNDaysISO, todayISO } from './science';

/* ============================================================================
 * 1. CENTRALIZED EXERCISE-SPECIFIC MET DATABASE (Compendium-aligned estimates)
 * Formula: MET × 3.5 × Body Weight (kg) ÷ 200 × Duration (minutes)
 * ============================================================================ */

export interface ExerciseMetSpec {
  id: string;
  name: string;
  category: CalorieCategory;
  baseMet: number;
  method: 'met_duration' | 'strength_active_rest' | 'distance_weight';
  confidence: CalorieConfidenceLabel;
  intensityHint: string;
  keywords: string[];
}

export const ATHLETE_CATEGORIES: { id: AthleteCategory; label: string; focus: string }[] = [
  { id: 'fat_loss', label: 'Fat Loss', focus: 'Preserve lean mass with sustainable caloric balance' },
  { id: 'aesthetic_bodybuilding', label: 'Aesthetic Bodybuilding', focus: 'Balanced proportions & hypertrophy volume' },
  { id: 'muscle_building', label: 'Muscle Building', focus: 'Progressive overload & clean recovery surplus' },
  { id: 'endurance_training', label: 'Endurance Training', focus: 'Aerobic base, stamina & efficient pacing' },
  { id: 'army_preparation', label: 'Army Preparation', focus: 'Running endurance, calisthenics & load resilience' },
  { id: 'police_preparation', label: 'Police Preparation', focus: 'Sprint speed, agility & bodyweight strength' },
  { id: 'general_fitness', label: 'General Fitness', focus: 'Consistent strength, mobility & heart health' },
  { id: 'professional_athletic', label: 'Professional Athletic Training', focus: 'Periodized power, speed & fatigue management' },
];

export const EXERCISE_MET_CATALOG: ExerciseMetSpec[] = [
  // CARDIO
  { id: 'walking', name: 'Walking', category: 'walking', baseMet: 3.5, method: 'met_duration', confidence: 'Estimate (High)', intensityHint: 'Brisk ~5 km/h', keywords: ['walk', 'treadmill walk', 'steps'] },
  { id: 'jogging', name: 'Jogging', category: 'cardio', baseMet: 7.0, method: 'distance_weight', confidence: 'Estimate (High)', intensityHint: 'Easy pace ~7.5 km/h', keywords: ['jog'] },
  { id: 'running', name: 'Running', category: 'cardio', baseMet: 9.8, method: 'distance_weight', confidence: 'Estimate (High)', intensityHint: 'Steady ~9.7 km/h', keywords: ['run', 'running'] },
  { id: 'sprinting', name: 'Sprinting', category: 'cardio', baseMet: 14.5, method: 'met_duration', confidence: 'Estimate (Moderate)', intensityHint: 'Max effort intervals', keywords: ['sprint'] },
  { id: 'cycling', name: 'Cycling', category: 'cardio', baseMet: 7.5, method: 'met_duration', confidence: 'Estimate (Moderate)', intensityHint: 'Moderate effort', keywords: ['cycle', 'cycling', 'bike'] },
  { id: 'swimming', name: 'Swimming', category: 'cardio', baseMet: 8.3, method: 'met_duration', confidence: 'Estimate (Moderate)', intensityHint: 'Freestyle moderate', keywords: ['swim'] },
  { id: 'jump_rope', name: 'Jump Rope', category: 'cardio', baseMet: 11.8, method: 'met_duration', confidence: 'Estimate (Moderate)', intensityHint: 'Continuous skip', keywords: ['jump rope', 'skipping'] },
  { id: 'stair_climbing', name: 'Stair Climbing', category: 'cardio', baseMet: 8.8, method: 'met_duration', confidence: 'Estimate (Moderate)', intensityHint: 'Steady pace stairs', keywords: ['stair'] },

  // STRENGTH TRAINING
  { id: 'bench_press', name: 'Bench Press', category: 'strength', baseMet: 5.5, method: 'strength_active_rest', confidence: 'Estimate (Moderate)', intensityHint: 'Compound chest press', keywords: ['bench press', 'chest press'] },
  { id: 'dumbbell_curls', name: 'Dumbbell Curls', category: 'strength', baseMet: 3.8, method: 'strength_active_rest', confidence: 'Estimate (Low)', intensityHint: 'Isolation arm flexion', keywords: ['bicep curl', 'dumbbell curl', 'incline curl', 'barbell curl'] },
  { id: 'hammer_curls', name: 'Hammer Curls', category: 'strength', baseMet: 3.8, method: 'strength_active_rest', confidence: 'Estimate (Low)', intensityHint: 'Isolation neutral curl', keywords: ['hammer curl'] },
  { id: 'squats', name: 'Squats', category: 'strength', baseMet: 6.5, method: 'strength_active_rest', confidence: 'Estimate (Moderate)', intensityHint: 'Heavy compound lower body', keywords: ['squat'] },
  { id: 'deadlifts', name: 'Deadlifts', category: 'strength', baseMet: 6.8, method: 'strength_active_rest', confidence: 'Estimate (Moderate)', intensityHint: 'Full-body posterior chain', keywords: ['deadlift', 'rdl'] },
  { id: 'shoulder_press', name: 'Shoulder Press', category: 'strength', baseMet: 5.0, method: 'strength_active_rest', confidence: 'Estimate (Moderate)', intensityHint: 'Overhead press', keywords: ['shoulder press', 'overhead press'] },
  { id: 'lat_pulldown', name: 'Lat Pulldown', category: 'strength', baseMet: 4.8, method: 'strength_active_rest', confidence: 'Estimate (Moderate)', intensityHint: 'Vertical pull machine', keywords: ['lat pulldown', 'pulldown'] },
  { id: 'pullups', name: 'Pull-Ups', category: 'strength', baseMet: 6.2, method: 'strength_active_rest', confidence: 'Estimate (Moderate)', intensityHint: 'High-effort bodyweight pull', keywords: ['pull-up', 'pullup'] },
  { id: 'chinups', name: 'Chin-Ups', category: 'strength', baseMet: 6.2, method: 'strength_active_rest', confidence: 'Estimate (Moderate)', intensityHint: 'Supinated bodyweight pull', keywords: ['chin-up', 'chinup'] },
  { id: 'pushups', name: 'Push-Ups', category: 'strength', baseMet: 5.0, method: 'strength_active_rest', confidence: 'Estimate (Moderate)', intensityHint: 'Bodyweight pressing', keywords: ['push-up', 'pushup'] },
  { id: 'dips', name: 'Dips', category: 'strength', baseMet: 5.8, method: 'strength_active_rest', confidence: 'Estimate (Moderate)', intensityHint: 'Parallel bar press', keywords: ['dip'] },

  // CORE TRAINING
  { id: 'plank', name: 'Plank', category: 'core', baseMet: 3.3, method: 'met_duration', confidence: 'Estimate (Low)', intensityHint: 'Isometric core brace', keywords: ['forearm plank', 'standard plank', 'knee plank', 'plank'] },
  { id: 'side_plank', name: 'Side Plank', category: 'core', baseMet: 3.5, method: 'met_duration', confidence: 'Estimate (Low)', intensityHint: 'Lateral core brace', keywords: ['side plank'] },
  { id: 'situps', name: 'Sit-Ups', category: 'core', baseMet: 4.2, method: 'strength_active_rest', confidence: 'Estimate (Low)', intensityHint: 'Dynamic trunk flexion', keywords: ['sit-up', 'situp'] },
  { id: 'crunches', name: 'Crunches', category: 'core', baseMet: 3.8, method: 'strength_active_rest', confidence: 'Estimate (Low)', intensityHint: 'Abdominal isolation', keywords: ['crunch'] },
  { id: 'leg_raises', name: 'Leg Raises', category: 'core', baseMet: 4.0, method: 'strength_active_rest', confidence: 'Estimate (Low)', intensityHint: 'Lower abdominal raise', keywords: ['leg raise'] },

  // FUNCTIONAL TRAINING
  { id: 'burpees', name: 'Burpees', category: 'functional', baseMet: 10.0, method: 'met_duration', confidence: 'Estimate (Moderate)', intensityHint: 'Explosive full body', keywords: ['burpee'] },
  { id: 'hiit', name: 'HIIT', category: 'functional', baseMet: 10.5, method: 'met_duration', confidence: 'Estimate (Moderate)', intensityHint: 'High-intensity intervals', keywords: ['hiit', 'conditioning'] },
  { id: 'mountain_climbers', name: 'Mountain Climbers', category: 'functional', baseMet: 8.5, method: 'met_duration', confidence: 'Estimate (Moderate)', intensityHint: 'Dynamic core & cardio', keywords: ['mountain climber'] },
  { id: 'jump_squats', name: 'Jump Squats', category: 'functional', baseMet: 9.0, method: 'met_duration', confidence: 'Estimate (Moderate)', intensityHint: 'Plyometric lower body', keywords: ['jump squat'] },
  { id: 'lunges', name: 'Lunges', category: 'functional', baseMet: 5.5, method: 'strength_active_rest', confidence: 'Estimate (Moderate)', intensityHint: 'Unilateral lower body', keywords: ['lunge'] },
];

export function matchExerciseMetSpec(exerciseNameOrId: string): ExerciseMetSpec {
  const lower = exerciseNameOrId.toLowerCase();
  const exact = EXERCISE_MET_CATALOG.find((s) => s.id === lower || s.name.toLowerCase() === lower);
  if (exact) return exact;
  // Prefer longest keyword match so "side plank" beats "plank" and "hammer curl" beats "curl"
  let best: ExerciseMetSpec | null = null;
  let bestLen = 0;
  for (const spec of EXERCISE_MET_CATALOG) {
    for (const kw of spec.keywords) {
      if (lower.includes(kw) && kw.length > bestLen) {
        best = spec;
        bestLen = kw.length;
      }
    }
  }
  if (best) return best;
  // Safe conservative default for general resistance training
  return {
    id: 'general_strength',
    name: exerciseNameOrId,
    category: 'strength',
    baseMet: 4.5,
    method: 'strength_active_rest',
    confidence: 'Estimate (Low)',
    intensityHint: 'General resistance exercise',
    keywords: [],
  };
}

/**
 * Exact standard metabolic formula:
 * kcal = MET × 3.5 × Body Weight (kg) ÷ 200 × Duration (minutes)
 */
export function calculateMetCalories(met: number, weightKg: number, durationMinutes: number): number {
  const safeMet = Math.max(1.0, met);
  const safeWeight = Math.max(30, weightKg);
  const safeMin = Math.max(0, durationMinutes);
  return Math.round(((safeMet * 3.5 * safeWeight) / 200) * safeMin);
}

export interface CalorieEstimateResult {
  calories: number;
  metUsed: number;
  effectiveMinutes: number;
  activeMinutes: number;
  restMinutes: number;
  confidence: CalorieConfidenceLabel;
  formulaNote: string;
}

/**
 * Exercise-specific calorie calculator accounting for:
 * - Active duration vs rest intervals (strength training)
 * - Intensity factor (RPE 6–10 or low/moderate/high)
 * - Distance-based override for running/jogging when distance is known (~1.036 kcal/kg/km blended cleanly)
 */
export function estimateExerciseCalories(params: {
  exerciseOrId: string;
  bodyWeightKg: number;
  durationMinutes: number;
  restMinutes?: number;
  intensityRpe?: number; // 6–10
  distanceKm?: number;
}): CalorieEstimateResult {
  const spec = matchExerciseMetSpec(params.exerciseOrId);
  const totalMin = Math.max(0, params.durationMinutes);
  const restMin = Math.max(0, Math.min(totalMin * 0.85, params.restMinutes ?? 0));
  const activeMin = Math.max(0, totalMin - restMin);
  const rpe = params.intensityRpe ?? 7.5;
  const intensityMultiplier = Math.max(0.85, Math.min(1.22, 1 + (rpe - 7.5) * 0.06));

  if (spec.method === 'distance_weight' && params.distanceKm && params.distanceKm > 0.05) {
    // Distance-based running estimate (Margaria/ACSM aligned: ~1.036 kcal per kg per km)
    const speedKmh = totalMin > 0 ? params.distanceKm / (totalMin / 60) : 9.5;
    const speedMet =
      speedKmh >= 14 ? 14.5 : speedKmh >= 12 ? 11.8 : speedKmh >= 10 ? 9.8 : speedKmh >= 8 ? 8.3 : 7.0;
    const kcal = Math.round(params.distanceKm * Math.max(30, params.bodyWeightKg) * 1.036);
    return {
      calories: kcal,
      metUsed: speedMet,
      effectiveMinutes: Number(totalMin.toFixed(1)),
      activeMinutes: Number(totalMin.toFixed(1)),
      restMinutes: 0,
      confidence: 'Estimate (High)',
      formulaNote: `Distance-based: ${params.distanceKm.toFixed(2)} km × ${params.bodyWeightKg} kg × 1.036 (avg ~${speedKmh.toFixed(1)} km/h, MET ~${speedMet})`,
    };
  }

  if (spec.method === 'strength_active_rest') {
    // Account for active set MET AND elevated recovery/EPOC rest MET (~2.1) instead of reps alone
    const activeMet = Number((spec.baseMet * intensityMultiplier).toFixed(2));
    const restMet = 2.1;
    const activeKcal = calculateMetCalories(activeMet, params.bodyWeightKg, activeMin);
    const restKcal = calculateMetCalories(restMet, params.bodyWeightKg, restMin);
    const total = activeKcal + restKcal;
    const blendedMet = totalMin > 0 ? Number(((activeMet * activeMin + restMet * restMin) / totalMin).toFixed(2)) : activeMet;
    return {
      calories: total,
      metUsed: blendedMet,
      effectiveMinutes: Number(totalMin.toFixed(1)),
      activeMinutes: Number(activeMin.toFixed(1)),
      restMinutes: Number(restMin.toFixed(1)),
      confidence: spec.confidence,
      formulaNote: `Active (${activeMet} MET × ${activeMin.toFixed(1)}m) + Rest (${restMet} MET × ${restMin.toFixed(1)}m) @ ${params.bodyWeightKg} kg`,
    };
  }

  // Standard MET formula: MET × 3.5 × Weight ÷ 200 × Duration
  const adjMet = Number((spec.baseMet * intensityMultiplier).toFixed(2));
  const kcal = calculateMetCalories(adjMet, params.bodyWeightKg, totalMin);
  return {
    calories: kcal,
    metUsed: adjMet,
    effectiveMinutes: Number(totalMin.toFixed(1)),
    activeMinutes: Number(totalMin.toFixed(1)),
    restMinutes: 0,
    confidence: spec.confidence,
    formulaNote: `${adjMet} MET × 3.5 × ${params.bodyWeightKg} kg ÷ 200 × ${totalMin.toFixed(1)} min`,
  };
}

/**
 * Computes accurate calories for a full logged WorkoutSession using its exercises,
 * actual duration, estimated rest vs active work ratio, and average RPE/RIR intensity.
 */
export function calculateWorkoutSessionCalories(
  session: WorkoutSession,
  bodyWeightKg: number
): CalorieRecord {
  const totalMin = Math.max(1, session.durationSec / 60);
  const completedSets = session.exercises.flatMap((e) => e.sets.filter((s) => s.completed));
  const setCount = Math.max(1, completedSets.length);
  // Estimate ~42s active lifting per set; remaining duration counts as rest/transition intervals
  const estActiveMin = Math.min(totalMin * 0.65, (setCount * 42) / 60);
  const estRestMin = Math.max(0, totalMin - estActiveMin);

  // Average RPE from recorded RIR
  const avgRir =
    completedSets.length > 0
      ? completedSets.reduce((sum, st) => sum + (st.rir ?? 2), 0) / completedSets.length
      : 2;
  const avgRpe = Math.max(6, Math.min(10, 10 - avgRir));

  // Weighted average MET across the exercises actually performed in the session
  let metWeightSum = 0;
  let setsAccum = 0;
  for (const ex of session.exercises) {
    const meta = getExerciseById(ex.exerciseId);
    const spec = matchExerciseMetSpec(meta?.name || ex.exerciseId);
    const count = Math.max(1, ex.sets.filter((s) => s.completed).length);
    metWeightSum += spec.baseMet * count;
    setsAccum += count;
  }
  const avgBaseMet = setsAccum > 0 ? metWeightSum / setsAccum : 5.0;
  const intensityMultiplier = Math.max(0.88, Math.min(1.2, 1 + (avgRpe - 7.5) * 0.05));
  const activeMet = Number((avgBaseMet * intensityMultiplier).toFixed(2));
  const restMet = 2.1;

  const activeKcal = calculateMetCalories(activeMet, bodyWeightKg, estActiveMin);
  const restKcal = calculateMetCalories(restMet, bodyWeightKg, estRestMin);
  const totalKcal = activeKcal + restKcal;
  const blendedMet = Number(((activeMet * estActiveMin + restMet * estRestMin) / totalMin).toFixed(2));

  return {
    id: `cal_ws_${session.id}`,
    date: session.finishedAt.slice(0, 10),
    timestamp: session.finishedAt,
    sourceType: 'workout_session',
    sourceId: session.id,
    label: session.title,
    category: 'strength',
    durationSec: session.durationSec,
    activeDurationSec: Math.round(estActiveMin * 60),
    restDurationSec: Math.round(estRestMin * 60),
    metUsed: blendedMet,
    bodyWeightKgUsed: bodyWeightKg,
    caloriesBurned: totalKcal,
    confidence: 'Estimate (Moderate)',
    formulaNote: `Active (${activeMet} MET × ${estActiveMin.toFixed(1)}m) + Rest (${restMet} MET × ${estRestMin.toFixed(1)}m) @ ${bodyWeightKg} kg`,
    dedupKey: `ws:${session.id}`,
  };
}

/**
 * Checks whether a new running session overlaps with an existing GPS or manual run
 * to prevent double-counting calories.
 */
export function isDuplicateRunningSession(
  existing: RunningSession[],
  candidate: { date: string; distanceKm: number; durationSec: number; source: 'gps' | 'manual' }
): RunningSession | null {
  for (const run of existing) {
    if (run.date !== candidate.date) continue;
    const distDiff = Math.abs(run.distanceKm - candidate.distanceKm);
    const durDiff = Math.abs(run.durationSec - candidate.durationSec);
    // Same day, within 150m distance and 90s duration -> likely duplicate log
    if (distDiff <= 0.15 && durDiff <= 90) {
      return run;
    }
  }
  return null;
}

/**
 * Haversine distance in km between two GPS coordinates
 */
export function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/* ============================================================================
 * 2. DAILY CALORIE SUMMARY (DEDUPLICATED — NEVER DOUBLE-COUNTS ACTIVE CALS!)
 * ============================================================================ */

export interface DailyCalorieSummary {
  date: string;
  restingCaloriesBMR: number;
  strengthCalories: number;
  cardioCalories: number;
  walkingCalories: number;
  coreCalories: number;
  functionalCalories: number;
  totalActiveCalories: number;
  totalDailyExpenditure: number; // Strictly BMR + totalActiveCalories (no double-count)
  totalWorkoutDurationMin: number;
  exercisesLoggedCount: number;
  sources: CalorieRecord[];
}

export function buildAllCalorieRecords(db: DatabaseState): CalorieRecord[] {
  const weightKg = db.profile.currentWeightKg;
  const seenKeys = new Set<string>();
  const records: CalorieRecord[] = [];

  const pushUnique = (rec: CalorieRecord) => {
    const key = rec.dedupKey || `${rec.sourceType}:${rec.sourceId}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    records.push(rec);
  };

  // 1. Persisted manual/explicit CalorieRecords first
  for (const r of db.calorieRecords) {
    pushUnique(r);
  }

  // 2. Strength workout sessions (auto-recomputed with current weight if not explicitly stored)
  for (const ws of db.workoutSessions) {
    pushUnique(calculateWorkoutSessionCalories(ws, weightKg));
  }

  // 3. Dedicated RunningSessions (GPS prioritized over manual duplicates via date/distance/duration window)
  const sortedRuns = [...db.runningSessions].sort((a, b) => (a.source === 'gps' ? -1 : 1));
  const acceptedRunWindows: { date: string; distanceKm: number; durationSec: number }[] = [];
  for (const run of sortedRuns) {
    const overlaps = acceptedRunWindows.some(
      (w) =>
        w.date === run.date &&
        Math.abs(w.distanceKm - run.distanceKm) <= 0.15 &&
        Math.abs(w.durationSec - run.durationSec) <= 90
    );
    if (overlaps) continue;
    acceptedRunWindows.push({ date: run.date, distanceKm: run.distanceKm, durationSec: run.durationSec });
    const est = estimateExerciseCalories({
      exerciseOrId: 'running',
      bodyWeightKg: weightKg,
      durationMinutes: run.durationSec / 60,
      distanceKm: run.distanceKm,
    });
    pushUnique({
      id: `cal_run_${run.id}`,
      date: run.date,
      timestamp: run.finishedAt,
      sourceType: 'running_session',
      sourceId: run.id,
      label: `Run (${run.distanceKm.toFixed(2)} km · ${run.source.toUpperCase()})`,
      category: 'cardio',
      durationSec: run.durationSec,
      metUsed: est.metUsed,
      bodyWeightKgUsed: weightKg,
      caloriesBurned: est.calories,
      confidence: est.confidence,
      formulaNote: est.formulaNote,
      dedupKey: `run:${run.id}`,
    });
  }

  // 4. Legacy ActivityRecords (skip Running if an overlapping RunningSession already counted that day!)
  for (const act of db.activityRecords) {
    if (act.modality === 'Running') {
      const overlapsRun = acceptedRunWindows.some(
        (w) =>
          w.date === act.date &&
          Math.abs(w.distanceKm - act.distanceKm) <= 0.25 &&
          Math.abs(w.durationSec - act.durationSec) <= 180
      );
      if (overlapsRun) continue;
    }
    const category: CalorieCategory = act.modality === 'Walking' || act.modality === 'Steps' ? 'walking' : 'cardio';
    const est = estimateExerciseCalories({
      exerciseOrId: act.modality === 'Steps' ? 'walking' : act.modality,
      bodyWeightKg: weightKg,
      durationMinutes: act.durationSec / 60,
      distanceKm: act.distanceKm > 0 ? act.distanceKm : undefined,
    });
    pushUnique({
      id: `cal_act_${act.id}`,
      date: act.date,
      timestamp: act.timestamp,
      sourceType: 'activity_record',
      sourceId: act.id,
      label: `${act.modality} (${Math.round(act.durationSec / 60)} min)`,
      category,
      durationSec: act.durationSec,
      metUsed: est.metUsed,
      bodyWeightKgUsed: weightKg,
      caloriesBurned: est.calories > 0 ? est.calories : act.estimatedCalories,
      confidence: est.confidence,
      formulaNote: est.formulaNote,
      dedupKey: `act:${act.id}`,
    });
  }

  // 5. Core Trainer logs (estimate total active time conservatively)
  for (const log of db.coreTrainerLogs) {
    const estDurationSec =
      log.mode === 'time'
        ? Math.max(20, log.durationSec * Math.max(1, log.setsCompleted))
        : Math.max(30, log.repsCompleted * 2.5 + Math.max(0, log.setsCompleted - 1) * 30);
    const est = estimateExerciseCalories({
      exerciseOrId: log.variationName || log.trainerId,
      bodyWeightKg: weightKg,
      durationMinutes: estDurationSec / 60,
      restMinutes: log.setsCompleted > 1 ? ((log.setsCompleted - 1) * 20) / 60 : 0,
    });
    pushUnique({
      id: `cal_core_${log.id}`,
      date: log.date,
      timestamp: log.timestamp,
      sourceType: 'core_log',
      sourceId: log.id,
      label: `${log.variationName}`,
      category: 'core',
      durationSec: Math.round(estDurationSec),
      metUsed: est.metUsed,
      bodyWeightKgUsed: weightKg,
      caloriesBurned: est.calories,
      confidence: est.confidence,
      formulaNote: est.formulaNote,
      dedupKey: `core:${log.id}`,
    });
  }

  return records.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

export function getDailyCalorieSummary(db: DatabaseState, dateISO = todayISO()): DailyCalorieSummary {
  const bmr = calculateBMR(
    db.profile.currentWeightKg,
    db.profile.heightCm,
    db.profile.age,
    db.profile.gender
  );
  const all = buildAllCalorieRecords(db).filter((r) => r.date === dateISO);

  let strengthCalories = 0;
  let cardioCalories = 0;
  let walkingCalories = 0;
  let coreCalories = 0;
  let functionalCalories = 0;
  let totalSec = 0;

  for (const r of all) {
    totalSec += r.durationSec;
    if (r.category === 'strength') strengthCalories += r.caloriesBurned;
    else if (r.category === 'cardio') cardioCalories += r.caloriesBurned;
    else if (r.category === 'walking') walkingCalories += r.caloriesBurned;
    else if (r.category === 'core') coreCalories += r.caloriesBurned;
    else if (r.category === 'functional') functionalCalories += r.caloriesBurned;
  }

  const totalActiveCalories =
    strengthCalories + cardioCalories + walkingCalories + coreCalories + functionalCalories;

  // Strictly BMR + deduplicated Active Calories (never double-counts activity multipliers!)
  const totalDailyExpenditure = bmr + totalActiveCalories;

  return {
    date: dateISO,
    restingCaloriesBMR: bmr,
    strengthCalories,
    cardioCalories,
    walkingCalories,
    coreCalories,
    functionalCalories,
    totalActiveCalories,
    totalDailyExpenditure,
    totalWorkoutDurationMin: Math.round(totalSec / 60),
    exercisesLoggedCount: all.length,
    sources: all,
  };
}

/* ============================================================================
 * 3. ATHLETE PERFORMANCE LEVEL (NEVER CLASSIFIED BY CALORIES ALONE)
 * ============================================================================ */

export function evaluateAthletePerformance(db: DatabaseState): PerformanceRecord {
  const bw = Math.max(40, db.profile.currentWeightKg);
  const str = db.adaptiveAssessment.strength;

  // 1. Strength progression score (relative strength benchmarks + logged PRs)
  const benchRatio = (str.benchPressKg || 0) / bw;
  const squatRatio = (str.squatKg || 0) / bw;
  const pushupPts = Math.min(25, ((str.pushupMax || 0) / 45) * 25);
  const pullupPts = Math.min(25, ((str.pullupMax || 0) / 15) * 25);
  const liftPts = Math.min(50, ((benchRatio / 1.25) * 25) + ((squatRatio / 1.75) * 25));
  const prBonus = Math.min(10, db.workoutSessions.reduce((s, w) => s + w.prsAchieved.length, 0) * 2);
  const strengthScore = Math.round(Math.min(100, pushupPts + pullupPts + liftPts + prBonus));

  // 2. Endurance score (plank + active sessions + weekly duration)
  const plankPts = Math.min(40, ((str.plankSec || 0) / 180) * 40);
  const day30Ms = 30 * 86400_000;
  const now = Date.now();
  const active30d =
    db.workoutSessions.filter((w) => now - new Date(w.finishedAt).getTime() <= day30Ms).length +
    db.runningSessions.filter((r) => now - new Date(r.finishedAt).getTime() <= day30Ms).length +
    db.activityRecords.filter((a) => now - new Date(a.timestamp).getTime() <= day30Ms).length;
  const enduranceScore = Math.round(Math.min(100, plankPts + Math.min(60, active30d * 4)));

  // 3. Running performance score (actual pace & distance logged)
  const runs = [...db.runningSessions].sort((a, b) => b.avgSpeedKmh - a.avgSpeedKmh);
  const bestSpeed = runs.length > 0 ? runs[0].avgSpeedKmh : 0;
  const totalKm30d = runs
    .filter((r) => now - new Date(r.finishedAt).getTime() <= day30Ms)
    .reduce((sum, r) => sum + r.distanceKm, 0);
  const runningScore =
    runs.length > 0
      ? Math.round(Math.min(100, (Math.min(15, bestSpeed) / 15) * 65 + Math.min(35, totalKm30d * 0.9)))
      : str.run1600Sec > 0
      ? Math.round(Math.min(100, (360 / Math.max(280, str.run1600Sec)) * 75))
      : 0;

  // 4. Consistency score (weekly + monthly adherence)
  const weeklyTarget = Math.max(1, db.adaptiveAssessment.daysPerWeek || 4);
  const sessions7d = db.workoutSessions.filter((w) => now - new Date(w.finishedAt).getTime() <= 7 * 86400_000).length;
  const sessions30d = db.workoutSessions.filter((w) => now - new Date(w.finishedAt).getTime() <= day30Ms).length;
  const consistencyScore = Math.round(
    Math.min(100, (Math.min(1, sessions7d / weeklyTarget) * 0.5 + Math.min(1, sessions30d / (weeklyTarget * 4)) * 0.5) * 100)
  );

  // 5. Technique score (clean form ratio from feedback logs)
  const fb = db.exerciseFeedback.slice(0, 30);
  const techniqueScore =
    fb.length > 0
      ? Math.round((fb.filter((f) => f.techniqueClean && !f.painReported).length / fb.length) * 100)
      : 70; // Neutral baseline when no form feedback recorded yet

  // 6. Recovery discipline score
  const recovery = evaluateSmartRecovery(db);
  const recoveryScore = recovery.recoveryScore;

  // Weighted composite (EXPLICITLY ZERO calories in formula!)
  const overallScore = Math.round(
    strengthScore * 0.28 +
      enduranceScore * 0.16 +
      runningScore * 0.16 +
      consistencyScore * 0.2 +
      techniqueScore * 0.1 +
      recoveryScore * 0.1
  );

  let level: AthletePerformanceLevel = 'Beginner';
  if (overallScore >= 82 && sessions30d >= 12 && runningScore >= 65 && strengthScore >= 70) {
    level = 'Professional';
  } else if (overallScore >= 62 && sessions30d >= 8) {
    level = 'Advanced';
  } else if (overallScore >= 38) {
    level = 'Intermediate';
  }

  return {
    id: `perf_${todayISO()}`,
    date: todayISO(),
    timestamp: new Date().toISOString(),
    level,
    overallScore,
    strengthScore,
    enduranceScore,
    runningScore,
    consistencyScore,
    techniqueScore,
    recoveryScore,
    strengthBasis:
      benchRatio > 0 || squatRatio > 0
        ? `Bench ${benchRatio.toFixed(2)}×BW · Squat ${squatRatio.toFixed(2)}×BW · ${str.pushupMax} push-ups`
        : `${str.pushupMax} push-ups · ${str.pullupMax} pull-ups (log barbell lifts to refine)`,
    runningBasis:
      runs.length > 0
        ? `Top avg speed ${bestSpeed.toFixed(1)} km/h · ${totalKm30d.toFixed(1)} km in 30d`
        : 'No GPS/manual runs recorded yet',
  };
}

/* ============================================================================
 * 4. SMART RECOVERY & OVERTRAINING MONITOR
 * ============================================================================ */

export function evaluateSmartRecovery(db: DatabaseState): RecoveryRecord {
  const today = todayISO();
  const now = Date.now();
  const day7Ms = 7 * 86400_000;

  // Build set of training dates from workouts + runs + core logs
  const trainDates = new Set<string>();
  for (const ws of db.workoutSessions) trainDates.add(ws.finishedAt.slice(0, 10));
  for (const r of db.runningSessions) trainDates.add(r.date);
  for (const a of db.activityRecords) if (a.modality !== 'Walking' && a.modality !== 'Steps') trainDates.add(a.date);

  // Consecutive workout days ending today or yesterday
  let consecutive = 0;
  for (let offset = 0; offset < 21; offset++) {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (trainDates.has(iso)) consecutive += 1;
    else if (offset === 0) continue; // Allow checking streak ending yesterday
    else break;
  }

  const recentWs = db.workoutSessions.filter((w) => now - new Date(w.finishedAt).getTime() <= day7Ms);
  const recentRuns = db.runningSessions.filter((r) => now - new Date(r.finishedAt).getTime() <= day7Ms);
  const sessionsLast7Days = recentWs.length + recentRuns.length;

  const avgSessionDurationMin =
    recentWs.length > 0
      ? Math.round(recentWs.reduce((s, w) => s + w.durationSec, 0) / recentWs.length / 60)
      : 0;

  const highIntensitySessions7d = recentWs.filter((w) => {
    const sets = w.exercises.flatMap((e) => e.sets);
    const avgRir = sets.length > 0 ? sets.reduce((sum, st) => sum + (st.rir ?? 2), 0) / sets.length : 2;
    return avgRir <= 1.2 || w.durationSec >= 75 * 60;
  }).length;

  const painFlags7d =
    db.exerciseFeedback.filter((f) => f.painReported && now - new Date(f.timestamp).getTime() <= day7Ms).length +
    recentWs.reduce((s, w) => s + w.exercises.filter((e) => e.painReported).length, 0);

  const highSorenessCount = Object.values(db.muscleSoreness).filter((m) => m.level >= 2).length;

  const warnings: string[] = [];
  let score = 95;

  if (painFlags7d > 0) {
    score -= Math.min(35, painFlags7d * 18);
    warnings.push(`${painFlags7d} pain flag${painFlags7d > 1 ? 's' : ''} logged in the past 7 days — never train through sharp pain.`);
  }
  if (consecutive >= 5) {
    score -= 22;
    warnings.push(`${consecutive} consecutive training days detected — central fatigue accumulates quickly without a rest day.`);
  } else if (consecutive >= 4) {
    score -= 10;
    warnings.push(`${consecutive} days trained in a row — schedule a lighter mobility or recovery day soon.`);
  }
  if (sessionsLast7Days >= 7) {
    score -= 15;
    warnings.push(`${sessionsLast7Days} sessions in the past 7 days — verify sleep, protein, and hydration before adding volume.`);
  }
  if (highIntensitySessions7d >= 4) {
    score -= 12;
    warnings.push(`${highIntensitySessions7d} high-intensity sessions this week — dial back intensity to avoid overtraining.`);
  }
  if (highSorenessCount >= 3) {
    score -= 10;
    warnings.push(`${highSorenessCount} muscle groups marked moderate/high soreness.`);
  }

  score = Math.max(15, Math.min(100, Math.round(score)));
  const status: RecoveryRecord['status'] =
    painFlags7d > 0 || score < 55
      ? 'Rest Recommended'
      : score < 76 || consecutive >= 4
      ? 'Monitor Load'
      : 'Optimal';

  const recommendation =
    status === 'Rest Recommended'
      ? 'Take a dedicated rest or easy walking/mobility day. Reduce load on flagged areas and consult a qualified professional if pain persists.'
      : status === 'Monitor Load'
      ? 'Keep today moderate (1–2 reps in reserve) and prioritize 7–9 hours of sleep. Avoid chasing extra intensity just to burn calories.'
      : 'Recovery indicators look balanced. Follow your scheduled progression plan with clean form.';

  return {
    id: `rec_${today}`,
    date: today,
    timestamp: new Date().toISOString(),
    consecutiveWorkoutDays: consecutive,
    sessionsLast7Days,
    avgSessionDurationMin,
    highIntensitySessions7d,
    painFlags7d,
    recoveryScore: score,
    status,
    warnings,
    recommendation,
  };
}

/* ============================================================================
 * 5. WEEKLY & MONTHLY ANALYTICS ENGINE (CURRENT VS PREVIOUS)
 * ============================================================================ */

export interface PeriodAnalyticsSummary {
  days: number;
  activeCalories: number;
  prevActiveCalories: number;
  workoutDurationMin: number;
  runningKm: number;
  prevRunningKm: number;
  avgRunningSpeedKmh: number;
  workoutsCompleted: number;
  strengthVolumeKg: number;
  prsCount: number;
  weightDeltaKg: number | null;
  consistencyPct: number;
  dailySeries: { label: string; calories: number; durationMin: number; runKm: number }[];
}

export function computePeriodAnalytics(db: DatabaseState, days: 7 | 30): PeriodAnalyticsSummary {
  const allCal = buildAllCalorieRecords(db);
  const now = new Date();
  const cutoff = (offsetDays: number) => {
    const d = new Date(now);
    d.setDate(now.getDate() - offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const startCur = cutoff(days - 1);
  const startPrev = cutoff(days * 2 - 1);
  const endPrev = cutoff(days);

  const curCal = allCal.filter((c) => c.date >= startCur);
  const prevCal = allCal.filter((c) => c.date >= startPrev && c.date < startCur);

  const activeCalories = curCal.reduce((s, c) => s + c.caloriesBurned, 0);
  const prevActiveCalories = prevCal.reduce((s, c) => s + c.caloriesBurned, 0);
  const workoutDurationMin = Math.round(curCal.reduce((s, c) => s + c.durationSec, 0) / 60);

  const curRuns = db.runningSessions.filter((r) => r.date >= startCur);
  const prevRuns = db.runningSessions.filter((r) => r.date >= startPrev && r.date <= endPrev);
  const runningKm = Number(curRuns.reduce((s, r) => s + r.distanceKm, 0).toFixed(2));
  const prevRunningKm = Number(prevRuns.reduce((s, r) => s + r.distanceKm, 0).toFixed(2));
  const avgRunningSpeedKmh =
    curRuns.length > 0
      ? Number((curRuns.reduce((s, r) => s + r.avgSpeedKmh, 0) / curRuns.length).toFixed(1))
      : 0;

  const curWs = db.workoutSessions.filter((w) => w.finishedAt.slice(0, 10) >= startCur);
  const strengthVolumeKg = Math.round(curWs.reduce((s, w) => s + w.totalVolumeKg, 0));
  const prsCount =
    curWs.reduce((s, w) => s + w.prsAchieved.length, 0) + curRuns.filter((r) => r.isPR).length;

  const weightsInPeriod = db.weightRecords
    .filter((w) => w.date >= startCur)
    .sort((a, b) => a.date.localeCompare(b.date));
  const weightDeltaKg =
    weightsInPeriod.length >= 2
      ? Number((weightsInPeriod[weightsInPeriod.length - 1].weightKg - weightsInPeriod[0].weightKg).toFixed(1))
      : null;

  const weeklyTarget = Math.max(1, db.adaptiveAssessment.daysPerWeek || 4);
  const targetSessions = Math.max(1, Math.round((weeklyTarget * days) / 7));
  const consistencyPct = Math.min(100, Math.round(((curWs.length + curRuns.length) / targetSessions) * 100));

  const dates = lastNDaysISO(days === 7 ? 7 : 14);
  const dailySeries = dates.map((iso) => {
    const dayCals = allCal.filter((c) => c.date === iso);
    const dayRuns = db.runningSessions.filter((r) => r.date === iso);
    return {
      label: iso.slice(5),
      calories: dayCals.reduce((s, c) => s + c.caloriesBurned, 0),
      durationMin: Math.round(dayCals.reduce((s, c) => s + c.durationSec, 0) / 60),
      runKm: Number(dayRuns.reduce((s, r) => s + r.distanceKm, 0).toFixed(2)),
    };
  });

  return {
    days,
    activeCalories,
    prevActiveCalories,
    workoutDurationMin,
    runningKm,
    prevRunningKm,
    avgRunningSpeedKmh,
    workoutsCompleted: curWs.length,
    strengthVolumeKg,
    prsCount,
    weightDeltaKg,
    consistencyPct,
    dailySeries,
  };
}

export function buildWeeklyAnalyticsSnapshot(db: DatabaseState): WeeklyAnalyticsRecord {
  const wk = computePeriodAnalytics(db, 7);
  const rec = evaluateSmartRecovery(db);
  const d = new Date();
  d.setDate(d.getDate() - 6);
  const weekStartISO = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return {
    weekStartISO,
    totalActiveCalories: wk.activeCalories,
    totalDurationMin: wk.workoutDurationMin,
    totalRunningKm: wk.runningKm,
    avgRunningSpeedKmh: wk.avgRunningSpeedKmh,
    workoutsCompleted: wk.workoutsCompleted,
    strengthVolumeKg: wk.strengthVolumeKg,
    prsAchieved: wk.prsCount,
    avgRecoveryScore: rec.recoveryScore,
    latestWeightKg: db.profile.currentWeightKg,
    updatedAt: new Date().toISOString(),
  };
}

export function buildActivityRecordFromRun(run: RunningSession): Omit<ActivityRecord, 'id' | 'timestamp'> {
  return {
    date: run.date,
    modality: 'Running',
    durationSec: run.durationSec,
    distanceKm: run.distanceKm,
    estimatedCalories: run.caloriesBurned,
    avgPaceMinPerKm: run.paceMinPerKm,
    avgSpeedKmh: run.avgSpeedKmh,
    source: run.source === 'gps' ? 'timer' : 'manual',
    note: run.note,
  };
}
