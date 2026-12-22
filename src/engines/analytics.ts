import {
  Achievement,
  ActivityRecord,
  FoodLogEntry,
  MuscleGroup,
  TransformationStage,
  UserProfile,
  WeightRecord,
  WorkoutSession,
} from '../types/fitness';
import { EXERCISES } from '../data/exercises';
import { estimate1RM, lastNDaysISO, todayISO } from './science';

export function calculateCurrentStreak(sessions: WorkoutSession[], activities: ActivityRecord[]): number {
  const activeDates = new Set<string>();
  sessions.forEach((s) => activeDates.add(s.finishedAt.slice(0, 10)));
  activities.forEach((a) => activeDates.add(a.date));

  if (activeDates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  const today = todayISO();

  // Allow streak to continue if today has no workout yet as long as yesterday did
  if (!activeDates.has(today)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  for (let i = 0; i < 365; i++) {
    const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (activeDates.has(iso)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

export function getWeeklyMuscleFrequency(sessions: WorkoutSession[], days = 7): { muscle: MuscleGroup; sets: number }[] {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const counts: Partial<Record<MuscleGroup, number>> = {};

  for (const session of sessions) {
    if (new Date(session.finishedAt).getTime() < cutoff) continue;
    for (const logged of session.exercises) {
      const ex = EXERCISES.find((e) => e.id === logged.exerciseId);
      if (!ex) continue;
      const workingSets = logged.sets.filter((s) => s.completed && !s.isWarmup).length;
      if (workingSets === 0) continue;
      counts[ex.primaryMuscle] = (counts[ex.primaryMuscle] || 0) + workingSets;
      for (const sec of ex.secondaryMuscles) {
        counts[sec] = (counts[sec] || 0) + Math.round(workingSets * 0.5 * 10) / 10;
      }
    }
  }

  const ordered: MuscleGroup[] = [
    'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms',
    'Abs', 'Quadriceps', 'Hamstrings', 'Glutes', 'Calves',
  ];

  return ordered.map((muscle) => ({
    muscle,
    sets: Math.round((counts[muscle] || 0) * 10) / 10,
  }));
}

export function getStrengthProgressionSeries(
  sessions: WorkoutSession[],
  exerciseId: string
): { date: string; est1RM: number; maxWeight: number; volume: number }[] {
  return sessions
    .slice()
    .sort((a, b) => new Date(a.finishedAt).getTime() - new Date(b.finishedAt).getTime())
    .map((session) => {
      const entry = session.exercises.find((e) => e.exerciseId === exerciseId);
      if (!entry) return null;
      const valid = entry.sets.filter((s) => s.completed && !s.isWarmup && s.reps > 0);
      if (valid.length === 0) return null;
      const est1RM = Math.max(...valid.map((s) => estimate1RM(s.weightKg, s.reps)));
      const maxWeight = Math.max(...valid.map((s) => s.weightKg));
      const volume = Math.round(valid.reduce((acc, s) => acc + s.weightKg * s.reps, 0));
      return {
        date: session.finishedAt.slice(0, 10),
        est1RM,
        maxWeight,
        volume,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

export function getDailyVolumeSeries(sessions: WorkoutSession[], numDays = 14): { date: string; volumeKg: number; sets: number }[] {
  const days = lastNDaysISO(numDays);
  return days.map((date) => {
    const matched = sessions.filter((s) => s.finishedAt.slice(0, 10) === date);
    return {
      date,
      volumeKg: Math.round(matched.reduce((sum, s) => sum + s.totalVolumeKg, 0)),
      sets: matched.reduce((sum, s) => sum + s.totalSets, 0),
    };
  });
}

export function determineTransformationStage(
  profile: UserProfile,
  sessions: WorkoutSession[],
  weightRecords: WeightRecord[]
): {
  stage: TransformationStage;
  stageIndex: number;
  stages: { name: TransformationStage; summary: string }[];
} {
  const stages: { name: TransformationStage; summary: string }[] = [
    { name: 'Foundation', summary: 'Master compound movement mechanics, build baseline consistency, and establish nutrition awareness.' },
    { name: 'Fat Loss', summary: 'Sustain a controlled calorie deficit with high protein intake to reveal lean tissue.' },
    { name: 'Strength Development', summary: 'Drive mechanical tension on core lifts to raise working weights and neural efficiency.' },
    { name: 'Muscle Development', summary: 'Accumulate structured hypertrophy volume (10–20 sets/muscle/week) with controlled eccentrics.' },
    { name: 'Aesthetic Development', summary: 'Address lagging muscle groups, waist-to-shoulder proportion, and muscular detail.' },
    { name: 'Maintenance', summary: 'Consolidate achieved physique, health markers, and sustainable training rhythm.' },
  ];

  const totalSessions = sessions.length;
  let stage: TransformationStage = 'Foundation';

  if (totalSessions < 6 && profile.experience === 'beginner') {
    stage = 'Foundation';
  } else if (profile.primaryGoal === 'fat_loss' || profile.targetWeightKg < profile.currentWeightKg - 2) {
    stage = 'Fat Loss';
  } else if (profile.primaryGoal === 'strength') {
    stage = 'Strength Development';
  } else if (profile.primaryGoal === 'aesthetic') {
    stage = 'Aesthetic Development';
  } else if (profile.primaryGoal === 'maintenance' || profile.primaryGoal === 'mobility') {
    stage = 'Maintenance';
  } else {
    stage = 'Muscle Development';
  }

  // If user has moved within 1kg of target weight after sustained logging
  if (
    weightRecords.length >= 4 &&
    Math.abs(weightRecords[weightRecords.length - 1].weightKg - profile.targetWeightKg) <= 1.0 &&
    profile.primaryGoal === 'maintenance'
  ) {
    stage = 'Maintenance';
  }

  return {
    stage,
    stageIndex: stages.findIndex((s) => s.name === stage),
    stages,
  };
}

export function evaluateAchievements(
  sessions: WorkoutSession[],
  foodLogs: FoodLogEntry[],
  activities: ActivityRecord[],
  weightRecords: WeightRecord[]
): { list: Achievement[]; level: number; xp: number; nextLevelXp: number } {
  const totalWorkouts = sessions.length;
  const totalVolume = Math.round(sessions.reduce((sum, s) => sum + s.totalVolumeKg, 0));
  const totalPRs = sessions.reduce((sum, s) => sum + s.prsAchieved.length, 0);
  const totalCardioKm = Number(activities.reduce((sum, a) => sum + a.distanceKm, 0).toFixed(1));
  const streak = calculateCurrentStreak(sessions, activities);
  const nutritionDays = new Set(foodLogs.map((e) => e.date)).size;

  const list: Achievement[] = [
    {
      id: 'first_session',
      title: 'First Rep Logged',
      description: 'Complete and save your first training session.',
      category: 'Consistency',
      unlocked: totalWorkouts >= 1,
      progress: Math.min(totalWorkouts, 1),
      target: 1,
    },
    {
      id: 'ten_sessions',
      title: 'Iron Habit',
      description: 'Complete 10 full workout sessions.',
      category: 'Consistency',
      unlocked: totalWorkouts >= 10,
      progress: Math.min(totalWorkouts, 10),
      target: 10,
    },
    {
      id: 'volume_10k',
      title: '10-Ton Club',
      description: 'Move 10,000 kg of cumulative working volume.',
      category: 'Volume',
      unlocked: totalVolume >= 10000,
      progress: Math.min(totalVolume, 10000),
      target: 10000,
    },
    {
      id: 'volume_50k',
      title: 'Hypertrophy Architect',
      description: 'Move 50,000 kg of cumulative working volume.',
      category: 'Volume',
      unlocked: totalVolume >= 50000,
      progress: Math.min(totalVolume, 50000),
      target: 50000,
    },
    {
      id: 'first_pr',
      title: 'New Benchmark',
      description: 'Break a personal record in estimated 1RM or weight.',
      category: 'Strength',
      unlocked: totalPRs >= 1,
      progress: Math.min(totalPRs, 1),
      target: 1,
    },
    {
      id: 'streak_7',
      title: 'Seven-Day Discipline',
      description: 'Maintain an active training or cardio streak for 7 days.',
      category: 'Consistency',
      unlocked: streak >= 7,
      progress: Math.min(streak, 7),
      target: 7,
    },
    {
      id: 'nutrition_7',
      title: 'Macro Precision',
      description: 'Log nutrition across 7 distinct days.',
      category: 'Nutrition',
      unlocked: nutritionDays >= 7,
      progress: Math.min(nutritionDays, 7),
      target: 7,
    },
    {
      id: 'cardio_25',
      title: 'Conditioned Engine',
      description: 'Log 25 km of walking, running, or cycling.',
      category: 'Cardio',
      unlocked: totalCardioKm >= 25,
      progress: Math.min(totalCardioKm, 25),
      target: 25,
    },
    {
      id: 'weight_5',
      title: 'Tracked Transformation',
      description: 'Record 5 body weight check-ins.',
      category: 'Transformation',
      unlocked: weightRecords.length >= 5,
      progress: Math.min(weightRecords.length, 5),
      target: 5,
    },
  ];

  // Calm, sensible XP progression without rewarding overtraining
  const xp = totalWorkouts * 120 + totalPRs * 80 + nutritionDays * 40 + activities.length * 40 + weightRecords.length * 25;
  const level = Math.floor(xp / 500) + 1;
  const nextLevelXp = level * 500;

  return { list, level, xp, nextLevelXp };
}

export function getWeeklyChallenges(
  sessions: WorkoutSession[],
  foodLogs: FoodLogEntry[],
  activities: ActivityRecord[],
  trainingDaysTarget: number
): { id: string; title: string; progress: number; target: number; unit: string }[] {
  const weekDays = new Set(lastNDaysISO(7));
  const weekWorkouts = sessions.filter((s) => weekDays.has(s.finishedAt.slice(0, 10))).length;
  const weekFoodDays = new Set(foodLogs.filter((e) => weekDays.has(e.date)).map((e) => e.date)).size;
  const weekCardioMin = Math.round(
    activities.filter((a) => weekDays.has(a.date)).reduce((sum, a) => sum + a.durationSec / 60, 0)
  );

  return [
    {
      id: 'ch_workouts',
      title: 'Planned Training Sessions',
      progress: weekWorkouts,
      target: Math.max(2, Math.min(6, trainingDaysTarget)),
      unit: 'sessions',
    },
    {
      id: 'ch_nutrition',
      title: 'Nutrition Logging Days',
      progress: weekFoodDays,
      target: 5,
      unit: 'days',
    },
    {
      id: 'ch_cardio',
      title: 'Active Conditioning Time',
      progress: weekCardioMin,
      target: 90,
      unit: 'min',
    },
  ];
}
