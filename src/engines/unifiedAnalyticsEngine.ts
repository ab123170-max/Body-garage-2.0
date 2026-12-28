import { DatabaseState } from '../types/fitness';
import { calculateNutritionTargets, NutritionTargets, todayISO } from './science';
import { sumMacros } from './nutrition';
import { buildMonitoringPeriodReport } from './workoutMonitoringEngine';
import { getSyncedDashboardSnapshot } from './workoutSyncEngine';

export interface UnifiedWeeklyReport {
  periodStartISO: string;
  periodEndISO: string;
  workoutsCompleted: number;
  workoutsPlanned: number;
  consistencyPct: number;
  totalSets: number;
  totalVolumeKg: number;
  prsAchieved: number;
  strengthChangeLabel: string;
  // Weight (actual logged only)
  weightStartKg: number | null;
  weightEndKg: number | null;
  weightDeltaKg: number | null;
  weightDaysLogged: number;
  // Nutrition (actual logged averages vs estimated targets)
  avgDailyCalories: number | null;
  calorieTargetEst: number;
  avgDailyProteinG: number | null;
  proteinTargetEst: number;
  nutritionDaysLogged: number;
  // Hydration (actual logged)
  avgDailyWaterL: number | null;
  waterTargetL: number;
  waterDaysLogged: number;
  // Activity (actual logged)
  totalSteps: number;
  activityDaysLogged: number;
  // Recovery & Sleep
  avgRecoveryLabel: string;
  recoverySamples: number;
  avgSleepHours: number | null;
  // Reassessment hint
  nutritionReassessNeeded: boolean;
  nutritionReassessReason: string | null;
}

export interface RealCoachInsight {
  headline: string;
  detail: string;
  actionLabel: string;
  actionRoute: 'workout' | 'nutrition' | 'progress' | 'mentor';
  basedOn: string;
}

/**
 * Computes a complete weekly fitness report strictly from real recorded data.
 * Distinguishes actual logged measurements from calculated estimates.
 * Missing data is returned as null — never fabricated.
 */
export function buildUnifiedWeeklyReport(db: DatabaseState): UnifiedWeeklyReport {
  const now = new Date();
  const endISO = todayISO();
  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 6);
  const startISO = startDate.toISOString().slice(0, 10);

  const inRange = (isoDate: string) => {
    const d = isoDate.slice(0, 10);
    return d >= startISO && d <= endISO;
  };

  const weeklyMonitor = buildMonitoringPeriodReport(db, 'weekly');
  const targets: NutritionTargets = calculateNutritionTargets(db.profile);

  // Workouts & PRs in range
  const weekSessions = db.workoutSessions.filter((s) => inRange(s.finishedAt || s.startedAt));
  const totalSets = weekSessions.reduce((sum, s) => sum + (s.totalSets || 0), 0);
  const totalVolumeKg = Math.round(weekSessions.reduce((sum, s) => sum + (s.totalVolumeKg || 0), 0));
  const prsAchieved = weekSessions.reduce((sum, s) => sum + (s.prsAchieved?.length || 0), 0);

  // Compare volume vs prior 7 days for honest strength/workload trend
  const prevStartDate = new Date(startDate);
  prevStartDate.setDate(startDate.getDate() - 7);
  const prevStartISO = prevStartDate.toISOString().slice(0, 10);
  const prevSessions = db.workoutSessions.filter((s) => {
    const d = (s.finishedAt || s.startedAt).slice(0, 10);
    return d >= prevStartISO && d < startISO;
  });
  const prevVol = prevSessions.reduce((sum, s) => sum + (s.totalVolumeKg || 0), 0);
  let strengthChangeLabel = 'Not enough history yet';
  if (weekSessions.length > 0 && prevVol > 0) {
    const pct = Math.round(((totalVolumeKg - prevVol) / prevVol) * 100);
    strengthChangeLabel = `${pct >= 0 ? '+' : ''}${pct}% volume vs prior week`;
  } else if (weekSessions.length > 0) {
    strengthChangeLabel = `${totalVolumeKg.toLocaleString()} kg baseline logged`;
  }

  // Weight changes (strictly actual logged records)
  const sortedWeights = [...db.weightRecords].sort((a, b) => a.date.localeCompare(b.date));
  const weekWeights = sortedWeights.filter((w) => inRange(w.date));
  const weightStartKg = weekWeights.length > 0 ? weekWeights[0].weightKg : null;
  const weightEndKg = weekWeights.length > 0 ? weekWeights[weekWeights.length - 1].weightKg : null;
  const weightDeltaKg =
    weightStartKg !== null && weightEndKg !== null && weekWeights.length >= 2
      ? Number((weightEndKg - weightStartKg).toFixed(1))
      : null;

  // Nutrition intake averages across days that actually have logs
  const foodByDay = new Map<string, typeof db.foodLogs>();
  for (const f of db.foodLogs) {
    if (!inRange(f.date)) continue;
    const arr = foodByDay.get(f.date) || [];
    arr.push(f);
    foodByDay.set(f.date, arr);
  }
  const nutritionDaysLogged = foodByDay.size;
  let avgDailyCalories: number | null = null;
  let avgDailyProteinG: number | null = null;
  if (nutritionDaysLogged > 0) {
    let calSum = 0;
    let proSum = 0;
    for (const entries of foodByDay.values()) {
      const m = sumMacros(entries);
      calSum += m.calories;
      proSum += m.proteinG;
    }
    avgDailyCalories = Math.round(calSum / nutritionDaysLogged);
    avgDailyProteinG = Math.round(proSum / nutritionDaysLogged);
  }

  // Water intake average across days with positive logs
  const weekWater = db.waterLogs.filter((w) => inRange(w.date) && w.liters > 0);
  const waterDaysLogged = weekWater.length;
  const avgDailyWaterL =
    waterDaysLogged > 0
      ? Number((weekWater.reduce((sum, w) => sum + w.liters, 0) / waterDaysLogged).toFixed(2))
      : null;

  // Steps logged
  const weekActivities = db.activityRecords.filter((a) => inRange(a.date));
  const totalSteps = weekActivities.reduce((sum, a) => sum + (a.steps || 0), 0);
  const activityDaysLogged = new Set(weekActivities.map((a) => a.date)).size;

  // Recovery score from recorded sessions
  const recScoreMap: Record<string, number> = { poor: 1, fair: 2, good: 3, great: 4 };
  const recoverySamples = weekSessions.length;
  let avgRecoveryLabel = 'Not recorded';
  if (recoverySamples > 0) {
    const avg =
      weekSessions.reduce((sum, s) => sum + (recScoreMap[s.overallRecovery] || 3), 0) /
      recoverySamples;
    avgRecoveryLabel = avg >= 3.5 ? 'Great' : avg >= 2.6 ? 'Good' : avg >= 1.7 ? 'Fair' : 'Poor';
  }

  // Sleep (only if recorded via routine sleep items or future explicit sleep field — never invented!)
  const avgSleepHours: number | null = null;

  // Nutrition reassessment check when meaningful weight change (>= 2 kg) occurred vs oldest/last baseline
  let nutritionReassessNeeded = false;
  let nutritionReassessReason: string | null = null;
  if (sortedWeights.length >= 2) {
    const latest = sortedWeights[sortedWeights.length - 1];
    const earliestRecent = sortedWeights.find((w) => {
      const diffDays = (new Date(latest.date).getTime() - new Date(w.date).getTime()) / (1000 * 60 * 60 * 24);
      return diffDays <= 30;
    });
    if (earliestRecent && Math.abs(latest.weightKg - earliestRecent.weightKg) >= 2) {
      nutritionReassessNeeded = true;
      nutritionReassessReason = `Weight changed ${(latest.weightKg - earliestRecent.weightKg).toFixed(1)} kg recently — targets auto-updated to ${targets.calories} kcal & ${targets.proteinG}g protein.`;
    }
  }

  return {
    periodStartISO: startISO,
    periodEndISO: endISO,
    workoutsCompleted: weeklyMonitor.completedWorkouts,
    workoutsPlanned: weeklyMonitor.plannedWorkouts,
    consistencyPct: weeklyMonitor.consistencyPct,
    totalSets,
    totalVolumeKg,
    prsAchieved,
    strengthChangeLabel,
    weightStartKg,
    weightEndKg,
    weightDeltaKg,
    weightDaysLogged: weekWeights.length,
    avgDailyCalories,
    calorieTargetEst: targets.calories,
    avgDailyProteinG,
    proteinTargetEst: targets.proteinG,
    nutritionDaysLogged,
    avgDailyWaterL,
    waterTargetL: db.settings.waterTargetLiters,
    waterDaysLogged,
    totalSteps,
    activityDaysLogged,
    avgRecoveryLabel,
    recoverySamples,
    avgSleepHours,
    nutritionReassessNeeded,
    nutritionReassessReason,
  };
}

/**
 * Generates one concise, actionable coaching tip strictly from real local data.
 * Never fabricates missing numbers or claims unlogged records.
 */
export function buildLiveCoachInsight(db: DatabaseState): RealCoachInsight {
  const today = todayISO();
  const targets = calculateNutritionTargets(db.profile);
  const synced = getSyncedDashboardSnapshot(db);
  const todayFood = sumMacros(db.foodLogs.filter((f) => f.date === today));
  const todayWater = db.waterLogs.find((w) => w.date === today)?.liters || 0;
  const lastSession = db.workoutSessions[0];
  const hour = new Date().getHours();

  if (lastSession && lastSession.overallRecovery === 'poor') {
    return {
      headline: 'Prioritize Recovery Today',
      detail: `Your last session (${lastSession.title}) was rated poor recovery. Keep loads steady, hydrate toward ${db.settings.waterTargetLiters} L, and consider lighter mobility work.`,
      actionLabel: 'Ask Coach',
      actionRoute: 'mentor',
      basedOn: 'Last session recovery log',
    };
  }

  if (db.workoutSessions.length === 0) {
    return {
      headline: 'Log Your Baseline Session',
      detail: `Start ${synced.todayDay?.title || "today's workout"} to establish your baseline weights and unlock smart progressive overload suggestions.`,
      actionLabel: 'Start Training',
      actionRoute: 'workout',
      basedOn: 'No training sessions logged yet',
    };
  }

  if (todayFood.proteinG > 0 && todayFood.proteinG < targets.proteinG * 0.55 && hour >= 15) {
    const missing = Math.max(0, Math.round(targets.proteinG - todayFood.proteinG));
    return {
      headline: `${missing}g Protein Remaining Today`,
      detail: `You've logged ${Math.round(todayFood.proteinG)}g of your estimated ${targets.proteinG}g target. Add a protein-focused dinner or snack to support recovery.`,
      actionLabel: 'Log Meal',
      actionRoute: 'nutrition',
      basedOn: 'Today food logs & profile target',
    };
  }

  if (todayWater < db.settings.waterTargetLiters * 0.4 && hour >= 13) {
    return {
      headline: 'Hydration Check-In',
      detail: `You've logged ${todayWater.toFixed(1)} L of your ${db.settings.waterTargetLiters} L daily goal. A quick glass now supports training focus and recovery.`,
      actionLabel: 'Track Water',
      actionRoute: 'nutrition',
      basedOn: 'Today water log',
    };
  }

  const latestWeight = [...db.weightRecords].sort((a, b) => b.date.localeCompare(a.date))[0];
  const daysSinceWeighIn = latestWeight
    ? Math.floor((Date.now() - new Date(latestWeight.date).getTime()) / (1000 * 60 * 60 * 24))
    : 999;
  if (daysSinceWeighIn >= 7) {
    return {
      headline: 'Time for a Check-In Weigh-In',
      detail: latestWeight
        ? `It has been ${daysSinceWeighIn} days since your last weight entry (${latestWeight.weightKg} kg). Logging today keeps calorie targets accurate.`
        : 'Log your starting weight to track real trend changes and auto-tune calorie targets.',
      actionLabel: 'Log Weight',
      actionRoute: 'progress',
      basedOn: 'Weight check-in history',
    };
  }

  return {
    headline: synced.isTodayCompleted ? 'Session Complete — Fuel Recovery' : 'Ready for Progressive Work',
    detail: synced.isTodayCompleted
      ? `Great consistency! Hit your ${targets.proteinG}g protein estimate and review your weekly report anytime.`
      : `Your next plan (${synced.todayDay?.title || 'Workout'}) is synced with your previous weights and reps.`,
    actionLabel: synced.isTodayCompleted ? 'Weekly Report' : 'Ask Coach',
    actionRoute: synced.isTodayCompleted ? 'progress' : 'mentor',
    basedOn: 'Live synced workout & profile data',
  };
}
