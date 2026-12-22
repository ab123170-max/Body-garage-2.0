import { DatabaseState } from '../types/fitness';
import { getProgramById } from '../data/programs';
import { getExerciseById } from '../data/exercises';
import { calculateBMI, calculateNutritionTargets, todayISO } from './science';
import { calculateCurrentStreak, getWeeklyMuscleFrequency } from './analytics';
import { assessDeloadStatus } from './progression';
import { sumMacros } from './nutrition';

export function buildAthleteContextSummary(
  db: DatabaseState,
  extra?: { activeExerciseName?: string; painReported?: boolean; sessionVolumeKg?: number }
): string {
  const today = todayISO();
  const program = getProgramById(db.settings.activeProgramId);
  const bmi = calculateBMI(db.profile.currentWeightKg, db.profile.heightCm);
  const targets = calculateNutritionTargets(db.profile);
  const todayFood = sumMacros(db.foodLogs.filter((f) => f.date === today));
  const todayWater = db.waterLogs.find((w) => w.date === today)?.liters || 0;
  const streak = calculateCurrentStreak(db.workoutSessions, db.activityRecords);
  const deload = assessDeloadStatus(db.workoutSessions);
  const muscleFreq = getWeeklyMuscleFrequency(db.workoutSessions, 7)
    .filter((m) => m.sets > 0)
    .map((m) => `${m.muscle}: ${m.sets} sets`)
    .join(', ');

  const recentWorkouts = db.workoutSessions
    .slice(0, 3)
    .map((s) => {
      const painEx = s.exercises
        .filter((e) => e.painReported)
        .map((e) => getExerciseById(e.exerciseId)?.name || e.exerciseId);
      return `${s.finishedAt.slice(0, 10)} "${s.title}" (${s.totalSets} sets, ${Math.round(s.totalVolumeKg)} kg, recovery: ${s.overallRecovery}${painEx.length ? `, PAIN on: ${painEx.join('/')}` : ''})`;
    })
    .join('; ');

  const lines = [
    `Name: ${db.profile.name}, Age: ${db.profile.age}, Gender: ${db.profile.gender}, Height: ${db.profile.heightCm} cm`,
    `Weight: ${db.profile.currentWeightKg} kg (Target: ${db.profile.targetWeightKg} kg), BMI est.: ${bmi.value} (${bmi.category})`,
    `Goal: ${db.profile.primaryGoal}, Experience: ${db.profile.experience}, Training days/wk: ${db.profile.trainingDaysPerWeek}`,
    `Hypertrophy & Bodybuilding Mode: ${db.profile.hypertrophyMode ? 'ON' : 'OFF'}`,
    `Diet preference: ${db.profile.dietPreference}, Equipment: ${db.profile.equipment.join(', ')}`,
    `Active program: ${program.name} (${program.daysPerWeek} days/wk, ${program.recommendedLevel})`,
    `Current streak: ${streak} days, Total workouts logged: ${db.workoutSessions.length}`,
    `Today nutrition: ${todayFood.calories}/${targets.calories} kcal, Protein ${todayFood.proteinG}/${targets.proteinG}g, Carbs ${todayFood.carbsG}/${targets.carbsG}g, Fat ${todayFood.fatG}/${targets.fatG}g, Water ${todayWater}/${db.settings.waterTargetLiters}L`,
  ];

  if (muscleFreq) lines.push(`Last 7 days muscle volume: ${muscleFreq}`);
  if (recentWorkouts) lines.push(`Recent sessions: ${recentWorkouts}`);
  if (deload.recommendDeload) lines.push(`Deload flag: ${deload.message}`);
  if (extra?.activeExerciseName) {
    lines.push(
      `Live Trainer active exercise: ${extra.activeExerciseName}${extra.painReported ? ' (USER REPORTED PAIN)' : ''}${extra.sessionVolumeKg ? `, live session volume: ${extra.sessionVolumeKg} kg` : ''}`
    );
  }

  return lines.join('\n');
}
