import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  Calculator,
  Flame,
  Footprints,
  Plus,
  ShieldCheck,
  Trash2,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import {
  ATHLETE_CATEGORIES,
  EXERCISE_MET_CATALOG,
  computePeriodAnalytics,
  estimateExerciseCalories,
  evaluateAthletePerformance,
  evaluateSmartRecovery,
  getDailyCalorieSummary,
} from '../../engines/calorieEngine';
import { ActivityLevel, AthleteCategory, ExperienceLevel } from '../../types/fitness';
import { formatWeight, todayISO } from '../../engines/science';
import { EmptyState, MetaRow, ProgressRing } from '../ui/Primitives';
import { RunningPerformanceTracker } from './RunningPerformanceTracker';

export function AthletePerformanceDashboard() {
  const { db, updateProfile, updateAthleteProfileMeta, saveCalorieRecord, deleteCalorieRecord } = useApp();

  const [periodDays, setPeriodDays] = useState<7 | 30>(7);

  // Quick MET Calorie Calculator / Manual Exercise Logger
  const [selectedMetId, setSelectedMetId] = useState('running');
  const [calcDurationMin, setCalcDurationMin] = useState('30');
  const [calcRestMin, setCalcRestMin] = useState('0');
  const [calcRpe, setCalcRpe] = useState('7.5');
  const [calcDistanceKm, setCalcDistanceKm] = useState('');

  // Editable Athlete Profile Meta
  const [showProfileEditor, setShowProfileEditor] = useState(false);

  const today = todayISO();
  const dailySummary = useMemo(() => getDailyCalorieSummary(db, today), [db, today]);
  const perf = useMemo(() => evaluateAthletePerformance(db), [db]);
  const recovery = useMemo(() => evaluateSmartRecovery(db), [db]);
  const analytics = useMemo(() => computePeriodAnalytics(db, periodDays), [db, periodDays]);

  const calcSpec = useMemo(
    () => EXERCISE_MET_CATALOG.find((s) => s.id === selectedMetId) || EXERCISE_MET_CATALOG[0],
    [selectedMetId]
  );

  const calcResult = useMemo(
    () =>
      estimateExerciseCalories({
        exerciseOrId: calcSpec.id,
        bodyWeightKg: db.profile.currentWeightKg,
        durationMinutes: Math.max(0, Number(calcDurationMin) || 0),
        restMinutes: calcSpec.method === 'strength_active_rest' ? Math.max(0, Number(calcRestMin) || 0) : 0,
        intensityRpe: Number(calcRpe) || 7.5,
        distanceKm: calcDistanceKm ? Math.max(0, Number(calcDistanceKm) || 0) : undefined,
      }),
    [calcSpec, db.profile.currentWeightKg, calcDurationMin, calcRestMin, calcRpe, calcDistanceKm]
  );

  const handleLogManualExercise = () => {
    const durMin = Math.max(1, Number(calcDurationMin) || 0);
    saveCalorieRecord({
      date: today,
      sourceType: 'manual_exercise',
      sourceId: `man_${Date.now()}`,
      label: `${calcSpec.name} (${durMin} min)`,
      category: calcSpec.category,
      durationSec: Math.round(durMin * 60),
      activeDurationSec: Math.round(calcResult.activeMinutes * 60),
      restDurationSec: Math.round(calcResult.restMinutes * 60),
      metUsed: calcResult.metUsed,
      bodyWeightKgUsed: db.profile.currentWeightKg,
      caloriesBurned: calcResult.calories,
      confidence: calcResult.confidence,
      formulaNote: calcResult.formulaNote,
      dedupKey: `man:${today}:${calcSpec.id}:${Date.now()}`,
    });
  };

  const activeCalTarget = 500;
  const activeGoalPct = Math.min(100, Math.round((dailySummary.totalActiveCalories / activeCalTarget) * 100));

  const levelBadgeTone =
    perf.level === 'Professional'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
      : perf.level === 'Advanced'
      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35'
      : perf.level === 'Intermediate'
      ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/35'
      : 'bg-[#F5F6F8] dark:bg-[#1A1E26] text-[#5A6270] dark:text-[#C5CBD6] border-[#E2E5EA] dark:border-[#262C36]';

  const recBadgeTone =
    recovery.status === 'Rest Recommended'
      ? 'bg-red-500/12 text-red-600 dark:text-red-400 border-red-500/35'
      : recovery.status === 'Monitor Load'
      ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/35'
      : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/35';

  const calDeltaPct =
    analytics.prevActiveCalories > 0
      ? Math.round(((analytics.activeCalories - analytics.prevActiveCalories) / analytics.prevActiveCalories) * 100)
      : null;

  return (
    <div className="space-y-5">
      {/* 1. DAILY CALORIE DASHBOARD (NO DOUBLE-COUNTING) */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" /> Daily Energy Expenditure
            </p>
            <h2 className="font-display text-2xl font-extrabold text-[#111318] dark:text-white">
              Smart Calorie Dashboard
            </h2>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
              All figures are scientific <strong>estimates</strong> updated dynamically from your body weight ({formatWeight(db.profile.currentWeightKg, db.settings.units)}) — never double-counted.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <ProgressRing
              value={dailySummary.totalActiveCalories}
              max={activeCalTarget}
              size={64}
              strokeWidth={6}
              color="#EA580C"
              label={`${activeGoalPct}%`}
            />
            <div className="text-xs">
              <p className="text-[#5A6270] dark:text-[#949BA6]">Active Today</p>
              <p className="font-mono-num text-xl font-extrabold text-orange-600 dark:text-orange-400">
                ~{dailySummary.totalActiveCalories} kcal
              </p>
            </div>
          </div>
        </div>

        {/* Resting vs Active vs Total (Explicit Separation) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Resting Calories (BMR)</p>
            <p className="font-mono-num text-2xl font-extrabold text-[#111318] dark:text-white mt-0.5">
              {dailySummary.restingCaloriesBMR.toLocaleString()}
            </p>
            <p className="text-[10px] text-[#5A6270]">Mifflin-St Jeor baseline</p>
          </div>
          <div className="rounded-xl bg-orange-600/8 border border-orange-500/30 p-4">
            <p className="text-orange-700 dark:text-orange-300 font-semibold">Active Exercise Calories</p>
            <p className="font-mono-num text-2xl font-extrabold text-orange-600 dark:text-orange-400 mt-0.5">
              +{dailySummary.totalActiveCalories.toLocaleString()}
            </p>
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">
              {dailySummary.totalWorkoutDurationMin} min · {dailySummary.exercisesLoggedCount} logged activities
            </p>
          </div>
          <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/30 p-4">
            <p className="text-emerald-700 dark:text-emerald-300 font-semibold">Total Daily Expenditure</p>
            <p className="font-mono-num text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {dailySummary.totalDailyExpenditure.toLocaleString()}
            </p>
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">BMR + Active (no double-count)</p>
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Strength Training</p>
            <p className="font-mono-num text-base font-extrabold text-[#111318] dark:text-white">
              ~{dailySummary.strengthCalories} kcal
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Cardio &amp; Running</p>
            <p className="font-mono-num text-base font-extrabold text-[#111318] dark:text-white">
              ~{dailySummary.cardioCalories} kcal
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1">
              <Footprints className="w-3 h-3" /> Walking / Steps
            </p>
            <p className="font-mono-num text-base font-extrabold text-[#111318] dark:text-white">
              ~{dailySummary.walkingCalories} kcal
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Core &amp; Functional</p>
            <p className="font-mono-num text-base font-extrabold text-[#111318] dark:text-white">
              ~{dailySummary.coreCalories + dailySummary.functionalCalories} kcal
            </p>
          </div>
        </div>

        {/* Today's Activity Log */}
        {dailySummary.sources.length > 0 && (
          <div className="divide-y divide-[#E2E5EA] dark:divide-[#222730] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] max-h-56 overflow-y-auto text-xs">
            {dailySummary.sources.map((src) => (
              <div key={src.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-[#111318] dark:text-white truncate">{src.label}</p>
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6] truncate">
                    {src.confidence} · {src.formulaNote}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-num font-bold text-orange-600 dark:text-orange-400">
                    ~{src.caloriesBurned} kcal
                  </span>
                  {src.sourceType === 'manual_exercise' && (
                    <button
                      aria-label="Delete manual calorie entry"
                      onClick={() => deleteCalorieRecord(src.id)}
                      className="p-1 text-[#949BA6] hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. PERSONAL ATHLETE PROFILE & CATEGORY */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-orange-500" /> Personal Athlete Profile
            </h3>
            <MetaRow
              items={[
                ATHLETE_CATEGORIES.find((c) => c.id === db.athleteProfileMeta.athleteCategory)?.label || 'Athlete',
                `${db.profile.age}y · ${db.profile.gender}`,
                `${db.profile.heightCm} cm`,
                `${db.profile.currentWeightKg} kg → ${db.profile.targetWeightKg} kg`,
                `Activity: ${db.profile.activityLevel}`,
              ]}
            />
          </div>
          <button
            onClick={() => setShowProfileEditor((v) => !v)}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] font-semibold hover:border-orange-500/45"
          >
            {showProfileEditor ? 'Hide Editor' : 'Edit Profile'}
          </button>
        </div>

        {showProfileEditor && (
          <div className="pt-3 border-t border-[#E2E5EA] dark:border-[#222730] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {ATHLETE_CATEGORIES.map((cat) => {
                const active = db.athleteProfileMeta.athleteCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => updateAthleteProfileMeta({ athleteCategory: cat.id as AthleteCategory })}
                    className={`text-left rounded-xl p-3 border transition-colors ${
                      active
                        ? 'bg-orange-600/12 border-orange-500 text-[#111318] dark:text-white'
                        : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36]'
                    }`}
                  >
                    <p className="font-bold text-[11px]">{cat.label}</p>
                    <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6] mt-0.5 leading-snug">{cat.focus}</p>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <label className="space-y-1 text-[#5A6270]">
                Weight (kg)
                <input
                  type="number"
                  step="0.5"
                  min={30}
                  max={300}
                  defaultValue={db.profile.currentWeightKg}
                  key={`apd-wt-${db.profile.currentWeightKg}`}
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (e.target.value.trim() !== '' && Number.isFinite(v) && v >= 30 && v <= 300) {
                      updateProfile({ currentWeightKg: v });
                    }
                  }}
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
                />
              </label>
              <label className="space-y-1 text-[#5A6270]">
                Target (kg)
                <input
                  type="number"
                  step="0.5"
                  min={30}
                  max={300}
                  defaultValue={db.profile.targetWeightKg}
                  key={`apd-twt-${db.profile.targetWeightKg}`}
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (e.target.value.trim() !== '' && Number.isFinite(v) && v >= 30 && v <= 300) {
                      updateProfile({ targetWeightKg: v });
                    }
                  }}
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
                />
              </label>
              <label className="space-y-1 text-[#5A6270]">
                Height (cm)
                <input
                  type="number"
                  min={100}
                  max={250}
                  defaultValue={db.profile.heightCm}
                  key={`apd-ht-${db.profile.heightCm}`}
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (e.target.value.trim() !== '' && Number.isFinite(v) && v >= 100 && v <= 250) {
                      updateProfile({ heightCm: v });
                    }
                  }}
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
                />
              </label>
              <label className="space-y-1 text-[#5A6270]">
                Activity Level
                <select
                  value={db.profile.activityLevel}
                  onChange={(e) => updateProfile({ activityLevel: e.target.value as ActivityLevel })}
                  className="w-full min-h-[40px] px-2 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] font-semibold text-[#111318] dark:text-white"
                >
                  <option value="sedentary">Sedentary</option>
                  <option value="light">Light</option>
                  <option value="moderate">Moderate</option>
                  <option value="active">Active</option>
                  <option value="athlete">Athlete</option>
                </select>
              </label>
              <label className="space-y-1 text-[#5A6270] col-span-2 sm:col-span-1">
                Experience
                <select
                  value={db.profile.experience}
                  onChange={(e) => updateProfile({ experience: e.target.value as ExperienceLevel })}
                  className="w-full min-h-[40px] px-2 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] font-semibold text-[#111318] dark:text-white"
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </label>
            </div>
          </div>
        )}
      </section>

      {/* 3. ATHLETE PERFORMANCE LEVEL & SMART RECOVERY */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Athlete Level */}
        <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                <Award className="w-4 h-4 text-orange-500" /> Athlete Performance Level
              </h3>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                Evaluated from strength, endurance, running, consistency, technique &amp; recovery — never calories alone.
              </p>
            </div>
            <span className={`px-3 py-1 rounded-full font-extrabold text-xs border shrink-0 ${levelBadgeTone}`}>
              {perf.level} · {perf.overallScore}
            </span>
          </div>

          <div className="space-y-2.5">
            {[
              { label: 'Strength Progression', val: perf.strengthScore },
              { label: 'Endurance', val: perf.enduranceScore },
              { label: 'Running Performance', val: perf.runningScore },
              { label: 'Workout Consistency', val: perf.consistencyScore },
              { label: 'Technique Quality', val: perf.techniqueScore },
              { label: 'Recovery Discipline', val: perf.recoveryScore },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#5A6270] dark:text-[#C5CBD6] font-medium">{row.label}</span>
                  <span className="font-mono-num font-bold text-[#111318] dark:text-white">{row.val}/100</span>
                </div>
                <div className="h-2 rounded-full bg-[#EBECEF] dark:bg-[#1E232B] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-orange-600 transition-all"
                    style={{ width: `${row.val}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] pt-1 border-t border-[#E2E5EA] dark:border-[#222730]">
            {perf.strengthBasis} · {perf.runningBasis}
          </p>
        </section>

        {/* Smart Recovery System */}
        <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-orange-500" /> Smart Recovery System
              </h3>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                Monitors consecutive days, duration, intensity &amp; pain signals to prevent overtraining.
              </p>
            </div>
            <span className={`px-3 py-1 rounded-full font-extrabold text-[11px] border shrink-0 ${recBadgeTone}`}>
              {recovery.status}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2.5">
              <p className="text-[10px] text-[#5A6270]">Score</p>
              <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">{recovery.recoveryScore}</p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2.5">
              <p className="text-[10px] text-[#5A6270]">Streak Days</p>
              <p className="font-mono-num text-lg font-extrabold text-orange-600 dark:text-orange-400">{recovery.consecutiveWorkoutDays}</p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2.5">
              <p className="text-[10px] text-[#5A6270]">Sessions/7d</p>
              <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">{recovery.sessionsLast7Days}</p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2.5">
              <p className="text-[10px] text-[#5A6270]">Pain Flags</p>
              <p className={`font-mono-num text-lg font-extrabold ${recovery.painFlags7d > 0 ? 'text-red-500' : 'text-[#111318] dark:text-white'}`}>
                {recovery.painFlags7d}
              </p>
            </div>
          </div>

          {recovery.warnings.length > 0 && (
            <div className="space-y-1.5">
              {recovery.warnings.map((w, i) => (
                <p key={i} className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-2.5 text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3 text-[#111318] dark:text-[#E5E9F0] leading-relaxed">
            <strong>Guidance: </strong>
            {recovery.recommendation}
          </div>
        </section>
      </div>

      {/* 4. SMART EXERCISE CALORIE CALCULATOR & QUICK LOGGER (ALL 29 EXERCISES) */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4 text-xs">
        <div>
          <h3 className="text-base font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
            <Calculator className="w-4 h-4 text-orange-500" /> Smart Exercise Calorie Calculator
          </h3>
          <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
            Uses <strong>MET × 3.5 × Body Weight (kg) ÷ 200 × Duration (min)</strong>, separating active vs rest intervals for strength training.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label className="space-y-1 text-[#5A6270] col-span-2 sm:col-span-2">
            Exercise (Cardio / Strength / Core / Functional)
            <select
              value={selectedMetId}
              onChange={(e) => {
                setSelectedMetId(e.target.value);
                const spec = EXERCISE_MET_CATALOG.find((x) => x.id === e.target.value);
                if (spec?.method === 'strength_active_rest') setCalcRestMin('12');
                else setCalcRestMin('0');
              }}
              className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] font-semibold text-[#111318] dark:text-white"
            >
              {EXERCISE_MET_CATALOG.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.category} · {ex.baseMet} MET)
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-[#5A6270]">
            Duration (min)
            <input
              type="number"
              min="1"
              value={calcDurationMin}
              onChange={(e) => setCalcDurationMin(e.target.value)}
              className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
            />
          </label>
          {calcSpec.method === 'strength_active_rest' ? (
            <label className="space-y-1 text-[#5A6270]">
              Rest Interval (min)
              <input
                type="number"
                min="0"
                value={calcRestMin}
                onChange={(e) => setCalcRestMin(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
              />
            </label>
          ) : calcSpec.method === 'distance_weight' ? (
            <label className="space-y-1 text-[#5A6270]">
              Distance km (opt)
              <input
                type="number"
                step="0.1"
                min="0"
                placeholder="e.g. 5.0"
                value={calcDistanceKm}
                onChange={(e) => setCalcDistanceKm(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
              />
            </label>
          ) : (
            <div />
          )}
          <label className="space-y-1 text-[#5A6270]">
            Intensity (RPE)
            <select
              value={calcRpe}
              onChange={(e) => setCalcRpe(e.target.value)}
              className="w-full min-h-[42px] px-2 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
            >
              <option value="6">6 · Easy</option>
              <option value="7.5">7.5 · Moderate</option>
              <option value="8.5">8.5 · Hard</option>
              <option value="9.5">9.5 · Very Hard</option>
            </select>
          </label>
        </div>

        <div className="rounded-xl bg-orange-600/8 border border-orange-500/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="font-mono-num text-2xl font-extrabold text-orange-600 dark:text-orange-400">
              ~{calcResult.calories} kcal{' '}
              <span className="text-xs font-semibold text-[#5A6270] dark:text-[#C5CBD6]">
                · {calcResult.confidence}
              </span>
            </p>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">{calcResult.formulaNote}</p>
          </div>
          <button
            onClick={handleLogManualExercise}
            className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold flex items-center justify-center gap-1.5 shrink-0"
          >
            <Plus className="w-4 h-4" /> Log Activity
          </button>
        </div>
      </section>

      {/* 5. DEDICATED GPS RUNNING PERFORMANCE TRACKER */}
      <RunningPerformanceTracker />

      {/* 6. WEEKLY & MONTHLY ANALYTICS */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-orange-500" /> Weekly &amp; Monthly Analytics
            </h3>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
              Real recorded expenditure, duration, running distance, speed, consistency, and PR comparisons.
            </p>
          </div>
          <div className="flex p-1 rounded-xl bg-[#EBECEF] dark:bg-[#1A1E26]">
            {([7, 30] as const).map((d) => (
              <button
                key={d}
                onClick={() => setPeriodDays(d)}
                className={`min-h-[36px] px-3.5 rounded-lg font-bold ${
                  periodDays === d ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm' : 'text-[#5A6270]'
                }`}
              >
                {d === 7 ? '7 Days' : '30 Days'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[#5A6270]">Active Calories</p>
            <p className="font-mono-num text-lg font-extrabold text-orange-600 dark:text-orange-400">
              ~{analytics.activeCalories.toLocaleString()}
            </p>
            <p className="text-[10px] text-[#5A6270]">
              {calDeltaPct !== null ? `${calDeltaPct >= 0 ? '+' : ''}${calDeltaPct}% vs prior` : 'No prior period'}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[#5A6270]">Total Duration</p>
            <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
              {analytics.workoutDurationMin} min
            </p>
            <p className="text-[10px] text-[#5A6270]">{analytics.workoutsCompleted} workouts</p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[#5A6270]">Running Distance</p>
            <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
              {analytics.runningKm} km
            </p>
            <p className="text-[10px] text-[#5A6270]">{analytics.avgRunningSpeedKmh} km/h avg</p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[#5A6270]">Consistency / PRs</p>
            <p className="font-mono-num text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
              {analytics.consistencyPct}% · {analytics.prsCount} PR
            </p>
            <p className="text-[10px] text-[#5A6270]">
              {analytics.weightDeltaKg !== null ? `${analytics.weightDeltaKg >= 0 ? '+' : ''}${analytics.weightDeltaKg} kg wt` : 'Log weigh-ins'}
            </p>
          </div>
        </div>

        {analytics.activeCalories > 0 ? (
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.dailySeries} margin={{ top: 6, right: 8, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#949BA6', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#949BA6', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#13161B', border: '1px solid #262C36', borderRadius: '10px', fontSize: '11px', color: '#F2F4F7' }}
                  formatter={(v) => [`~${v ?? 0} kcal`, 'Active Calories']}
                />
                <Bar dataKey="calories" fill="#EA580C" radius={[6, 6, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            icon={<Activity className="w-7 h-7" />}
            title="No calorie expenditure data yet"
            description="Complete a workout, log a run, or calculate an exercise session above to populate weekly and monthly comparison charts."
          />
        )}
      </section>
    </div>
  );
}
