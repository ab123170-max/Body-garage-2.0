import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Droplets,
  Dumbbell,
  Flame,
  HeartPulse,
  Loader2,
  Moon,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Utensils,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { EquipmentType, RoutineItem } from '../../types/fitness';
import {
  CorrectionSuggestion,
  PlannedMeal,
  PlannedMealItem,
  TransformationAssessment,
  TransformationExperience,
  TransformationFoodPref,
  TransformationPlanState,
  VerificationRating,
} from '../../types/transformationPlanner';
import {
  buildDraftTransformationState,
  buildTransformationReminders,
  buildWeeklyAnalysisAndCorrections,
  computeDailyMonitoring,
  createDefaultAssessmentFromDb,
  daysBetweenISO,
  getPlannedWorkoutForDate,
  loadTransformationState,
  saveTransformationState,
} from '../../engines/transformationPlannerEngine';
import { shortDateLabel, todayISO } from '../../engines/science';
import { ExerciseVideoModal } from '../ExerciseVideoPlayer';
import { VideoSearchTarget } from '../../engines/videoSearch';

type PlannerTab = 'dashboard' | 'phases' | 'workout' | 'diet' | 'coach' | 'setup';

const EQUIPMENT_CHOICES: EquipmentType[] = [
  'Bodyweight',
  'Dumbbell',
  'Barbell',
  'Machine',
  'Cable',
  'Resistance Band',
  'Cardio',
];

const FOOD_PREF_OPTIONS: { id: TransformationFoodPref; label: string; desc: string }[] = [
  { id: 'balanced_nepali', label: 'Balanced Nepali', desc: 'Dal, bhat, tarkari, eggs, chicken, soya' },
  { id: 'vegetarian', label: 'Vegetarian', desc: 'Dal, soya chunks, paneer, curd, chana, rajma' },
  { id: 'eggetarian', label: 'Eggetarian', desc: 'Vegetarian + whole eggs' },
  { id: 'vegan', label: 'Vegan (Plant-Based)', desc: 'Dal, soya, tofu, chana, rajma, oats' },
  { id: 'high_protein', label: 'High Protein', desc: 'Extra chicken, eggs, soya & legumes' },
];

function ratingBadgeStyle(rating: VerificationRating) {
  if (rating === 'GREEN') {
    return {
      box: 'bg-emerald-500/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-300',
      pill: 'bg-emerald-500 text-white',
      icon: ShieldCheck,
    };
  }
  if (rating === 'YELLOW') {
    return {
      box: 'bg-amber-500/12 border-amber-500/40 text-amber-800 dark:text-amber-300',
      pill: 'bg-amber-500 text-white',
      icon: AlertTriangle,
    };
  }
  return {
    box: 'bg-red-500/12 border-red-500/40 text-red-700 dark:text-red-300',
    pill: 'bg-red-600 text-white',
    icon: ShieldAlert,
  };
}

interface TransformationPlannerModalProps {
  open: boolean;
  onClose: () => void;
}

export function TransformationPlannerModal({ open, onClose }: TransformationPlannerModalProps) {
  const {
    db,
    toast,
    addFoodLog,
    addWeightRecord,
    setWaterForDate,
    launchTrainerWithWorkout,
    syncTransformationReminders,
  } = useApp();

  const [state, setState] = useState<TransformationPlanState>(() => {
    const existing = loadTransformationState();
    if (existing) return existing;
    return buildDraftTransformationState(createDefaultAssessmentFromDb(db));
  });

  const [draftAssessment, setDraftAssessment] = useState<TransformationAssessment>(state.assessment);
  const [activeTab, setActiveTab] = useState<PlannerTab>(state.status === 'active' ? 'dashboard' : 'setup');
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(() => {
    const js = new Date().getDay();
    return (js + 6) % 7;
  });
  const [sleepInput, setSleepInput] = useState<string>(() => {
    const v = state.sleepHoursByDate[todayISO()];
    return typeof v === 'number' ? String(v) : '';
  });
  const [quickWeightInput, setQuickWeightInput] = useState<string>('');
  const [expandedAltKey, setExpandedAltKey] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNepaliTip, setAiNepaliTip] = useState<string>('');
  const [videoTarget, setVideoTarget] = useState<VideoSearchTarget | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Recompute preview state cleanly whenever opened fresh if user changed profile weight
  useEffect(() => {
    if (!open) return;
    const saved = loadTransformationState();
    if (saved) {
      setState(saved);
      setDraftAssessment(saved.assessment);
      setActiveTab(saved.status === 'active' ? 'dashboard' : 'setup');
    } else {
      const def = createDefaultAssessmentFromDb(db);
      const fresh = buildDraftTransformationState(def);
      setState(fresh);
      setDraftAssessment(def);
      setActiveTab('setup');
    }
    const todaySleep = saved?.sleepHoursByDate?.[todayISO()];
    setSleepInput(typeof todaySleep === 'number' ? String(todaySleep) : '');
    setAiError(null);
  }, [open]);

  const persistState = (next: TransformationPlanState) => {
    setState(next);
    saveTransformationState(next);
  };

  const today = todayISO();

  const latestWeightKg = useMemo(() => {
    const sorted = [...db.weightRecords].sort((a, b) => b.date.localeCompare(a.date));
    return sorted[0]?.weightKg ?? state.assessment.currentWeightKg;
  }, [db.weightRecords, state.assessment.currentWeightKg]);

  const dailyMonitoring = useMemo(() => computeDailyMonitoring(db, state, today), [db, state, today]);

  const weeklyComputed = useMemo(
    () => buildWeeklyAnalysisAndCorrections(db, state),
    [db, state]
  );

  const activeCorrections = useMemo(
    () =>
      weeklyComputed.corrections.filter(
        (c) => !state.corrections.some((old) => old.id === c.id && old.applied)
      ),
    [weeklyComputed.corrections, state.corrections]
  );

  const dashboardMetrics = useMemo(() => {
    const startW = state.startWeightKg;
    const targetW = state.assessment.targetWeightKg;
    const curW = latestWeightKg;
    const totalToLose = Math.abs(targetW - startW);
    const changed =
      state.calculations.direction === 'fat_loss'
        ? Math.max(0, startW - curW)
        : state.calculations.direction === 'muscle_gain'
          ? Math.max(0, curW - startW)
          : 0;
    const progressPct = totalToLose > 0.2 ? Math.min(100, Math.round((changed / totalToLose) * 100)) : 0;
    const remainingKg =
      state.calculations.direction === 'fat_loss'
        ? Math.max(0, Number((curW - targetW).toFixed(1)))
        : state.calculations.direction === 'muscle_gain'
          ? Math.max(0, Number((targetW - curW).toFixed(1)))
          : 0;
    const daysCompleted = state.activatedAtISO
      ? Math.max(0, daysBetweenISO(state.activatedAtISO.slice(0, 10), today))
      : 0;
    const daysRemaining = Math.max(0, state.calculations.estimatedDays - daysCompleted);
    return { startW, targetW, curW, progressPct, remainingKg, daysCompleted, daysRemaining };
  }, [state, latestWeightKg, today]);

  const weightChartData = useMemo(() => {
    return [...db.weightRecords]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-16)
      .map((w) => ({
        date: shortDateLabel(w.date),
        weightKg: w.weightKg,
      }));
  }, [db.weightRecords]);

  const waistChartData = useMemo(() => {
    return [...db.bodyMeasurements]
      .filter((m) => typeof m.waistCm === 'number' && m.waistCm > 0)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-12)
      .map((m) => ({
        date: shortDateLabel(m.date),
        waistCm: m.waistCm,
      }));
  }, [db.bodyMeasurements]);

  const previewState = useMemo(() => {
    return buildDraftTransformationState(draftAssessment, {
      ...state,
      startWeightKg: state.status === 'active' ? state.startWeightKg : draftAssessment.currentWeightKg,
    });
  }, [draftAssessment, state]);

  if (!open) return null;

  const handleToggleEquipment = (eq: EquipmentType) => {
    setDraftAssessment((prev) => {
      const exists = prev.availableEquipment.includes(eq);
      const next = exists
        ? prev.availableEquipment.filter((e) => e !== eq)
        : [...prev.availableEquipment, eq];
      return { ...prev, availableEquipment: next.length > 0 ? next : ['Bodyweight'] };
    });
  };

  const handleRecalculateDraft = () => {
    const next = buildDraftTransformationState(draftAssessment, {
      ...state,
      calorieOverrideKcal: undefined,
    });
    persistState(next);
    toast('Plan recalculated — review verification card before activating.', 'neutral');
  };

  const handleApproveAndActivate = () => {
    const built = buildDraftTransformationState(draftAssessment, {
      ...state,
      status: 'active',
      activatedAtISO: state.activatedAtISO || new Date().toISOString(),
      startWeightKg: state.status === 'active' ? state.startWeightKg : draftAssessment.currentWeightKg,
    });
    if (built.verification.requiresAdjustment) {
      toast('Please fix the RED safety item before activating your plan.', 'warning');
      return;
    }
    const { report, corrections } = buildWeeklyAnalysisAndCorrections(db, built);
    const reminders: RoutineItem[] = buildTransformationReminders(built.assessment, built.dailyDiet);
    syncTransformationReminders(reminders);
    const activeState: TransformationPlanState = {
      ...built,
      lastWeeklyReport: report,
      corrections,
      remindersSyncedAtISO: new Date().toISOString(),
    };
    persistState(activeState);
    setActiveTab('dashboard');
    toast('Transformation Plan activated & daily reminders synced!', 'success');
  };

  const handleRunGeminiAnalysis = async (mode: 'verify' | 'weekly_review') => {
    setAiError(null);
    const targetState = mode === 'verify' ? previewState : state;
    if (!isOnline) {
      const queued = [
        ...state.pendingAiSync,
        { id: `sync_${Date.now()}`, createdAtISO: new Date().toISOString(), mode, note: 'Queued while offline' },
      ].slice(-10);
      persistState({ ...state, pendingAiSync: queued });
      setAiError('You are offline — showing your local science engine review. AI sync queued for when you reconnect.');
      return;
    }

    setAiLoading(true);
    try {
      const res = await fetch('/api/transformation/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          assessment: targetState.assessment,
          calculations: targetState.calculations,
          weeklyMetrics: {
            prevWeekAvgWeightKg: weeklyComputed.report.prevWeekAvgWeightKg,
            currWeekAvgWeightKg: weeklyComputed.report.currWeekAvgWeightKg,
            weightChangeKg: weeklyComputed.report.weightChangeKg,
            avgDailyCalories: weeklyComputed.report.avgDailyCalories,
            daysWithFoodLogs: weeklyComputed.report.daysWithFoodLogs,
            workoutsCompleted: weeklyComputed.report.workoutsCompleted,
            plannedWorkoutsPerWeek: weeklyComputed.report.plannedWorkoutsPerWeek,
            waistChangeCm: weeklyComputed.report.waistChangeCm,
            strengthTrendLabel: weeklyComputed.report.strengthTrendLabel,
            sleepHoursToday: state.sleepHoursByDate[today] ?? null,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data?.error || 'Could not reach Gemini AI right now — using offline analysis.');
        return;
      }

      if (data.nepaliMealTip) setAiNepaliTip(data.nepaliMealTip);

      if (mode === 'verify') {
        const nextVerification = {
          ...targetState.verification,
          rating: data.rating as VerificationRating,
          headline: data.headline,
          summary: data.summary,
          reasons: Array.isArray(data.reasons) && data.reasons.length > 0 ? data.reasons : targetState.verification.reasons,
          requiresAdjustment: data.rating === 'RED',
          verifiedAtISO: new Date().toISOString(),
          source: 'gemini_ai' as const,
        };
        persistState({ ...targetState, verification: nextVerification });
        toast('Gemini AI safety verification complete.', 'success');
      } else {
        const nextReport = {
          ...weeklyComputed.report,
          id: `wr_ai_${Date.now()}`,
          generatedAtISO: new Date().toISOString(),
          source: 'gemini_ai' as const,
          aiSummary: data.summary,
          questions:
            Array.isArray(data.answers) && data.answers.length >= 3
              ? data.answers
              : weeklyComputed.report.questions,
        };
        persistState({
          ...state,
          lastWeeklyReport: nextReport,
          weeklyReportsHistory: [nextReport, ...state.weeklyReportsHistory].slice(0, 12),
          pendingAiSync: [],
        });
        toast('Gemini AI weekly transformation review updated.', 'success');
      }
    } catch {
      setAiError('Network error — offline local transformation review remains active.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleLogMeal = (meal: PlannedMeal) => {
    const key = `${today}|${meal.slot}`;
    if (state.loggedMealKeys.includes(key)) {
      toast(`${meal.slot} is already logged for today (no duplicate added).`, 'neutral');
      return;
    }
    meal.items.forEach((item) => {
      addFoodLog({
        date: today,
        meal: meal.dbMealSlot,
        foodId: item.foodId,
        foodName: `${item.name} (${item.grams}g)`,
        servings: 1,
        calories: item.calories,
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        fiberG: item.fiberG,
      });
    });
    persistState({
      ...state,
      loggedMealKeys: [...state.loggedMealKeys.slice(-80), key],
    });
    toast(`Logged ${meal.slot} (${meal.actualCalories} kcal) to Nutrition.`, 'success');
  };

  const handleSwapMealItem = (mealSlot: string, oldItemIndex: number, altFoodId: string) => {
    const nextMeals = state.dailyDiet.meals.map((meal) => {
      if (meal.slot !== mealSlot) return meal;
      const oldItem = meal.items[oldItemIndex];
      const alt = oldItem?.alternatives.find((a) => a.foodId === altFoodId);
      if (!oldItem || !alt) return meal;
      const updatedItems: PlannedMealItem[] = meal.items.map((it, idx) => {
        if (idx !== oldItemIndex) return it;
        const ratio = alt.calories / Math.max(1, it.calories);
        return {
          ...it,
          foodId: alt.foodId,
          name: alt.name,
          grams: alt.grams,
          calories: alt.calories,
          proteinG: alt.proteinG,
          carbsG: Number((it.carbsG * ratio).toFixed(1)),
          fatG: Number((it.fatG * ratio).toFixed(1)),
          alternatives: [
            { foodId: it.foodId, name: it.name, grams: it.grams, calories: it.calories, proteinG: it.proteinG },
            ...it.alternatives.filter((a) => a.foodId !== alt.foodId),
          ],
        };
      });
      return {
        ...meal,
        items: updatedItems,
        actualCalories: updatedItems.reduce((s, i) => s + i.calories, 0),
        proteinG: Number(updatedItems.reduce((s, i) => s + i.proteinG, 0).toFixed(1)),
        carbsG: Number(updatedItems.reduce((s, i) => s + i.carbsG, 0).toFixed(1)),
        fatG: Number(updatedItems.reduce((s, i) => s + i.fatG, 0).toFixed(1)),
      };
    });
    persistState({
      ...state,
      dailyDiet: {
        ...state.dailyDiet,
        meals: nextMeals,
        totalCalories: nextMeals.reduce((s, m) => s + m.actualCalories, 0),
        totalProteinG: Number(nextMeals.reduce((s, m) => s + m.proteinG, 0).toFixed(1)),
      },
    });
    setExpandedAltKey(null);
    toast('Swapped meal option & preserved calorie balance.', 'success');
  };

  const handleStartPlannedWorkout = (dayIdx: number) => {
    const planDay = state.weeklyWorkouts[dayIdx] || getPlannedWorkoutForDate(state, today);
    const targetRepsByEx: Record<string, string> = {};
    const targetSetsByEx: Record<string, number> = {};
    const restSecByEx: Record<string, number> = {};
    planDay.exercises.forEach((ex) => {
      targetRepsByEx[ex.exerciseId] = ex.reps;
      targetSetsByEx[ex.exerciseId] = ex.sets;
      restSecByEx[ex.exerciseId] = ex.restSec;
    });
    launchTrainerWithWorkout({
      title: `Transformation · ${planDay.title}`,
      exerciseIds: planDay.exercises.map((e) => e.exerciseId),
      targetRepsByEx,
      targetSetsByEx,
      restSecByEx,
    });
    onClose();
  };

  const handleMarkSkippedToday = () => {
    const skipped = state.skippedWorkoutDates.includes(today)
      ? state.skippedWorkoutDates
      : [...state.skippedWorkoutDates, today];
    persistState({
      ...state,
      skippedWorkoutDates: skipped,
      scheduleShiftOffset: (state.scheduleShiftOffset + 1) % 7,
    });
    toast('Workout shifted forward 1 day — your plan continues smoothly without restarting.', 'neutral');
  };

  const handleApplyCorrection = (corr: CorrectionSuggestion) => {
    let next = { ...state };
    if (corr.actionType === 'shift_schedule') {
      next.scheduleShiftOffset = (next.scheduleShiftOffset + 1) % 7;
      toast('Remaining schedule shifted smoothly by 1 day.', 'success');
    } else if (corr.actionType === 'ease_deficit' && corr.calorieAdjustmentKcal) {
      const target = Math.round(
        (next.calorieOverrideKcal || next.calculations.dailyCalorieTarget) + corr.calorieAdjustmentKcal
      );
      next = buildDraftTransformationState(next.assessment, {
        ...next,
        calorieOverrideKcal: target,
      });
      toast(`Adjusted target gently to ${target} kcal/day for safer fat loss.`, 'success');
    } else if (corr.actionType === 'insert_recovery') {
      if (!next.recoveryInsertedDates.includes(today)) {
        next.recoveryInsertedDates = [...next.recoveryInsertedDates, today];
      }
      toast('Today swapped to Active Recovery & Mobility Day.', 'success');
    } else if (corr.actionType === 'hold_and_monitor') {
      toast('Holding current safe calories for 7 more days while tracking hydration & adherence.', 'neutral');
    } else if (corr.actionType === 'rebalance_today') {
      toast('Normal balanced meals resume tomorrow — zero crash fasting needed.', 'neutral');
    } else if (corr.actionType === 'progress_load') {
      toast('Great trend — add +1–2 reps or +2.5 kg next session with clean form.', 'success');
    }
    next.corrections = [...next.corrections.filter((c) => c.id !== corr.id), { ...corr, applied: true }];
    persistState(next);
  };

  const handleSyncReminders = () => {
    const reminders = buildTransformationReminders(state.assessment, state.dailyDiet);
    syncTransformationReminders(reminders);
    persistState({ ...state, remindersSyncedAtISO: new Date().toISOString() });
    toast('Synced 9 daily & weekly Transformation alarms (no duplicates).', 'success');
  };

  const handleSaveSleep = () => {
    const val = Number(sleepInput);
    if (!Number.isFinite(val) || val < 1 || val > 16) {
      toast('Enter realistic sleep hours (1–16).', 'warning');
      return;
    }
    persistState({
      ...state,
      sleepHoursByDate: { ...state.sleepHoursByDate, [today]: Number(val.toFixed(1)) },
    });
    toast(`Saved ${val.toFixed(1)} hrs sleep for today.`, 'success');
  };

  const handleLogQuickWeight = () => {
    const val = Number(quickWeightInput);
    if (!Number.isFinite(val) || val < 30 || val > 250) {
      toast('Enter a valid weight in kg (30–250).', 'warning');
      return;
    }
    addWeightRecord({ date: today, weightKg: Number(val.toFixed(1)), note: 'Transformation check-in' });
    setQuickWeightInput('');
  };

  const verifyObj = activeTab === 'setup' ? previewState.verification : state.verification;
  const verifyStyle = ratingBadgeStyle(verifyObj.rating);
  const VerifyIcon = verifyStyle.icon;

  const tabs: { id: PlannerTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: Target },
    { id: 'phases', label: 'Phases', icon: Calendar },
    { id: 'workout', label: 'Workout', icon: Dumbbell },
    { id: 'diet', label: 'Diet', icon: Utensils },
    { id: 'coach', label: 'AI Coach', icon: Sparkles },
    { id: 'setup', label: 'Setup', icon: HeartPulse },
  ];

  const todayPlanWorkout = state.weeklyWorkouts[selectedDayIdx] || getPlannedWorkoutForDate(state, today);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-5xl h-[96dvh] sm:h-[90dvh] bg-[#F5F6F8] dark:bg-[#0D1014] border border-[#E2E5EA] dark:border-[#222730] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl pb-safe">
        {/* Header */}
        <div className="px-3.5 sm:px-6 py-3 sm:py-4 bg-white dark:bg-[#13161B] border-b border-[#E2E5EA] dark:border-[#222730] flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white shrink-0">
              <Flame className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-extrabold text-[#111318] dark:text-white truncate">
                Body Transformation Planner
              </h2>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] truncate flex items-center gap-1.5">
                {state.status === 'active' ? 'Active Plan · Stored Offline Locally' : 'Draft — Review & Approve to Activate'}
                {!isOnline && (
                  <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
                    <WifiOff className="w-3 h-3" /> Offline
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Transformation Planner"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-100 dark:hover:bg-[#1E232B]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-3 sm:px-6 py-2 bg-white dark:bg-[#13161B] border-b border-[#E2E5EA] dark:border-[#222730] flex items-center gap-1.5 overflow-x-auto shrink-0">
          {tabs.map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-orange-600 text-white'
                    : 'text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-100 dark:hover:bg-[#1E232B]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* SETUP & VERIFICATION TAB */}
          {activeTab === 'setup' && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                      1. Automatic User Assessment
                    </h3>
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                      All values stay private on your device. Estimates adjust safely — never extreme crash diets.
                    </p>
                  </div>
                  <button
                    onClick={handleRecalculateDraft}
                    className="min-h-[36px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#2C333F] text-xs font-semibold flex items-center gap-1.5 hover:border-orange-500/50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Refresh Preview
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Age</span>
                    <input
                      type="number"
                      min={16}
                      max={85}
                      value={draftAssessment.age}
                      onChange={(e) => setDraftAssessment({ ...draftAssessment, age: Number(e.target.value) })}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F] font-mono-num"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Gender</span>
                    <select
                      value={draftAssessment.gender}
                      onChange={(e) => setDraftAssessment({ ...draftAssessment, gender: e.target.value as TransformationAssessment['gender'] })}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F]"
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Height (cm)</span>
                    <input
                      type="number"
                      min={130}
                      max={220}
                      value={draftAssessment.heightCm}
                      onChange={(e) => setDraftAssessment({ ...draftAssessment, heightCm: Number(e.target.value) })}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F] font-mono-num"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Current Weight (kg)</span>
                    <input
                      type="number"
                      step="0.5"
                      min={35}
                      max={250}
                      value={draftAssessment.currentWeightKg}
                      onChange={(e) => setDraftAssessment({ ...draftAssessment, currentWeightKg: Number(e.target.value) })}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F] font-mono-num"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Target Weight (kg)</span>
                    <input
                      type="number"
                      step="0.5"
                      min={35}
                      max={250}
                      value={draftAssessment.targetWeightKg}
                      onChange={(e) => setDraftAssessment({ ...draftAssessment, targetWeightKg: Number(e.target.value) })}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F] font-mono-num"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Activity Level</span>
                    <select
                      value={draftAssessment.activityLevel}
                      onChange={(e) => setDraftAssessment({ ...draftAssessment, activityLevel: e.target.value as TransformationAssessment['activityLevel'] })}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F]"
                    >
                      <option value="sedentary">Sedentary</option>
                      <option value="light">Lightly active</option>
                      <option value="moderate">Moderately active</option>
                      <option value="active">Very active</option>
                      <option value="athlete">Athlete</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Experience</span>
                    <select
                      value={draftAssessment.experience}
                      onChange={(e) => setDraftAssessment({ ...draftAssessment, experience: e.target.value as TransformationExperience })}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F]"
                    >
                      <option value="beginner">Beginner (3 days/wk)</option>
                      <option value="intermediate">Intermediate (4 days/wk)</option>
                      <option value="advanced">Advanced (5 days/wk)</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Workout Time (min/day)</span>
                    <input
                      type="number"
                      min={20}
                      max={120}
                      value={draftAssessment.dailyWorkoutMinutes}
                      onChange={(e) => setDraftAssessment({ ...draftAssessment, dailyWorkoutMinutes: Number(e.target.value) })}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F] font-mono-num"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Preferred Workout Time</span>
                    <input
                      type="time"
                      value={draftAssessment.preferredWorkoutTimeHHMM}
                      onChange={(e) => setDraftAssessment({ ...draftAssessment, preferredWorkoutTimeHHMM: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F]"
                    />
                  </label>
                  <label className="space-y-1 text-xs col-span-1 sm:col-span-3">
                    <span className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Food Preference</span>
                    <select
                      value={draftAssessment.foodPreference}
                      onChange={(e) => setDraftAssessment({ ...draftAssessment, foodPreference: e.target.value as TransformationFoodPref })}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F]"
                    >
                      {FOOD_PREF_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label} — {opt.desc}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Equipment */}
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[#5A6270] dark:text-[#949BA6]">Available Equipment</span>
                  <div className="flex flex-wrap gap-2">
                    {EQUIPMENT_CHOICES.map((eq) => {
                      const active = draftAssessment.availableEquipment.includes(eq);
                      return (
                        <button
                          key={eq}
                          type="button"
                          onClick={() => handleToggleEquipment(eq)}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                            active
                              ? 'bg-orange-600/15 border-orange-500 text-orange-700 dark:text-orange-300'
                              : 'bg-transparent border-[#E2E5EA] dark:border-[#2C333F] text-[#5A6270] dark:text-[#949BA6]'
                          }`}
                        >
                          {eq}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dietary restrictions & Health limitations */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Dietary Restrictions (optional)</span>
                    <input
                      type="text"
                      placeholder="e.g., lactose intolerant, no peanuts"
                      value={draftAssessment.dietaryRestrictions}
                      onChange={(e) => setDraftAssessment({ ...draftAssessment, dietaryRestrictions: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F]"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Existing Health Limitations / Pain (optional)</span>
                    <input
                      type="text"
                      placeholder="e.g., knee pain, lower back sensitivity"
                      value={draftAssessment.healthLimitations}
                      onChange={(e) => setDraftAssessment({ ...draftAssessment, healthLimitations: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F]"
                    />
                  </label>
                </div>
              </div>

              {/* Calculated Science Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'BMI', val: `${previewState.calculations.bmi}`, sub: previewState.calculations.bmiCategory },
                  { label: 'Maintenance (Est.)', val: `${previewState.calculations.maintenanceCalories}`, sub: 'kcal/day (TDEE)' },
                  { label: 'Daily Target', val: `${previewState.calculations.dailyCalorieTarget}`, sub: `${previewState.calculations.recommendedDeficit > 0 ? '+' : ''}${previewState.calculations.recommendedDeficit} kcal/day` },
                  { label: 'Daily Protein', val: `${previewState.calculations.dailyProteinG} g`, sub: `${previewState.calculations.dailyWaterLiters}L water/day` },
                  { label: 'Safe Rate (Est.)', val: `${previewState.calculations.safeWeeklyRateKg} kg/wk`, sub: 'never extreme' },
                  { label: 'Est. Duration', val: `${previewState.calculations.estimatedWeeks} wks`, sub: 'includes buffer' },
                  { label: 'Est. Finish Date', val: shortDateLabel(previewState.calculations.estimatedCompletionDateISO), sub: 'estimate, not guaranteed' },
                  { label: 'Phases Planned', val: `${previewState.phases.length}`, sub: `${Math.abs(previewState.calculations.totalWeightChangeKg)} kg total` },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3.5"
                  >
                    <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6]">{card.label}</p>
                    <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white mt-0.5">{card.val}</p>
                    <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">{card.sub}</p>
                  </div>
                ))}
              </div>

              {/* AI PLAN VERIFICATION ("Is This Plan Right for Me?") */}
              <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${verifyStyle.box}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <VerifyIcon className="w-6 h-6 shrink-0 mt-0.5" />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide ${verifyStyle.pill}`}>
                          {verifyObj.rating}
                        </span>
                        <h3 className="text-sm font-extrabold">Is This Plan Right for Me? — {verifyObj.headline}</h3>
                      </div>
                      <p className="text-xs mt-1 opacity-90">{verifyObj.summary}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleRunGeminiAnalysis('verify')}
                    disabled={aiLoading}
                    className="min-h-[36px] px-3 rounded-xl bg-black/10 dark:bg-white/10 hover:bg-black/15 text-xs font-bold flex items-center gap-1.5 shrink-0"
                  >
                    {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Verify with Gemini AI
                  </button>
                </div>

                {aiError && (
                  <p className="text-xs font-medium bg-black/10 dark:bg-black/30 px-3 py-2 rounded-xl">{aiError}</p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {verifyObj.checks.map((ch) => (
                    <div
                      key={ch.id}
                      className="rounded-xl bg-white/80 dark:bg-[#0D1014]/70 border border-current/20 p-3 text-[#111318] dark:text-[#E8ECF2]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{ch.label}</span>
                        <span
                          className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                            ch.rating === 'GREEN'
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : ch.rating === 'YELLOW'
                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                : 'bg-red-500/20 text-red-700 dark:text-red-300'
                          }`}
                        >
                          {ch.rating}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-1">{ch.detail}</p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-current/15">
                  <p className="text-[11px] opacity-85">
                    Nothing activates until you approve. Estimated timelines are never guaranteed.
                  </p>
                  <button
                    onClick={handleApproveAndActivate}
                    disabled={previewState.verification.requiresAdjustment}
                    className={`min-h-[44px] px-5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition-colors ${
                      previewState.verification.requiresAdjustment
                        ? 'bg-red-600/40 text-white cursor-not-allowed'
                        : 'bg-orange-600 hover:bg-orange-500 text-white shadow-lg shadow-orange-600/25'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {state.status === 'active' ? 'Save & Update Active Plan' : 'Approve & Activate Plan'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* DASHBOARD TAB */}
          {activeTab === 'dashboard' && (
            <div className="space-y-5">
              {/* Top hero summary */}
              <div className="rounded-2xl bg-gradient-to-br from-[#14171D] to-[#1E1611] border border-orange-500/30 p-5 text-white space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider font-bold text-orange-400">
                      Transformation Progress
                    </p>
                    <h3 className="text-2xl sm:text-3xl font-extrabold font-mono-num mt-0.5">
                      {dashboardMetrics.curW} kg{' '}
                      <span className="text-base font-medium text-slate-400">→ {dashboardMetrics.targetW} kg</span>
                    </h3>
                  </div>
                  <div className="text-right">
                    <p className="font-mono-num text-3xl font-extrabold text-orange-400">
                      {dashboardMetrics.progressPct}%
                    </p>
                    <p className="text-[11px] text-slate-300">
                      {dashboardMetrics.remainingKg} kg remaining
                    </p>
                  </div>
                </div>
                <div className="h-3 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-500"
                    style={{ width: `${Math.max(2, dashboardMetrics.progressPct)}%` }}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
                  <div>
                    <p className="text-slate-400">Start Weight</p>
                    <p className="font-mono-num font-bold">{dashboardMetrics.startW} kg</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Days Done / Left</p>
                    <p className="font-mono-num font-bold">
                      {dashboardMetrics.daysCompleted} / {dashboardMetrics.daysRemaining}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Est. Completion</p>
                    <p className="font-mono-num font-bold">
                      {shortDateLabel(state.calculations.estimatedCompletionDateISO)}{' '}
                      <span className="text-[10px] font-normal text-amber-300">(estimate)</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Weekly Consistency</p>
                    <p className="font-mono-num font-bold">
                      {weeklyComputed.report.workoutConsistencyPct}% workout · {dailyMonitoring.dietFollowedPct}% diet
                    </p>
                  </div>
                </div>
              </div>

              {/* Quick daily check-in bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6]">Today’s Progress</p>
                    <p className="font-mono-num text-2xl font-extrabold text-orange-600 dark:text-orange-400">
                      {dailyMonitoring.overallPct}%
                    </p>
                    <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                      {dailyMonitoring.hasAnyLogs ? 'Based on logged data today' : 'Log meals, water & workout'}
                    </p>
                  </div>
                  <Activity className="w-7 h-7 text-orange-500/70" />
                </div>

                <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-2">
                  <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6]">Quick Weight Log (kg)</p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.1"
                      placeholder={`${latestWeightKg}`}
                      value={quickWeightInput}
                      onChange={(e) => setQuickWeightInput(e.target.value)}
                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F] text-xs font-mono-num"
                    />
                    <button
                      onClick={handleLogQuickWeight}
                      className="min-h-[38px] px-3.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-500"
                    >
                      Save
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6]">Daily Reminders</p>
                    <p className="text-xs font-bold text-[#111318] dark:text-white mt-0.5">
                      {state.remindersSyncedAtISO ? '9 Alarms Active' : 'Not Synced Yet'}
                    </p>
                    <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Weight, meals, water & workout</p>
                  </div>
                  <button
                    onClick={handleSyncReminders}
                    className="min-h-[38px] px-3 rounded-xl border border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300 text-xs font-bold flex items-center gap-1"
                  >
                    <Bell className="w-3.5 h-3.5" /> Sync
                  </button>
                </div>
              </div>

              {/* Graphs */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-2">
                  <h4 className="text-sm font-bold text-[#111318] dark:text-white">Weekly Weight Trend (kg)</h4>
                  {weightChartData.length < 2 ? (
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6] py-10 text-center">
                      Log at least 2 weigh-ins to plot your honest weight trend graph.
                    </p>
                  ) : (
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={weightChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#2C333F" opacity={0.3} />
                          <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="#949BA6" />
                          <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10 }} stroke="#949BA6" />
                          <Tooltip />
                          <Line type="monotone" dataKey="weightKg" stroke="#EA580C" strokeWidth={2.5} dot={{ r: 3 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-2">
                  <h4 className="text-sm font-bold text-[#111318] dark:text-white">Waist Measurement Trend (cm)</h4>
                  {waistChartData.length < 2 ? (
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6] py-10 text-center">
                      Log waist measurements in Progress → Measurements to visualize fat-loss progress beyond the scale.
                    </p>
                  ) : (
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={waistChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#2C333F" opacity={0.3} />
                          <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="#949BA6" />
                          <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10 }} stroke="#949BA6" />
                          <Tooltip />
                          <Line type="monotone" dataKey="waistCm" stroke="#10B981" strokeWidth={2.5} dot={{ r: 3 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PHASES / TIMELINE TAB */}
          {activeTab === 'phases' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                    Phased Transformation Timeline ({state.phases.length} Phases)
                  </h3>
                  <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                    Total estimated journey: {state.calculations.estimatedWeeks} weeks (estimate — adjusts dynamically with actual progress).
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {state.phases.map((phase) => (
                  <div
                    key={phase.id}
                    className={`rounded-2xl border p-4 space-y-3 ${
                      phase.status === 'active'
                        ? 'bg-orange-500/8 border-orange-500/45'
                        : phase.status === 'completed'
                          ? 'bg-emerald-500/8 border-emerald-500/35'
                          : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase ${
                            phase.status === 'active'
                              ? 'bg-orange-600 text-white'
                              : phase.status === 'completed'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-200 dark:bg-[#242A34] text-[#5A6270] dark:text-[#949BA6]'
                          }`}
                        >
                          {phase.status}
                        </span>
                        <h4 className="text-sm font-extrabold text-[#111318] dark:text-white">{phase.title}</h4>
                      </div>
                      <span className="font-mono-num text-xs font-bold text-[#5A6270] dark:text-[#949BA6]">
                        ~{phase.adjustedWeeks} weeks · {phase.calorieTarget} kcal · {phase.proteinTargetG}g protein
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="rounded-xl bg-black/5 dark:bg-white/5 p-3">
                        <p className="font-bold text-[#111318] dark:text-white mb-0.5">Workout Focus</p>
                        <p className="text-[#5A6270] dark:text-[#949BA6]">{phase.workoutFocus}</p>
                      </div>
                      <div className="rounded-xl bg-black/5 dark:bg-white/5 p-3">
                        <p className="font-bold text-[#111318] dark:text-white mb-0.5">Diet Focus</p>
                        <p className="text-[#5A6270] dark:text-[#949BA6]">{phase.dietFocus}</p>
                      </div>
                      <div className="rounded-xl bg-black/5 dark:bg-white/5 p-3">
                        <p className="font-bold text-[#111318] dark:text-white mb-0.5">Strength Target</p>
                        <p className="text-[#5A6270] dark:text-[#949BA6]">{phase.strengthTarget}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 text-[11px]">
                      {phase.milestones.map((m, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-white/70 dark:bg-[#1A1F27] border border-[#E2E5EA] dark:border-[#2A313D] text-[#111318] dark:text-[#E8ECF2]"
                        >
                          ✓ {m}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* WORKOUT PLANNER TAB */}
          {activeTab === 'workout' && (
            <div className="space-y-4">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {state.weeklyWorkouts.map((d) => (
                  <button
                    key={d.dayIndex}
                    onClick={() => setSelectedDayIdx(d.dayIndex)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition-colors ${
                      selectedDayIdx === d.dayIndex
                        ? 'bg-orange-600 text-white border-orange-600'
                        : d.isRestDay
                          ? 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730] text-emerald-600 dark:text-emerald-400'
                          : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730] text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    {d.dayName.slice(0, 3)} {d.isRestDay ? '· Rest' : ''}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-orange-500">
                      {todayPlanWorkout.dayName} · {todayPlanWorkout.focusLabel}
                    </p>
                    <h3 className="text-lg font-extrabold text-[#111318] dark:text-white mt-0.5">
                      {todayPlanWorkout.title}
                    </h3>
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6] flex items-center gap-3 mt-1">
                      <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> ~{todayPlanWorkout.estimatedMinutes} min</span>
                      <span className="inline-flex items-center gap-1"><Flame className="w-3.5 h-3.5 text-orange-500" /> ~{todayPlanWorkout.estimatedCaloriesBurned} kcal est.</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {!todayPlanWorkout.isRestDay && (
                      <>
                        <button
                          onClick={handleMarkSkippedToday}
                          className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#2C333F] text-xs font-semibold hover:border-amber-500/50"
                        >
                          Shift to Tomorrow
                        </button>
                        <button
                          onClick={() => handleStartPlannedWorkout(selectedDayIdx)}
                          className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5" /> Start Live Workout
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {todayPlanWorkout.recoveryNote && (
                  <p className="text-xs bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-xl p-3">
                    {todayPlanWorkout.recoveryNote}
                  </p>
                )}

                <div className="space-y-2.5">
                  {todayPlanWorkout.exercises.map((ex, idx) => (
                    <div
                      key={`${ex.exerciseId}-${idx}`}
                      className="rounded-xl bg-[#F5F6F8] dark:bg-[#191E26] border border-[#E2E5EA] dark:border-[#262D38] p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#111318] dark:text-white">
                            {idx + 1}. {ex.name}
                          </p>
                          <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                            Primary: <strong className="text-[#111318] dark:text-slate-200">{ex.primaryMuscle}</strong>
                            {ex.secondaryMuscles.length > 0 ? ` · Secondary: ${ex.secondaryMuscles.join(', ')}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono-num text-xs font-extrabold text-orange-600 dark:text-orange-400">
                            {ex.sets} × {ex.reps}
                            {ex.recommendedWeightKg > 0 ? ` @ ${ex.recommendedWeightKg}kg` : ''}
                          </span>
                          <button
                            onClick={() =>
                              setVideoTarget({
                                exerciseId: ex.exerciseId,
                                exerciseName: ex.name,
                                muscleGroup: ex.primaryMuscle,
                                equipment: ex.equipment,
                                difficulty: state.assessment.experience,
                              })
                            }
                            className="min-h-[32px] px-2.5 rounded-lg bg-white dark:bg-[#232A35] border border-[#E2E5EA] dark:border-[#323B49] text-[11px] font-semibold flex items-center gap-1 hover:border-orange-500/50"
                          >
                            <Video className="w-3.5 h-3.5 text-orange-500" /> Video
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                        <p><strong className="text-[#111318] dark:text-slate-200">Posture:</strong> {ex.postureCue}</p>
                        <p><strong className="text-[#111318] dark:text-slate-200">Beginner Tip:</strong> {ex.beginnerInstruction}</p>
                      </div>
                      <div className="flex flex-wrap gap-3 text-[10px] font-semibold text-[#5A6270] dark:text-[#949BA6]">
                        <span>Rest: {ex.restSec}s</span>
                        <span>Equipment: {ex.equipment}</span>
                        <span>Est. Burn: ~{ex.estimatedCaloriesBurned} kcal</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* DIET PLANNER TAB (NEPALI STAPLES) */}
          {activeTab === 'diet' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                    Auto-Scaled Daily Nepali Meal Plan
                  </h3>
                  <p className="text-xs text-[#5A6270] dark:text-[#949BA6] font-mono-num mt-0.5">
                    Target: {state.dailyDiet.targetCalories} kcal · Plan Total: {state.dailyDiet.totalCalories} kcal · P: {state.dailyDiet.totalProteinG}g · C: {state.dailyDiet.totalCarbsG}g · F: {state.dailyDiet.totalFatG}g
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Droplets className="w-4 h-4 text-sky-500" />
                  <span className="text-xs font-mono-num font-bold">
                    {dailyMonitoring.waterLiters} / {state.dailyDiet.waterLiters} L
                  </span>
                  <button
                    onClick={() => {
                      const nextL = Math.min(5, Number((dailyMonitoring.waterLiters + 0.25).toFixed(2)));
                      setWaterForDate(today, nextL);
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[11px] font-bold"
                  >
                    +250 ml
                  </button>
                </div>
              </div>

              {aiNepaliTip && (
                <div className="rounded-xl bg-orange-500/10 border border-orange-500/30 px-4 py-2.5 text-xs text-orange-800 dark:text-orange-200">
                  <strong>Coach Nepali Meal Tip:</strong> {aiNepaliTip}
                </div>
              )}

              <div className="space-y-3">
                {state.dailyDiet.meals.map((meal) => {
                  const mealLogged = state.loggedMealKeys.includes(`${today}|${meal.slot}`);
                  return (
                    <div
                      key={meal.slot}
                      className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-extrabold text-[#111318] dark:text-white flex items-center gap-2">
                            {meal.slot}
                            <span className="text-[11px] font-normal text-[#5A6270] dark:text-[#949BA6]">
                              {meal.suggestedTimeHHMM}
                            </span>
                          </h4>
                          <p className="text-[11px] font-mono-num text-[#5A6270] dark:text-[#949BA6]">
                            {meal.actualCalories} kcal · P {meal.proteinG}g · C {meal.carbsG}g · F {meal.fatG}g
                          </p>
                        </div>
                        <button
                          onClick={() => handleLogMeal(meal)}
                          disabled={mealLogged}
                          className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                            mealLogged
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-orange-600 hover:bg-orange-500 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {mealLogged ? 'Logged Today' : 'Log Meal'}
                        </button>
                      </div>

                      <div className="divide-y divide-[#E2E5EA] dark:divide-[#202630]">
                        {meal.items.map((item, idx) => {
                          const altKey = `${meal.slot}_${idx}`;
                          const isExpanded = expandedAltKey === altKey;
                          return (
                            <div key={altKey} className="py-2.5 space-y-2">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#111318] dark:text-white flex items-center gap-1.5 flex-wrap">
                                    <span>{item.name}</span>
                                    <span className="font-mono-num text-orange-600 dark:text-orange-400">
                                      {item.grams}g
                                    </span>
                                    {item.isNepaliStaple && (
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
                                        Nepali Staple
                                      </span>
                                    )}
                                  </p>
                                  <p className="font-mono-num text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                                    {item.calories} kcal · P {item.proteinG}g · C {item.carbsG}g · F {item.fatG}g
                                  </p>
                                </div>
                                {item.alternatives.length > 0 && (
                                  <button
                                    onClick={() => setExpandedAltKey(isExpanded ? null : altKey)}
                                    className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 flex items-center gap-0.5 shrink-0"
                                  >
                                    Swap {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                  </button>
                                )}
                              </div>
                              {isExpanded && (
                                <div className="flex flex-wrap gap-2 pl-2">
                                  {item.alternatives.map((alt) => (
                                    <button
                                      key={alt.foodId}
                                      onClick={() => handleSwapMealItem(meal.slot, idx, alt.foodId)}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F] text-[11px] hover:border-orange-500"
                                    >
                                      Use <strong>{alt.name}</strong> ({alt.grams}g · {alt.calories} kcal)
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* MONITOR & WEEKLY AI COACH TAB */}
          {activeTab === 'coach' && (
            <div className="space-y-4">
              {/* Daily 5-pillar monitoring */}
              <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                      Today’s Automatic Monitoring — {dailyMonitoring.overallPct}%
                    </h3>
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                      Tracks real logs from workouts, diet, water, steps & sleep. Zero fake credit.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Moon className="w-4 h-4 text-indigo-400" />
                    <input
                      type="number"
                      step="0.5"
                      min={1}
                      max={16}
                      placeholder="Sleep hrs"
                      value={sleepInput}
                      onChange={(e) => setSleepInput(e.target.value)}
                      className="w-24 min-h-[36px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] border border-[#E2E5EA] dark:border-[#2C333F] text-xs font-mono-num"
                    />
                    <button
                      onClick={handleSaveSleep}
                      className="min-h-[36px] px-3 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                    >
                      Save
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                  {dailyMonitoring.pillars.map((p) => (
                    <div
                      key={p.label}
                      className="rounded-xl bg-[#F5F6F8] dark:bg-[#191E26] border border-[#E2E5EA] dark:border-[#262D38] p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>{p.label}</span>
                        <span className="font-mono-num text-orange-600 dark:text-orange-400">{p.pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#2A313D] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            p.status === 'done' || p.status === 'rest' ? 'bg-emerald-500' : 'bg-orange-500'
                          }`}
                          style={{ width: `${p.pct}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">{p.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Automatic Non-Punitive Corrections */}
              {activeCorrections.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-orange-500">
                    Smart Plan Corrections (Zero Punishment)
                  </h4>
                  {activeCorrections.map((corr) => (
                    <div
                      key={corr.id}
                      className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        corr.severity === 'safety'
                          ? 'bg-red-500/10 border-red-500/35'
                          : corr.severity === 'watch'
                            ? 'bg-amber-500/10 border-amber-500/35'
                            : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730]'
                      }`}
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-[#111318] dark:text-white">{corr.title}</p>
                        <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">{corr.explanation}</p>
                        <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                          Recommended: {corr.recommendedAction}
                        </p>
                      </div>
                      <button
                        onClick={() => handleApplyCorrection(corr)}
                        className="min-h-[38px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold whitespace-nowrap shrink-0"
                      >
                        Apply Safe Adjustment
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Weekly AI Progress Analysis (5 required questions) */}
              <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                      Weekly AI Progress Analysis
                    </h3>
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                      {weeklyComputed.report.dataQualityNote}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRunGeminiAnalysis('weekly_review')}
                    disabled={aiLoading}
                    className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Ask Gemini AI Review
                  </button>
                </div>

                {aiError && (
                  <p className="text-xs bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 px-3 py-2 rounded-xl">
                    {aiError}
                  </p>
                )}

                {state.pendingAiSync.length > 0 && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                    {state.pendingAiSync.length} AI review request(s) queued to sync when back online.
                  </p>
                )}

                {(state.lastWeeklyReport?.aiSummary) && (
                  <div className="rounded-xl bg-orange-500/10 border border-orange-500/30 p-3 text-xs text-[#111318] dark:text-orange-100">
                    <strong>Latest Gemini AI Summary:</strong> {state.lastWeeklyReport.aiSummary}
                  </div>
                )}

                <div className="space-y-2.5">
                  {(state.lastWeeklyReport?.source === 'gemini_ai'
                    ? state.lastWeeklyReport.questions
                    : weeklyComputed.report.questions
                  ).map((q, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#F5F6F8] dark:bg-[#191E26] border border-[#E2E5EA] dark:border-[#262D38] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#111318] dark:text-white">{q.question}</p>
                        <span
                          className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${
                            q.status === 'good'
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : q.status === 'action'
                                ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                                : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {q.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-1">{q.answer}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Built-in exercise video modal */}
      <ExerciseVideoModal
        open={videoTarget !== null}
        onClose={() => setVideoTarget(null)}
        target={videoTarget}
        exerciseId={videoTarget?.exerciseId}
        title={videoTarget?.exerciseName}
      />
    </div>
  );
}
