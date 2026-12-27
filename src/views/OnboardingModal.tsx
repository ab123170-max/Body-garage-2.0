import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Dumbbell,
  Home,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ActivityLevel,
  AdaptiveLimitation,
  AdaptiveProgramId,
  DietPreference,
  EquipmentType,
  ExperienceLevel,
  Gender,
  GoalType,
  LanguageCode,
  UnitSystem,
} from '../types/fitness';
import { ALL_EQUIPMENT_TYPES } from '../data/exercises';
import {
  calculateBMI,
  calculateNutritionTargets,
  cmToFeetInches,
  feetInchesToCm,
  formatWeight,
  kgToLb,
  lbToKg,
} from '../engines/science';
import { ModalSheet } from '../components/ui/Primitives';
import { MuscleManiaLogo } from '../components/brand/MuscleManiaLogo';

const GOAL_OPTIONS: {
  id: GoalType;
  label: string;
  desc: string;
  programId: AdaptiveProgramId;
}[] = [
  { id: 'fat_loss', label: 'Fat Loss', desc: 'Moderate deficit preserving lean muscle', programId: 'fat_loss' },
  { id: 'aesthetic', label: 'Aesthetic Bodybuilding', desc: 'V-taper width, chest shelf & definition', programId: 'aesthetic' },
  { id: 'muscle_building', label: 'Muscle Building', desc: 'Balanced surplus for lean size gains', programId: 'muscle_building' },
  { id: 'strength', label: 'Strength Training', desc: 'Raise Squat, Bench, Deadlift & OHP', programId: 'strength' },
  { id: 'calisthenics', label: 'Calisthenics', desc: 'Bodyweight pull-ups, dips & control', programId: 'calisthenics' },
  { id: 'army_prep', label: 'Army Preparation', desc: 'Running endurance, push-ups & load stamina', programId: 'nepal_army' },
  { id: 'police_prep', label: 'Police Preparation', desc: 'Agility, sprint speed & physical readiness', programId: 'nepal_police' },
  { id: 'endurance', label: 'Endurance Training', desc: 'Cardiovascular base & work capacity', programId: 'athletic' },
  { id: 'general_fitness', label: 'General Fitness', desc: 'Everyday energy, strength & longevity', programId: 'general_fitness' },
];

const INJURY_OPTIONS: { id: AdaptiveLimitation; label: string }[] = [
  { id: 'shoulder', label: 'Shoulder' },
  { id: 'lower_back', label: 'Lower Back' },
  { id: 'knee', label: 'Knee' },
  { id: 'wrist', label: 'Wrist' },
  { id: 'elbow', label: 'Elbow' },
  { id: 'ankle', label: 'Ankle' },
];

const HOME_DEFAULT_EQUIPMENT: EquipmentType[] = ['Bodyweight', 'Dumbbell', 'Resistance Band', 'Mobility', 'Stretching'];
const GYM_DEFAULT_EQUIPMENT: EquipmentType[] = ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Cardio'];

type FieldErrors = Record<string, string>;

const STEP_LABELS = ['Personal', 'Assessment', 'Goals', 'Nutrition', 'Summary'];
const TOTAL_STEPS = STEP_LABELS.length;

function getRecommendedDirection(params: {
  primaryGoal: GoalType;
  experience: ExperienceLevel;
  location: 'home' | 'gym';
  injuries: AdaptiveLimitation[];
}): string {
  const goal = GOAL_OPTIONS.find((g) => g.id === params.primaryGoal)?.label || 'General Fitness';
  const loc = params.location === 'home' ? 'home-friendly bodyweight/dumbbell progression' : 'structured gym compound-to-isolation progression';
  const exp =
    params.experience === 'beginner'
      ? 'Start conservatively with controlled form and 2–3 reps in reserve.'
      : params.experience === 'intermediate'
      ? 'Use double progression (add reps, then earn small weight increases).'
      : 'Periodize heavier compounds with recovery-aware volume management.';
  const safety =
    params.injuries.length > 0
      ? ` Exercise selection will automatically avoid aggravating: ${params.injuries.join(', ')}.`
      : '';
  return `${goal} using ${loc}. ${exp}${safety}`;
}

export function OnboardingModal() {
  const { db, showOnboarding, setShowOnboarding, saveProfileWithVerification, toast } = useApp();

  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  // Raw string inputs so clearing/typing decimals NEVER silently resets to arbitrary defaults!
  const [language, setLanguage] = useState<LanguageCode>(db.settings.language);
  const [weightUnit, setWeightUnit] = useState<UnitSystem>(db.settings.units);
  const [heightUnit, setHeightUnit] = useState<'cm' | 'ftin'>(db.settings.units === 'imperial' ? 'ftin' : 'cm');

  const [name, setName] = useState('');
  const [ageStr, setAgeStr] = useState('');
  const [gender, setGender] = useState<Gender>('male');

  const [heightCmStr, setHeightCmStr] = useState('');
  const [heightFtStr, setHeightFtStr] = useState('');
  const [heightInStr, setHeightInStr] = useState('');

  const [currentWeightStr, setCurrentWeightStr] = useState('');
  const [targetWeightStr, setTargetWeightStr] = useState('');

  const [experience, setExperience] = useState<ExperienceLevel>('intermediate');
  const [trainingYearsStr, setTrainingYearsStr] = useState('');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderate');
  const [daysPerWeek, setDaysPerWeek] = useState(4);
  const [trainingLocation, setTrainingLocation] = useState<'home' | 'gym'>('gym');
  const [equipment, setEquipment] = useState<EquipmentType[]>([]);
  const [injuries, setInjuries] = useState<AdaptiveLimitation[]>([]);
  const [injuryNotes, setInjuryNotes] = useState('');

  const [primaryGoal, setPrimaryGoal] = useState<GoalType>('muscle_building');
  const [secondaryGoals, setSecondaryGoals] = useState<GoalType[]>([]);
  const [hypertrophyMode, setHypertrophyMode] = useState(true);

  const [dietPreference, setDietPreference] = useState<DietPreference>('high_protein');
  const [weeklyBudgetTier, setWeeklyBudgetTier] = useState<'low' | 'moderate' | 'flexible'>('moderate');

  // Re-initialize form cleanly from latest saved DB whenever modal opens
  useEffect(() => {
    if (!showOnboarding) return;
    const isImp = db.settings.units === 'imperial';
    const fi = cmToFeetInches(db.profile.heightCm);

    setStep(1);
    setErrors({});
    setSaveError(null);
    setLanguage(db.settings.language);
    setWeightUnit(db.settings.units);
    setHeightUnit(isImp ? 'ftin' : 'cm');

    // Leave name empty only for brand-new untouched default 'Athlete' on first launch
    setName(!db.profile.onboardingCompleted && db.profile.name === 'Athlete' ? '' : db.profile.name);
    setAgeStr(String(db.profile.age));
    setGender(db.profile.gender);

    setHeightCmStr(String(db.profile.heightCm));
    setHeightFtStr(String(fi.feet));
    setHeightInStr(String(fi.inches));

    setCurrentWeightStr(String(isImp ? kgToLb(db.profile.currentWeightKg, 1) : db.profile.currentWeightKg));
    setTargetWeightStr(String(isImp ? kgToLb(db.profile.targetWeightKg, 1) : db.profile.targetWeightKg));

    setExperience(db.profile.experience);
    setTrainingYearsStr(String(db.profile.trainingYears ?? 0));
    setActivityLevel(db.profile.activityLevel);
    setDaysPerWeek(db.profile.trainingDaysPerWeek);
    setTrainingLocation(db.profile.trainingLocation || 'gym');
    setEquipment(db.profile.equipment.length > 0 ? [...db.profile.equipment] : [...GYM_DEFAULT_EQUIPMENT]);
    setInjuries(Array.isArray(db.profile.injuries) ? [...db.profile.injuries] : [...db.adaptiveAssessment.limitations]);
    setInjuryNotes(db.profile.injuryNotes ?? db.adaptiveAssessment.limitationNotes ?? '');

    const validPrimary = GOAL_OPTIONS.some((g) => g.id === db.profile.primaryGoal)
      ? db.profile.primaryGoal
      : 'muscle_building';
    setPrimaryGoal(validPrimary);
    setSecondaryGoals(Array.isArray(db.profile.secondaryGoals) ? [...db.profile.secondaryGoals] : []);
    setHypertrophyMode(db.profile.hypertrophyMode);

    setDietPreference(db.profile.dietPreference);
    setWeeklyBudgetTier(db.profile.weeklyBudgetTier || 'moderate');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showOnboarding]);

  // Smooth unit conversion handlers (never corrupt empty inputs!)
  const handleSwitchWeightUnit = (nextUnit: UnitSystem) => {
    if (nextUnit === weightUnit) return;
    if (currentWeightStr.trim() !== '') {
      const val = Number(currentWeightStr);
      if (Number.isFinite(val) && val > 0) {
        setCurrentWeightStr(String(nextUnit === 'imperial' ? kgToLb(val, 1) : lbToKg(val, 1)));
      }
    }
    if (targetWeightStr.trim() !== '') {
      const val = Number(targetWeightStr);
      if (Number.isFinite(val) && val > 0) {
        setTargetWeightStr(String(nextUnit === 'imperial' ? kgToLb(val, 1) : lbToKg(val, 1)));
      }
    }
    setWeightUnit(nextUnit);
  };

  const handleSwitchHeightUnit = (nextUnit: 'cm' | 'ftin') => {
    if (nextUnit === heightUnit) return;
    if (nextUnit === 'ftin') {
      const cm = Number(heightCmStr);
      if (heightCmStr.trim() !== '' && Number.isFinite(cm) && cm > 0) {
        const fi = cmToFeetInches(cm);
        setHeightFtStr(String(fi.feet));
        setHeightInStr(String(fi.inches));
      }
    } else {
      const ft = Number(heightFtStr);
      const inch = heightInStr.trim() === '' ? 0 : Number(heightInStr);
      if (heightFtStr.trim() !== '' && Number.isFinite(ft) && Number.isFinite(inch) && ft >= 0) {
        setHeightCmStr(String(feetInchesToCm(ft, inch)));
      }
    }
    setHeightUnit(nextUnit);
  };

  const parseNormalizedMetrics = () => {
    const ageNum = ageStr.trim() === '' ? NaN : Number(ageStr);
    const heightCmNum =
      heightUnit === 'cm'
        ? heightCmStr.trim() === ''
          ? NaN
          : Number(heightCmStr)
        : heightFtStr.trim() === ''
        ? NaN
        : feetInchesToCm(Number(heightFtStr), heightInStr.trim() === '' ? 0 : Number(heightInStr));
    const currentRaw = currentWeightStr.trim() === '' ? NaN : Number(currentWeightStr);
    const targetRaw = targetWeightStr.trim() === '' ? NaN : Number(targetWeightStr);
    const currentKg = Number.isFinite(currentRaw)
      ? weightUnit === 'imperial'
        ? lbToKg(currentRaw, 2)
        : Number(currentRaw.toFixed(2))
      : NaN;
    const targetKg = Number.isFinite(targetRaw)
      ? weightUnit === 'imperial'
        ? lbToKg(targetRaw, 2)
        : Number(targetRaw.toFixed(2))
      : NaN;
    const yearsNum = trainingYearsStr.trim() === '' ? NaN : Number(trainingYearsStr);

    return { ageNum, heightCmNum, currentRaw, targetRaw, currentKg, targetKg, yearsNum };
  };

  const validateStep = (targetStep: number): FieldErrors => {
    const next: FieldErrors = {};
    const { ageNum, heightCmNum, currentKg, targetKg, yearsNum } = parseNormalizedMetrics();

    if (targetStep === 1) {
      if (!name.trim()) next.name = 'Please enter your name.';
      else if (name.trim().length > 50) next.name = 'Name must be 50 characters or fewer.';

      if (!Number.isFinite(ageNum) || !Number.isInteger(ageNum) || ageNum < 13 || ageNum > 100) {
        next.age = 'Enter a whole age between 13 and 100.';
      }

      if (heightUnit === 'cm') {
        if (!Number.isFinite(heightCmNum) || heightCmNum < 100 || heightCmNum > 250) {
          next.height = 'Enter a height between 100 cm and 250 cm.';
        }
      } else {
        const ft = Number(heightFtStr);
        const inch = heightInStr.trim() === '' ? 0 : Number(heightInStr);
        if (
          heightFtStr.trim() === '' ||
          !Number.isFinite(ft) ||
          !Number.isFinite(inch) ||
          inch < 0 ||
          inch >= 12 ||
          !Number.isFinite(heightCmNum) ||
          heightCmNum < 100 ||
          heightCmNum > 250
        ) {
          next.height = 'Enter a realistic height (e.g. 5 ft 8 in, inches 0–11).';
        }
      }

      if (!Number.isFinite(currentKg) || currentKg < 30 || currentKg > 300) {
        next.currentWeight =
          weightUnit === 'imperial'
            ? 'Enter a weight between 66 lb and 661 lb.'
            : 'Enter a weight between 30 kg and 300 kg.';
      }

      if (!Number.isFinite(targetKg) || targetKg < 30 || targetKg > 300) {
        next.targetWeight =
          weightUnit === 'imperial'
            ? 'Enter a target between 66 lb and 661 lb.'
            : 'Enter a target between 30 kg and 300 kg.';
      }
    }

    if (targetStep === 2) {
      if (!Number.isFinite(yearsNum) || yearsNum < 0 || yearsNum > 60) {
        next.trainingYears = 'Enter experience between 0 and 60 years.';
      }
      if (equipment.length === 0) {
        next.equipment = 'Select at least one equipment option (e.g., Bodyweight).';
      }
    }

    if (targetStep === 3) {
      if (!primaryGoal) {
        next.primaryGoal = 'Select a primary fitness goal.';
      }
    }

    return next;
  };

  const clearFieldError = (key: string) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const toggleEquipment = (eq: EquipmentType) => {
    setEquipment((prev) => {
      const next = prev.includes(eq) ? prev.filter((x) => x !== eq) : [...prev, eq];
      if (next.length > 0) clearFieldError('equipment');
      return next;
    });
  };

  const toggleInjury = (id: AdaptiveLimitation) => {
    setInjuries((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSecondaryGoal = (id: GoalType) => {
    if (id === primaryGoal) return;
    setSecondaryGoals((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 4)
    );
  };

  const handleSelectLocation = (loc: 'home' | 'gym') => {
    setTrainingLocation(loc);
    // Offer practical default equipment when switching location
    setEquipment(loc === 'home' ? [...HOME_DEFAULT_EQUIPMENT] : [...GYM_DEFAULT_EQUIPMENT]);
    clearFieldError('equipment');
  };

  const handleNext = () => {
    const stepErrs = validateStep(step);
    if (Object.keys(stepErrs).length > 0) {
      setErrors(stepErrs);
      return;
    }
    setErrors({});
    setSaveError(null);
    setStep((s) => Math.min(TOTAL_STEPS, s + 1));
  };

  const metrics = parseNormalizedMetrics();
  const safeHeightCm = Number.isFinite(metrics.heightCmNum) && metrics.heightCmNum >= 100 ? metrics.heightCmNum : db.profile.heightCm;
  const safeCurrentKg = Number.isFinite(metrics.currentKg) && metrics.currentKg >= 30 ? metrics.currentKg : db.profile.currentWeightKg;
  const safeTargetKg = Number.isFinite(metrics.targetKg) && metrics.targetKg >= 30 ? metrics.targetKg : db.profile.targetWeightKg;
  const safeAge = Number.isFinite(metrics.ageNum) && metrics.ageNum >= 13 ? metrics.ageNum : db.profile.age;

  const previewProfile = useMemo(
    () => ({
      ...db.profile,
      name: name.trim() || db.profile.name,
      age: safeAge,
      gender,
      heightCm: safeHeightCm,
      currentWeightKg: safeCurrentKg,
      targetWeightKg: safeTargetKg,
      experience,
      trainingYears: Number.isFinite(metrics.yearsNum) ? metrics.yearsNum : db.profile.trainingYears,
      activityLevel,
      trainingDaysPerWeek: daysPerWeek,
      trainingLocation,
      equipment,
      injuries,
      injuryNotes: injuryNotes.trim(),
      primaryGoal,
      secondaryGoals,
      hypertrophyMode,
      dietPreference,
      weeklyBudgetTier,
    }),
    [
      db.profile,
      name,
      safeAge,
      gender,
      safeHeightCm,
      safeCurrentKg,
      safeTargetKg,
      experience,
      metrics.yearsNum,
      activityLevel,
      daysPerWeek,
      trainingLocation,
      equipment,
      injuries,
      injuryNotes,
      primaryGoal,
      secondaryGoals,
      hypertrophyMode,
      dietPreference,
      weeklyBudgetTier,
    ]
  );

  const previewBMI = calculateBMI(safeCurrentKg, safeHeightCm);
  const previewTargets = calculateNutritionTargets(previewProfile);
  const directionText = getRecommendedDirection({
    primaryGoal,
    experience,
    location: trainingLocation,
    injuries,
  });

  const handleSave = () => {
    // Re-validate steps 1–3 before saving so invalid data can never persist
    const allErrors: FieldErrors = {
      ...validateStep(1),
      ...validateStep(2),
      ...validateStep(3),
    };
    if (Object.keys(allErrors).length > 0) {
      setErrors(allErrors);
      const errStep = validateStep(1);
      if (Object.keys(errStep).length > 0) setStep(1);
      else if (Object.keys(validateStep(2)).length > 0) setStep(2);
      else setStep(3);
      return;
    }

    setSaveError(null);
    const chosenGoalMeta = GOAL_OPTIONS.find((g) => g.id === primaryGoal);
    const unitsToSave: UnitSystem = weightUnit;

    const result = saveProfileWithVerification(
      {
        name: name.trim(),
        age: Math.round(metrics.ageNum),
        gender,
        heightCm: Number(metrics.heightCmNum.toFixed(1)),
        currentWeightKg: metrics.currentKg,
        targetWeightKg: metrics.targetKg,
        experience,
        trainingYears: Number(metrics.yearsNum.toFixed(1)),
        activityLevel,
        trainingDaysPerWeek: daysPerWeek,
        trainingLocation,
        equipment,
        injuries,
        injuryNotes: injuryNotes.trim(),
        primaryGoal,
        secondaryGoals: secondaryGoals.filter((g) => g !== primaryGoal),
        hypertrophyMode,
        dietPreference,
        weeklyBudgetTier,
        onboardingCompleted: true,
      },
      {
        language,
        units: unitsToSave,
        waterTargetLiters: previewTargets.waterLiters,
        selectedLevel: experience,
      },
      {
        programId: chosenGoalMeta?.programId || db.adaptiveAssessment.programId,
        availableEquipment: equipment,
        daysPerWeek,
        limitations: injuries,
        limitationNotes: injuryNotes.trim(),
        completed: true,
      }
    );

    if (!result.ok) {
      setSaveError(result.error || 'Could not save your profile. Please try again.');
      toast('Profile save failed — please review error', 'warning');
      return;
    }

    setShowOnboarding(false);
    setStep(1);
    toast('Profile saved and targets updated', 'success');
  };

  const progressPct = Math.round((step / TOTAL_STEPS) * 100);
  const inputBase =
    'w-full min-h-[48px] px-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border text-sm text-[#111318] dark:text-white focus:outline-none focus:border-orange-500';
  const errBorder = 'border-red-500';
  const normalBorder = 'border-[#E2E5EA] dark:border-[#262C36]';

  return (
    <ModalSheet
      open={showOnboarding}
      onClose={() => setShowOnboarding(false)}
      title={db.profile.onboardingCompleted ? 'Edit Profile · Muscle Mania' : 'Welcome to MUSCLE MANIA'}
      subtitle={`Step ${step} of ${TOTAL_STEPS} (${STEP_LABELS[step - 1]}) · ${progressPct}% complete`}
      maxWidth="max-w-xl"
    >
      <div className="space-y-5 overflow-x-hidden">
        {!db.profile.onboardingCompleted && step === 1 && (
          <div className="rounded-2xl bg-[#0B0D10] border border-orange-500/30 px-4 py-3.5 flex items-center justify-between gap-3">
            <MuscleManiaLogo size="md" showTagline lightTextOnly />
          </div>
        )}
        {/* Step Progress Indicator */}
        <div className="space-y-2">
          <div className="h-2 rounded-full bg-slate-200 dark:bg-[#222730] overflow-hidden">
            <div
              className="h-full bg-orange-600 transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="grid grid-cols-5 gap-1 text-center text-[10px] font-semibold">
            {STEP_LABELS.map((lbl, idx) => {
              const sNum = idx + 1;
              return (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => {
                    if (sNum <= step) {
                      setStep(sNum);
                      setErrors({});
                    }
                  }}
                  className={`truncate py-0.5 ${
                    sNum === step
                      ? 'text-orange-600 dark:text-orange-400 font-bold'
                      : sNum < step
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[#949BA6]'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        </div>

        {/* STEP 1: PERSONAL INFORMATION */}
        {step === 1 && (
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-[#111318] dark:text-white">Personal Information</h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 block">
                <span className="font-semibold">Name *</span>
                <input
                  type="text"
                  value={name}
                  placeholder="Enter your name"
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError('name');
                  }}
                  className={`${inputBase} ${errors.name ? errBorder : normalBorder}`}
                />
                {errors.name && <p className="text-[11px] font-semibold text-red-500">{errors.name}</p>}
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold">Language</span>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                  className={`${inputBase} ${normalBorder}`}
                >
                  <option value="en">English</option>
                  <option value="es">Español (UI partial)</option>
                  <option value="hi">हिन्दी (UI partial)</option>
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold">Age (13–100) *</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={ageStr}
                  placeholder="e.g. 24"
                  onChange={(e) => {
                    setAgeStr(e.target.value);
                    clearFieldError('age');
                  }}
                  className={`${inputBase} font-mono-num ${errors.age ? errBorder : normalBorder}`}
                />
                {errors.age && <p className="text-[11px] font-semibold text-red-500">{errors.age}</p>}
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold">Gender *</span>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender)}
                  className={`${inputBase} ${normalBorder}`}
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other / Prefer not to say</option>
                </select>
              </label>
            </div>

            {/* Height with cm / ft+in switcher */}
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Height *</span>
                <div className="inline-flex rounded-lg border border-[#E2E5EA] dark:border-[#262C36] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => handleSwitchHeightUnit('cm')}
                    className={`min-h-[34px] px-3 text-[11px] font-bold ${
                      heightUnit === 'cm' ? 'bg-orange-600 text-white' : 'text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    cm
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchHeightUnit('ftin')}
                    className={`min-h-[34px] px-3 text-[11px] font-bold ${
                      heightUnit === 'ftin' ? 'bg-orange-600 text-white' : 'text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    ft / in
                  </button>
                </div>
              </div>

              {heightUnit === 'cm' ? (
                <input
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  value={heightCmStr}
                  placeholder="e.g. 175"
                  onChange={(e) => {
                    setHeightCmStr(e.target.value);
                    clearFieldError('height');
                  }}
                  className={`${inputBase} font-mono-num ${errors.height ? errBorder : normalBorder}`}
                />
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="text-[11px] text-[#5A6270]">Feet</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={heightFtStr}
                      placeholder="5"
                      onChange={(e) => {
                        setHeightFtStr(e.target.value);
                        clearFieldError('height');
                      }}
                      className={`${inputBase} font-mono-num ${errors.height ? errBorder : normalBorder}`}
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[11px] text-[#5A6270]">Inches</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      value={heightInStr}
                      placeholder="8"
                      onChange={(e) => {
                        setHeightInStr(e.target.value);
                        clearFieldError('height');
                      }}
                      className={`${inputBase} font-mono-num ${errors.height ? errBorder : normalBorder}`}
                    />
                  </label>
                </div>
              )}
              {errors.height && <p className="text-[11px] font-semibold text-red-500">{errors.height}</p>}
            </div>

            {/* Weight with kg / lb switcher */}
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Weight ({weightUnit === 'imperial' ? 'lb' : 'kg'}) *</span>
                <div className="inline-flex rounded-lg border border-[#E2E5EA] dark:border-[#262C36] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => handleSwitchWeightUnit('metric')}
                    className={`min-h-[34px] px-3 text-[11px] font-bold ${
                      weightUnit === 'metric' ? 'bg-orange-600 text-white' : 'text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    kg
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchWeightUnit('imperial')}
                    className={`min-h-[34px] px-3 text-[11px] font-bold ${
                      weightUnit === 'imperial' ? 'bg-orange-600 text-white' : 'text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    lb
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="text-[11px] text-[#5A6270]">
                    Current ({weightUnit === 'imperial' ? 'lb' : 'kg'}) *
                  </span>
                  <input
                    type="number"
                    step="0.1"
                    inputMode="decimal"
                    value={currentWeightStr}
                    placeholder={weightUnit === 'imperial' ? 'e.g. 165.5' : 'e.g. 72.5'}
                    onChange={(e) => {
                      setCurrentWeightStr(e.target.value);
                      clearFieldError('currentWeight');
                    }}
                    className={`${inputBase} font-mono-num ${errors.currentWeight ? errBorder : normalBorder}`}
                  />
                  {errors.currentWeight && (
                    <p className="text-[11px] font-semibold text-red-500">{errors.currentWeight}</p>
                  )}
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] text-[#5A6270]">
                    Target ({weightUnit === 'imperial' ? 'lb' : 'kg'}) *
                  </span>
                  <input
                    type="number"
                    step="0.1"
                    inputMode="decimal"
                    value={targetWeightStr}
                    placeholder={weightUnit === 'imperial' ? 'e.g. 175.0' : 'e.g. 76.0'}
                    onChange={(e) => {
                      setTargetWeightStr(e.target.value);
                      clearFieldError('targetWeight');
                    }}
                    className={`${inputBase} font-mono-num ${errors.targetWeight ? errBorder : normalBorder}`}
                  />
                  {errors.targetWeight && (
                    <p className="text-[11px] font-semibold text-red-500">{errors.targetWeight}</p>
                  )}
                </label>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: FITNESS ASSESSMENT */}
        {step === 2 && (
          <div className="space-y-4 text-xs">
            <h4 className="text-sm font-bold text-[#111318] dark:text-white">Fitness Assessment</h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="font-semibold">Fitness Level *</span>
                <select
                  value={experience}
                  onChange={(e) => setExperience(e.target.value as ExperienceLevel)}
                  className={`${inputBase} ${normalBorder}`}
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold">Training Experience (years) *</span>
                <input
                  type="number"
                  step="0.5"
                  inputMode="decimal"
                  value={trainingYearsStr}
                  placeholder="e.g. 1.5"
                  onChange={(e) => {
                    setTrainingYearsStr(e.target.value);
                    clearFieldError('trainingYears');
                  }}
                  className={`${inputBase} font-mono-num ${errors.trainingYears ? errBorder : normalBorder}`}
                />
                {errors.trainingYears && (
                  <p className="text-[11px] font-semibold text-red-500">{errors.trainingYears}</p>
                )}
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold">Daily Activity Level</span>
                <select
                  value={activityLevel}
                  onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
                  className={`${inputBase} ${normalBorder}`}
                >
                  <option value="sedentary">Sedentary (desk job)</option>
                  <option value="light">Lightly active (1–3 days walk/sport)</option>
                  <option value="moderate">Moderately active</option>
                  <option value="active">Very active (labor / daily sports)</option>
                  <option value="athlete">Athlete (high training load)</option>
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold">Training Days / Week</span>
                <select
                  value={daysPerWeek}
                  onChange={(e) => setDaysPerWeek(Number(e.target.value))}
                  className={`${inputBase} font-mono-num ${normalBorder}`}
                >
                  {[2, 3, 4, 5, 6].map((d) => (
                    <option key={d} value={d}>
                      {d} days / week
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Preferred Training Location */}
            <div className="space-y-1.5">
              <span className="font-semibold block">Preferred Training Location *</span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleSelectLocation('home')}
                  className={`min-h-[52px] rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                    trainingLocation === 'home'
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white'
                  }`}
                >
                  <Home className="w-4 h-4" /> Home
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectLocation('gym')}
                  className={`min-h-[52px] rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                    trainingLocation === 'gym'
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white'
                  }`}
                >
                  <Dumbbell className="w-4 h-4" /> Gym
                </button>
              </div>
            </div>

            {/* Equipment Multi-Select */}
            <div className="space-y-1.5">
              <span className="font-semibold block">Available Equipment *</span>
              <div className="flex flex-wrap gap-2">
                {ALL_EQUIPMENT_TYPES.map((eq) => (
                  <button
                    type="button"
                    key={eq}
                    onClick={() => toggleEquipment(eq)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                      equipment.includes(eq)
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    {eq}
                  </button>
                ))}
              </div>
              {errors.equipment && (
                <p className="text-[11px] font-semibold text-red-500">{errors.equipment}</p>
              )}
            </div>

            {/* Injuries / Limitations */}
            <div className="space-y-2">
              <span className="font-semibold block">Existing Injuries or Limitations (optional)</span>
              <div className="flex flex-wrap gap-2">
                {INJURY_OPTIONS.map((inj) => (
                  <button
                    type="button"
                    key={inj.id}
                    onClick={() => toggleInjury(inj.id)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                      injuries.includes(inj.id)
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    {inj.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={injuryNotes}
                placeholder="Optional notes (e.g., avoid heavy overhead pressing)"
                onChange={(e) => setInjuryNotes(e.target.value)}
                className={`${inputBase} ${normalBorder}`}
              />
            </div>
          </div>
        )}

        {/* STEP 3: PRIMARY & SECONDARY GOALS */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <h4 className="text-sm font-bold text-[#111318] dark:text-white">Primary Fitness Goal *</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {GOAL_OPTIONS.map((g) => (
                  <button
                    type="button"
                    key={g.id}
                    onClick={() => {
                      setPrimaryGoal(g.id);
                      setSecondaryGoals((prev) => prev.filter((x) => x !== g.id));
                      clearFieldError('primaryGoal');
                    }}
                    className={`text-left min-h-[56px] p-3 rounded-xl border text-xs transition-colors ${
                      primaryGoal === g.id
                        ? 'bg-orange-600/12 border-orange-500 text-[#111318] dark:text-white'
                        : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    <p className="font-bold text-[#111318] dark:text-white">{g.label}</p>
                    <p className="mt-0.5 opacity-85">{g.desc}</p>
                  </button>
                ))}
              </div>
              {errors.primaryGoal && (
                <p className="text-[11px] font-semibold text-red-500">{errors.primaryGoal}</p>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#111318] dark:text-white">
                Secondary Goals (optional, pick up to 4)
              </p>
              <div className="flex flex-wrap gap-2">
                {GOAL_OPTIONS.filter((g) => g.id !== primaryGoal).map((g) => {
                  const selected = secondaryGoals.includes(g.id);
                  return (
                    <button
                      type="button"
                      key={g.id}
                      onClick={() => toggleSecondaryGoal(g.id)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                        selected
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                      }`}
                    >
                      {g.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] cursor-pointer">
              <div>
                <p className="text-xs font-bold">Hypertrophy & Bodybuilding Focus</p>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                  Higher protein target (2.2 g/kg) and muscle-building training splits.
                </p>
              </div>
              <input
                type="checkbox"
                checked={hypertrophyMode}
                onChange={(e) => setHypertrophyMode(e.target.checked)}
                className="w-5 h-5 accent-orange-600 shrink-0"
              />
            </label>
          </div>
        )}

        {/* STEP 4: DIET & TARGET PREVIEW */}
        {step === 4 && (
          <div className="space-y-4 text-xs">
            <h4 className="text-sm font-bold text-[#111318] dark:text-white">Nutrition Preference</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="font-semibold">Diet Preference</span>
                <select
                  value={dietPreference}
                  onChange={(e) => setDietPreference(e.target.value as DietPreference)}
                  className={`${inputBase} ${normalBorder}`}
                >
                  <option value="high_protein">High Protein</option>
                  <option value="standard">Balanced Standard</option>
                  <option value="vegetarian">Vegetarian</option>
                  <option value="vegan">Vegan / Plant-Based</option>
                  <option value="budget">Budget Staples (Dal/Bhat/Chana)</option>
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold">Weekly Food Budget Tier</span>
                <select
                  value={weeklyBudgetTier}
                  onChange={(e) => setWeeklyBudgetTier(e.target.value as 'low' | 'moderate' | 'flexible')}
                  className={`${inputBase} ${normalBorder}`}
                >
                  <option value="low">Budget / Low Cost</option>
                  <option value="moderate">Moderate</option>
                  <option value="flexible">Flexible</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]">
              <div>
                <p className="text-[11px] text-[#5A6270]">Daily Calories</p>
                <p className="font-mono-num text-lg font-extrabold">{previewTargets.calories} kcal</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5A6270]">Protein Target</p>
                <p className="font-mono-num text-lg font-extrabold text-emerald-500">{previewTargets.proteinG} g</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5A6270]">Carbs / Fat</p>
                <p className="font-mono-num text-sm font-bold mt-1">{previewTargets.carbsG}g / {previewTargets.fatG}g</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5A6270]">BMI Estimate</p>
                <p className="font-mono-num text-sm font-bold">{previewBMI.value} ({previewBMI.category})</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5A6270]">Water Target</p>
                <p className="font-mono-num text-sm font-bold">{previewTargets.waterLiters} L/day</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5A6270]">TDEE Estimate</p>
                <p className="font-mono-num text-sm font-bold">{previewTargets.tdee} kcal</p>
              </div>
            </div>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
              Estimates are computed via the Mifflin-St Jeor equation with safe calorie floors and hydration bounds (2.0–4.0 L/day).
            </p>
          </div>
        )}

        {/* STEP 5: SMART PROFILE SUMMARY */}
        {step === 5 && (
          <div className="space-y-4 text-xs">
            <h4 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Smart Profile Summary
            </h4>

            <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[10px] text-[#5A6270]">Personal Info</p>
                  <p className="font-bold text-[#111318] dark:text-white">
                    {name.trim()} · {ageStr} yrs · {gender}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#5A6270]">BMI Estimate</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                    {previewBMI.value} ({previewBMI.category})
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#5A6270]">Height</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                    {heightUnit === 'cm'
                      ? `${safeHeightCm} cm`
                      : `${cmToFeetInches(safeHeightCm).feet}' ${cmToFeetInches(safeHeightCm).inches}" (${safeHeightCm} cm)`}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#5A6270]">Current → Target Weight</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                    {formatWeight(safeCurrentKg, weightUnit)} → {formatWeight(safeTargetKg, weightUnit)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#5A6270]">Experience</p>
                  <p className="font-bold capitalize text-[#111318] dark:text-white">
                    {experience} ({trainingYearsStr || 0} yrs)
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#5A6270]">Availability & Location</p>
                  <p className="font-bold capitalize text-[#111318] dark:text-white">
                    {daysPerWeek} days/wk · {trainingLocation}
                  </p>
                </div>
              </div>

              <div className="pt-2.5 border-t border-[#E2E5EA] dark:border-[#262C36] space-y-1.5">
                <p>
                  <strong className="text-[#111318] dark:text-white">Primary Goal:</strong>{' '}
                  {GOAL_OPTIONS.find((g) => g.id === primaryGoal)?.label || primaryGoal}
                </p>
                {secondaryGoals.length > 0 && (
                  <p>
                    <strong className="text-[#111318] dark:text-white">Secondary Goals:</strong>{' '}
                    {secondaryGoals.map((id) => GOAL_OPTIONS.find((g) => g.id === id)?.label || id).join(', ')}
                  </p>
                )}
                <p>
                  <strong className="text-[#111318] dark:text-white">Equipment:</strong> {equipment.join(', ')}
                </p>
                <p>
                  <strong className="text-[#111318] dark:text-white">Limitations:</strong>{' '}
                  {injuries.length > 0 ? injuries.join(', ') : 'None reported'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-orange-600/10 border border-orange-500/35 p-3.5 text-[#111318] dark:text-white space-y-1">
              <p className="font-bold text-orange-600 dark:text-orange-400">Recommended Training Direction</p>
              <p className="leading-relaxed">{directionText}</p>
            </div>

            <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/25 p-3 flex items-start gap-2 text-[#111318] dark:text-emerald-200">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>
                Saving updates your BMI, calorie, nutrition, water, and workout calculations while preserving all existing workout history and weight records on this device.
              </span>
            </div>

            {saveError && (
              <div className="rounded-xl bg-red-500/12 border border-red-500/35 p-3 text-red-700 dark:text-red-300 flex items-start gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{saveError}</span>
              </div>
            )}
          </div>
        )}

        {/* Large One-Handed Navigation Buttons */}
        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#E2E5EA] dark:border-[#262C36]">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep((s) => s - 1) : setShowOnboarding(false))}
            className="min-h-[48px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-sm font-bold"
          >
            {step > 1 ? 'Back' : 'Close'}
          </button>
          {step < TOTAL_STEPS ? (
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[48px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-extrabold"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[48px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold"
            >
              Save Profile
            </button>
          )}
        </div>
      </div>
    </ModalSheet>
  );
}
