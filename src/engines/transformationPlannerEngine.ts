import { EXERCISES, getExerciseById } from '../data/exercises';
import { FOOD_DATABASE } from '../data/foods';
import {
  ActivityLevel,
  DatabaseState,
  EquipmentType,
  Exercise,
  FoodItem,
  RoutineItem,
} from '../types/fitness';
import {
  CorrectionSuggestion,
  DailyMonitoringSnapshot,
  PlannedDayWorkout,
  PlannedExerciseItem,
  PlannedMeal,
  PlannedMealAlternative,
  PlannedMealItem,
  PlanVerificationResult,
  TransformationAssessment,
  TransformationCalculations,
  TransformationDietPlan,
  TransformationGoalDirection,
  TransformationMealSlot,
  TransformationPhase,
  TransformationPlanState,
  VerificationCheck,
  VerificationRating,
  WeeklyAnalysisQuestion,
  WeeklyAnalysisReport,
} from '../types/transformationPlanner';
import {
  calculateBMI,
  calculateBMR,
  estimateCardioCalories,
  estimateStrengthWorkoutCalories,
  lastNDaysISO,
  todayISO,
} from './science';

export const TRANSFORMATION_STORAGE_KEY = 'bg_transformation_planner_v1';
const STORAGE_VERSION = 1;

const ACTIVITY_MULT: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  athlete: 1.9,
};

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function daysBetweenISO(startISO: string, endISO: string): number {
  const [y1, m1, d1] = startISO.split('-').map(Number);
  const [y2, m2, d2] = endISO.split('-').map(Number);
  const a = new Date(y1, (m1 || 1) - 1, d1 || 1).getTime();
  const b = new Date(y2, (m2 || 1) - 1, d2 || 1).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function createDefaultAssessmentFromDb(db: DatabaseState): TransformationAssessment {
  const p = db.profile;
  return {
    age: Math.max(16, Math.min(85, p.age || 25)),
    gender: p.gender || 'male',
    heightCm: Math.max(130, Math.min(220, p.heightCm || 170)),
    currentWeightKg: Math.max(35, Math.min(250, p.currentWeightKg || 78)),
    targetWeightKg: Math.max(35, Math.min(250, p.targetWeightKg || Math.max(55, (p.currentWeightKg || 78) - 8))),
    activityLevel: p.activityLevel || 'moderate',
    experience: p.experience || 'beginner',
    availableEquipment:
      p.equipment && p.equipment.length > 0
        ? p.equipment
        : ['Bodyweight', 'Dumbbell', 'Barbell', 'Cable', 'Machine', 'Cardio', 'Mobility'],
    foodPreference:
      p.dietPreference === 'vegan'
        ? 'vegan'
        : p.dietPreference === 'vegetarian'
          ? 'vegetarian'
          : p.dietPreference === 'high_protein'
            ? 'high_protein'
            : 'balanced_nepali',
    dailyWorkoutMinutes: Math.max(20, Math.min(120, db.adaptiveAssessment?.minutesPerSession || 45)),
    preferredWorkoutTimeHHMM: db.routineState?.preferences?.wakeTimeHHMM || '06:30',
    dietaryRestrictions: '',
    healthLimitations: (p.injuries || []).join(', '),
    wakeTimeHHMM: db.routineState?.preferences?.wakeTimeHHMM || '06:00',
  };
}

/**
 * 1. Core Science Calculations (Mifflin-St Jeor + Safe Floors + Realistic Timeline)
 */
export function computeTransformationCalculations(
  assessment: TransformationAssessment,
  overrideCaloriesKcal?: number
): TransformationCalculations {
  const safeWeight = Math.max(35, Number(assessment.currentWeightKg) || 70);
  const safeTarget = Math.max(35, Number(assessment.targetWeightKg) || safeWeight);
  const safeHeight = Math.max(130, Number(assessment.heightCm) || 170);
  const safeAge = Math.max(16, Math.min(90, Number(assessment.age) || 25));

  const bmiObj = calculateBMI(safeWeight, safeHeight);
  const bmr = calculateBMR(safeWeight, safeHeight, safeAge, assessment.gender);
  const maintenanceCalories = Math.round(bmr * ACTIVITY_MULT[assessment.activityLevel || 'moderate']);

  const totalWeightChangeKg = Number((safeTarget - safeWeight).toFixed(1));
  let direction: TransformationGoalDirection = 'recomposition';
  if (totalWeightChangeKg < -1.5) direction = 'fat_loss';
  else if (totalWeightChangeKg > 1.5) direction = 'muscle_gain';

  const safeFloor = assessment.gender === 'male' ? 1500 : assessment.gender === 'female' ? 1200 : 1350;
  let recommendedDeficit = 0;
  let deficitCapped = false;
  let safetyFloorApplied = false;

  if (direction === 'fat_loss') {
    // Realistic loss rate: ~0.65–0.85% bodyweight/week, capped between 0.35 and 1.0 kg/week
    const idealWeeklyKg = Math.min(0.9, Math.max(0.35, safeWeight * 0.0075));
    const desiredDeficit = Math.round((idealWeeklyKg * 7700) / 7);
    const maxSafeDeficit = Math.min(750, Math.round(maintenanceCalories * 0.25));
    if (desiredDeficit > maxSafeDeficit) {
      recommendedDeficit = -maxSafeDeficit;
      deficitCapped = true;
    } else {
      recommendedDeficit = -desiredDeficit;
    }
  } else if (direction === 'muscle_gain') {
    recommendedDeficit = assessment.experience === 'beginner' ? 300 : 220;
  } else {
    recommendedDeficit = -150;
  }

  let dailyCalorieTarget = Math.round((maintenanceCalories + recommendedDeficit) / 10) * 10;
  if (typeof overrideCaloriesKcal === 'number' && Number.isFinite(overrideCaloriesKcal)) {
    dailyCalorieTarget = Math.round(overrideCaloriesKcal / 10) * 10;
    recommendedDeficit = dailyCalorieTarget - maintenanceCalories;
  }

  if (dailyCalorieTarget < safeFloor) {
    dailyCalorieTarget = safeFloor;
    recommendedDeficit = dailyCalorieTarget - maintenanceCalories;
    safetyFloorApplied = true;
  }

  // Recompute realistic weekly rate from ACTUAL safe calorie delta (never fake faster rates)
  let safeWeeklyRateKg = 0;
  if (direction === 'fat_loss') {
    const actualDeficit = Math.max(150, maintenanceCalories - dailyCalorieTarget);
    safeWeeklyRateKg = Number(Math.min(1.0, Math.max(0.25, (actualDeficit * 7) / 7700)).toFixed(2));
  } else if (direction === 'muscle_gain') {
    const actualSurplus = Math.max(100, dailyCalorieTarget - maintenanceCalories);
    safeWeeklyRateKg = Number(Math.min(0.45, Math.max(0.15, (actualSurplus * 7) / 7700)).toFixed(2));
  } else {
    safeWeeklyRateKg = 0.2;
  }

  // Buffer ~10% extra time for real-world fluctuations, plateaus, and deload weeks
  const rawWeeks =
    Math.abs(totalWeightChangeKg) < 0.5
      ? 12
      : Math.ceil((Math.abs(totalWeightChangeKg) / Math.max(0.2, safeWeeklyRateKg)) * 1.1);
  const estimatedWeeks = Math.max(4, Math.min(104, rawWeeks));
  const estimatedDays = estimatedWeeks * 7;
  const estimatedCompletionDateISO = addDaysISO(todayISO(), estimatedDays);

  // Use lean-oriented protein basis so heavy users aren't assigned extreme excessive protein
  const heightM = safeHeight / 100;
  const referenceKg =
    direction === 'fat_loss'
      ? Math.min(safeWeight, Math.max(safeTarget, 24.5 * heightM * heightM * 1.12))
      : safeWeight;
  const proteinMultiplier = direction === 'fat_loss' ? 1.85 : direction === 'muscle_gain' ? 1.8 : 1.75;
  const dailyProteinG = Math.round(Math.max(60, Math.min(220, referenceKg * proteinMultiplier)));

  const fatRatio = assessment.foodPreference === 'vegan' ? 0.24 : 0.26;
  const dailyFatG = Math.round(Math.max(40, (dailyCalorieTarget * fatRatio) / 9));
  const remainingKcal = Math.max(160, dailyCalorieTarget - dailyProteinG * 4 - dailyFatG * 9);
  const dailyCarbsG = Math.round(remainingKcal / 4);
  const dailyFiberG = Math.round(Math.max(25, (dailyCalorieTarget / 1000) * 14));
  const dailyWaterLiters = Number(Math.min(4.0, Math.max(2.2, safeWeight * 0.035)).toFixed(1));

  return {
    direction,
    bmi: bmiObj.value,
    bmiCategory: bmiObj.category,
    bmr,
    maintenanceCalories,
    recommendedDeficit,
    dailyCalorieTarget,
    dailyProteinG,
    dailyCarbsG,
    dailyFatG,
    dailyFiberG,
    dailyWaterLiters,
    safeWeeklyRateKg,
    totalWeightChangeKg,
    estimatedWeeks,
    estimatedDays,
    estimatedCompletionDateISO,
    safetyFloorApplied,
    deficitCapped,
    formulaLabel: 'Mifflin-St Jeor estimate (never a guaranteed outcome)',
  };
}

/**
 * 2. AI Plan Verification Gate — "Is This Plan Right for Me?"
 */
export function verifyTransformationPlan(
  assessment: TransformationAssessment,
  calc: TransformationCalculations
): PlanVerificationResult {
  const checks: VerificationCheck[] = [];
  const reasons: string[] = [];

  const targetBmi = calculateBMI(assessment.targetWeightKg, assessment.heightCm).value;
  const safeFloor = assessment.gender === 'male' ? 1500 : assessment.gender === 'female' ? 1200 : 1350;
  const deficitPct =
    calc.maintenanceCalories > 0
      ? Math.round(((calc.maintenanceCalories - calc.dailyCalorieTarget) / calc.maintenanceCalories) * 100)
      : 0;

  // 1) Calorie Deficit Safety
  let calorieRating: VerificationRating = 'GREEN';
  let calorieDetail = `${calc.dailyCalorieTarget} kcal/day sits safely within sustainable bounds.`;
  if (calc.dailyCalorieTarget < safeFloor - 10 || deficitPct > 30) {
    calorieRating = 'RED';
    calorieDetail = `Deficit (${deficitPct}%) or target (${calc.dailyCalorieTarget} kcal) is too aggressive. Minimum safe floor is ${safeFloor} kcal/day.`;
    reasons.push(calorieDetail);
  } else if (calc.safetyFloorApplied || calc.deficitCapped || deficitPct > 23) {
    calorieRating = 'YELLOW';
    calorieDetail = `Target was automatically capped at ${calc.dailyCalorieTarget} kcal/day (${deficitPct}% deficit) to protect muscle and energy.`;
    reasons.push(calorieDetail);
  }
  checks.push({ id: 'calorie_safety', label: 'Calorie Deficit Safety', rating: calorieRating, detail: calorieDetail });

  // 2) Target Weight & Timeline Realism
  let timelineRating: VerificationRating = 'GREEN';
  let timelineDetail = `Estimated ${calc.estimatedWeeks} weeks at ~${calc.safeWeeklyRateKg} kg/week (includes real-world buffer).`;
  if (targetBmi < 18.0) {
    timelineRating = 'RED';
    timelineDetail = `Target weight (${assessment.targetWeightKg} kg) gives a BMI of ${targetBmi} (underweight range). Raise target to a healthier range.`;
    reasons.push(timelineDetail);
  } else if (calc.safeWeeklyRateKg > 1.0) {
    timelineRating = 'RED';
    timelineDetail = `Projected rate (${calc.safeWeeklyRateKg} kg/wk) exceeds the safe ceiling of 1.0 kg/wk.`;
    reasons.push(timelineDetail);
  } else if (calc.estimatedWeeks > 40) {
    timelineRating = 'YELLOW';
    timelineDetail = `This is a long-term ${calc.estimatedWeeks}-week journey. Plan includes phased milestones & maintenance breaks for sustainability.`;
    reasons.push(timelineDetail);
  } else if (assessment.targetWeightKg < assessment.currentWeightKg && targetBmi < 19.2) {
    timelineRating = 'YELLOW';
    timelineDetail = `Target BMI (${targetBmi}) is very lean — monitor energy, sleep, and strength closely as you approach goal.`;
    reasons.push(timelineDetail);
  }
  checks.push({ id: 'timeline_realism', label: 'Timeline & Target Realism', rating: timelineRating, detail: timelineDetail });

  // 3) Workout Suitability
  const hasLimitations = assessment.healthLimitations.trim().length > 0;
  let workoutRating: VerificationRating = 'GREEN';
  let workoutDetail = `${assessment.experience} volume matched to ${assessment.dailyWorkoutMinutes} min/day.`;
  if (assessment.dailyWorkoutMinutes < 20) {
    workoutRating = 'YELLOW';
    workoutDetail = `Short daily slot (${assessment.dailyWorkoutMinutes} min) works best with concise circuit + daily walking.`;
    reasons.push(workoutDetail);
  } else if (hasLimitations) {
    workoutRating = 'YELLOW';
    workoutDetail = `Noted limitation ("${assessment.healthLimitations.trim().slice(0, 60)}"). High-impact or aggravating lifts are kept conservative; consult a doctor if painful.`;
    reasons.push(workoutDetail);
  } else if (assessment.experience === 'beginner' && assessment.dailyWorkoutMinutes > 90) {
    workoutRating = 'YELLOW';
    workoutDetail = `More than 90 min/day isn't necessary for beginners and increases burnout risk. Plan caps sessions sensibly.`;
    reasons.push(workoutDetail);
  }
  checks.push({ id: 'workout_suitability', label: 'Workout Suitability', rating: workoutRating, detail: workoutDetail });

  // 4) Nutrition Adequacy
  let nutritionRating: VerificationRating = 'GREEN';
  let nutritionDetail = `${calc.dailyProteinG}g protein, ${calc.dailyFiberG}g fiber, and ${calc.dailyWaterLiters}L water/day support lean mass.`;
  if (calc.dailyProteinG < 55) {
    nutritionRating = 'YELLOW';
    nutritionDetail = `Protein target is low — prioritize dal, soya chunks, eggs, dairy, or lean meats.`;
    reasons.push(nutritionDetail);
  }
  checks.push({ id: 'nutrition_adequacy', label: 'Nutrition Adequacy', rating: nutritionRating, detail: nutritionDetail });

  // 5) Recovery Sufficiency
  const plannedDays = assessment.experience === 'beginner' ? 3 : assessment.experience === 'intermediate' ? 4 : 5;
  const recoveryDays = 7 - plannedDays;
  const recoveryRating: VerificationRating = recoveryDays >= 2 ? 'GREEN' : 'YELLOW';
  const recoveryDetail = `${recoveryDays} structured rest/active-recovery days per week protect joints and hormone health.`;
  checks.push({ id: 'recovery_sufficiency', label: 'Recovery Sufficiency', rating: recoveryRating, detail: recoveryDetail });

  // 6) Long-Term Sustainability
  let sustainRating: VerificationRating = 'GREEN';
  let sustainDetail = `Balanced Nepali-friendly meals and flexible schedule adjustments keep adherence high.`;
  if (assessment.age < 18) {
    sustainRating = 'YELLOW';
    sustainDetail = `Under 18: focus on healthy habits, balanced nutrition, and growth rather than aggressive dieting. Involve a guardian/professional.`;
    reasons.push(sustainDetail);
  } else if (calc.direction === 'fat_loss' && Math.abs(calc.totalWeightChangeKg) >= 20) {
    sustainRating = 'YELLOW';
    sustainDetail = `Large transformation (${Math.abs(calc.totalWeightChangeKg)} kg): expect periodic water stalls and take 1–2 maintenance weeks every 10–12 weeks.`;
    reasons.push(sustainDetail);
  }
  checks.push({ id: 'sustainability', label: 'Sustainability', rating: sustainRating, detail: sustainDetail });

  const hasRed = checks.some((c) => c.rating === 'RED');
  const hasYellow = checks.some((c) => c.rating === 'YELLOW');
  const rating: VerificationRating = hasRed ? 'RED' : hasYellow ? 'YELLOW' : 'GREEN';

  const headline =
    rating === 'GREEN'
      ? 'Recommended — Safe & Sustainable Plan'
      : rating === 'YELLOW'
        ? 'Needs Minor Caution / Adjustments'
        : 'Unsafe or Unrealistic Target — Adjust Before Activating';

  const summary =
    rating === 'GREEN'
      ? 'All calorie, nutrition, timeline, and recovery checks passed. You can approve and activate this plan.'
      : rating === 'YELLOW'
        ? 'Your plan is safe to begin with the built-in guardrails noted below. Review each note before approving.'
        : 'One or more safety limits were flagged. Please adjust your target weight or calories before activating.';

  return {
    rating,
    headline,
    summary,
    checks,
    reasons,
    requiresAdjustment: rating === 'RED',
    verifiedAtISO: new Date().toISOString(),
    source: 'local_engine',
  };
}

/**
 * 3. Automatic Phased Transformation Timeline (e.g., 103 → 95 → 87 → 80 → 75 → 70 kg)
 */
export function generateTransformationPhases(
  assessment: TransformationAssessment,
  calc: TransformationCalculations,
  currentWeightKg?: number
): TransformationPhase[] {
  const start = Number(assessment.currentWeightKg);
  const target = Number(assessment.targetWeightKg);
  const cur = typeof currentWeightKg === 'number' ? currentWeightKg : start;
  const totalDelta = target - start;
  const absDelta = Math.abs(totalDelta);

  const breakpoints: number[] = [start];

  if (absDelta >= 28 && calc.direction === 'fat_loss') {
    // Classic 5-phase progressive taper matching e.g. 103 -> 95 -> 87 -> 80 -> 75 -> 70
    const fractions = [0.24, 0.48, 0.70, 0.85, 1.0];
    fractions.forEach((f, idx) => {
      const w = idx === fractions.length - 1 ? target : Math.round(start + totalDelta * f);
      if (w !== breakpoints[breakpoints.length - 1]) breakpoints.push(w);
    });
  } else if (absDelta >= 12) {
    const count = absDelta >= 20 ? 4 : 3;
    for (let i = 1; i <= count; i++) {
      const w = i === count ? target : Math.round((start + (totalDelta * i) / count) * 2) / 2;
      if (w !== breakpoints[breakpoints.length - 1]) breakpoints.push(w);
    }
  } else if (absDelta >= 3) {
    const mid = Math.round((start + totalDelta / 2) * 2) / 2;
    breakpoints.push(mid, target);
  } else {
    // Recomposition / maintenance: 3 time-based phases
    const labels = ['Habit & Form Foundation', 'Strength & Conditioning Build', 'Physique Consolidation'];
    const weeksPerPhase = Math.max(4, Math.round(calc.estimatedWeeks / 3));
    return labels.map((label, idx) => ({
      id: `phase_${idx + 1}`,
      phaseNumber: idx + 1,
      title: label,
      startWeightKg: start,
      endWeightKg: target,
      plannedWeeks: weeksPerPhase,
      adjustedWeeks: weeksPerPhase,
      workoutFocus:
        idx === 0
          ? 'Technique mastery, steady zone-2 walking & baseline full-body strength'
          : idx === 1
            ? 'Progressive overload & balanced muscle hypertrophy volume'
            : 'Peak conditioning, posture refinement & sustainable maintenance habits',
      dietFocus: 'Consistent protein every meal, high-fiber Nepali vegetables & steady hydration',
      calorieTarget: calc.dailyCalorieTarget,
      proteinTargetG: calc.dailyProteinG,
      strengthTarget: idx === 0 ? 'Clean form on all base lifts' : idx === 1 ? '+10% working load or +2 reps' : 'Maintain top lifts with crisp recovery',
      milestones: [`Complete ${weeksPerPhase} steady weeks`, '80%+ weekly workout adherence', 'Track waist & progress photos'],
      status: idx === 0 ? 'active' : 'upcoming',
    }));
  }

  const phaseCount = Math.max(1, breakpoints.length - 1);
  const workoutFocusPool =
    calc.direction === 'fat_loss'
      ? [
          'Foundation & joint-friendly movement + brisk walking',
          'Full-body muscle retention & steady step habit',
          'Strength density & core/posture conditioning',
          'Precision hypertrophy + low-impact cardio',
          'Refinement, metabolic resilience & maintenance transition',
        ]
      : [
          'Movement foundation & volume tolerance',
          'Hypertrophy accumulation (progressive overload)',
          'Strength peak & weak-point balance',
          'Lean consolidation & athletic conditioning',
          'Long-term maintenance & performance',
        ];

  const dietFocusPool =
    calc.direction === 'fat_loss'
      ? [
          'High-protein Nepali staples (dal, soya, eggs) + cut liquid sugar',
          'Portion-calibrated bhat/roti with double tarkari/saag fiber',
          'Consistent meal timing + smart protein snacks (chana/curd)',
          'Careful macro precision + planned maintenance refeed day if fatigued',
          'Transition smoothly toward long-term maintenance calories',
        ]
      : [
          'Hit protein floor consistently with wholesome home meals',
          'Fuel hard workouts with rice/roti/banana around training',
          'Balanced micronutrients, sleep & hydration',
          'Steady lean surplus without excess fat gain',
          'Maintenance calibration',
        ];

  const strengthTargets = [
    'Master full range of motion & log every baseline set',
    '+5–10% working reps or load on key compound lifts',
    'Maintain 100% strength despite body-weight change',
    'Hit new clean rep-range PRs with zero joint pain',
    'Sustain top strength numbers at your new body weight',
  ];

  let foundActive = false;
  return breakpoints.slice(0, -1).map((sw, idx) => {
    const ew = breakpoints[idx + 1];
    const segDelta = Math.abs(ew - sw);
    const ratio = absDelta > 0 ? segDelta / absDelta : 1 / phaseCount;
    const plannedWeeks = Math.max(2, Math.round(calc.estimatedWeeks * ratio));

    // Dynamic calorie nudge: slightly gentler as weight drops (smaller body burns slightly less)
    const phaseCalAdjust =
      calc.direction === 'fat_loss' ? -Math.min(120, idx * 30) : Math.min(80, idx * 20);
    const safeFloor = assessment.gender === 'male' ? 1500 : assessment.gender === 'female' ? 1200 : 1350;
    const calorieTarget = Math.max(safeFloor, Math.round((calc.dailyCalorieTarget + phaseCalAdjust) / 10) * 10);

    const isCompleted =
      calc.direction === 'fat_loss' ? cur <= ew + 0.2 : calc.direction === 'muscle_gain' ? cur >= ew - 0.2 : false;
    let status: 'upcoming' | 'active' | 'completed' = 'upcoming';
    if (isCompleted) {
      status = 'completed';
    } else if (!foundActive) {
      status = 'active';
      foundActive = true;
    }

    return {
      id: `phase_${idx + 1}`,
      phaseNumber: idx + 1,
      title: `Phase ${idx + 1}: ${sw} kg → ${ew} kg`,
      startWeightKg: sw,
      endWeightKg: ew,
      plannedWeeks,
      adjustedWeeks: plannedWeeks,
      workoutFocus: workoutFocusPool[Math.min(idx, workoutFocusPool.length - 1)],
      dietFocus: dietFocusPool[Math.min(idx, dietFocusPool.length - 1)],
      calorieTarget,
      proteinTargetG: Math.max(60, Math.round(calc.dailyProteinG - idx * 2)),
      strengthTarget: strengthTargets[Math.min(idx, strengthTargets.length - 1)],
      milestones: [
        `Reach ${ew} kg trend average`,
        'Record waist measurement & monthly check-in',
        idx < phaseCount - 1 ? 'Take a 3–5 day lighter deload before next phase' : 'Begin 4-week maintenance stabilization',
      ],
      status,
    };
  });
}

/**
 * 4. Automatic Daily Workout Planner (Mon–Sun, Equipment & Safety Filtered)
 */
function pickExercise(
  candidateIds: string[],
  availableEquip: Set<EquipmentType>,
  limitationsLower: string,
  fallbackId = 'pushup_weighted'
): Exercise {
  const isKneeSensitive = /knee|acl|patella|meniscus/.test(limitationsLower);
  const isBackSensitive = /back|lumbar|spine|disc|sciatica/.test(limitationsLower);
  const isShoulderSensitive = /shoulder|rotator|impingement/.test(limitationsLower);

  const isSafe = (ex: Exercise): boolean => {
    if (isKneeSensitive && ['bb_back_squat', 'bulgarian_split_squat', 'walking_lunge', 'leg_extension_machine'].includes(ex.id)) {
      return false;
    }
    if (isBackSensitive && ['conventional_deadlift', 'bb_bent_row', 'bb_back_squat', 'bb_romanian_deadlift'].includes(ex.id)) {
      return false;
    }
    if (isShoulderSensitive && ['bb_overhead_press', 'dip_chest', 'pullup_wide'].includes(ex.id)) {
      return false;
    }
    return true;
  };

  for (const id of candidateIds) {
    const ex = getExerciseById(id);
    if (!ex) continue;
    const eqOk =
      availableEquip.has(ex.equipment) ||
      ex.equipment === 'Bodyweight' ||
      ex.equipment === 'Mobility' ||
      ex.equipment === 'Stretching';
    if (eqOk && isSafe(ex)) return ex;
  }

  for (const id of candidateIds) {
    const ex = getExerciseById(id);
    if (ex && isSafe(ex)) return ex;
  }

  return getExerciseById(fallbackId) || EXERCISES[0];
}

function defaultStartingWeightKg(
  ex: Exercise,
  experience: TransformationAssessment['experience'],
  bodyWeightKg: number
): number {
  if (
    ex.equipment === 'Bodyweight' ||
    ex.equipment === 'Cardio' ||
    ex.equipment === 'Mobility' ||
    ex.equipment === 'Stretching' ||
    ex.equipment === 'Resistance Band'
  ) {
    return 0;
  }
  const factor = experience === 'advanced' ? 0.55 : experience === 'intermediate' ? 0.35 : 0.18;
  const raw =
    ex.primaryMuscle === 'Quadriceps' || ex.primaryMuscle === 'Hamstrings' || ex.primaryMuscle === 'Glutes'
      ? bodyWeightKg * factor
      : ex.primaryMuscle === 'Chest' || ex.primaryMuscle === 'Back'
        ? bodyWeightKg * factor * 0.65
        : bodyWeightKg * factor * 0.3;
  // Dumbbell exercises are per-hand conservative starting weight
  const perHand = ex.equipment === 'Dumbbell' ? raw * 0.45 : raw;
  return Math.max(2.5, Math.round(perHand / 2.5) * 2.5);
}

function buildPlannedExercise(
  ex: Exercise,
  assessment: TransformationAssessment,
  setsOverride?: number
): PlannedExerciseItem {
  const isCardio = ex.equipment === 'Cardio';
  const sets =
    setsOverride ??
    (isCardio
      ? 1
      : assessment.experience === 'beginner'
        ? Math.min(3, ex.defaultSets)
        : ex.defaultSets);
  const weightKg = defaultStartingWeightKg(ex, assessment.experience, assessment.currentWeightKg);
  const estCal = isCardio
    ? estimateCardioCalories('Treadmill', 20 * 60, assessment.currentWeightKg)
    : Math.max(20, Math.round(estimateStrengthWorkoutCalories(sets * 150, assessment.currentWeightKg, false)));

  return {
    exerciseId: ex.id,
    name: ex.name,
    primaryMuscle: ex.primaryMuscle,
    secondaryMuscles: ex.secondaryMuscles,
    equipment: ex.equipment,
    sets,
    reps: ex.defaultReps,
    recommendedWeightKg: weightKg,
    restSec: ex.defaultRestSec,
    postureCue: ex.startingPosition,
    beginnerInstruction: ex.execution[0] || ex.startingPosition,
    safetyNote: ex.safetyInstructions[0],
    estimatedCaloriesBurned: estCal,
    videoSearchQuery: `${ex.name} proper form beginner tutorial`,
  };
}

export function generateWeeklyWorkoutSchedule(
  assessment: TransformationAssessment,
  phase?: TransformationPhase
): PlannedDayWorkout[] {
  const equipSet = new Set<EquipmentType>(
    assessment.availableEquipment.length > 0 ? assessment.availableEquipment : ['Bodyweight']
  );
  // Always keep mobility available safely
  equipSet.add('Mobility');
  equipSet.add('Stretching');
  const limitLower = (assessment.healthLimitations || '').toLowerCase();
  const shortSession = assessment.dailyWorkoutMinutes <= 35;

  const restDay = (idx: number, title: string, note: string): PlannedDayWorkout => ({
    dayIndex: idx,
    dayName: DAY_NAMES[idx],
    isRestDay: true,
    title,
    focusLabel: 'Active Recovery',
    estimatedMinutes: 20,
    estimatedCaloriesBurned: estimateCardioCalories('Walking', 25 * 60, assessment.currentWeightKg),
    warmup: ['Gentle shoulder rolls & deep nasal breathing (2 min)'],
    cooldown: ['Hydrate well and prioritize 7.5–8.5 hours sleep tonight'],
    exercises: [
      buildPlannedExercise(pickExercise(['thoracic_mobility_flow'], equipSet, limitLower), assessment, 2),
      buildPlannedExercise(pickExercise(['hip_flexor_stretch'], equipSet, limitLower), assessment, 2),
    ],
    recoveryNote: note,
  });

  const makeDay = (
    idx: number,
    title: string,
    focusLabel: string,
    candidateGroups: string[][],
    extraWalk = false
  ): PlannedDayWorkout => {
    const groups = shortSession ? candidateGroups.slice(0, 4) : candidateGroups;
    const exercises = groups.map((cands) =>
      buildPlannedExercise(pickExercise(cands, equipSet, limitLower), assessment)
    );
    if (extraWalk && !shortSession) {
      exercises.push(
        buildPlannedExercise(pickExercise(['incline_treadmill_walk', 'kb_burpee_conditioning'], equipSet, limitLower), assessment, 1)
      );
    }
    const totalMinutes = Math.min(
      assessment.dailyWorkoutMinutes,
      Math.max(25, exercises.length * 8 + 8)
    );
    const estCalories = exercises.reduce((acc, e) => acc + e.estimatedCaloriesBurned, 0);
    return {
      dayIndex: idx,
      dayName: DAY_NAMES[idx],
      isRestDay: false,
      title,
      focusLabel: phase ? `${focusLabel} · Phase ${phase.phaseNumber}` : focusLabel,
      estimatedMinutes: totalMinutes,
      estimatedCaloriesBurned: estCalories,
      warmup: [
        '5 min brisk walking or light arm circles to raise body temperature',
        '1 light warm-up set at ~50% weight on the first compound lift',
      ],
      cooldown: [
        '3 min slow nasal breathing to lower heart rate',
        'Gentle stretch of today’s primary muscles (30–40 sec each)',
      ],
      exercises,
    };
  };

  if (assessment.experience === 'beginner') {
    // Sustainable 3 strength + 1 light cardio/mobility + 3 recovery days
    return [
      makeDay(0, 'Full Body Strength A', 'Chest, Back, Legs & Core', [
        ['goblet_squat', 'leg_press_45', 'walking_lunge'],
        ['pushup_weighted', 'db_flat_bench_press', 'machine_chest_press'],
        ['seated_cable_row', 'db_single_row', 'band_row'],
        ['db_shoulder_press', 'band_overhead_press'],
        ['plank_weighted', 'floor_crunches'],
      ]),
      restDay(1, 'Active Recovery & Walking', 'Target 7,000–9,000 easy steps + mobility to aid fat loss without joint fatigue.'),
      makeDay(2, 'Full Body Strength B', 'Hinge, Pull, Press & Core', [
        ['bb_romanian_deadlift', 'seated_leg_curl', 'bb_hip_thrust'],
        ['lat_pulldown', 'assisted_pullup', 'band_row'],
        ['db_incline_press', 'pushup_weighted', 'machine_chest_press'],
        ['db_hammer_curl', 'band_bicep_curl'],
        ['cable_crunch', 'floor_crunches'],
      ]),
      restDay(3, 'Recovery & Gentle Stretch', 'Muscles grow and repair on rest days. Keep hydration high and hit your protein target.'),
      makeDay(4, 'Full Body Strength C', 'Legs, Upper Balance & Walk', [
        ['leg_press_45', 'goblet_squat', 'walking_lunge'],
        ['db_flat_bench_press', 'machine_chest_press', 'pushup_weighted'],
        ['db_single_row', 'seated_cable_row', 'band_row'],
        ['db_lateral_raise', 'band_face_pull'],
        ['cable_tricep_pushdown', 'db_tricep_kickback'],
      ], true),
      restDay(5, 'Light Cardio / Outdoor Walk', 'Optional 25–35 min brisk walk outdoors (Zone 2 conversational pace).'),
      restDay(6, 'Weekly Rest & Review', 'Complete your weekly weigh-in, waist check, and AI progress review.'),
    ];
  }

  if (assessment.experience === 'intermediate') {
    // Upper / Lower 4-day split + 3 recovery/cardio days
    return [
      makeDay(0, 'Upper Body Push Focus', 'Chest, Shoulders & Triceps', [
        ['db_incline_press', 'bb_bench_press', 'machine_chest_press'],
        ['seated_cable_row', 'db_single_row', 'band_row'],
        ['db_shoulder_press', 'bb_overhead_press', 'band_overhead_press'],
        ['db_lateral_raise', 'cable_lateral_raise'],
        ['cable_tricep_pushdown', 'overhead_tricep_ext'],
      ]),
      makeDay(1, 'Lower Body Strength', 'Quads, Glutes & Core', [
        ['bb_back_squat', 'leg_press_45', 'goblet_squat'],
        ['bb_romanian_deadlift', 'seated_leg_curl', 'bb_hip_thrust'],
        ['bulgarian_split_squat', 'walking_lunge'],
        ['standing_calf_raise'],
        ['plank_weighted', 'hanging_leg_raise'],
      ]),
      restDay(2, 'Active Recovery & Steps', 'Brisk walking, mobility flow, and hydration check.'),
      makeDay(3, 'Upper Body Pull Focus', 'Back, Rear Delts & Biceps', [
        ['lat_pulldown', 'pullup_wide', 'assisted_pullup'],
        ['db_single_row', 'machine_tbar_row', 'bb_bent_row'],
        ['band_face_pull', 'rear_delt_fly'],
        ['db_incline_curl', 'db_bicep_curl'],
        ['db_hammer_curl', 'cable_hammer_curl'],
      ]),
      makeDay(4, 'Lower Body & Conditioning', 'Posterior Chain + Cardio', [
        ['bb_hip_thrust', 'bb_romanian_deadlift', 'seated_leg_curl'],
        ['leg_press_45', 'goblet_squat', 'walking_lunge'],
        ['leg_extension_machine', 'walking_lunge'],
        ['cable_crunch', 'mountain_climbers'],
      ], true),
      restDay(5, 'Low-Impact Cardio & Mobility', '30 min comfortable Zone 2 walk or cycling + hip mobility.'),
      restDay(6, 'Weekly Rest & Review', 'Recharge fully and run your weekly transformation progress review.'),
    ];
  }

  // Advanced: 5-day balanced Push/Pull/Legs/Upper/Lower + 2 recovery days
  return [
    makeDay(0, 'Push — Strength & Hypertrophy', 'Chest, Delts & Triceps', [
      ['bb_bench_press', 'db_flat_bench_press'],
      ['db_incline_press', 'machine_chest_press'],
      ['db_shoulder_press', 'bb_overhead_press'],
      ['cable_lateral_raise', 'db_lateral_raise'],
      ['overhead_tricep_ext', 'close_grip_bench_press'],
    ]),
    makeDay(1, 'Pull — Width & Thickness', 'Back, Rear Delts & Biceps', [
      ['pullup_wide', 'lat_pulldown'],
      ['bb_bent_row', 'machine_tbar_row', 'db_single_row'],
      ['seated_cable_row', 'db_single_row'],
      ['band_face_pull', 'rear_delt_fly'],
      ['db_incline_curl', 'preacher_curl'],
    ]),
    makeDay(2, 'Legs — Quad Emphasis', 'Quads, Glutes & Calves', [
      ['bb_back_squat', 'leg_press_45'],
      ['bulgarian_split_squat', 'walking_lunge'],
      ['leg_extension_machine', 'goblet_squat'],
      ['seated_leg_curl'],
      ['standing_calf_raise'],
    ]),
    restDay(3, 'Mid-Week Recovery & Mobility', 'Protect tendons and CNS so late-week volume stays high quality.'),
    makeDay(4, 'Upper Body Balance', 'Chest, Back, Arms & Abs', [
      ['db_incline_press', 'cable_chest_fly'],
      ['chin_up', 'lat_pulldown'],
      ['db_lateral_raise', 'cable_lateral_raise'],
      ['cable_hammer_curl', 'db_hammer_curl'],
      ['cable_tricep_pushdown', 'skull_crusher'],
      ['hanging_leg_raise', 'cable_crunch'],
    ]),
    makeDay(5, 'Lower Body — Posterior Chain', 'Hamstrings, Glutes & Conditioning', [
      ['bb_romanian_deadlift', 'conventional_deadlift', 'seated_leg_curl'],
      ['bb_hip_thrust'],
      ['leg_press_45', 'goblet_squat'],
      ['farmers_walk', 'standing_calf_raise'],
    ], true),
    restDay(6, 'Weekly Rest & Review', 'Complete weigh-in, waist check, and weekly AI progress review.'),
  ];
}

/**
 * 5. Automatic Daily Diet Planner — Local Nepali Staples Auto-Scaled to Targets
 */
function findFood(id: string): FoodItem {
  return FOOD_DATABASE.find((f) => f.id === id) || FOOD_DATABASE[0];
}

function makeScaledMealItem(foodId: string, desiredGrams: number, altIds: string[], isNepaliStaple = false): PlannedMealItem {
  const f = findFood(foodId);
  const grams = Math.max(20, Math.round(desiredGrams / 5) * 5);
  const ratio = grams / Math.max(1, f.gramsPerServing);
  const calories = Math.round(f.calories * ratio);
  const proteinG = Number((f.proteinG * ratio).toFixed(1));
  const carbsG = Number((f.carbsG * ratio).toFixed(1));
  const fatG = Number((f.fatG * ratio).toFixed(1));
  const fiberG = Number((f.fiberG * ratio).toFixed(1));

  const alternatives: PlannedMealAlternative[] = altIds
    .map((aid) => {
      const af = FOOD_DATABASE.find((x) => x.id === aid);
      if (!af || af.id === f.id) return null;
      const altRatio = Math.max(0.25, Math.min(3.5, calories / Math.max(1, af.calories)));
      const altGrams = Math.max(20, Math.round((af.gramsPerServing * altRatio) / 5) * 5);
      return {
        foodId: af.id,
        name: af.name,
        grams: altGrams,
        calories: Math.round(af.calories * (altGrams / af.gramsPerServing)),
        proteinG: Number((af.proteinG * (altGrams / af.gramsPerServing)).toFixed(1)),
      };
    })
    .filter((x): x is PlannedMealAlternative => x !== null);

  return {
    foodId: f.id,
    name: f.name,
    grams,
    calories,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    isNepaliStaple,
    alternatives,
  };
}

export function generateDailyNepaliDietPlan(
  assessment: TransformationAssessment,
  calc: TransformationCalculations
): TransformationDietPlan {
  const isVegan = assessment.foodPreference === 'vegan';
  const isVeg = assessment.foodPreference === 'vegetarian';
  const isEgg = assessment.foodPreference === 'eggetarian';
  const scale = Math.max(0.65, Math.min(1.6, calc.dailyCalorieTarget / 1950));

  const lunchProteinId = isVegan || isVeg || isEgg ? 'soya_chunks_bhatmas' : 'chicken_breast';
  const lunchProteinAlts = isVegan
    ? ['rajma_kidney_beans', 'tofu_firm', 'chana_chickpeas_nepal']
    : isVeg
      ? ['paneer', 'rajma_kidney_beans', 'tofu_firm']
      : ['soya_chunks_bhatmas', 'egg_whole', 'rajma_kidney_beans'];

  const dinnerProteinId = isVegan ? 'rajma_kidney_beans' : isVeg ? 'tofu_firm' : isEgg ? 'egg_whole' : 'soya_chunks_bhatmas';
  const dinnerProteinAlts = isVegan
    ? ['chana_chickpeas_nepal', 'tofu_firm', 'lentils']
    : ['paneer', 'chicken_breast', 'rajma_kidney_beans'];

  const breakfastItems: PlannedMealItem[] = [
    isVegan
      ? makeScaledMealItem('oats', 55 * scale, ['roti_chapati', 'bhat_steamed_rice'])
      : makeScaledMealItem('roti_chapati', 85 * scale, ['oats', 'sourdough_bread'], true),
    isVegan
      ? makeScaledMealItem('soy_milk', 250 * scale, ['soya_chunks_bhatmas'])
      : isVeg
        ? makeScaledMealItem('greek_yogurt', 170 * scale, ['whole_milk', 'paneer'])
        : makeScaledMealItem('egg_whole', 150 * scale, ['greek_yogurt', 'soya_chunks_bhatmas']),
    makeScaledMealItem('banana', 118, ['apple']),
  ];

  const morningSnackItems: PlannedMealItem[] = [
    makeScaledMealItem('chana_chickpeas_nepal', 120 * scale, ['rajma_kidney_beans', 'almonds'], true),
    makeScaledMealItem('apple', 150, ['banana']),
  ];

  const lunchItems: PlannedMealItem[] = [
    makeScaledMealItem('bhat_steamed_rice', 210 * scale, ['roti_chapati', 'brown_rice'], true),
    makeScaledMealItem('lentils', 180 * scale, ['rajma_kidney_beans', 'chana_chickpeas_nepal'], true),
    makeScaledMealItem('tarkari_mixed_veg', 160 * scale, ['gundruk_saag', 'broccoli'], true),
    makeScaledMealItem(lunchProteinId, (lunchProteinId === 'chicken_breast' ? 120 : 150) * scale, lunchProteinAlts, lunchProteinId === 'soya_chunks_bhatmas'),
  ];

  const eveningSnackItems: PlannedMealItem[] = [
    isVegan
      ? makeScaledMealItem('peanut_butter', 18 * scale, ['almonds', 'chana_chickpeas_nepal'])
      : makeScaledMealItem('whole_milk', 200 * scale, ['greek_yogurt', 'soy_milk']),
    makeScaledMealItem('chana_chickpeas_nepal', 90 * scale, ['soya_chunks_bhatmas', 'banana'], true),
  ];

  const dinnerItems: PlannedMealItem[] = [
    makeScaledMealItem('roti_chapati', 95 * scale, ['bhat_steamed_rice', 'sweet_potato'], true),
    makeScaledMealItem('gundruk_saag', 140 * scale, ['tarkari_mixed_veg', 'spinach'], true),
    makeScaledMealItem(
      dinnerProteinId,
      (dinnerProteinId === 'egg_whole' ? 120 : 135) * scale,
      dinnerProteinAlts,
      dinnerProteinId === 'soya_chunks_bhatmas' || dinnerProteinId === 'rajma_kidney_beans'
    ),
  ];

  const rawMeals: { slot: TransformationMealSlot; dbMealSlot: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks'; time: string; items: PlannedMealItem[]; share: number }[] = [
    { slot: 'Breakfast', dbMealSlot: 'Breakfast', time: '07:30', items: breakfastItems, share: 0.22 },
    { slot: 'Morning Snack', dbMealSlot: 'Snacks', time: '10:30', items: morningSnackItems, share: 0.12 },
    { slot: 'Lunch', dbMealSlot: 'Lunch', time: '13:00', items: lunchItems, share: 0.31 },
    { slot: 'Evening Snack', dbMealSlot: 'Snacks', time: '16:30', items: eveningSnackItems, share: 0.12 },
    { slot: 'Dinner', dbMealSlot: 'Dinner', time: '19:30', items: dinnerItems, share: 0.23 },
  ];

  // Auto-calibrate total calories to match dailyCalorieTarget within ~2-3%
  const rawTotal = rawMeals.reduce((sum, m) => sum + m.items.reduce((s, i) => s + i.calories, 0), 0);
  const fineFactor = rawTotal > 0 ? Math.max(0.7, Math.min(1.45, calc.dailyCalorieTarget / rawTotal)) : 1;

  const meals: PlannedMeal[] = rawMeals.map((rm) => {
    const calibratedItems = rm.items.map((item) => {
      // Scale carb/main items smoothly while keeping whole fruit practical
      const itemFactor = item.foodId === 'apple' || item.foodId === 'banana' ? 1 : fineFactor;
      return makeScaledMealItem(
        item.foodId,
        item.grams * itemFactor,
        item.alternatives.map((a) => a.foodId),
        item.isNepaliStaple
      );
    });
    const actualCalories = calibratedItems.reduce((s, i) => s + i.calories, 0);
    const proteinG = Number(calibratedItems.reduce((s, i) => s + i.proteinG, 0).toFixed(1));
    const carbsG = Number(calibratedItems.reduce((s, i) => s + i.carbsG, 0).toFixed(1));
    const fatG = Number(calibratedItems.reduce((s, i) => s + i.fatG, 0).toFixed(1));
    return {
      slot: rm.slot,
      dbMealSlot: rm.dbMealSlot,
      suggestedTimeHHMM: rm.time,
      targetCalories: Math.round(calc.dailyCalorieTarget * rm.share),
      actualCalories,
      proteinG,
      carbsG,
      fatG,
      items: calibratedItems,
    };
  });

  return {
    targetCalories: calc.dailyCalorieTarget,
    totalCalories: meals.reduce((s, m) => s + m.actualCalories, 0),
    totalProteinG: Number(meals.reduce((s, m) => s + m.proteinG, 0).toFixed(1)),
    totalCarbsG: Number(meals.reduce((s, m) => s + m.carbsG, 0).toFixed(1)),
    totalFatG: Number(meals.reduce((s, m) => s + m.fatG, 0).toFixed(1)),
    totalFiberG: Number(
      meals.reduce((s, m) => s + m.items.reduce((fi, it) => fi + it.fiberG, 0), 0).toFixed(1)
    ),
    waterLiters: calc.dailyWaterLiters,
    meals,
  };
}

/**
 * Helper to fetch today's planned workout honoring schedule shifts (never resets whole plan)
 */
export function getPlannedWorkoutForDate(
  state: TransformationPlanState,
  isoDate = todayISO()
): PlannedDayWorkout {
  const [y, m, d] = isoDate.split('-').map(Number);
  const jsDay = new Date(y, (m || 1) - 1, d || 1).getDay(); // 0=Sun..6=Sat
  const monIdx = (jsDay + 6) % 7; // 0=Mon..6=Sun
  const shiftedIdx = ((monIdx - (state.scheduleShiftOffset || 0)) % 7 + 7) % 7;
  const base = state.weeklyWorkouts[shiftedIdx] || state.weeklyWorkouts[0];

  if (state.recoveryInsertedDates.includes(isoDate)) {
    return {
      ...base,
      isRestDay: true,
      title: 'Recovery & Mobility Day (Adjusted)',
      focusLabel: 'Fatigue / Pain Recovery Hold',
      recoveryNote: 'Inserted safely to protect recovery. Your transformation plan stays on track without restarting.',
      exercises: [
        buildPlannedExercise(getExerciseById('thoracic_mobility_flow') || EXERCISES[0], state.assessment, 2),
        buildPlannedExercise(getExerciseById('hip_flexor_stretch') || EXERCISES[0], state.assessment, 2),
      ],
    };
  }
  return base;
}

/**
 * 6. Honest Daily Monitoring Snapshot (canonical Body Garage logs only)
 */
export function computeDailyMonitoring(
  db: DatabaseState,
  state: TransformationPlanState,
  date = todayISO()
): DailyMonitoringSnapshot {
  const plannedDay = getPlannedWorkoutForDate(state, date);
  const daySessions = db.workoutSessions.filter((s) => (s.finishedAt || s.startedAt || '').slice(0, 10) === date);
  const workoutCompleted = daySessions.length > 0;
  const workoutSkipped = !workoutCompleted && state.skippedWorkoutDates.includes(date);

  const dayFoods = db.foodLogs.filter((f) => f.date === date);
  const caloriesIn = Math.round(dayFoods.reduce((s, f) => s + (f.calories || 0), 0));
  const proteinInG = Number(dayFoods.reduce((s, f) => s + (f.proteinG || 0), 0).toFixed(1));
  const caloriesTarget = state.calorieOverrideKcal || state.calculations.dailyCalorieTarget;

  // Honest diet adherence %: rewards staying near target without penalizing missing logs as "over"
  let dietFollowedPct = 0;
  if (dayFoods.length > 0 && caloriesTarget > 0) {
    const ratio = caloriesIn / caloriesTarget;
    if (ratio >= 0.85 && ratio <= 1.1) dietFollowedPct = 100;
    else if (ratio < 0.85) dietFollowedPct = Math.round(Math.max(20, (ratio / 0.85) * 90));
    else dietFollowedPct = Math.round(Math.max(25, 100 - (ratio - 1.1) * 140));
  }

  const waterEntry = db.waterLogs.find((w) => w.date === date);
  const waterLiters = Number((waterEntry?.liters || 0).toFixed(2));
  const waterTargetLiters = state.calculations.dailyWaterLiters;
  const waterPct = waterTargetLiters > 0 ? Math.min(100, Math.round((waterLiters / waterTargetLiters) * 100)) : 0;

  const dayActivity = db.activityRecords.filter((a) => a.date === date);
  const stepsWalked = dayActivity.reduce((s, a) => s + (a.steps || 0), 0);
  const stepsTarget = 8000;
  const stepsPct = Math.min(100, Math.round((stepsWalked / stepsTarget) * 100));

  const sessionBurn = daySessions.reduce(
    (s, ws) => s + estimateStrengthWorkoutCalories(ws.durationSec || 0, db.profile.currentWeightKg || 70, Boolean(ws.hypertrophyModeUsed)),
    0
  );
  const activityBurn = dayActivity.reduce((s, a) => s + (a.estimatedCalories || 0), 0);
  const caloriesBurnedEst = Math.round(sessionBurn + activityBurn);

  const weightEntry = db.weightRecords.find((w) => w.date === date);
  const sleepHours = typeof state.sleepHoursByDate[date] === 'number' ? state.sleepHoursByDate[date] : null;
  const exercisesLoggedCount = daySessions.reduce((s, ws) => s + (ws.exercises?.length || 0), 0);

  const workoutPct = plannedDay.isRestDay ? 100 : workoutCompleted ? 100 : 0;
  const sleepPct = sleepHours === null ? 0 : sleepHours >= 7 ? 100 : Math.round((sleepHours / 7) * 100);

  // Weighted honest completion % (weights only tracked daily pillars)
  const overallPct = Math.round(
    workoutPct * 0.30 +
      dietFollowedPct * 0.30 +
      waterPct * 0.15 +
      stepsPct * 0.15 +
      sleepPct * 0.10
  );

  return {
    date,
    overallPct,
    workoutCompleted,
    workoutSkipped,
    isRestDay: plannedDay.isRestDay,
    caloriesIn,
    caloriesTarget,
    caloriesBurnedEst,
    dietFollowedPct,
    proteinInG,
    proteinTargetG: state.calculations.dailyProteinG,
    waterLiters,
    waterTargetLiters,
    waterPct,
    stepsWalked,
    stepsTarget,
    stepsPct,
    bodyWeightKg: weightEntry ? weightEntry.weightKg : null,
    sleepHours,
    exercisesLoggedCount,
    hasAnyLogs:
      workoutCompleted || dayFoods.length > 0 || waterLiters > 0 || stepsWalked > 0 || weightEntry !== undefined || sleepHours !== null,
    pillars: [
      {
        label: 'Workout',
        pct: workoutPct,
        detail: plannedDay.isRestDay ? 'Rest / recovery day' : workoutCompleted ? `${exercisesLoggedCount} exercises done` : workoutSkipped ? 'Skipped (reschedulable)' : plannedDay.title,
        status: plannedDay.isRestDay ? 'rest' : workoutCompleted ? 'done' : 'pending',
      },
      {
        label: 'Diet',
        pct: dietFollowedPct,
        detail: dayFoods.length > 0 ? `${caloriesIn} / ${caloriesTarget} kcal · ${proteinInG}g protein` : 'No meals logged yet',
        status: dietFollowedPct >= 85 ? 'done' : dayFoods.length > 0 ? 'partial' : 'pending',
      },
      {
        label: 'Water',
        pct: waterPct,
        detail: `${waterLiters} / ${waterTargetLiters} L`,
        status: waterPct >= 90 ? 'done' : waterLiters > 0 ? 'partial' : 'pending',
      },
      {
        label: 'Steps',
        pct: stepsPct,
        detail: `${stepsWalked.toLocaleString()} / ${stepsTarget.toLocaleString()}`,
        status: stepsPct >= 90 ? 'done' : stepsWalked > 0 ? 'partial' : 'pending',
      },
      {
        label: 'Sleep',
        pct: sleepPct,
        detail: sleepHours !== null ? `${sleepHours} hrs logged` : 'Not logged yet',
        status: sleepHours !== null && sleepHours >= 7 ? 'done' : sleepHours !== null ? 'partial' : 'pending',
      },
    ],
  };
}

/**
 * 7 & 8. Weekly Progress Analysis + Automatic Non-Punitive Plan Corrections
 */
export function buildWeeklyAnalysisAndCorrections(
  db: DatabaseState,
  state: TransformationPlanState
): { report: WeeklyAnalysisReport; corrections: CorrectionSuggestion[] } {
  const last14 = lastNDaysISO(14);
  const prev7 = new Set(last14.slice(0, 7));
  const curr7 = new Set(last14.slice(7, 14));
  const today = todayISO();

  const avg = (nums: number[]): number | null =>
    nums.length === 0 ? null : Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2));

  const prevWeights = db.weightRecords.filter((w) => prev7.has(w.date)).map((w) => w.weightKg);
  const currWeights = db.weightRecords.filter((w) => curr7.has(w.date)).map((w) => w.weightKg);
  const prevWeekAvgWeightKg = avg(prevWeights);
  const currWeekAvgWeightKg = avg(currWeights);
  const weightChangeKg =
    prevWeekAvgWeightKg !== null && currWeekAvgWeightKg !== null
      ? Number((currWeekAvgWeightKg - prevWeekAvgWeightKg).toFixed(2))
      : null;

  const foodTotalsByDay = new Map<string, number>();
  db.foodLogs.forEach((f) => {
    if (curr7.has(f.date)) {
      foodTotalsByDay.set(f.date, (foodTotalsByDay.get(f.date) || 0) + (f.calories || 0));
    }
  });
  const daysWithFoodLogs = foodTotalsByDay.size;
  const avgDailyCalories = daysWithFoodLogs > 0 ? Math.round(avg(Array.from(foodTotalsByDay.values())) || 0) : null;

  const workoutsCompleted = db.workoutSessions.filter((s) => curr7.has((s.finishedAt || s.startedAt || '').slice(0, 10))).length;
  const plannedWorkoutsPerWeek = Math.max(1, state.weeklyWorkouts.filter((d) => !d.isRestDay).length);
  const workoutConsistencyPct = Math.min(100, Math.round((workoutsCompleted / plannedWorkoutsPerWeek) * 100));

  // Waist change
  const waistMeasurements = db.bodyMeasurements
    .filter((m) => typeof m.waistCm === 'number' && m.waistCm > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const waistChangeCm =
    waistMeasurements.length >= 2
      ? Number(((waistMeasurements[waistMeasurements.length - 1].waistCm || 0) - (waistMeasurements[0].waistCm || 0)).toFixed(1))
      : null;

  // Strength trend from recent sessions
  const recentFeedbackPain = db.exerciseFeedback.some((f) => curr7.has(f.date) && f.painReported);
  const sorenessAvg = (() => {
    const entries = Object.values(db.muscleSoreness || {});
    const recent = entries.filter((s) => s && curr7.has((s.reportedAt || '').slice(0, 10)));
    return recent.length > 0 ? avg(recent.map((s) => s.level)) : null;
  })();

  const recentVolume = db.workoutSessions
    .filter((s) => curr7.has((s.finishedAt || s.startedAt || '').slice(0, 10)))
    .reduce((sum, s) => sum + (s.totalVolumeKg || 0), 0);
  const prevVolume = db.workoutSessions
    .filter((s) => prev7.has((s.finishedAt || s.startedAt || '').slice(0, 10)))
    .reduce((sum, s) => sum + (s.totalVolumeKg || 0), 0);
  const strengthTrendLabel =
    workoutsCompleted === 0
      ? 'No workouts logged this week'
      : prevVolume > 0 && recentVolume > prevVolume * 1.03
        ? 'Trending upward'
        : prevVolume > 0 && recentVolume < prevVolume * 0.85
          ? 'Slightly lower volume'
          : 'Holding steady';

  const sleepVals = Array.from(curr7)
    .map((d) => state.sleepHoursByDate[d])
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const avgSleep = avg(sleepVals);

  const isStall =
    state.calculations.direction === 'fat_loss' &&
    weightChangeKg !== null &&
    weightChangeKg >= -0.15 &&
    weightChangeKg <= 0.2;
  const isRapidLoss =
    state.calculations.direction === 'fat_loss' && weightChangeKg !== null && weightChangeKg < -1.15;

  const dataQualityNote =
    currWeights.length < 2 || daysWithFoodLogs < 3
      ? 'Limited data logged this week. Log at least 3–4 weigh-ins and 4 days of meals for higher-confidence adjustments.'
      : 'Good tracking consistency across weight, workouts, and nutrition.';

  // Required 5 questions
  const questions: WeeklyAnalysisQuestion[] = [
    {
      question: '1. Is the plan working?',
      answer:
        weightChangeKg === null
          ? 'Not enough weigh-in data yet to judge trend. Keep logging morning weight 3–4 times per week.'
          : state.calculations.direction === 'fat_loss' && weightChangeKg < -0.2
            ? `Yes — weekly average dropped ${Math.abs(weightChangeKg)} kg${waistChangeCm !== null && waistChangeCm < 0 ? ` and waist shifted ${waistChangeCm} cm` : ''}.`
            : isStall
              ? 'Weight trend was flat this week. Short stalls are normal due to water retention, sodium, or workout soreness.'
              : state.calculations.direction === 'muscle_gain' && weightChangeKg > 0.05
                ? `Yes — steady gain of +${weightChangeKg} kg.`
                : `Weight changed by ${weightChangeKg > 0 ? '+' : ''}${weightChangeKg} kg. Stay consistent for another week to confirm trend.`,
      status: weightChangeKg === null ? 'watch' : isRapidLoss ? 'action' : isStall ? 'watch' : 'good',
    },
    {
      question: '2. Is weight loss too slow or too fast?',
      answer:
        weightChangeKg === null
          ? 'Need two consecutive weeks of weigh-ins to measure pace accurately.'
          : isRapidLoss
            ? `Too fast (${Math.abs(weightChangeKg)} kg/wk). Rapid drops risk muscle loss and fatigue.`
            : isStall
              ? 'Currently slow/flat — check adherence, water, sleep, and sodium BEFORE assuming calories are too high.'
              : `Within safe target range (~${state.calculations.safeWeeklyRateKg} kg/wk target).`,
      status: isRapidLoss ? 'action' : isStall ? 'watch' : 'good',
    },
    {
      question: '3. Does your calorie target need adjustment?',
      answer: isRapidLoss
        ? 'Consider raising calories by +150 to +200 kcal/day so your deficit stays safe and sustainable.'
        : isStall
          ? 'NO automatic calorie cut yet. Temporary stalls often resolve in 7–14 days. Verify food logging accuracy, steps, and hydration first.'
          : 'No change needed — keep your current safe target steady.',
      status: isRapidLoss ? 'action' : 'good',
    },
    {
      question: '4. Does workout intensity need adjustment?',
      answer: recentFeedbackPain
        ? 'Pain flag detected this week — reduce aggravating load or swap to a joint-friendly alternative.'
        : workoutConsistencyPct < 60
          ? `Consistency was ${workoutConsistencyPct}%. Focus on completing scheduled sessions smoothly rather than adding harder workouts.`
          : strengthTrendLabel === 'Trending upward'
            ? 'Strength is climbing — maintain current volume and progress reps/weight conservatively.'
            : 'Hold steady intensity and focus on crisp form and controlled tempo.',
      status: recentFeedbackPain ? 'action' : workoutConsistencyPct < 60 ? 'watch' : 'good',
    },
    {
      question: '5. Is recovery sufficient?',
      answer:
        avgSleep !== null && avgSleep < 6.5
          ? `Average sleep (${avgSleep} hrs) is below optimal (7–8.5 hrs). Prioritize sleep before pushing harder.`
          : sorenessAvg !== null && sorenessAvg >= 2.5
            ? 'High muscle soreness logged — insert an extra recovery/mobility day this week.'
            : avgSleep !== null
              ? `Sleep averaging ${avgSleep} hrs/night supports good recovery.`
              : 'Log daily sleep hours to monitor recovery alongside workout performance.',
      status: (avgSleep !== null && avgSleep < 6.5) || (sorenessAvg !== null && sorenessAvg >= 2.5) ? 'action' : avgSleep !== null ? 'good' : 'watch',
    },
  ];

  // Automatic non-punitive corrections
  const corrections: CorrectionSuggestion[] = [];
  const todayMon = computeDailyMonitoring(db, state, today);

  if (todayMon.workoutSkipped || (workoutConsistencyPct < 65 && workoutsCompleted < plannedWorkoutsPerWeek)) {
    corrections.push({
      id: `corr_missed_${today}`,
      type: 'missed_workout',
      severity: 'info',
      title: 'Missed Workout — Smooth Schedule Shift',
      explanation: 'Missing a day happens to everyone. Muscle Mania will NEVER restart your entire programme or punish you with double workouts.',
      recommendedAction: 'Shift remaining workouts forward by 1 day and continue right where you left off.',
      actionType: 'shift_schedule',
    });
  }

  if (todayMon.caloriesIn > todayMon.caloriesTarget + 250) {
    const over = todayMon.caloriesIn - todayMon.caloriesTarget;
    corrections.push({
      id: `corr_over_${today}`,
      type: 'overeating',
      severity: 'watch',
      title: `Over Target by +${over} kcal Today`,
      explanation: 'No guilt and no crash fasting tomorrow. One higher day barely shifts a weekly transformation trend.',
      recommendedAction: 'Return straight to your normal protein-rich meals tomorrow and add a calm 15-minute walk.',
      actionType: 'rebalance_today',
    });
  }

  if (isRapidLoss && weightChangeKg !== null) {
    corrections.push({
      id: `corr_rapid_${today}`,
      type: 'rapid_loss',
      severity: 'safety',
      title: 'Rapid Weight Loss Warning',
      explanation: `Average weight fell ${Math.abs(weightChangeKg)} kg this week (>1.1 kg/wk). Pushing too hard raises muscle-loss and fatigue risk.`,
      recommendedAction: 'Add +150 kcal/day from whole foods (e.g., extra roti/bhat or curd) to stay in a healthy zone.',
      actionType: 'ease_deficit',
      calorieAdjustmentKcal: 150,
    });
  }

  if (isStall) {
    corrections.push({
      id: `corr_stall_${today}`,
      type: 'weight_stall',
      severity: 'info',
      title: 'Temporary Weight Plateau — Holding Calories',
      explanation: 'Weight stayed flat this week. We NEVER cut calories solely on a short stall — water retention, soreness, sodium, sleep, or missed logs often mask real fat loss.',
      recommendedAction: 'Hold current calories 7 more days, track water & sleep, and verify portion grams on bhat/oil.',
      actionType: 'hold_and_monitor',
    });
  }

  if (strengthTrendLabel === 'Trending upward' && !recentFeedbackPain) {
    corrections.push({
      id: `corr_strength_${today}`,
      type: 'strength_gain',
      severity: 'info',
      title: 'Strength Progressing Cleanly',
      explanation: 'Recent workout volume climbed with zero pain flags.',
      recommendedAction: 'Add +1–2 reps or +2.5 kg on your top compound lift next session.',
      actionType: 'progress_load',
    });
  }

  if (recentFeedbackPain || (sorenessAvg !== null && sorenessAvg >= 2.5) || (avgSleep !== null && avgSleep < 6)) {
    corrections.push({
      id: `corr_fatigue_${today}`,
      type: 'fatigue_pain',
      severity: 'safety',
      title: 'Recovery / Pain Protection Triggered',
      explanation: 'Pain, high soreness, or low sleep was detected. Rest prevents injury and protects long-term consistency.',
      recommendedAction: 'Swap today into an Active Recovery & Mobility Day.',
      actionType: 'insert_recovery',
    });
  }

  const report: WeeklyAnalysisReport = {
    id: `wr_${today}`,
    generatedAtISO: new Date().toISOString(),
    periodLabel: `${last14[7]} to ${last14[13]}`,
    source: 'local_engine',
    prevWeekAvgWeightKg,
    currWeekAvgWeightKg,
    weightChangeKg,
    avgDailyCalories,
    daysWithFoodLogs,
    workoutsCompleted,
    plannedWorkoutsPerWeek,
    workoutConsistencyPct,
    waistChangeCm,
    strengthTrendLabel,
    dataQualityNote,
    questions,
  };

  return { report, corrections };
}

/**
 * 9. Deterministic Daily & Weekly Reminders (integrates cleanly with existing RoutineItem alarm engine)
 */
export function buildTransformationReminders(
  assessment: TransformationAssessment,
  diet: TransformationDietPlan
): RoutineItem[] {
  const allDays = [0, 1, 2, 3, 4, 5, 6];
  const workoutHHMM = assessment.preferredWorkoutTimeHHMM || '06:30';
  const wake = assessment.wakeTimeHHMM || '06:00';
  const firstMeal = diet.meals[0];
  const lunchMeal = diet.meals[2];
  const dinnerMeal = diet.meals[4];

  return [
    {
      id: 'rt_tp_morning_weight',
      title: 'Morning Weight Check-In',
      description: 'Weigh in after waking & using restroom for an accurate weekly trend.',
      timeHHMM: wake,
      durationMin: 3,
      category: 'evaluation',
      enabled: true,
      alarmEnabled: true,
      repeatDays: allDays,
      soundId: 'gentle_ping',
      actionTarget: 'reports',
    },
    {
      id: 'rt_tp_breakfast',
      title: 'Transformation Breakfast',
      description: firstMeal
        ? `${firstMeal.items.map((i) => `${i.name} (${i.grams}g)`).join(' + ')}`
        : 'High-protein balanced breakfast',
      timeHHMM: firstMeal?.suggestedTimeHHMM || '07:30',
      durationMin: 20,
      category: 'meal',
      enabled: true,
      alarmEnabled: true,
      repeatDays: allDays,
      soundId: 'meal_chime',
      actionTarget: 'nutrition_log',
      mealSlot: 'Breakfast',
      estimatedCalories: firstMeal?.actualCalories,
    },
    {
      id: 'rt_tp_water_1',
      title: 'Mid-Morning Hydration',
      description: `Drink ~500 ml water toward your ${diet.waterLiters}L daily goal.`,
      timeHHMM: '10:30',
      durationMin: 2,
      category: 'hydration',
      enabled: true,
      alarmEnabled: true,
      repeatDays: allDays,
      soundId: 'water_drop',
      actionTarget: 'water_tracker',
      waterMlSuggestion: 500,
    },
    {
      id: 'rt_tp_workout',
      title: 'Planned Transformation Workout',
      description: `${assessment.dailyWorkoutMinutes} min session — follow today’s planned exercises & posture cues.`,
      timeHHMM: workoutHHMM,
      durationMin: assessment.dailyWorkoutMinutes,
      category: 'workout',
      enabled: true,
      alarmEnabled: true,
      repeatDays: allDays,
      soundId: 'workout_pulse',
      actionTarget: 'today_workout',
    },
    {
      id: 'rt_tp_lunch',
      title: 'Balanced Lunch (Dal-Bhat-Tarkari)',
      description: lunchMeal
        ? `${lunchMeal.items.map((i) => `${i.name} (${i.grams}g)`).join(' + ')}`
        : 'Log your balanced lunch',
      timeHHMM: lunchMeal?.suggestedTimeHHMM || '13:00',
      durationMin: 25,
      category: 'meal',
      enabled: true,
      alarmEnabled: true,
      repeatDays: allDays,
      soundId: 'meal_chime',
      actionTarget: 'nutrition_log',
      mealSlot: 'Lunch',
      estimatedCalories: lunchMeal?.actualCalories,
    },
    {
      id: 'rt_tp_water_2',
      title: 'Afternoon Water & Snack',
      description: 'Hydrate (~500 ml) and enjoy a protein-friendly evening snack.',
      timeHHMM: '16:30',
      durationMin: 5,
      category: 'hydration',
      enabled: true,
      alarmEnabled: true,
      repeatDays: allDays,
      soundId: 'water_drop',
      actionTarget: 'water_tracker',
      waterMlSuggestion: 500,
    },
    {
      id: 'rt_tp_dinner',
      title: 'Transformation Dinner',
      description: dinnerMeal
        ? `${dinnerMeal.items.map((i) => `${i.name} (${i.grams}g)`).join(' + ')}`
        : 'Light protein-rich dinner with saag/tarkari',
      timeHHMM: dinnerMeal?.suggestedTimeHHMM || '19:30',
      durationMin: 25,
      category: 'meal',
      enabled: true,
      alarmEnabled: true,
      repeatDays: allDays,
      soundId: 'meal_chime',
      actionTarget: 'nutrition_log',
      mealSlot: 'Dinner',
      estimatedCalories: dinnerMeal?.actualCalories,
    },
    {
      id: 'rt_tp_evening_check',
      title: 'Evening Progress Check',
      description: 'Log remaining water, steps & sleep plan in Transformation Planner.',
      timeHHMM: '21:15',
      durationMin: 5,
      category: 'sleep',
      enabled: true,
      alarmEnabled: true,
      repeatDays: allDays,
      soundId: 'sleep_bell',
      actionTarget: 'daily_sop',
      isSummaryAlert: true,
    },
    {
      id: 'rt_tp_weekly_review',
      title: 'Weekly Weight & AI Assessment',
      description: 'Record waist cm and run your 7-day Transformation AI review.',
      timeHHMM: '09:00',
      durationMin: 10,
      category: 'evaluation',
      enabled: true,
      alarmEnabled: true,
      repeatDays: [0], // Sunday
      soundId: 'gentle_ping',
      actionTarget: 'reports',
    },
  ];
}

/**
 * 10. Draft / Recompute Builder & Offline Local Storage
 */
export function buildDraftTransformationState(
  assessment: TransformationAssessment,
  existing?: Partial<TransformationPlanState>
): TransformationPlanState {
  const calculations = computeTransformationCalculations(assessment, existing?.calorieOverrideKcal);
  const verification = verifyTransformationPlan(assessment, calculations);
  const phases = generateTransformationPhases(assessment, calculations, assessment.currentWeightKg);
  const activePhase = phases.find((p) => p.status === 'active') || phases[0];
  const weeklyWorkouts = generateWeeklyWorkoutSchedule(assessment, activePhase);
  const dailyDiet = generateDailyNepaliDietPlan(assessment, calculations);

  return {
    version: STORAGE_VERSION,
    status: existing?.status === 'active' ? 'active' : 'draft',
    activatedAtISO: existing?.activatedAtISO || null,
    startWeightKg: existing?.status === 'active' && existing.startWeightKg ? existing.startWeightKg : assessment.currentWeightKg,
    assessment,
    calculations,
    verification,
    phases,
    weeklyWorkouts,
    dailyDiet,
    sleepHoursByDate: existing?.sleepHoursByDate || {},
    skippedWorkoutDates: existing?.skippedWorkoutDates || [],
    recoveryInsertedDates: existing?.recoveryInsertedDates || [],
    scheduleShiftOffset: existing?.scheduleShiftOffset || 0,
    calorieOverrideKcal: existing?.calorieOverrideKcal,
    lastWeeklyReport: existing?.lastWeeklyReport || null,
    weeklyReportsHistory: existing?.weeklyReportsHistory || [],
    corrections: existing?.corrections || [],
    remindersSyncedAtISO: existing?.remindersSyncedAtISO || null,
    loggedMealKeys: existing?.loggedMealKeys || [],
    pendingAiSync: existing?.pendingAiSync || [],
    updatedAtISO: new Date().toISOString(),
  };
}

export function loadTransformationState(): TransformationPlanState | null {
  try {
    const raw = localStorage.getItem(TRANSFORMATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TransformationPlanState;
    if (!parsed || typeof parsed !== 'object' || !parsed.assessment) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveTransformationState(state: TransformationPlanState): void {
  try {
    const next: TransformationPlanState = {
      ...state,
      version: STORAGE_VERSION,
      updatedAtISO: new Date().toISOString(),
    };
    localStorage.setItem(TRANSFORMATION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Gracefully skip if storage quota is full
  }
}
