import { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  ActivityLevel,
  DietPreference,
  EquipmentType,
  ExperienceLevel,
  Gender,
  GoalType,
  LanguageCode,
} from '../types/fitness';
import { ALL_EQUIPMENT_TYPES } from '../data/exercises';
import { calculateBMI, calculateNutritionTargets, formatWeight } from '../engines/science';
import { ModalSheet } from '../components/ui/Primitives';

const GOALS: { id: GoalType; label: string; desc: string }[] = [
  { id: 'hypertrophy', label: 'Hypertrophy & Bodybuilding', desc: 'Maximal muscle size & controlled volume' },
  { id: 'fat_loss', label: 'Fat Loss & Definition', desc: 'Moderate calorie deficit preserving lean mass' },
  { id: 'muscle_building', label: 'Lean Muscle Building', desc: 'Balanced surplus with upper/lower strength' },
  { id: 'aesthetic', label: 'Aesthetic V-Taper', desc: 'Shoulder width, chest shelf, arm detail' },
  { id: 'strength', label: 'Strength & Power', desc: 'Raise Squat, Bench, Deadlift, and OHP 1RM' },
  { id: 'calisthenics', label: 'Calisthenics Mastery', desc: 'Bodyweight pull-ups, dips, and control' },
  { id: 'endurance', label: 'Endurance & Conditioning', desc: 'Work capacity and cardiovascular base' },
  { id: 'mobility', label: 'Mobility & Recovery', desc: 'Joint longevity and active restoration' },
];

export function OnboardingModal() {
  const { db, showOnboarding, setShowOnboarding, updateProfile, updateSettings, toast } = useApp();
  const [step, setStep] = useState(1);

  const [language, setLanguage] = useState<LanguageCode>(db.settings.language);
  const [name, setName] = useState(db.profile.name);
  const [age, setAge] = useState(db.profile.age);
  const [gender, setGender] = useState<Gender>(db.profile.gender);
  const [heightCm, setHeightCm] = useState(db.profile.heightCm);
  const [currentWeightKg, setCurrentWeightKg] = useState(db.profile.currentWeightKg);
  const [targetWeightKg, setTargetWeightKg] = useState(db.profile.targetWeightKg);
  const [experience, setExperience] = useState<ExperienceLevel>(db.profile.experience);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(db.profile.activityLevel);
  const [daysPerWeek, setDaysPerWeek] = useState(db.profile.trainingDaysPerWeek);
  const [equipment, setEquipment] = useState<EquipmentType[]>(db.profile.equipment);
  const [primaryGoal, setPrimaryGoal] = useState<GoalType>(db.profile.primaryGoal);
  const [hypertrophyMode, setHypertrophyMode] = useState(db.profile.hypertrophyMode);
  const [dietPreference, setDietPreference] = useState<DietPreference>(db.profile.dietPreference);

  const toggleEquipment = (eq: EquipmentType) => {
    setEquipment((prev) => (prev.includes(eq) ? prev.filter((x) => x !== eq) : [...prev, eq]));
  };

  const draftProfile = {
    ...db.profile,
    name,
    age,
    gender,
    heightCm,
    currentWeightKg,
    targetWeightKg,
    experience,
    activityLevel,
    trainingDaysPerWeek: daysPerWeek,
    equipment,
    primaryGoal,
    hypertrophyMode,
    dietPreference,
  };

  const previewBMI = calculateBMI(currentWeightKg, heightCm);
  const previewTargets = calculateNutritionTargets(draftProfile);

  const handleFinish = () => {
    updateSettings({
      language,
      waterTargetLiters: previewTargets.waterLiters,
      selectedLevel: experience,
    });
    updateProfile({
      ...draftProfile,
      onboardingCompleted: true,
    });
    setShowOnboarding(false);
    setStep(1);
    toast('Profile & targets updated', 'success');
  };

  return (
    <ModalSheet
      open={showOnboarding}
      onClose={() => setShowOnboarding(false)}
      title="MuscleMania Profile Setup"
      subtitle={`Step ${step} of 4 · Stored locally on your device`}
      maxWidth="max-w-xl"
    >
      <div className="space-y-5">
        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#222730] overflow-hidden">
          <div className="h-full bg-orange-600 transition-all duration-200" style={{ width: `${(step / 4) * 100}%` }} />
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <h4 className="text-sm font-bold">Basics & Language</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Display Name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Language</span>
                <select value={language} onChange={(e) => setLanguage(e.target.value as LanguageCode)} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]">
                  <option value="en">English</option>
                  <option value="es">Español (UI partial)</option>
                  <option value="hi">हिन्दी (UI partial)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Age</span>
                <input type="number" min={13} max={99} value={age} onChange={(e) => setAge(Number(e.target.value) || 25)} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Gender (for BMR formula)</span>
                <select value={gender} onChange={(e) => setGender(e.target.value as Gender)} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]">
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other / Prefer not to say</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Height (cm)</span>
                <input type="number" value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value) || 175)} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Current (kg)</span>
                <input type="number" step="0.5" value={currentWeightKg} onChange={(e) => setCurrentWeightKg(Number(e.target.value) || 75)} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Target (kg)</span>
                <input type="number" step="0.5" value={targetWeightKg} onChange={(e) => setTargetWeightKg(Number(e.target.value) || 78)} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h4 className="text-sm font-bold">Experience, Schedule & Equipment</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Experience</span>
                <select value={experience} onChange={(e) => setExperience(e.target.value as ExperienceLevel)} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]">
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Activity Level</span>
                <select value={activityLevel} onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]">
                  <option value="sedentary">Sedentary</option>
                  <option value="light">Lightly active</option>
                  <option value="moderate">Moderately active</option>
                  <option value="active">Very active</option>
                  <option value="athlete">Athlete</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Training Days/Week</span>
                <select value={daysPerWeek} onChange={(e) => setDaysPerWeek(Number(e.target.value))} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num">
                  {[2, 3, 4, 5, 6].map((d) => (
                    <option key={d} value={d}>
                      {d} days / week
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div>
              <p className="text-xs font-semibold mb-2">Available Equipment</p>
              <div className="flex flex-wrap gap-2">
                {ALL_EQUIPMENT_TYPES.map((eq) => (
                  <button
                    type="button"
                    key={eq}
                    onClick={() => toggleEquipment(eq)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                      equipment.includes(eq)
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    {eq}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h4 className="text-sm font-bold">Fitness Goal & Hypertrophy Mode</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {GOALS.map((g) => (
                <button
                  type="button"
                  key={g.id}
                  onClick={() => setPrimaryGoal(g.id)}
                  className={`text-left p-3 rounded-xl border text-xs transition-colors ${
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
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] cursor-pointer">
              <div>
                <p className="text-xs font-bold">Enable Intense Bodybuilding & Hypertrophy Mode</p>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                  Sets protein to 2.2g/kg, prioritizes bodybuilding splits, and defaults to 1–2 RIR intensity.
                </p>
              </div>
              <input type="checkbox" checked={hypertrophyMode} onChange={(e) => setHypertrophyMode(e.target.checked)} className="w-5 h-5 accent-orange-600 shrink-0" />
            </label>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h4 className="text-sm font-bold">Calculated Targets Summary</h4>
            <label className="text-xs space-y-1 block">
              <span className="font-semibold">Diet Preference</span>
              <select value={dietPreference} onChange={(e) => setDietPreference(e.target.value as DietPreference)} className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]">
                <option value="high_protein">High Protein Bodybuilding</option>
                <option value="standard">Balanced Standard</option>
                <option value="vegetarian">Vegetarian</option>
                <option value="vegan">Vegan / Plant-Based</option>
                <option value="budget">Budget Staples</option>
              </select>
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]">
              <div>
                <p className="text-[11px] text-[#5A6270]">Daily Calories</p>
                <p className="font-mono-num text-lg font-bold">{previewTargets.calories} kcal</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5A6270]">Protein Target</p>
                <p className="font-mono-num text-lg font-bold text-emerald-500">{previewTargets.proteinG} g</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5A6270]">Carbs / Fat</p>
                <p className="font-mono-num text-sm font-bold mt-1">{previewTargets.carbsG}g / {previewTargets.fatG}g</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5A6270]">BMI (Estimate)</p>
                <p className="font-mono-num text-sm font-bold">{previewBMI.value} ({previewBMI.category})</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5A6270]">Water Goal</p>
                <p className="font-mono-num text-sm font-bold">{previewTargets.waterLiters} L/day</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5A6270]">Target Weight</p>
                <p className="font-mono-num text-sm font-bold">{formatWeight(targetWeightKg, db.settings.units)}</p>
              </div>
            </div>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
              Note: Calorie, TDEE, and BMI figures are estimates calculated via the Mifflin-St Jeor equation — not medical diagnoses.
            </p>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-[#E2E5EA] dark:border-[#262C36]">
          <button
            onClick={() => (step > 1 ? setStep((s) => s - 1) : setShowOnboarding(false))}
            className="min-h-[40px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold"
          >
            {step > 1 ? 'Back' : 'Cancel'}
          </button>
          {step < 4 ? (
            <button
              onClick={() => setStep((s) => s + 1)}
              className="min-h-[40px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold"
            >
              Continue
            </button>
          ) : (
            <button
              onClick={handleFinish}
              className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
            >
              Save Profile & Start
            </button>
          )}
        </div>
      </div>
    </ModalSheet>
  );
}
