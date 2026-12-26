import { DietPreference, FoodLogEntry, MealSlot } from '../types/fitness';
import { lastNDaysISO } from './science';

export interface MacroTotals {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export function sumMacros(entries: FoodLogEntry[]): MacroTotals {
  return entries.reduce<MacroTotals>(
    (acc, e) => ({
      calories: Math.round(acc.calories + e.calories),
      proteinG: Math.round((acc.proteinG + e.proteinG) * 10) / 10,
      carbsG: Math.round((acc.carbsG + e.carbsG) * 10) / 10,
      fatG: Math.round((acc.fatG + e.fatG) * 10) / 10,
      fiberG: Math.round((acc.fiberG + e.fiberG) * 10) / 10,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
  );
}

export function getWeeklyNutritionReport(foodLogs: FoodLogEntry[]): {
  date: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  entriesCount: number;
}[] {
  const days = lastNDaysISO(7);
  return days.map((date) => {
    const dayEntries = foodLogs.filter((e) => e.date === date);
    const totals = sumMacros(dayEntries);
    return { date, ...totals, entriesCount: dayEntries.length };
  });
}

export interface MealPlanTemplate {
  id: string;
  name: string;
  preference: DietPreference;
  description: string;
  meals: { slot: MealSlot; items: { foodId: string; servings: number }[] }[];
}

export const MEAL_PLAN_TEMPLATES: MealPlanTemplate[] = [
  {
    id: 'tpl_hypertrophy_std',
    name: 'Lean Hypertrophy Day',
    preference: 'high_protein',
    description: 'High-protein bodybuilding split centered around digestible carbs around training.',
    meals: [
      { slot: 'Breakfast', items: [{ foodId: 'oats', servings: 1.5 }, { foodId: 'egg_whole', servings: 3 }, { foodId: 'banana', servings: 1 }] },
      { slot: 'Lunch', items: [{ foodId: 'chicken_breast', servings: 1.5 }, { foodId: 'jasmine_rice', servings: 1.5 }, { foodId: 'broccoli', servings: 1 }, { foodId: 'avocado', servings: 0.5 }] },
      { slot: 'Dinner', items: [{ foodId: 'salmon', servings: 1 }, { foodId: 'sweet_potato', servings: 1.5 }, { foodId: 'spinach', servings: 1 }] },
      { slot: 'Snacks', items: [{ foodId: 'whey_protein', servings: 1 }, { foodId: 'greek_yogurt', servings: 1 }, { foodId: 'almonds', servings: 1 }] },
    ],
  },
  {
    id: 'tpl_veg_muscle',
    name: 'Vegetarian Muscle Builder',
    preference: 'vegetarian',
    description: 'Complete dairy, egg, and legume proteins tuned for strength and muscle gain.',
    meals: [
      { slot: 'Breakfast', items: [{ foodId: 'greek_yogurt', servings: 1.5 }, { foodId: 'oats', servings: 1 }, { foodId: 'blueberries', servings: 1 }] },
      { slot: 'Lunch', items: [{ foodId: 'paneer', servings: 1.5 }, { foodId: 'brown_rice', servings: 1.5 }, { foodId: 'broccoli', servings: 1 }] },
      { slot: 'Dinner', items: [{ foodId: 'lentils', servings: 1.5 }, { foodId: 'quinoa', servings: 1 }, { foodId: 'olive_oil', servings: 1 }] },
      { slot: 'Snacks', items: [{ foodId: 'cottage_cheese', servings: 1 }, { foodId: 'peanut_butter', servings: 1 }, { foodId: 'banana', servings: 1 }] },
    ],
  },
  {
    id: 'tpl_vegan_power',
    name: 'Plant-Based Performance',
    preference: 'vegan',
    description: 'Tofu, tempeh, lentils, and plant protein powder delivering high amino density.',
    meals: [
      { slot: 'Breakfast', items: [{ foodId: 'oats', servings: 1.5 }, { foodId: 'pea_protein', servings: 1 }, { foodId: 'peanut_butter', servings: 1 }] },
      { slot: 'Lunch', items: [{ foodId: 'tofu_firm', servings: 2 }, { foodId: 'quinoa', servings: 1.5 }, { foodId: 'spinach', servings: 1 }] },
      { slot: 'Dinner', items: [{ foodId: 'tempeh', servings: 1.5 }, { foodId: 'sweet_potato', servings: 1.5 }, { foodId: 'avocado', servings: 0.5 }] },
      { slot: 'Snacks', items: [{ foodId: 'edamame', servings: 1 }, { foodId: 'chickpeas', servings: 1 }] },
    ],
  },
  {
    id: 'tpl_budget_bulk',
    name: 'Budget Physique Essentials',
    preference: 'budget',
    description: 'Cost-effective whole-food staples with maximum protein and carbs per dollar.',
    meals: [
      { slot: 'Breakfast', items: [{ foodId: 'egg_whole', servings: 3 }, { foodId: 'oats', servings: 1.5 }, { foodId: 'banana', servings: 1 }] },
      { slot: 'Lunch', items: [{ foodId: 'chicken_thigh', servings: 1.5 }, { foodId: 'white_rice', servings: 2 }, { foodId: 'broccoli', servings: 1 }] },
      { slot: 'Dinner', items: [{ foodId: 'tuna_canned', servings: 1.5 }, { foodId: 'potato_baked', servings: 1.5 }, { foodId: 'black_beans', servings: 1 }] },
      { slot: 'Snacks', items: [{ foodId: 'peanut_butter', servings: 1.5 }, { foodId: 'whole_milk', servings: 1 }] },
    ],
  },
  {
    id: 'tpl_nepali_budget',
    name: 'Nepali Budget Balanced Day',
    preference: 'budget',
    description: 'High-protein dal, bhat, tarkari, roti, chana, rajma, and soya chunks (bhatmas) built for everyday affordability.',
    meals: [
      { slot: 'Breakfast', items: [{ foodId: 'chana_chickpeas_nepal', servings: 1 }, { foodId: 'egg_whole', servings: 2 }, { foodId: 'banana', servings: 1 }] },
      { slot: 'Lunch', items: [{ foodId: 'bhat_steamed_rice', servings: 1 }, { foodId: 'lentils', servings: 1 }, { foodId: 'tarkari_mixed_veg', servings: 1 }, { foodId: 'soya_chunks_bhatmas', servings: 1 }] },
      { slot: 'Dinner', items: [{ foodId: 'roti_chapati', servings: 1 }, { foodId: 'rajma_kidney_beans', servings: 1 }, { foodId: 'gundruk_saag', servings: 1 }] },
      { slot: 'Snacks', items: [{ foodId: 'whole_milk', servings: 1 }, { foodId: 'peanut_butter', servings: 1 }] },
    ],
  },
];
