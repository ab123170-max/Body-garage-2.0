import { ActivityLevel, EquipmentType, Gender, MealSlot } from './fitness';

export type TransformationExperience = 'beginner' | 'intermediate' | 'advanced';
export type TransformationFoodPref = 'balanced_nepali' | 'vegetarian' | 'vegan' | 'high_protein' | 'eggetarian';
export type TransformationGoalDirection = 'fat_loss' | 'recomposition' | 'muscle_gain';
export type VerificationRating = 'GREEN' | 'YELLOW' | 'RED';

export interface TransformationAssessment {
  age: number;
  gender: Gender;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  activityLevel: ActivityLevel;
  experience: TransformationExperience;
  availableEquipment: EquipmentType[];
  foodPreference: TransformationFoodPref;
  dailyWorkoutMinutes: number;
  preferredWorkoutTimeHHMM: string;
  dietaryRestrictions: string;
  healthLimitations: string;
  wakeTimeHHMM?: string;
}

export interface TransformationCalculations {
  direction: TransformationGoalDirection;
  bmi: number;
  bmiCategory: string;
  bmr: number;
  maintenanceCalories: number; // TDEE
  recommendedDeficit: number; // negative for deficit, positive for surplus
  dailyCalorieTarget: number;
  dailyProteinG: number;
  dailyCarbsG: number;
  dailyFatG: number;
  dailyFiberG: number;
  dailyWaterLiters: number;
  safeWeeklyRateKg: number; // absolute magnitude kg/week
  totalWeightChangeKg: number; // signed: target - current
  estimatedWeeks: number;
  estimatedDays: number;
  estimatedCompletionDateISO: string; // EXPLICITLY an estimate
  safetyFloorApplied: boolean;
  deficitCapped: boolean;
  formulaLabel: string;
}

export interface TransformationPhase {
  id: string;
  phaseNumber: number;
  title: string;
  startWeightKg: number;
  endWeightKg: number;
  plannedWeeks: number;
  adjustedWeeks: number;
  workoutFocus: string;
  dietFocus: string;
  calorieTarget: number;
  proteinTargetG: number;
  strengthTarget: string;
  milestones: string[];
  status: 'upcoming' | 'active' | 'completed';
}

export interface PlannedExerciseItem {
  exerciseId: string;
  name: string;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: EquipmentType;
  sets: number;
  reps: string;
  recommendedWeightKg: number;
  restSec: number;
  postureCue: string;
  beginnerInstruction: string;
  safetyNote?: string;
  estimatedCaloriesBurned: number;
  videoSearchQuery: string;
}

export interface PlannedDayWorkout {
  dayIndex: number; // 0 = Mon .. 6 = Sun
  dayName: string;
  isRestDay: boolean;
  title: string;
  focusLabel: string;
  estimatedMinutes: number;
  estimatedCaloriesBurned: number;
  warmup: string[];
  cooldown: string[];
  exercises: PlannedExerciseItem[];
  recoveryNote?: string;
}

export interface PlannedMealAlternative {
  foodId: string;
  name: string;
  grams: number;
  calories: number;
  proteinG: number;
}

export interface PlannedMealItem {
  foodId: string;
  name: string;
  grams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  isNepaliStaple?: boolean;
  alternatives: PlannedMealAlternative[];
}

export type TransformationMealSlot =
  | 'Breakfast'
  | 'Morning Snack'
  | 'Lunch'
  | 'Evening Snack'
  | 'Dinner';

export interface PlannedMeal {
  slot: TransformationMealSlot;
  dbMealSlot: MealSlot;
  suggestedTimeHHMM: string;
  targetCalories: number;
  actualCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  items: PlannedMealItem[];
}

export interface TransformationDietPlan {
  targetCalories: number;
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  totalFiberG: number;
  waterLiters: number;
  meals: PlannedMeal[];
}

export interface VerificationCheck {
  id: string;
  label: string;
  rating: VerificationRating;
  detail: string;
}

export interface PlanVerificationResult {
  rating: VerificationRating;
  headline: string;
  summary: string;
  checks: VerificationCheck[];
  reasons: string[];
  requiresAdjustment: boolean;
  verifiedAtISO: string;
  source: 'local_engine' | 'gemini_ai';
}

export interface DailyMonitoringSnapshot {
  date: string;
  overallPct: number;
  workoutCompleted: boolean;
  workoutSkipped: boolean;
  isRestDay: boolean;
  caloriesIn: number;
  caloriesTarget: number;
  caloriesBurnedEst: number;
  dietFollowedPct: number;
  proteinInG: number;
  proteinTargetG: number;
  waterLiters: number;
  waterTargetLiters: number;
  waterPct: number;
  stepsWalked: number;
  stepsTarget: number;
  stepsPct: number;
  bodyWeightKg: number | null;
  sleepHours: number | null;
  exercisesLoggedCount: number;
  hasAnyLogs: boolean;
  pillars: {
    label: string;
    pct: number;
    detail: string;
    status: 'done' | 'partial' | 'pending' | 'rest';
  }[];
}

export interface WeeklyAnalysisQuestion {
  question: string;
  answer: string;
  status: 'good' | 'watch' | 'action';
}

export interface WeeklyAnalysisReport {
  id: string;
  generatedAtISO: string;
  periodLabel: string;
  source: 'local_engine' | 'gemini_ai';
  prevWeekAvgWeightKg: number | null;
  currWeekAvgWeightKg: number | null;
  weightChangeKg: number | null;
  avgDailyCalories: number | null;
  daysWithFoodLogs: number;
  workoutsCompleted: number;
  plannedWorkoutsPerWeek: number;
  workoutConsistencyPct: number;
  waistChangeCm: number | null;
  strengthTrendLabel: string;
  dataQualityNote: string;
  questions: WeeklyAnalysisQuestion[];
  aiSummary?: string;
}

export interface CorrectionSuggestion {
  id: string;
  type:
    | 'missed_workout'
    | 'overeating'
    | 'rapid_loss'
    | 'weight_stall'
    | 'strength_gain'
    | 'fatigue_pain';
  severity: 'info' | 'watch' | 'safety';
  title: string;
  explanation: string;
  recommendedAction: string;
  actionType:
    | 'shift_schedule'
    | 'rebalance_today'
    | 'ease_deficit'
    | 'hold_and_monitor'
    | 'progress_load'
    | 'insert_recovery'
    | 'none';
  calorieAdjustmentKcal?: number;
  applied?: boolean;
}

export interface PendingTransformationSync {
  id: string;
  createdAtISO: string;
  mode: 'verify' | 'weekly_review' | 'adjust_plan';
  note: string;
}

export interface TransformationPlanState {
  version: number;
  status: 'uninitialized' | 'draft' | 'active';
  activatedAtISO: string | null;
  startWeightKg: number;
  assessment: TransformationAssessment;
  calculations: TransformationCalculations;
  verification: PlanVerificationResult;
  phases: TransformationPhase[];
  weeklyWorkouts: PlannedDayWorkout[];
  dailyDiet: TransformationDietPlan;
  // User-entered lightweight daily tracking not covered by existing canonical db tables
  sleepHoursByDate: Record<string, number>;
  skippedWorkoutDates: string[];
  recoveryInsertedDates: string[];
  scheduleShiftOffset: number; // shifts remaining weekly rotation without resetting program
  calorieOverrideKcal?: number;
  lastWeeklyReport: WeeklyAnalysisReport | null;
  weeklyReportsHistory: WeeklyAnalysisReport[];
  corrections: CorrectionSuggestion[];
  remindersSyncedAtISO: string | null;
  // Deduplication keys so logging meals never creates duplicates
  loggedMealKeys: string[];
  // Offline queue when Gemini AI review is requested without connectivity
  pendingAiSync: PendingTransformationSync[];
  updatedAtISO: string;
}
