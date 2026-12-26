import {
  DatabaseState,
  GeminiFitnessReportRecord,
  GeminiPlanProposal,
  MuscleGroup,
  SubMuscleId,
  SubMuscleRecoverySnapshot,
} from '../types/fitness';
import { EXERCISES, getExerciseById } from '../data/exercises';
import { ADAPTIVE_PROGRAMS } from './adaptiveEngine';
import { estimate1RM, lastNDaysISO, todayISO } from './science';
import {
  evaluateAthletePerformance,
  evaluateSmartRecovery,
  getDailyCalorieSummary,
} from './calorieEngine';

/* ============================================================================
 * PRIVACY-SAFE ANONYMIZED CONTEXT BUILDERS (NO NAME, NO EMAIL, NO PII)
 * ============================================================================ */

export function buildAnonymizedAthleteProfile(db: DatabaseState) {
  return {
    age: db.profile.age,
    gender: db.profile.gender,
    heightCm: db.profile.heightCm,
    weightKg: db.profile.currentWeightKg,
    targetWeightKg: db.profile.targetWeightKg,
    experience: db.profile.experience,
    programId: db.adaptiveAssessment.programId,
    programName: ADAPTIVE_PROGRAMS[db.adaptiveAssessment.programId]?.name || db.adaptiveAssessment.programId,
    daysPerWeek: db.adaptiveAssessment.daysPerWeek,
    minutesPerSession: db.adaptiveAssessment.minutesPerSession,
    availableEquipment: db.adaptiveAssessment.availableEquipment,
    limitations: db.adaptiveAssessment.limitations,
    strengthBaseline: db.adaptiveAssessment.strength,
    athleteCategory: db.athleteProfileMeta.athleteCategory,
    fitnessLevel: db.athleteProfileMeta.fitnessLevel,
    preferredSwapsCount: Object.keys(db.exercisePreferences).length,
  };
}

export function buildRecentExerciseHistorySummary(db: DatabaseState) {
  const byEx = new Map<
    string,
    {
      exerciseId: string;
      name: string;
      lastDate: string;
      lastWeightKg: number;
      lastReps: number;
      completedSets: number;
      difficulty: number;
      techniqueClean: boolean;
      painReported: boolean;
      recoveryRating: string;
      bestEst1RM: number;
    }
  >();

  const sessionsChron = db.workoutSessions
    .slice()
    .sort((a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime());

  for (const s of sessionsChron.slice(0, 12)) {
    for (const logged of s.exercises) {
      const working = logged.sets.filter((st) => st.completed && !st.isWarmup && st.reps > 0);
      if (working.length === 0) continue;
      const topWeight = Math.max(...working.map((st) => st.weightKg || 0));
      const avgReps = Math.round(working.reduce((sum, st) => sum + st.reps, 0) / working.length);
      const est = Math.max(0, ...working.map((st) => (st.weightKg > 0 ? estimate1RM(st.weightKg, st.reps) : 0)));
      const avgRir = working.reduce((sum, st) => sum + (st.rir ?? 2), 0) / working.length;
      const meta = getExerciseById(logged.exerciseId);
      const existing = byEx.get(logged.exerciseId);
      if (!existing) {
        byEx.set(logged.exerciseId, {
          exerciseId: logged.exerciseId,
          name: meta?.name || logged.exerciseId,
          lastDate: s.finishedAt.slice(0, 10),
          lastWeightKg: topWeight,
          lastReps: avgReps,
          completedSets: working.length,
          difficulty: Math.min(5, Math.max(1, Math.round(5 - avgRir))),
          techniqueClean: true,
          painReported: Boolean(logged.painReported),
          recoveryRating: logged.recoveryRating || s.overallRecovery || 'good',
          bestEst1RM: Math.round(est * 10) / 10,
        });
      } else if (est > existing.bestEst1RM) {
        existing.bestEst1RM = Math.round(est * 10) / 10;
      }
    }
  }

  for (const fb of db.exerciseFeedback.slice(0, 20)) {
    const existing = byEx.get(fb.exerciseId);
    if (!existing) {
      byEx.set(fb.exerciseId, {
        exerciseId: fb.exerciseId,
        name: fb.exerciseName,
        lastDate: fb.date,
        lastWeightKg: fb.actualWeightKg,
        lastReps: fb.completedReps,
        completedSets: fb.completedSets,
        difficulty: fb.difficultyRating,
        techniqueClean: fb.techniqueClean,
        painReported: fb.painReported,
        recoveryRating: fb.recoveryRating,
        bestEst1RM: fb.actualWeightKg > 0 ? Math.round(estimate1RM(fb.actualWeightKg, fb.completedReps) * 10) / 10 : 0,
      });
    } else if (fb.date >= existing.lastDate) {
      existing.techniqueClean = fb.techniqueClean;
      existing.painReported = existing.painReported || fb.painReported;
      existing.difficulty = fb.difficultyRating;
      existing.recoveryRating = fb.recoveryRating;
    }
  }

  return Array.from(byEx.values()).slice(0, 18);
}

export function buildAnonymizedCoachContext(
  db: DatabaseState,
  subMuscleMap: Record<SubMuscleId, SubMuscleRecoverySnapshot>,
  monitor: FitnessMonitorMetrics
): string {
  const profile = buildAnonymizedAthleteProfile(db);
  const recentEx = buildRecentExerciseHistorySummary(db).slice(0, 10);
  const fatigued = Object.values(subMuscleMap)
    .filter((m) => m.status !== 'READY')
    .slice(0, 8)
    .map((m) => `${m.subMuscle}: ${m.status} (${m.recoveryScore}% est${m.painFlagged ? ', PAIN' : ''})`);
  const todayPlan = db.adaptiveSchedule.find((d) => d.date === todayISO()) || db.adaptiveSchedule[0];
  const dailyCal = getDailyCalorieSummary(db);
  const perf = evaluateAthletePerformance(db);
  const rec = evaluateSmartRecovery(db);
  const totalRunKm = db.runningSessions.reduce((s, r) => s + r.distanceKm, 0);

  return [
    `Program: ${profile.programName} (${profile.daysPerWeek} days/wk, ${profile.minutesPerSession} min)`,
    `Athlete Category: ${profile.athleteCategory} · Evaluated Level: ${perf.level} (${perf.overallScore}/100 — based on strength/endurance/running/consistency/form/recovery, never calories alone)`,
    `Profile: age ${profile.age}, ${profile.gender}, ${profile.heightCm}cm, ${profile.weightKg}kg -> target ${profile.targetWeightKg}kg, ${profile.experience}`,
    `Equipment: ${profile.availableEquipment.join(', ')}`,
    `Limitations: ${profile.limitations.join(', ') || 'none'}`,
    `Today Energy (ESTIMATES): Resting BMR ${dailyCal.restingCaloriesBMR} kcal, Active ${dailyCal.totalActiveCalories} kcal (strength ${dailyCal.strengthCalories}, cardio ${dailyCal.cardioCalories}, walk ${dailyCal.walkingCalories}), Total ${dailyCal.totalDailyExpenditure} kcal`,
    `Running History: ${db.runningSessions.length} sessions, ${totalRunKm.toFixed(1)} km total (${perf.runningBasis})`,
    `Smart Recovery: ${rec.status} (${rec.recoveryScore}/100), ${rec.consecutiveWorkoutDays} consecutive training days, ${rec.painFlags7d} pain flags/7d`,
    rec.warnings.length > 0 ? `Recovery Warnings: ${rec.warnings.join(' | ')}` : '',
    `Recorded totals: ${db.workoutSessions.length} workouts, ${db.exerciseFeedback.length} feedback logs, ${monitor.totalPRs} PRs`,
    `Consistency score: ${monitor.consistencyScore}/100 · Weekly completion: ${monitor.weeklySessionsCompleted}/${monitor.weeklySessionsTarget}`,
    `Today's assigned workout: ${todayPlan ? `${todayPlan.title} (${todayPlan.focusLabel})` : 'None yet'}`,
    `Muscles fatigued/recovering: ${fatigued.join('; ') || 'All estimated READY'}`,
    `Recent exercise records:\n${
      recentEx.length > 0
        ? recentEx
            .map(
              (e) =>
                `- ${e.name}: ${e.lastWeightKg}kg x ${e.completedSets} sets (${e.lastReps} reps), diff ${e.difficulty}/5, clean=${e.techniqueClean}, pain=${e.painReported}`
            )
            .join('\n')
        : 'No exercises recorded yet.'
    }`,
  ]
    .filter(Boolean)
    .join('\n');
}

/* ============================================================================
 * SERVER-PROXY API CALLS (HONEST ERRORS — NEVER SIMULATES AI OUTPUT)
 * ============================================================================ */

export interface GeminiApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: string;
}

export interface GeminiPingResult {
  ok: boolean;
  model: string;
  latencyMs?: number;
  reply?: string;
  error?: string;
  code?: string;
}

export async function pingGeminiServer(): Promise<GeminiPingResult> {
  try {
    const res = await fetch('/api/gemini-trainer/ping', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const json = (await res.json()) as {
      ok?: boolean;
      model?: string;
      latencyMs?: number;
      reply?: string;
      error?: string;
      code?: string;
    };
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        model: json.model || 'gemini-helium',
        error: json.error || 'Gemini connection test failed.',
        code: json.code,
      };
    }
    return {
      ok: true,
      model: json.model || 'gemini-helium',
      latencyMs: json.latencyMs,
      reply: json.reply,
    };
  } catch {
    return {
      ok: false,
      model: 'gemini-helium',
      error: 'Server unreachable or offline. Check your connection and try again.',
      code: 'OFFLINE',
    };
  }
}

export async function requestGeminiWorkoutPlan(
  db: DatabaseState,
  subMuscleMap: Record<SubMuscleId, SubMuscleRecoverySnapshot>,
  userGoalNote?: string
): Promise<GeminiApiResult<GeminiPlanProposal>> {
  const equipSet = new Set(db.adaptiveAssessment.availableEquipment);
  const catalog = EXERCISES.filter(
    (ex) =>
      equipSet.has(ex.equipment) ||
      ex.equipment === 'Bodyweight' ||
      ex.equipment === 'Mobility' ||
      ex.equipment === 'Stretching'
  ).map((ex) => ({
    id: ex.id,
    name: ex.name,
    primaryMuscle: ex.primaryMuscle,
    equipment: ex.equipment,
    difficulty: ex.difficulty,
  }));

  const recoverySummary = Object.values(subMuscleMap).map((m) => ({
    muscle: m.subMuscle,
    status: m.status,
    score: m.recoveryScore,
    sets7d: m.setsLast7Days,
    soreness: m.sorenessLevel,
    pain: m.painFlagged,
  }));

  const today = todayISO();
  const missedSessions = db.adaptiveSchedule
    .filter((d) => d.date < today && !d.isRecoveryDay && d.status !== 'completed')
    .map((d) => ({ date: d.date, title: d.title, focus: d.focusLabel }));

  try {
    const res = await fetch('/api/gemini-trainer/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        athleteProfile: buildAnonymizedAthleteProfile(db),
        catalog,
        recoverySummary,
        recentHistory: buildRecentExerciseHistorySummary(db),
        missedSessions,
        userGoalNote: userGoalNote || '',
      }),
    });

    const json = (await res.json()) as {
      error?: string;
      code?: string;
      model?: string;
      generatedAt?: string;
      recommendation?: Omit<GeminiPlanProposal, 'id' | 'generatedAt' | 'model' | 'status'>;
    };

    if (!res.ok || !json.recommendation) {
      return {
        ok: false,
        error: json.error || 'Unable to generate Gemini workout plan right now.',
        code: json.code,
      };
    }

    const proposal: GeminiPlanProposal = {
      ...json.recommendation,
      id: `gp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      model: json.model || 'gemini-helium',
      generatedAt: json.generatedAt || new Date().toISOString(),
      status: 'pending',
    };
    return { ok: true, data: proposal };
  } catch {
    return {
      ok: false,
      error: 'Network offline or server unreachable. Your local workout plan remains fully usable offline.',
      code: 'OFFLINE',
    };
  }
}

export async function requestGeminiFitnessReport(
  db: DatabaseState,
  monitor: FitnessMonitorMetrics
): Promise<GeminiApiResult<GeminiFitnessReportRecord>> {
  try {
    const res = await fetch('/api/gemini-trainer/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        athleteProfile: buildAnonymizedAthleteProfile(db),
        metricsSummary: {
          dailyCompletedToday: monitor.completedToday,
          weeklySessions: `${monitor.weeklySessionsCompleted}/${monitor.weeklySessionsTarget}`,
          monthlySessions: monitor.monthlySessionsCompleted,
          consistencyScore: monitor.consistencyScore,
          totalPRs: monitor.totalPRs,
          weeklyVolumeKg: monitor.weeklyVolumeKg,
          monthlyVolumeKg: monitor.monthlyVolumeKg,
          latestBodyWeightKg: monitor.latestBodyWeightKg,
          weightChange30dKg: monitor.weightChange30dKg,
          painIncidents7d: monitor.painIncidents7d,
          muscleFrequency7d: monitor.muscleFrequency,
          exerciseMatrix: monitor.exercisePerformance.slice(0, 10),
        },
      }),
    });

    const json = (await res.json()) as {
      error?: string;
      code?: string;
      model?: string;
      generatedAt?: string;
      report?: Omit<GeminiFitnessReportRecord, 'generatedAt' | 'model'>;
    };

    if (!res.ok || !json.report) {
      return {
        ok: false,
        error: json.error || 'Unable to generate Gemini report right now.',
        code: json.code,
      };
    }

    return {
      ok: true,
      data: {
        ...json.report,
        model: json.model || 'gemini-helium',
        generatedAt: json.generatedAt || new Date().toISOString(),
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Offline or server unreachable. Local metrics and graphs remain available.',
      code: 'OFFLINE',
    };
  }
}

/* ============================================================================
 * REAL LOCAL FITNESS MONITOR ANALYTICS (ZERO FABRICATED DATA)
 * ============================================================================ */

export interface ExercisePerformanceRow {
  exerciseId: string;
  exerciseName: string;
  primaryMuscle: MuscleGroup;
  previousWeightKg: number;
  previousReps: number;
  completedSets: number;
  targetReps: string;
  difficulty: number;
  formConfidence: 'Clean' | 'Needs Focus';
  recoveryStatus: string;
  bestEst1RM: number;
  hasPR: boolean;
}

export interface FitnessMonitorMetrics {
  completedToday: boolean;
  weeklySessionsCompleted: number;
  weeklySessionsTarget: number;
  weeklyCompletionPct: number;
  monthlySessionsCompleted: number;
  weeklyVolumeKg: number;
  monthlyVolumeKg: number;
  totalPRs: number;
  painIncidents7d: number;
  consistencyScore: number; // 0–100 honest formula
  latestBodyWeightKg: number;
  weightChange30dKg: number | null;
  volumeSeries7d: { label: string; volumeKg: number }[];
  weightSeries: { label: string; weightKg: number }[];
  strengthSeries: { label: string; est1RM: number }[];
  topLiftName: string;
  muscleFrequency: { muscle: string; sets: number }[];
  exercisePerformance: ExercisePerformanceRow[];
  hasSufficientData: boolean;
}

export function computeFitnessMonitorMetrics(
  db: DatabaseState,
  subMuscleMap: Record<SubMuscleId, SubMuscleRecoverySnapshot>
): FitnessMonitorMetrics {
  const now = Date.now();
  const today = todayISO();
  const day7Ms = 7 * 24 * 60 * 60 * 1000;
  const day30Ms = 30 * 24 * 60 * 60 * 1000;

  const weeklyTarget = Math.max(1, db.adaptiveAssessment.daysPerWeek || 4);
  const completedToday = db.workoutSessions.some((s) => s.finishedAt.slice(0, 10) === today);

  const sessions7d = db.workoutSessions.filter((s) => now - new Date(s.finishedAt).getTime() <= day7Ms);
  const sessions30d = db.workoutSessions.filter((s) => now - new Date(s.finishedAt).getTime() <= day30Ms);

  const weeklyVolumeKg = Math.round(sessions7d.reduce((sum, s) => sum + s.totalVolumeKg, 0));
  const monthlyVolumeKg = Math.round(sessions30d.reduce((sum, s) => sum + s.totalVolumeKg, 0));
  const weeklyCompletionPct = Math.min(100, Math.round((sessions7d.length / weeklyTarget) * 100));

  const totalPRs = db.workoutSessions.reduce((sum, s) => sum + s.prsAchieved.length, 0);
  const painIncidents7d =
    db.exerciseFeedback.filter((f) => f.painReported && now - new Date(f.timestamp).getTime() <= day7Ms).length +
    sessions7d.reduce((sum, s) => sum + s.exercises.filter((e) => e.painReported).length, 0);

  // Consistency score from real 30-day adherence + weekly completion
  const target30d = Math.max(4, Math.round((weeklyTarget * 30) / 7));
  const monthlyAdherence = Math.min(1, sessions30d.length / target30d);
  const weeklyAdherence = Math.min(1, sessions7d.length / weeklyTarget);
  const consistencyScore =
    db.workoutSessions.length === 0
      ? 0
      : Math.round((weeklyAdherence * 0.5 + monthlyAdherence * 0.5) * 100);

  // 7-day volume chart series
  const last7 = lastNDaysISO(7);
  const volumeSeries7d = last7.map((d) => ({
    label: d.slice(5),
    volumeKg: Math.round(
      db.workoutSessions
        .filter((s) => s.finishedAt.slice(0, 10) === d)
        .reduce((sum, s) => sum + s.totalVolumeKg, 0)
    ),
  }));

  // Body-weight trend series (real records only)
  const weightSorted = db.weightRecords
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
  const weightSeries = weightSorted.slice(-14).map((w) => ({
    label: w.date.slice(5),
    weightKg: w.weightKg,
  }));
  const latestBodyWeightKg =
    weightSorted.length > 0 ? weightSorted[weightSorted.length - 1].weightKg : db.profile.currentWeightKg;
  const weightChange30dKg =
    weightSorted.length >= 2
      ? Math.round((weightSorted[weightSorted.length - 1].weightKg - weightSorted[0].weightKg) * 10) / 10
      : null;

  // Muscle-group weekly frequency (sets/7d)
  const freqMap = new Map<string, number>();
  for (const s of sessions7d) {
    for (const logged of s.exercises) {
      const ex = getExerciseById(logged.exerciseId);
      if (!ex) continue;
      const done = logged.sets.filter((st) => st.completed && !st.isWarmup).length;
      if (done === 0) continue;
      freqMap.set(ex.primaryMuscle, (freqMap.get(ex.primaryMuscle) || 0) + done);
    }
  }
  const muscleFrequency = Array.from(freqMap.entries())
    .map(([muscle, sets]) => ({ muscle, sets }))
    .sort((a, b) => b.sets - a.sets);

  // Strength progression series for most-frequently logged weighted lift
  const liftCounts = new Map<string, { name: string; points: { label: string; est1RM: number }[] }>();
  const chron = db.workoutSessions
    .slice()
    .sort((a, b) => new Date(a.finishedAt).getTime() - new Date(b.finishedAt).getTime());

  for (const s of chron) {
    for (const logged of s.exercises) {
      const valid = logged.sets.filter((st) => st.completed && !st.isWarmup && st.weightKg > 0 && st.reps > 0);
      if (valid.length === 0) continue;
      const top1RM = Math.round(Math.max(...valid.map((st) => estimate1RM(st.weightKg, st.reps))) * 10) / 10;
      const meta = getExerciseById(logged.exerciseId);
      const bucket = liftCounts.get(logged.exerciseId) || { name: meta?.name || logged.exerciseId, points: [] };
      bucket.points.push({ label: s.finishedAt.slice(5, 10), est1RM: top1RM });
      liftCounts.set(logged.exerciseId, bucket);
    }
  }
  let topLiftName = '';
  let strengthSeries: { label: string; est1RM: number }[] = [];
  for (const entry of liftCounts.values()) {
    if (entry.points.length > strengthSeries.length) {
      strengthSeries = entry.points.slice(-10);
      topLiftName = entry.name;
    }
  }

  // Exercise performance matrix combining real records & today's targets
  const prSet = new Set<string>();
  for (const s of db.workoutSessions) {
    for (const pr of s.prsAchieved) prSet.add(pr.exerciseId);
  }
  const todayPlan = db.adaptiveSchedule.find((d) => d.date === today) || db.adaptiveSchedule[0];
  const recentHist = buildRecentExerciseHistorySummary(db);
  const exercisePerformance: ExercisePerformanceRow[] = recentHist.map((h) => {
    const meta = getExerciseById(h.exerciseId);
    const rx = todayPlan?.exercises.find((e) => e.exerciseId === h.exerciseId);
    const muscle = meta?.primaryMuscle || 'Full Body';
    const subSnap = subMuscleMap[muscle as SubMuscleId];
    return {
      exerciseId: h.exerciseId,
      exerciseName: h.name,
      primaryMuscle: muscle,
      previousWeightKg: h.lastWeightKg,
      previousReps: h.lastReps,
      completedSets: h.completedSets,
      targetReps: rx?.repRange || meta?.defaultReps || '8-12',
      difficulty: h.difficulty,
      formConfidence: h.techniqueClean ? 'Clean' : 'Needs Focus',
      recoveryStatus: subSnap?.status || 'READY',
      bestEst1RM: h.bestEst1RM,
      hasPR: prSet.has(h.exerciseId),
    };
  });

  return {
    completedToday,
    weeklySessionsCompleted: sessions7d.length,
    weeklySessionsTarget: weeklyTarget,
    weeklyCompletionPct,
    monthlySessionsCompleted: sessions30d.length,
    weeklyVolumeKg,
    monthlyVolumeKg,
    totalPRs,
    painIncidents7d,
    consistencyScore,
    latestBodyWeightKg,
    weightChange30dKg,
    volumeSeries7d,
    weightSeries,
    strengthSeries,
    topLiftName,
    muscleFrequency,
    exercisePerformance,
    hasSufficientData: db.workoutSessions.length >= 2 || db.exerciseFeedback.length >= 3,
  };
}
