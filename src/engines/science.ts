import { ActivityLevel, CardioModality, Gender, GoalType, UnitSystem, UserProfile } from '../types/fitness';

export const KG_TO_LB = 2.20462262;
export const CM_TO_IN = 0.39370079;
export const KM_TO_MI = 0.62137119;

export function formatWeight(kg: number, units: UnitSystem, decimals = 1): string {
  const val = units === 'imperial' ? kg * KG_TO_LB : kg;
  const suffix = units === 'imperial' ? 'lb' : 'kg';
  return `${val.toFixed(decimals)} ${suffix}`;
}

export function weightValue(kg: number, units: UnitSystem): number {
  return Number((units === 'imperial' ? kg * KG_TO_LB : kg).toFixed(1));
}

export function inputToKg(value: number, units: UnitSystem): number {
  return units === 'imperial' ? value / KG_TO_LB : value;
}

export function kgToLb(kg: number, decimals = 1): number {
  return Number((kg * KG_TO_LB).toFixed(decimals));
}

export function lbToKg(lb: number, decimals = 2): number {
  return Number((lb / KG_TO_LB).toFixed(decimals));
}

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const totalInches = Math.max(0, cm * CM_TO_IN);
  let feet = Math.floor(totalInches / 12);
  let inches = Math.round(totalInches - feet * 12);
  if (inches === 12) {
    feet += 1;
    inches = 0;
  }
  return { feet, inches };
}

export function feetInchesToCm(feet: number, inches: number): number {
  const totalInches = feet * 12 + inches;
  return Number((totalInches / CM_TO_IN).toFixed(1));
}

export function formatLength(cm: number, units: UnitSystem, decimals = 1): string {
  const val = units === 'imperial' ? cm * CM_TO_IN : cm;
  const suffix = units === 'imperial' ? 'in' : 'cm';
  return `${val.toFixed(decimals)} ${suffix}`;
}

export function formatDistance(km: number, units: UnitSystem, decimals = 2): string {
  const val = units === 'imperial' ? km * KM_TO_MI : km;
  const suffix = units === 'imperial' ? 'mi' : 'km';
  return `${val.toFixed(decimals)} ${suffix}`;
}

/**
 * BMI = weight (kg) / [height (m)]^2
 */
export function calculateBMI(weightKg: number, heightCm: number): { value: number; category: string } {
  const heightM = Math.max(heightCm / 100, 0.5);
  const bmi = weightKg / (heightM * heightM);
  let category = 'Normal';
  if (bmi < 18.5) category = 'Underweight';
  else if (bmi < 25) category = 'Normal';
  else if (bmi < 30) category = 'Overweight';
  else category = 'Obese';
  return { value: Number(bmi.toFixed(1)), category };
}

/**
 * Mifflin-St Jeor Equation for Basal Metabolic Rate (kcal/day)
 */
export function calculateBMR(weightKg: number, heightCm: number, age: number, gender: Gender): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  if (gender === 'male') return Math.round(base + 5);
  if (gender === 'female') return Math.round(base - 161);
  return Math.round(base - 78);
}

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  athlete: 1.9,
};

export function calculateTDEE(profile: UserProfile): number {
  const bmr = calculateBMR(profile.currentWeightKg, profile.heightCm, profile.age, profile.gender);
  return Math.round(bmr * ACTIVITY_MULTIPLIERS[profile.activityLevel]);
}

export function getCalorieDeltaForGoal(goal: GoalType, hypertrophyMode: boolean): number {
  if (hypertrophyMode && (goal === 'hypertrophy' || goal === 'muscle_building' || goal === 'aesthetic')) {
    return 300; // Clean lean hypertrophy surplus
  }
  switch (goal) {
    case 'fat_loss':
      return -450;
    case 'hypertrophy':
    case 'muscle_building':
      return 275;
    case 'strength':
      return 200;
    case 'aesthetic':
      return -150;
    case 'endurance':
    case 'athletic':
    case 'army_prep':
    case 'police_prep':
      return 150;
    case 'general_fitness':
    case 'calisthenics':
    case 'mobility':
    case 'maintenance':
    default:
      return 0;
  }
}

export interface NutritionTargets {
  calories: number;
  bmr: number;
  tdee: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  waterLiters: number;
  formulaLabel: string;
}

export function calculateNutritionTargets(profile: UserProfile): NutritionTargets {
  const bmr = calculateBMR(profile.currentWeightKg, profile.heightCm, profile.age, profile.gender);
  const tdee = Math.round(bmr * ACTIVITY_MULTIPLIERS[profile.activityLevel]);
  const rawDelta = getCalorieDeltaForGoal(profile.primaryGoal, profile.hypertrophyMode);
  // Cap energy deficit at 25% of TDEE to avoid unsafe extreme restriction
  const safeDelta = rawDelta < 0 ? Math.max(rawDelta, -Math.round(tdee * 0.25)) : rawDelta;
  const safeFloor = profile.gender === 'male' ? 1500 : profile.gender === 'female' ? 1200 : 1350;
  const calories = Math.max(safeFloor, Math.round((tdee + safeDelta) / 10) * 10);

  // Protein multiplier (g/kg) tuned for bodybuilding & preservation
  let proteinPerKg = 1.8;
  if (profile.hypertrophyMode) proteinPerKg = 2.2;
  else if (profile.primaryGoal === 'fat_loss' || profile.primaryGoal === 'aesthetic') proteinPerKg = 2.1;
  else if (profile.primaryGoal === 'muscle_building' || profile.primaryGoal === 'hypertrophy') proteinPerKg = 2.0;
  else if (profile.primaryGoal === 'strength') proteinPerKg = 1.9;
  else if (profile.dietPreference === 'high_protein') proteinPerKg = 2.2;

  const proteinG = Math.round(profile.currentWeightKg * proteinPerKg);
  const fatRatio = profile.dietPreference === 'vegan' ? 0.24 : 0.25;
  const fatG = Math.round((calories * fatRatio) / 9);
  const remainingCals = Math.max(200, calories - proteinG * 4 - fatG * 9);
  const carbsG = Math.round(remainingCals / 4);
  const fiberG = Math.round(Math.max(25, (calories / 1000) * 14));
  // Safe daily hydration range (never pushes extreme water consumption)
  const waterLiters = Number(Math.min(4.0, Math.max(2.0, profile.currentWeightKg * 0.038)).toFixed(1));

  return {
    calories,
    bmr,
    tdee,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    waterLiters,
    formulaLabel: 'Mifflin-St Jeor estimate',
  };
}

/**
 * Epley estimated 1RM formula: 1RM = weight * (1 + reps / 30)
 */
export function estimate1RM(weightKg: number, reps: number): number {
  if (reps <= 0 || weightKg <= 0) return 0;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

/**
 * Deurenberg Body Fat Estimate from BMI, age, and gender (explicitly an estimate)
 */
export function estimateBodyFatPct(bmi: number, age: number, gender: Gender): number {
  const sexFactor = gender === 'male' ? 1 : gender === 'female' ? 0 : 0.5;
  const bf = 1.2 * bmi + 0.23 * age - 10.8 * sexFactor - 5.4;
  return Number(Math.max(4, Math.min(55, bf)).toFixed(1));
}

/**
 * U.S. Navy Body Fat Estimate when waist/neck/hips are available
 */
export function calculateNavyBodyFat(
  gender: Gender,
  heightCm: number,
  waistCm: number,
  neckCm: number,
  hipCm?: number
): number | null {
  if (heightCm <= 0 || waistCm <= neckCm || neckCm <= 0) return null;
  if (gender === 'female') {
    if (!hipCm || hipCm <= 0) return null;
    const bf =
      163.205 * Math.log10(waistCm + hipCm - neckCm) - 97.684 * Math.log10(heightCm) - 78.387;
    return Number(Math.max(6, Math.min(55, bf)).toFixed(1));
  }
  const bf = 86.01 * Math.log10(waistCm - neckCm) - 70.041 * Math.log10(heightCm) + 36.76;
  return Number(Math.max(4, Math.min(55, bf)).toFixed(1));
}

/**
 * Estimated MET values for cardio energy expenditure: kcal = MET * weightKg * hours
 */
const CARDIO_METS: Record<CardioModality, number> = {
  Walking: 3.5,
  Running: 9.8,
  Treadmill: 8.3,
  Cycling: 7.5,
  Steps: 3.3,
};

export function estimateCardioCalories(
  modality: CardioModality,
  durationSec: number,
  weightKg: number,
  distanceKm?: number
): number {
  const hours = Math.max(durationSec / 3600, 0);
  let met = CARDIO_METS[modality];
  if (distanceKm && hours > 0) {
    const speedKmh = distanceKm / hours;
    if (modality === 'Running' || modality === 'Treadmill') {
      if (speedKmh >= 12) met = 11.5;
      else if (speedKmh >= 10) met = 9.8;
      else if (speedKmh >= 8) met = 8.3;
      else met = 6.5;
    } else if (modality === 'Cycling') {
      if (speedKmh >= 24) met = 10.0;
      else if (speedKmh >= 19) met = 8.0;
      else met = 6.0;
    } else if (modality === 'Walking' && speedKmh >= 5.5) {
      met = 4.3;
    }
  }
  return Math.round(met * weightKg * hours);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatPace(durationSec: number, distanceKm: number): string {
  if (distanceKm <= 0.01 || durationSec <= 0) return '—';
  const minPerKm = durationSec / 60 / distanceKm;
  const mins = Math.floor(minPerKm);
  const secs = Math.round((minPerKm - mins) * 60);
  return `${mins}:${String(secs).padStart(2, '0')} /km`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function lastNDaysISO(n: number): string[] {
  const dates: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - i);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
  }
  return dates;
}

export function shortDateLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function weekdayShort(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', { weekday: 'short' });
}

export function estimateStrengthWorkoutCalories(durationSec: number, weightKg: number, hypertrophyMode: boolean): number {
  const met = hypertrophyMode ? 6.0 : 5.0;
  return Math.round(met * weightKg * (durationSec / 3600));
}
