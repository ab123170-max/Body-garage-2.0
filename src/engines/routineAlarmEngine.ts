import {
  DatabaseState,
  RoutineCategory,
  RoutineItem,
  RoutinePreferences,
} from '../types/fitness';
import { ADAPTIVE_PROGRAMS } from './adaptiveEngine';
import { ANATOMY_MUSCLES, computeAnatomyRecoveryMap } from './muscleAnatomyData';
import { calculateNutritionTargets, todayISO } from './science';

/* ============================================================================
 * 1. TIME UTILITIES (Timezone & DST safe using local wall-clock HH:MM)
 * ============================================================================ */

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return ((h % 24) + 24) % 24 * 60 + Math.max(0, Math.min(59, m));
}

export function minutesToTime(totalMin: number): string {
  const norm = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function currentHHMM(now = new Date()): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function isWithinQuietHours(hhmm: string, prefs: RoutinePreferences): boolean {
  if (!prefs.quietHoursEnabled) return false;
  const t = timeToMinutes(hhmm);
  const start = timeToMinutes(prefs.quietStartHHMM);
  const end = timeToMinutes(prefs.quietEndHHMM);
  if (start === end) return false;
  if (start < end) return t >= start && t < end;
  // Crosses midnight (e.g., 22:30 -> 06:00)
  return t >= start || t < end;
}

export const ROUTINE_CATEGORY_META: Record<RoutineCategory, { label: string; color: string }> = {
  fitness: { label: 'Fitness', color: 'text-orange-600 dark:text-orange-400' },
  workout: { label: 'Workouts', color: 'text-red-600 dark:text-red-400' },
  meal: { label: 'Meals', color: 'text-emerald-600 dark:text-emerald-400' },
  hydration: { label: 'Hydration', color: 'text-sky-600 dark:text-sky-400' },
  walking: { label: 'Walking', color: 'text-teal-600 dark:text-teal-400' },
  recovery: { label: 'Recovery', color: 'text-amber-600 dark:text-amber-400' },
  sleep: { label: 'Sleep', color: 'text-indigo-600 dark:text-indigo-400' },
  evaluation: { label: 'Daily / Weekly Review', color: 'text-violet-600 dark:text-violet-400' },
  personal: { label: 'Personal Schedule', color: 'text-slate-600 dark:text-slate-400' },
};

/* ============================================================================
 * 2. PERSONALIZED MEAL PLAN SUGGESTIONS BY DIET PREFERENCE
 * ============================================================================ */

function getPersonalizedMeals(db: DatabaseState) {
  const diet = db.profile.dietPreference;
  const targets = calculateNutritionTargets(db.profile);
  // Safe calorie scaling — respects Mifflin-St Jeor floor/cap computed in science.ts
  const scale = Math.max(0.75, Math.min(1.45, targets.calories / 2200));
  const sc = (base: number) => Math.round((base * scale) / 10) * 10;

  if (diet === 'vegan') {
    return {
      breakfast: { food: 'Tofu scramble with oats & berries', serving: '1 bowl + 1 fruit', kcal: sc(430) },
      morningSnack: { food: 'Roasted chickpeas & apple', serving: '1 cup chickpeas + 1 apple', kcal: sc(200) },
      lunch: { food: 'Lentil dal, brown rice & sautéed greens', serving: '1.5 cups dal + 1 cup rice', kcal: sc(560) },
      preWorkout: { food: 'Banana & peanut butter toast', serving: '1 banana + 1 slice toast', kcal: sc(230) },
      postWorkout: { food: 'Soy/pea protein shake & dates', serving: '1 scoop + 2 dates', kcal: sc(230) },
      eveningSnack: { food: 'Mixed nuts & cucumber slices', serving: '25 g nuts', kcal: sc(160) },
      dinner: { food: 'Bean & quinoa bowl with avocado', serving: '1 large bowl', kcal: sc(490) },
    };
  }
  if (diet === 'vegetarian') {
    return {
      breakfast: { food: 'Oats with milk, banana & almonds', serving: '1 bowl + 10 almonds', kcal: sc(440) },
      morningSnack: { food: 'Greek yogurt & seasonal fruit', serving: '1 cup yogurt', kcal: sc(180) },
      lunch: { food: 'Paneer curry, 2 roti & salad', serving: '100 g paneer + 2 roti', kcal: sc(570) },
      preWorkout: { food: 'Banana & light curd or toast', serving: '1 medium banana', kcal: sc(200) },
      postWorkout: { food: 'Whey or milk protein shake + fruit', serving: '1 scoop + 1 fruit', kcal: sc(240) },
      eveningSnack: { food: 'Roasted chana & green tea', serving: '1 small bowl', kcal: sc(150) },
      dinner: { food: 'Dal, grilled paneer/tofu & steamed veggies', serving: '1 bowl dal + 80 g paneer', kcal: sc(490) },
    };
  }
  if (diet === 'budget') {
    return {
      breakfast: { food: '2 boiled eggs, oats or beaten rice (chiura) & banana', serving: '2 eggs + 1 bowl + 1 banana', kcal: sc(430) },
      morningSnack: { food: 'Roasted chana / peanuts & seasonal fruit', serving: '1 small handful + fruit', kcal: sc(190) },
      lunch: { food: 'Dal-bhat, seasonal tarkari, egg or chicken curry', serving: '1 plate balanced dal-bhat', kcal: sc(590) },
      preWorkout: { food: 'Banana & black tea/coffee', serving: '1 medium banana', kcal: sc(180) },
      postWorkout: { food: '3 boiled egg whites (or soya chunks) & fruit', serving: '3 whites + 1 fruit', kcal: sc(220) },
      eveningSnack: { food: 'Roasted soya/chana & cucumber', serving: '1 small bowl', kcal: sc(160) },
      dinner: { food: '2–3 roti, thick lentil dal & veggies/chicken', serving: '1 bowl dal + side protein', kcal: sc(490) },
    };
  }
  return {
    breakfast: { food: 'Two boiled eggs, 2 roti & fruit', serving: '2 eggs + 2 roti + 1 fruit', kcal: sc(440) },
    morningSnack: { food: 'Yogurt bowl or handful of almonds', serving: '1 cup yogurt', kcal: sc(180) },
    lunch: { food: 'Grilled chicken, rice, dal & salad', serving: '150 g chicken + 1 cup rice', kcal: sc(580) },
    preWorkout: { food: 'Banana & black coffee or light toast', serving: '1 banana + 1 toast', kcal: sc(210) },
    postWorkout: { food: 'Protein shake with banana or eggs', serving: '1 scoop (or 3 egg whites)', kcal: sc(230) },
    eveningSnack: { food: 'Roasted chana / boiled egg & fruit', serving: '1 small serving', kcal: sc(160) },
    dinner: { food: 'Chicken or fish, vegetables & 2 roti', serving: '150 g protein + veggies', kcal: sc(500) },
  };
}

/* ============================================================================
 * 3. AUTOMATIC DAILY ROUTINE GENERATOR (UNIFIED: FITNESS + FOOD + WATER)
 * Avoids overlapping reminders and honors user's wake/sleep/work/workout times!
 * ============================================================================ */

function resolveNoOverlap(items: RoutineItem[], minGapMin = 15): RoutineItem[] {
  const sorted = [...items].sort((a, b) => timeToMinutes(a.timeHHMM) - timeToMinutes(b.timeHHMM));
  let lastMin = -999;
  return sorted.map((it) => {
    let t = timeToMinutes(it.timeHHMM);
    if (lastMin >= 0 && t < lastMin + minGapMin) {
      t = lastMin + minGapMin;
    }
    lastMin = t;
    return { ...it, timeHHMM: minutesToTime(t) };
  });
}

export function generatePersonalizedRoutine(
  db: DatabaseState,
  prefsOverride?: RoutinePreferences
): RoutineItem[] {
  const prefs = prefsOverride || db.routineState.preferences;
  const wakeMin = timeToMinutes(prefs.wakeTimeHHMM);
  const bedRaw = timeToMinutes(prefs.bedTimeHHMM);
  const bedMin = bedRaw <= wakeMin ? bedRaw + 1440 : bedRaw;
  const workStartMin = timeToMinutes(prefs.workStartHHMM);
  const workoutMin = timeToMinutes(prefs.workoutTimeHHMM);
  const everyDay = [0, 1, 2, 3, 4, 5, 6];
  const meals = getPersonalizedMeals(db);
  const waterTargetL = Math.max(1.5, Math.min(5, db.settings.waterTargetLiters || 2.5));
  const prog = ADAPTIVE_PROGRAMS[db.adaptiveAssessment.programId] || ADAPTIVE_PROGRAMS.muscle_building;

  const items: RoutineItem[] = [];

  // 1. Wake-up reminder
  items.push({
    id: 'rt_wake',
    title: 'Wake Up & Reset',
    description: 'Stand up, open curtains for daylight, and take 5 deep breaths.',
    timeHHMM: minutesToTime(wakeMin),
    durationMin: 10,
    category: 'sleep',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'wake_siren',
    actionTarget: 'daily_sop',
  });

  // 2. Morning Hydration
  items.push({
    id: 'rt_water_morning',
    title: 'Morning Hydration',
    description: 'Start your day with a comfortable glass of water after waking.',
    timeHHMM: minutesToTime(wakeMin + 15),
    durationMin: 5,
    category: 'hydration',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'water_drop',
    actionTarget: 'water_tracker',
    waterMlSuggestion: 350,
  });

  // 3. Morning Mobility
  items.push({
    id: 'rt_mobility',
    title: 'Morning Mobility',
    description: '5–10 min gentle neck, shoulder, thoracic spine, and hip circles.',
    timeHHMM: minutesToTime(wakeMin + 30),
    durationMin: 10,
    category: 'recovery',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'gentle_ping',
    actionTarget: 'muscle_recovery',
  });

  // 4. Morning Cardio (only if user opted in or fat_loss/athletic goal)
  if (prefs.includeMorningCardio) {
    items.push({
      id: 'rt_morning_cardio',
      title: 'Morning Walk / Light Cardio',
      description: '20–30 min comfortable pace outdoors or treadmill to wake up circulation.',
      timeHHMM: minutesToTime(wakeMin + 45),
      durationMin: 25,
      category: 'walking',
      enabled: true,
      alarmEnabled: true,
      repeatDays: everyDay,
      soundId: 'workout_pulse',
      actionTarget: 'daily_sop',
    });
  }

  // 5. Breakfast
  items.push({
    id: 'rt_breakfast',
    title: 'Breakfast',
    description: `Planned: ${meals.breakfast.food} (${meals.breakfast.serving}).`,
    timeHHMM: minutesToTime(wakeMin + (prefs.includeMorningCardio ? 80 : 50)),
    durationMin: 25,
    category: 'meal',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'meal_chime',
    actionTarget: 'nutrition_log',
    plannedFood: meals.breakfast.food,
    servingLabel: meals.breakfast.serving,
    estimatedCalories: meals.breakfast.kcal,
    mealSlot: 'Breakfast',
  });

  // 6. Work / Daily Activity Start
  items.push({
    id: 'rt_work_start',
    title: 'Work / Daily Focus Block',
    description: 'Begin your primary daily schedule. Stand up and stretch lightly every 60–90 minutes.',
    timeHHMM: minutesToTime(workStartMin),
    durationMin: 30,
    category: 'personal',
    enabled: true,
    alarmEnabled: false,
    repeatDays: [1, 2, 3, 4, 5],
    soundId: 'gentle_ping',
    actionTarget: 'none',
  });

  // Morning Snack (if enabled)
  if (prefs.includeSnacks) {
    items.push({
      id: 'rt_snack_morning',
      title: 'Morning Snack',
      description: `Planned: ${meals.morningSnack.food} (${meals.morningSnack.serving}).`,
      timeHHMM: minutesToTime(workStartMin + 90),
      durationMin: 10,
      category: 'meal',
      enabled: true,
      alarmEnabled: true,
      repeatDays: everyDay,
      soundId: 'meal_chime',
      actionTarget: 'nutrition_log',
      plannedFood: meals.morningSnack.food,
      servingLabel: meals.morningSnack.serving,
      estimatedCalories: meals.morningSnack.kcal,
      mealSlot: 'Snacks',
    });
  }

  // Midday Hydration Alarms (evenly spaced, safe amounts — never excessive!)
  const midMorningMin = Math.round(wakeMin + (bedMin - wakeMin) * 0.28);
  const midAfternoonMin = Math.round(wakeMin + (bedMin - wakeMin) * 0.56);
  const eveningHydrateMin = Math.round(wakeMin + (bedMin - wakeMin) * 0.78);
  const perCupMl = Math.round((waterTargetL * 1000) / 7 / 50) * 50;

  items.push({
    id: 'rt_water_midmorning',
    title: 'Mid-Morning Hydration',
    description: 'Drink at a comfortable pace to stay steadily hydrated. Respect any medical fluid limits.',
    timeHHMM: minutesToTime(midMorningMin),
    durationMin: 5,
    category: 'hydration',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'water_drop',
    actionTarget: 'water_tracker',
    waterMlSuggestion: perCupMl,
  });

  // 7. Lunch
  items.push({
    id: 'rt_lunch',
    title: 'Lunch',
    description: `Planned: ${meals.lunch.food} (${meals.lunch.serving}).`,
    timeHHMM: minutesToTime(Math.max(workStartMin + 180, wakeMin + 360)),
    durationMin: 30,
    category: 'meal',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'meal_chime',
    actionTarget: 'nutrition_log',
    plannedFood: meals.lunch.food,
    servingLabel: meals.lunch.serving,
    estimatedCalories: meals.lunch.kcal,
    mealSlot: 'Lunch',
  });

  // Afternoon Hydration
  items.push({
    id: 'rt_water_afternoon',
    title: 'Afternoon Hydration',
    description: 'Keep sipping steadily through the afternoon.',
    timeHHMM: minutesToTime(midAfternoonMin),
    durationMin: 5,
    category: 'hydration',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'water_drop',
    actionTarget: 'water_tracker',
    waterMlSuggestion: perCupMl,
  });

  // 8. Pre-workout Meal
  items.push({
    id: 'rt_preworkout',
    title: 'Pre-Workout Fuel',
    description: `Light fuel ~60 min before training: ${meals.preWorkout.food} (${meals.preWorkout.serving}).`,
    timeHHMM: minutesToTime(workoutMin - 60),
    durationMin: 15,
    category: 'meal',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'meal_chime',
    actionTarget: 'nutrition_log',
    plannedFood: meals.preWorkout.food,
    servingLabel: meals.preWorkout.serving,
    estimatedCalories: meals.preWorkout.kcal,
    mealSlot: 'Snacks',
  });

  // 9. Gym / Home Workout (includes prep cue & rest discipline)
  items.push({
    id: 'rt_workout',
    title: 'Workout Session',
    description: `Time for ${prog.name}! Start with warm-up, follow AI weight & tempo, and honor rest intervals.`,
    timeHHMM: minutesToTime(workoutMin),
    durationMin: db.adaptiveAssessment.minutesPerSession || 55,
    category: 'workout',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'workout_pulse',
    actionTarget: 'today_workout',
  });

  // 10. Post-workout Nutrition
  items.push({
    id: 'rt_postworkout',
    title: 'Post-Workout Nutrition',
    description: `Support recovery: ${meals.postWorkout.food} (${meals.postWorkout.serving}) + water.`,
    timeHHMM: minutesToTime(workoutMin + (db.adaptiveAssessment.minutesPerSession || 55) + 15),
    durationMin: 20,
    category: 'meal',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'meal_chime',
    actionTarget: 'nutrition_log',
    plannedFood: meals.postWorkout.food,
    servingLabel: meals.postWorkout.serving,
    estimatedCalories: meals.postWorkout.kcal,
    mealSlot: 'Snacks',
  });

  // Evening Snack (if enabled and distinct from post-workout)
  if (prefs.includeSnacks) {
    items.push({
      id: 'rt_snack_evening',
      title: 'Evening Snack',
      description: `Planned: ${meals.eveningSnack.food} (${meals.eveningSnack.serving}).`,
      timeHHMM: minutesToTime(workoutMin + (db.adaptiveAssessment.minutesPerSession || 55) + 50),
      durationMin: 15,
      category: 'meal',
      enabled: true,
      alarmEnabled: false,
      repeatDays: everyDay,
      soundId: 'meal_chime',
      actionTarget: 'nutrition_log',
      plannedFood: meals.eveningSnack.food,
      servingLabel: meals.eveningSnack.serving,
      estimatedCalories: meals.eveningSnack.kcal,
      mealSlot: 'Snacks',
    });
  }

  // Evening Hydration
  items.push({
    id: 'rt_water_evening',
    title: 'Evening Hydration Check',
    description: 'Top up comfortably before dinner so late-night trips do not disrupt sleep.',
    timeHHMM: minutesToTime(eveningHydrateMin),
    durationMin: 5,
    category: 'hydration',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'water_drop',
    actionTarget: 'water_tracker',
    waterMlSuggestion: perCupMl,
  });

  // 11. Dinner
  items.push({
    id: 'rt_dinner',
    title: 'Dinner',
    description: `Planned: ${meals.dinner.food} (${meals.dinner.serving}).`,
    timeHHMM: minutesToTime(bedMin - 150),
    durationMin: 30,
    category: 'meal',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'meal_chime',
    actionTarget: 'nutrition_log',
    plannedFood: meals.dinner.food,
    servingLabel: meals.dinner.serving,
    estimatedCalories: meals.dinner.kcal,
    mealSlot: 'Dinner',
  });

  // 12. Evening Walk (if enabled)
  if (prefs.includeEveningWalk) {
    items.push({
      id: 'rt_evening_walk',
      title: 'Evening Recovery Walk',
      description: '15–20 min relaxed walk after dinner to aid digestion and wind down.',
      timeHHMM: minutesToTime(bedMin - 105),
      durationMin: 20,
      category: 'walking',
      enabled: true,
      alarmEnabled: true,
      repeatDays: everyDay,
      soundId: 'gentle_ping',
      actionTarget: 'daily_sop',
    });
  }

  // 13. Daily Nutrition & Progress Summary Alert (non-shaming!)
  items.push({
    id: 'rt_daily_summary',
    title: 'Daily Summary & Reflection',
    description: 'Review completed meals, protein, water intake, and workout feedback calmly — no guilt for missed items.',
    timeHHMM: minutesToTime(bedMin - 65),
    durationMin: 10,
    category: 'evaluation',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'gentle_ping',
    actionTarget: 'reports',
    isSummaryAlert: true,
  });

  // 14. Sleep Preparation
  items.push({
    id: 'rt_sleep_prep',
    title: 'Sleep Preparation',
    description: 'Dim screens, prepare gym clothes for tomorrow, and relax your breathing.',
    timeHHMM: minutesToTime(bedMin - 35),
    durationMin: 20,
    category: 'sleep',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'sleep_bell',
    actionTarget: 'muscle_recovery',
  });

  // 15. Bedtime Reminder
  items.push({
    id: 'rt_bedtime',
    title: 'Bedtime — Recover & Grow',
    description: 'Aim for 7–9 hours of restful sleep so muscles and energy rebuild overnight.',
    timeHHMM: minutesToTime(bedMin),
    durationMin: 10,
    category: 'sleep',
    enabled: true,
    alarmEnabled: true,
    repeatDays: everyDay,
    soundId: 'sleep_bell',
    actionTarget: 'none',
  });

  return resolveNoOverlap(items, 15);
}

/* ============================================================================
 * 4. DYNAMIC VOICE ANNOUNCEMENT BUILDER
 * Includes exact user examples for Meals, Hydration, Workout, and Daily Summary!
 * ============================================================================ */

export function buildVoiceAnnouncement(item: RoutineItem, db: DatabaseState): string {
  const today = todayISO();
  if (item.category === 'hydration') {
    const targetL = db.settings.waterTargetLiters || 2.5;
    const recordedL = db.waterLogs.find((w) => w.date === today)?.liters || 0;
    const recordedMl = Math.round(recordedL * 1000);
    return `Time to hydrate! Your daily water target is ${targetL.toFixed(1)} litres. You have recorded ${recordedMl} millilitres so far.`;
  }

  if (item.category === 'meal') {
    const foodLine = item.plannedFood
      ? `Your planned ${item.title.toLowerCase()} is ${item.plannedFood}.`
      : item.description;
    return `It's ${item.title.toLowerCase()} time! ${foodLine}`;
  }

  if (item.category === 'workout') {
    const todayPlan = db.adaptiveSchedule.find((d) => d.date === today) || db.adaptiveSchedule[0];
    if (todayPlan?.isRecoveryDay) {
      return `Good check-in! Today is a scheduled recovery day. Focus on gentle mobility, walking, and hydration.`;
    }
    const focus = todayPlan?.focusLabel || 'today’s planned workout';
    return `Good morning! It is time for your workout. Today's session focuses on ${focus}. Start with your warm-up.`;
  }

  if (item.isSummaryAlert) {
    const summary = computeDailyNutritionHydrationSummary(db, today);
    return `Daily summary ready! You logged ${summary.mealsCompleted} meals, ${summary.totalCalories} calories, ${summary.totalProteinG} grams of protein, and ${summary.waterMl} millilitres of water. Great effort today — rest well.`;
  }

  return `${item.title}. ${item.description}`;
}

/* ============================================================================
 * 5. DAILY NUTRITION, HYDRATION & ROUTINE SUMMARIES (Non-shaming!)
 * ============================================================================ */

export function computeDailyNutritionHydrationSummary(db: DatabaseState, date = todayISO()) {
  const logs = db.foodLogs.filter((f) => f.date === date);
  const totalCalories = Math.round(logs.reduce((s, f) => s + f.calories, 0));
  const totalProteinG = Math.round(logs.reduce((s, f) => s + f.proteinG, 0) * 10) / 10;
  const waterL = db.waterLogs.find((w) => w.date === date)?.liters || 0;
  const waterMl = Math.round(waterL * 1000);
  const waterTargetMl = Math.round((db.settings.waterTargetLiters || 2.5) * 1000);
  const waterPct = Math.min(100, Math.round((waterMl / Math.max(1, waterTargetMl)) * 100));

  const mealItems = db.routineState.items.filter((i) => i.category === 'meal' && i.enabled);
  const mealsCompleted = mealItems.filter((m) =>
    db.routineState.completions.some((c) => c.date === date && c.itemId === m.id && c.status === 'completed')
  ).length;
  const mealsSkipped = mealItems.filter((m) =>
    db.routineState.completions.some((c) => c.date === date && c.itemId === m.id && c.status === 'skipped')
  ).length;
  const mealsRemaining = Math.max(0, mealItems.length - mealsCompleted - mealsSkipped);

  return {
    totalCalories,
    totalProteinG,
    waterL,
    waterMl,
    waterTargetMl,
    waterPct,
    mealsPlanned: mealItems.length,
    mealsCompleted,
    mealsMissedOrRemaining: mealsRemaining,
    mealsSkipped,
    encouragement:
      mealsCompleted >= 3 && waterPct >= 75
        ? 'Solid consistency today — steady fueling supports recovery.'
        : 'Every meal and glass logged counts. Tomorrow is a fresh chance to build rhythm — no pressure.',
  };
}

export function getNextUpcomingRoutineItem(
  db: DatabaseState,
  now = new Date()
): { item: RoutineItem | null; minutesUntil: number; todayDone: number; todayTotal: number } {
  const today = todayISO();
  const dow = now.getDay();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const todaysItems = db.routineState.items
    .filter((i) => i.enabled && i.repeatDays.includes(dow) && db.routineState.preferences.categoryEnabled[i.category])
    .sort((a, b) => timeToMinutes(a.timeHHMM) - timeToMinutes(b.timeHHMM));

  const doneSet = new Set(
    db.routineState.completions
      .filter((c) => c.date === today && (c.status === 'completed' || c.status === 'skipped'))
      .map((c) => c.itemId)
  );

  const todayDone = todaysItems.filter((i) => doneSet.has(i.id)).length;
  const nextItem =
    todaysItems.find((i) => !doneSet.has(i.id) && timeToMinutes(i.timeHHMM) >= nowMin) ||
    todaysItems.find((i) => !doneSet.has(i.id)) ||
    null;

  if (!nextItem) {
    return { item: null, minutesUntil: 0, todayDone, todayTotal: todaysItems.length };
  }

  let diff = timeToMinutes(nextItem.timeHHMM) - nowMin;
  if (diff < 0) diff += 1440;
  return { item: nextItem, minutesUntil: diff, todayDone, todayTotal: todaysItems.length };
}

/* ============================================================================
 * 6. WEEKLY ROUTINE AUTOMATION (Never blindly bumps load on new week!)
 * ============================================================================ */

export function buildWeeklyRoutineReview(db: DatabaseState): {
  sessionsLast7Days: number;
  targetSessions: number;
  missedWorkouts: number;
  avgCompletionPct: number;
  recommendation: string;
  shouldIncreaseLoad: boolean;
} {
  const weekAgoMs = Date.now() - 7 * 86400_000;
  const sessionsLast7Days = db.workoutSessions.filter((s) => new Date(s.finishedAt).getTime() >= weekAgoMs).length;
  const targetSessions = Math.max(1, db.adaptiveAssessment.daysPerWeek);
  const missedWorkouts = Math.max(0, targetSessions - sessionsLast7Days);

  const recMap = computeAnatomyRecoveryMap(db);
  const redCount = ANATOMY_MUSCLES.filter((m) => recMap[m.id].zone === 'RED').length;
  const orangeCount = ANATOMY_MUSCLES.filter((m) => recMap[m.id].zone === 'ORANGE').length;

  const recentCompletions = db.routineState.completions.filter((c) => new Date(c.timestamp).getTime() >= weekAgoMs);
  const completedCnt = recentCompletions.filter((c) => c.status === 'completed').length;
  const avgCompletionPct = Math.min(100, Math.round((completedCnt / Math.max(1, recentCompletions.length)) * 100));

  if (redCount > 0) {
    return {
      sessionsLast7Days,
      targetSessions,
      missedWorkouts,
      avgCompletionPct,
      shouldIncreaseLoad: false,
      recommendation: 'Next week stays conservative: RED recovery zone flagged. Keep pain-free mobility and reduce heavy loading until symptoms settle.',
    };
  }
  if (orangeCount >= 3 || missedWorkouts >= 2) {
    return {
      sessionsLast7Days,
      targetSessions,
      missedWorkouts,
      avgCompletionPct,
      shouldIncreaseLoad: false,
      recommendation: 'Hold current weights for next week and focus on hitting consistent workout, meal, and sleep reminders before progressing.',
    };
  }
  return {
    sessionsLast7Days,
    targetSessions,
    missedWorkouts,
    avgCompletionPct,
    shouldIncreaseLoad: false, // Only earned session-by-session through clean logged reps — never blindly on a calendar flip!
    recommendation: 'Solid consistency! Keep repeating this routine next week. Weights only increase when individual exercises earn clean pain-free progressions.',
  };
}

/* ============================================================================
 * 7. .ICS CALENDAR ALARM EXPORT (Real OS-level wake-up delivery on Android/iOS)
 * Lets users import fixed daily alarms into Android Clock / Google Calendar
 * so alarms still fire even when the browser app is closed or after reboot!
 * ============================================================================ */

export function generateRoutineIcsCalendar(items: RoutineItem[]): string {
  const dayMap = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const now = new Date();
  const dateStamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Muscle Mania//Daily Routine Alarms//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Muscle Mania Daily Routine',
  ];

  for (const it of items) {
    if (!it.enabled || !it.alarmEnabled) continue;
    const [hh, mm] = it.timeHHMM.split(':').map((n) => String(Number(n) || 0).padStart(2, '0'));
    const endMin = timeToMinutes(it.timeHHMM) + Math.max(5, it.durationMin);
    const eh = String(Math.floor((endMin % 1440) / 60)).padStart(2, '0');
    const em = String(endMin % 60).padStart(2, '0');
    const byDay = (it.repeatDays.length > 0 ? it.repeatDays : [0, 1, 2, 3, 4, 5, 6]).map((d) => dayMap[d]).join(',');
    const desc = (it.description + (it.plannedFood ? ` | Food: ${it.plannedFood}` : '')).replace(/\n/g, ' ');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:bodygarage-${it.id}@local`);
    lines.push(`SUMMARY:${it.title}`);
    lines.push(`DESCRIPTION:${desc}`);
    lines.push(`DTSTART:${dateStamp}T${hh}${mm}00`);
    lines.push(`DTEND:${dateStamp}T${eh}${em}00`);
    lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${byDay}`);
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${it.title}`);
    lines.push('TRIGGER:PT0M');
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadRoutineIcs(items: RoutineItem[]) {
  const ics = generateRoutineIcsCalendar(items);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `body-garage-routine-${todayISO()}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* ============================================================================
 * 8. SMART ROUTINE ADAPTATION (Fatigue, Limited Time, Missed Workout, Goal)
 * Never forces users to train through pain or inadequate recovery!
 * ============================================================================ */

export type RoutineAdaptationReason =
  | 'fatigue_recovery'
  | 'limited_time'
  | 'missed_workout'
  | 'goal_change';

export function adaptDailyRoutine(
  db: DatabaseState,
  reason: RoutineAdaptationReason
): { items: RoutineItem[]; note: string } {
  const base =
    db.routineState.items.length > 0
      ? db.routineState.items.map((it) => ({ ...it }))
      : generatePersonalizedRoutine(db);

  if (reason === 'fatigue_recovery') {
    const adapted = base.map((it) => {
      if (it.category === 'workout') {
        return {
          ...it,
          title: 'Active Recovery & Gentle Mobility',
          description: 'Fatigue / recovery mode active: swap heavy lifting for 20 min gentle stretching, light walking, and extra rest.',
          durationMin: 25,
          actionTarget: 'muscle_recovery' as const,
        };
      }
      if (it.id === 'rt_sleep_prep') {
        return {
          ...it,
          timeHHMM: minutesToTime(timeToMinutes(it.timeHHMM) - 20),
          description: 'Earlier wind-down tonight for extra recovery and deep sleep.',
        };
      }
      return it;
    });
    return {
      items: resolveNoOverlap(adapted, 15),
      note: 'Swapped today’s workout for active recovery & shifted sleep prep 20 min earlier.',
    };
  }

  if (reason === 'limited_time') {
    const adapted = base.map((it) => {
      if (it.category === 'workout') {
        return {
          ...it,
          title: 'Express 30-Min Smart Workout',
          description: 'Condensed session: focus on warm-up + 2 key compound lifts + 1 accessory finisher.',
          durationMin: 30,
        };
      }
      if (it.id === 'rt_morning_cardio') {
        return { ...it, enabled: false };
      }
      return it;
    });
    return {
      items: resolveNoOverlap(adapted, 15),
      note: 'Condensed workout to 30 min and paused optional morning cardio to save time.',
    };
  }

  if (reason === 'missed_workout') {
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const rescheduleMin = Math.min(20 * 60 + 30, nowMin + 45);
    const adapted = base.map((it) => {
      if (it.category === 'workout') {
        return {
          ...it,
          timeHHMM: minutesToTime(rescheduleMin),
          description: 'Rescheduled after missed window — do a shorter focused session or switch to recovery if tired.',
          durationMin: 35,
        };
      }
      return it;
    });
    return {
      items: resolveNoOverlap(adapted, 15),
      note: `Rescheduled workout to ${formatTime12h(minutesToTime(rescheduleMin))} (35 min focused) — no guilt if you prefer recovery today.`,
    };
  }

  // goal_change: rebuild fresh from updated profile/goal/diet targets
  const fresh = generatePersonalizedRoutine(db);
  return {
    items: fresh,
    note: 'Rebuilt full daily routine, meal portions, and hydration targets from your latest profile & goals.',
  };
}

