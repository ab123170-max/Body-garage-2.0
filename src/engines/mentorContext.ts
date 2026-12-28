import { DatabaseState } from '../types/fitness';
import { getExerciseById } from '../data/exercises';
import { calculateBMI, calculateNutritionTargets, todayISO } from './science';
import { calculateCurrentStreak, getWeeklyMuscleFrequency } from './analytics';
import { assessDeloadStatus } from './progression';
import { sumMacros } from './nutrition';
import { buildUnifiedWeeklyReport } from './unifiedAnalyticsEngine';
import { getSyncedDashboardSnapshot, getWeeklyVolumeGuard } from './workoutSyncEngine';

export function buildAthleteContextSummary(
  db: DatabaseState,
  extra?: { activeExerciseName?: string; painReported?: boolean; sessionVolumeKg?: number }
): string {
  const today = todayISO();
  const synced = getSyncedDashboardSnapshot(db);
  const program = synced.activeProgram;
  const volumeGuard = getWeeklyVolumeGuard(db);
  const bmi = calculateBMI(db.profile.currentWeightKg, db.profile.heightCm);
  const targets = calculateNutritionTargets(db.profile);
  const todayFood = sumMacros(db.foodLogs.filter((f) => f.date === today));
  const todayWater = db.waterLogs.find((w) => w.date === today)?.liters || 0;
  const streak = calculateCurrentStreak(db.workoutSessions, db.activityRecords);
  const deload = assessDeloadStatus(db.workoutSessions);
  const weekly = buildUnifiedWeeklyReport(db);
  const muscleFreq = getWeeklyMuscleFrequency(db.workoutSessions, 7)
    .filter((m) => m.sets > 0)
    .map((m) => `${m.muscle}: ${m.sets} sets`)
    .join(', ');

  const latestMeasurement = [...db.bodyMeasurements].sort((a, b) => b.date.localeCompare(a.date))[0];
  const recentWorkouts = db.workoutSessions
    .slice(0, 3)
    .map((s) => {
      const painEx = s.exercises
        .filter((e) => e.painReported)
        .map((e) => getExerciseById(e.exerciseId)?.name || e.exerciseId);
      const skippedCount = s.skippedExerciseIds?.length || 0;
      return `${s.finishedAt.slice(0, 10)} "${s.title}" (${s.totalSets} sets, ${Math.round(s.totalVolumeKg)} kg, recovery: ${s.overallRecovery}${skippedCount ? `, skipped: ${skippedCount}` : ''}${painEx.length ? `, PAIN on: ${painEx.join('/')}` : ''})`;
    })
    .join('; ');

  const nextDay = synced.todayDay || program.days[0];

  const lines = [
    `STRICT DATA RULE: Only reference facts explicitly listed below. Never invent missing measurements, sleep hours, or unlogged workouts.`,
    `Name: ${db.profile.name}, Age: ${db.profile.age}, Gender: ${db.profile.gender}, Height: ${db.profile.heightCm} cm`,
    `Weight: ${db.profile.currentWeightKg} kg (Target: ${db.profile.targetWeightKg} kg), BMI est.: ${bmi.value} (${bmi.category})`,
    `Goal: ${db.profile.primaryGoal}, Experience: ${db.profile.experience}, Activity: ${db.profile.activityLevel}, Training days/wk: ${db.profile.trainingDaysPerWeek}`,
    `Weekly volume check: ${volumeGuard.headline} (${volumeGuard.totalPlannedLiftSets} resistance sets/wk)`,
    `Hypertrophy Mode: ${db.profile.hypertrophyMode ? 'ON' : 'OFF'}`,
    `Diet preference: ${db.profile.dietPreference}, Equipment: ${db.profile.equipment.join(', ')}`,
    `Active program: ${program.name} (${program.daysPerWeek} days/wk, next planned: ${nextDay?.title || 'None'})`,
    `Current streak: ${streak} days, Total workouts logged: ${db.workoutSessions.length}`,
    `Today nutrition (actual/est. target): ${todayFood.calories}/${targets.calories} kcal, Protein ${todayFood.proteinG}/${targets.proteinG}g, Carbs ${todayFood.carbsG}/${targets.carbsG}g, Fat ${todayFood.fatG}/${targets.fatG}g, Water ${todayWater}/${db.settings.waterTargetLiters}L`,
    `Weekly report (${weekly.periodStartISO} to ${weekly.periodEndISO}): ${weekly.workoutsCompleted}/${weekly.workoutsPlanned} workouts (${weekly.consistencyPct}%), ${weekly.totalSets} sets, ${weekly.totalVolumeKg} kg volume, PRs: ${weekly.prsAchieved}, Steps: ${weekly.totalSteps}, Avg recovery: ${weekly.avgRecoveryLabel}`,
    `Weekly nutrition averages (actual logged days): ${weekly.avgDailyCalories !== null ? `${weekly.avgDailyCalories} kcal/day across ${weekly.nutritionDaysLogged}d` : 'No meals logged'}, Protein ${weekly.avgDailyProteinG !== null ? `${weekly.avgDailyProteinG}g/day` : 'Not logged'}, Water ${weekly.avgDailyWaterL !== null ? `${weekly.avgDailyWaterL}L/day` : 'Not logged'}`,
    `Weekly weight change (actual logged): ${weekly.weightDeltaKg !== null ? `${weekly.weightDeltaKg >= 0 ? '+' : ''}${weekly.weightDeltaKg} kg` : 'Insufficient check-ins'}, Sleep: ${weekly.avgSleepHours !== null ? `${weekly.avgSleepHours}h` : 'Not recorded'}`,
  ];

  if (latestMeasurement) {
    lines.push(
      `Latest body measurement (${latestMeasurement.date}): waist ${latestMeasurement.waistCm ?? '—'}cm, chest ${latestMeasurement.chestCm ?? '—'}cm, arms ${latestMeasurement.armsCm ?? '—'}cm`
    );
  }
  if (muscleFreq) lines.push(`Last 7 days muscle volume: ${muscleFreq}`);
  if (recentWorkouts) lines.push(`Recent sessions: ${recentWorkouts}`);
  if (deload.recommendDeload) lines.push(`Deload flag: ${deload.message}`);
  if (weekly.nutritionReassessNeeded && weekly.nutritionReassessReason) {
    lines.push(`Nutrition reassessment note: ${weekly.nutritionReassessReason}`);
  }
  if (extra?.activeExerciseName) {
    lines.push(
      `Live Trainer active exercise: ${extra.activeExerciseName}${extra.painReported ? ' (USER REPORTED PAIN)' : ''}${extra.sessionVolumeKg ? `, live session volume: ${extra.sessionVolumeKg} kg` : ''}`
    );
  }

  return lines.join('\n');
}
