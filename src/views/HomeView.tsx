import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import {
  AlertCircle,
  Bell,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  Cog,
  Download,
  Dumbbell,
  Flame,
  Footprints,
  History,
  MessageSquareText,
  Play,
  Shield,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  User,
  Utensils,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GoalType, NavTab } from '../types/fitness';
import { formatDuration, formatWeight, shortDateLabel, todayISO } from '../engines/science';
import { buildMonitoringPeriodReport, checkMissedScheduledWorkout } from '../engines/workoutMonitoringEngine';
import { loadTransformationState } from '../engines/transformationPlannerEngine';
import { assessDeloadStatus } from '../engines/progression';
import { buildSyncedTrainerDraft, getSyncedDashboardSnapshot } from '../engines/workoutSyncEngine';
import { sumMacros } from '../engines/nutrition';
import { buildLiveCoachInsight } from '../engines/unifiedAnalyticsEngine';
import { getSyncStatusLabel } from '../engines/syncEngine';
import { WorkoutCategoryIcon, resolveCategoryIdFromMuscle } from '../components/visuals/WorkoutCategoryIcon';
import { TodayWorkoutShowcase } from '../components/session/TodayWorkoutShowcase';
import { NotificationsSheet } from '../components/home/NotificationsSheet';

const GOAL_LABELS: Record<GoalType, string> = {
  hypertrophy: 'Hypertrophy',
  fat_loss: 'Fat Loss',
  muscle_building: 'Muscle Building',
  aesthetic: 'Body Recomposition',
  strength: 'Strength Gain',
  calisthenics: 'Calisthenics',
  army_prep: 'Army Prep',
  police_prep: 'Police Prep',
  endurance: 'Endurance',
  general_fitness: 'General Fitness',
  athletic: 'Athletic Performance',
  maintenance: 'Maintenance',
  mobility: 'Mobility & Recovery',
};

function getTimeGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  if (hour < 21) return 'Good evening';
  return 'Late session';
}

function formatReadableDate(d: Date): string {
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

function getLast7DaysData(
  sessions: { finishedAt: string; startedAt?: string; durationSec: number }[],
  activities: { date: string; durationSec?: number }[]
) {
  const days: { date: string; label: string; minutes: number; hasWorkout: boolean }[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2);
    const daySessions = sessions.filter((s) => (s.finishedAt || s.startedAt || '').slice(0, 10) === iso);
    const dayActs = activities.filter((a) => a.date === iso);
    const totalSec =
      daySessions.reduce((acc, s) => acc + (s.durationSec || 0), 0) +
      dayActs.reduce((acc, a) => acc + (a.durationSec || 0), 0);
    days.push({
      date: iso,
      label,
      minutes: Math.round(totalSec / 60),
      hasWorkout: daySessions.length > 0,
    });
  }
  return days;
}

type WorkoutCardState = 'no_plan' | 'in_progress' | 'completed' | 'missed' | 'ready';

export function HomeView() {
  const {
    db,
    nutritionTargets,
    syncMeta,
    setActiveTab,
    launchTrainerWithWorkout,
    setShowSettings,
    setShowMorningGate,
    setShowMotivationHub,
    setShowTransformationPlanner,
    setShowDownloadPage,
    openMentor,
    openAcademy,
    openBodyGarage,
    updateInfo,
  } = useApp();

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [moreToolsOpen, setMoreToolsOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const now = new Date();
  const today = todayISO();
  const firstName = (db.profile.name || 'Athlete').trim().split(/\s+/)[0];
  const greeting = `${getTimeGreeting(now.getHours())}, ${firstName}`;
  const readableDate = formatReadableDate(now);

  // Unified Plan → Session → History → Next Plan snapshot
  const synced = useMemo(() => getSyncedDashboardSnapshot(db), [db]);
  const matchedProgram = synced.hasMatchedProgram ? synced.activeProgram : null;
  const activeProgram = synced.activeProgram;
  const nextDay = synced.todayDay;
  const todaySessions = synced.todaySessions;

  const completedExercisesToday = useMemo(() => {
    const uniqueIds = new Set<string>();
    for (const s of todaySessions) {
      for (const e of s.exercises) {
        if (e.sets.some((st) => st.completed)) {
          uniqueIds.add(e.exerciseId);
        }
      }
    }
    return uniqueIds.size;
  }, [todaySessions]);

  const todaySteps = useMemo(
    () => db.activityRecords.filter((a) => a.date === today).reduce((sum, a) => sum + (a.steps || 0), 0),
    [db.activityRecords, today]
  );

  const todayCardioCal = useMemo(
    () => db.activityRecords.filter((a) => a.date === today).reduce((sum, a) => sum + a.estimatedCalories, 0),
    [db.activityRecords, today]
  );

  const todayFood = useMemo(
    () => sumMacros(db.foodLogs.filter((f) => f.date === today)),
    [db.foodLogs, today]
  );
  const coachInsight = useMemo(() => buildLiveCoachInsight(db), [db]);

  const dailyMonitor = useMemo(() => buildMonitoringPeriodReport(db, 'daily'), [db]);
  const weeklyMonitor = useMemo(() => buildMonitoringPeriodReport(db, 'weekly'), [db]);
  const missedWorkoutToday = useMemo(() => checkMissedScheduledWorkout(db), [db]);
  const alertCount = useMemo(() => {
    let n = 0;
    if (missedWorkoutToday) n += 1;
    if (assessDeloadStatus(db.workoutSessions).recommendDeload) n += 1;
    if (updateInfo?.updateAvailable) n += 1;
    return n;
  }, [missedWorkoutToday, db.workoutSessions, updateInfo?.updateAvailable]);

  // Weight-loss / transformation progress
  const tpState = useMemo(() => loadTransformationState(), []);
  const weightProgress = useMemo(() => {
    const current = db.profile.currentWeightKg;
    const target = db.profile.targetWeightKg;
    const sortedRecords = [...db.weightRecords].sort((a, b) => a.date.localeCompare(b.date));
    const startWeight =
      tpState?.startWeightKg ||
      (sortedRecords.length > 0 ? sortedRecords[0].weightKg : current);
    const totalDelta = Math.abs(startWeight - target);
    const isLossGoal = target < startWeight || (target === startWeight && db.profile.primaryGoal === 'fat_loss');
    const achieved = isLossGoal ? startWeight - current : current - startWeight;
    const pct = totalDelta > 0.05 ? Math.max(0, Math.min(100, Math.round((achieved / totalDelta) * 100))) : 0;
    const remaining = Math.max(0, Math.abs(current - target));
    const changeLabel =
      totalDelta <= 0.05
        ? 'Maintenance target'
        : isLossGoal
        ? achieved >= 0
          ? `${formatWeight(achieved, db.settings.units)} lost · ${formatWeight(remaining, db.settings.units)} left`
          : `${formatWeight(remaining, db.settings.units)} to target`
        : achieved >= 0
        ? `${formatWeight(achieved, db.settings.units)} gained · ${formatWeight(remaining, db.settings.units)} left`
        : `${formatWeight(remaining, db.settings.units)} to target`;

    return {
      current,
      target,
      pct,
      changeLabel,
      goalLabel: GOAL_LABELS[db.profile.primaryGoal] || 'General Fitness',
    };
  }, [db.profile.currentWeightKg, db.profile.targetWeightKg, db.profile.primaryGoal, db.weightRecords, db.settings.units, tpState]);

  // Smart state for Today's Workout card
  const hasDraft = Boolean(db.activeWorkoutDraft && Object.keys(db.activeWorkoutDraft.setsByEx || {}).length > 0);
  const workoutCardState: WorkoutCardState = !matchedProgram || !nextDay
    ? 'no_plan'
    : hasDraft
    ? 'in_progress'
    : todaySessions.length > 0
    ? 'completed'
    : missedWorkoutToday && !nextDay.isRecovery
    ? 'missed'
    : 'ready';

  const weeklyChartData = useMemo(
    () => getLast7DaysData(db.workoutSessions, db.activityRecords),
    [db.workoutSessions, db.activityRecords]
  );

  const navigateWorkoutSubTab = (subTab: 'programs' | 'equipment' | 'library' | 'adaptive') => {
    try {
      sessionStorage.setItem('mm_open_workout_subtab', subTab);
    } catch {
      // ignore
    }
    setActiveTab('workout');
    window.dispatchEvent(new Event('mm:workout-subtab'));
  };

  const navigateProgressTab = (tab: 'transformation' | 'memory' | 'analytics') => {
    try {
      sessionStorage.setItem('mm_open_progress_tab', tab);
    } catch {
      // ignore
    }
    setActiveTab('progress');
    window.dispatchEvent(new Event('mm:progress-tab'));
  };

  const openRoute = (tab: NavTab) => setActiveTab(tab);

  const handleStartNextWorkout = () => {
    if (!nextDay) {
      navigateWorkoutSubTab('programs');
      return;
    }
    launchTrainerWithWorkout(buildSyncedTrainerDraft(activeProgram, nextDay, db.profile));
  };

  const handleCoachAction = () => {
    if (coachInsight.actionRoute === 'workout') {
      setActiveTab('trainer');
    } else if (coachInsight.actionRoute === 'nutrition') {
      setActiveTab('nutrition');
    } else if (coachInsight.actionRoute === 'progress') {
      navigateProgressTab('transformation');
    } else {
      openMentor({
        mode: 'coach',
        prompt: `${coachInsight.headline}: ${coachInsight.detail} Give me one practical next step.`,
      });
    }
  };

  const primaryFocusMuscle = nextDay?.focusMuscles?.[0] || 'Full Body';
  const categoryIconId = resolveCategoryIdFromMuscle(primaryFocusMuscle);
  const caloriesBurnedToday = todayCardioCal + dailyMonitor.estimatedCalories;
  const totalCompletedSetsToday = todaySessions.reduce((sum, s) => sum + (s.totalSets || 0), 0);

  const quickActions = [
    {
      id: 'library',
      title: 'Workout Library',
      subtitle: 'Exercises & demos',
      icon: BookOpen,
      accent: 'text-orange-500 bg-orange-500/12',
      onClick: () => navigateWorkoutSubTab('library'),
    },
    {
      id: 'machines',
      title: 'Exercise Machines',
      subtitle: 'Gym equipment guide',
      icon: Cog,
      accent: 'text-amber-500 bg-amber-500/12',
      onClick: () => navigateWorkoutSubTab('equipment'),
    },
    {
      id: 'diet',
      title: 'Diet Planner',
      subtitle: 'Meals & macros',
      icon: Utensils,
      accent: 'text-emerald-500 bg-emerald-500/12',
      onClick: () => openRoute('nutrition'),
    },
    {
      id: 'progress',
      title: 'Progress Tracker',
      subtitle: 'Weight & body stats',
      icon: TrendingUp,
      accent: 'text-sky-500 bg-sky-500/12',
      onClick: () => navigateProgressTab('transformation'),
    },
    {
      id: 'history',
      title: 'Workout History',
      subtitle: 'Logs & records',
      icon: History,
      accent: 'text-slate-700 dark:text-slate-200 bg-slate-500/15',
      onClick: () => navigateProgressTab('memory'),
    },
    {
      id: 'coach',
      title: 'AI Fitness Coach',
      subtitle: 'Form & plan guidance',
      icon: MessageSquareText,
      accent: 'text-orange-600 dark:text-orange-400 bg-orange-600/15',
      onClick: () =>
        openMentor({
          mode: 'coach',
          prompt: 'Give me a concise recommendation for my workout and nutrition focus today.',
        }),
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5 max-w-full">
      {/* A. TOP HEADER (mobile shows greeting + date below AppShell's single compact header; desktop shows full row) */}
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111318] dark:text-white leading-none truncate">
            {greeting}
          </h1>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-1">
            {readableDate} · {weightProgress.goalLabel}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => navigateWorkoutSubTab('library')}
            aria-label="Search exercises"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] text-[#111318] dark:text-white hover:border-orange-500/40 transition-colors"
          >
            <Search className="w-[18px] h-[18px]" />
          </button>
          <div className="hidden lg:flex items-center gap-2">
          <button
            onClick={() => setShowNotifications(true)}
            aria-label="Reminders and notifications"
            className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] text-[#111318] dark:text-white hover:border-orange-500/40 transition-colors"
          >
            <Bell className="w-[18px] h-[18px]" />
            {alertCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-bold flex items-center justify-center leading-none font-mono-num">
                {alertCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setShowSettings(true)}
            aria-label="Profile and settings"
            className="min-h-[44px] px-3.5 flex items-center gap-2 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] text-xs font-semibold text-[#111318] dark:text-white hover:border-orange-500/40 transition-colors whitespace-nowrap"
          >
            <User className="w-4 h-4 text-orange-500" />
            <span>{firstName}</span>
          </button>
          </div>
        </div>
      </header>

      {/* B (Fitness Progress) & C (Today's Workout) — Mobile order: B then C; Desktop: C (7) + B (5) side-by-side */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* B. FITNESS PROGRESS CARD */}
        <button
          onClick={() => navigateProgressTab('transformation')}
          className="order-1 lg:order-2 lg:col-span-5 text-left rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] hover:border-orange-500/40 p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-colors w-full"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#5A6270] dark:text-[#949BA6]">Fitness Progress</p>
              <p className="text-sm font-bold text-[#111318] dark:text-white mt-0.5">
                {weightProgress.goalLabel}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-[#5A6270] dark:text-[#949BA6] shrink-0 mt-0.5" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Current</p>
              <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#111318] dark:text-white leading-tight mt-0.5">
                {formatWeight(weightProgress.current, db.settings.units)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Target</p>
              <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#111318] dark:text-white leading-tight mt-0.5">
                {formatWeight(weightProgress.target, db.settings.units)}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#5A6270] dark:text-[#949BA6] truncate">
                {weightProgress.changeLabel}
              </span>
              <span className="font-mono-num font-bold text-[#111318] dark:text-white shrink-0">
                {weightProgress.pct}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-[#222730] overflow-hidden">
              <div
                className="h-full rounded-full bg-orange-600 transition-all duration-300"
                style={{ width: `${weightProgress.pct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-[#E2E5EA] dark:border-[#1E232B]">
            <div className="min-w-0">
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Calories</p>
              <p className="font-mono-num text-xs font-bold text-[#111318] dark:text-white truncate">
                {todayFood.calories} / {nutritionTargets.calories} kcal
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Protein</p>
              <p className="font-mono-num text-xs font-bold text-[#111318] dark:text-white truncate">
                {Math.round(todayFood.proteinG)} / {nutritionTargets.proteinG} g
              </p>
            </div>
          </div>
        </button>

        {/* C. TODAY'S WORKOUT (MAIN HIGHLIGHTED CARD) */}
        <section
          className={`order-2 lg:order-1 lg:col-span-7 rounded-2xl border p-4 sm:p-6 flex flex-col justify-between gap-4 transition-colors ${
            workoutCardState === 'completed'
              ? 'bg-gradient-to-br from-[#0F1B16] to-[#13181D] border-emerald-500/35 text-white'
              : workoutCardState === 'missed'
              ? 'bg-gradient-to-br from-[#1C1611] to-[#14171D] border-amber-500/35 text-white'
              : 'bg-gradient-to-br from-[#181B22] via-[#14171D] to-[#1E140F] border-orange-500/30 text-white'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-medium text-orange-300">
                {workoutCardState === 'completed' ? (
                  <span className="text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Today&apos;s Workout Completed
                  </span>
                ) : workoutCardState === 'in_progress' ? (
                  <span className="text-orange-300">Workout In Progress</span>
                ) : workoutCardState === 'missed' ? (
                  <span className="text-amber-300 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    Scheduled Window Passed
                  </span>
                ) : workoutCardState === 'no_plan' ? (
                  <span>Get Started</span>
                ) : nextDay?.isRecovery ? (
                  <span className="text-sky-300">Sunday Recovery · Mobility &amp; Check-In</span>
                ) : (
                  <span>Today&apos;s Workout · {primaryFocusMuscle}</span>
                )}
              </div>

              <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-[1.06] text-balance">
                {workoutCardState === 'no_plan'
                  ? 'Create Your Plan'
                  : workoutCardState === 'in_progress' && db.activeWorkoutDraft
                  ? db.activeWorkoutDraft.workoutTitle
                  : nextDay?.title || 'Training Session'}
              </h2>

              {workoutCardState === 'no_plan' ? (
                <p className="text-xs sm:text-sm text-slate-300 max-w-md leading-relaxed">
                  Choose a weekly workout split matched to your goal, schedule, and available equipment.
                </p>
              ) : workoutCardState === 'completed' ? (
                <p className="text-xs sm:text-sm text-emerald-100/85 tabular-nums">
                  {totalCompletedSetsToday} sets logged · {formatDuration(dailyMonitor.totalDurationSec)} today
                </p>
              ) : workoutCardState === 'missed' ? (
                <p className="text-xs sm:text-sm text-amber-100/85 leading-relaxed">
                  Missed your earlier slot — even a focused 20-minute session keeps momentum alive.
                </p>
              ) : workoutCardState === 'in_progress' && db.activeWorkoutDraft ? (
                <p className="text-xs sm:text-sm text-slate-300 tabular-nums">
                  {Object.keys(db.activeWorkoutDraft.setsByEx).length} exercises · {formatDuration(db.activeWorkoutDraft.elapsedSec)} elapsed
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-slate-300 tabular-nums">
                  <span>{nextDay?.slots.length || 0} exercises</span>
                  <span aria-hidden="true">·</span>
                  <span>~{nextDay?.estimatedMinutes || 45} min</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{activeProgram.name}</span>
                </div>
              )}
            </div>

            <div className="shrink-0 rounded-2xl bg-black/35 border border-white/10 p-1.5">
              <WorkoutCategoryIcon
                categoryId={categoryIconId}
                size="lg"
                animated={workoutCardState !== 'completed'}
                active={workoutCardState !== 'completed'}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {workoutCardState === 'no_plan' ? (
              <button
                onClick={() => navigateWorkoutSubTab('programs')}
                className="min-h-[46px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 flex-1 sm:flex-initial"
              >
                <Target className="w-4 h-4 shrink-0" />
                Create Your Plan
              </button>
            ) : workoutCardState === 'in_progress' ? (
              <button
                onClick={openBodyGarage}
                className="min-h-[46px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 flex-1 sm:flex-initial"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                Resume Workout
              </button>
            ) : workoutCardState === 'completed' ? (
              <button
                onClick={handleStartNextWorkout}
                className="min-h-[46px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 flex-1 sm:flex-initial"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                Train Again
              </button>
            ) : (
              <button
                onClick={handleStartNextWorkout}
                className="min-h-[46px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 flex-1 sm:flex-initial"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                Start Workout
              </button>
            )}

            {workoutCardState !== 'no_plan' && nextDay && (
              <button
                onClick={() => setDetailsOpen((o) => !o)}
                className="min-h-[46px] px-4 rounded-xl bg-white/10 hover:bg-white/18 text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{detailsOpen ? 'Hide Details' : 'View Details'}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${detailsOpen ? 'rotate-180' : ''}`}
                />
              </button>
            )}
          </div>
        </section>
      </div>

      {/* EXPANDABLE TODAY'S WORKOUT DETAILS (animated exercise icons kept on demand) */}
      {detailsOpen && nextDay && (
        <TodayWorkoutShowcase
          program={activeProgram}
          day={nextDay}
          onStartWorkout={handleStartNextWorkout}
        />
      )}

      {/* D. DAILY ACTIVITY (Compact horizontal cards) */}
      <section aria-label="Daily activity" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3 sm:p-4 flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-sky-500/12 text-sky-500 flex items-center justify-center shrink-0">
            <Footprints className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] truncate">Steps</p>
            <p className="font-mono-num text-base sm:text-lg font-bold text-[#111318] dark:text-white leading-tight truncate">
              {todaySteps.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3 sm:p-4 flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-orange-500/12 text-orange-500 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] truncate">Burned</p>
            <p className="font-mono-num text-base sm:text-lg font-bold text-[#111318] dark:text-white leading-tight truncate">
              {caloriesBurnedToday} kcal
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3 sm:p-4 flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-amber-500/12 text-amber-500 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] truncate">Duration</p>
            <p className="font-mono-num text-base sm:text-lg font-bold text-[#111318] dark:text-white leading-tight truncate">
              {formatDuration(dailyMonitor.totalDurationSec)}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3 sm:p-4 flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-500 flex items-center justify-center shrink-0">
            <Dumbbell className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] truncate">Exercises</p>
            <p className="font-mono-num text-base sm:text-lg font-bold text-[#111318] dark:text-white leading-tight truncate">
              {completedExercisesToday}/{nextDay?.slots.length || 0}
            </p>
          </div>
        </div>
      </section>

      {/* LIVE AI COACH RECOMMENDATION */}
      <section
        aria-label="Coach recommendation"
        className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-orange-500/12 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
            <MessageSquareText className="w-[18px] h-[18px]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[#111318] dark:text-white leading-snug">
              {coachInsight.headline}
            </p>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5 leading-relaxed">
              {coachInsight.detail}
            </p>
            <p className="text-[10px] text-[#5A6270] dark:text-[#7E8693] mt-1">
              Based on: {coachInsight.basedOn}
            </p>
          </div>
        </div>
        <button
          onClick={handleCoachAction}
          className="min-h-[44px] px-4 rounded-xl bg-[#F5F6F8] dark:bg-[#1B2028] hover:bg-orange-600 hover:text-white text-[#111318] dark:text-white border border-[#E2E5EA] dark:border-[#2A303B] text-xs font-bold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5"
        >
          <span>{coachInsight.actionLabel}</span>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      </section>

      {/* E. QUICK ACCESS (2-col grid) & F. WEEKLY PROGRESS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* E. QUICK ACCESS */}
        <section className="lg:col-span-7 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#111318] dark:text-white">Quick Access</h2>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  onClick={action.onClick}
                  className="min-h-[64px] rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] hover:border-orange-500/40 p-3 sm:p-3.5 text-left flex items-center gap-2.5 sm:gap-3 transition-colors min-w-0"
                >
                  <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${action.accent}`}>
                    <Icon className="w-[18px] h-[18px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-bold text-[#111318] dark:text-white leading-snug truncate">
                      {action.title}
                    </p>
                    <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] truncate">
                      {action.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* F. WEEKLY PROGRESS */}
        <section className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#111318] dark:text-white">Weekly Progress</h2>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5 tabular-nums">
                {weeklyMonitor.completedWorkouts}/{weeklyMonitor.plannedWorkouts} workouts · {weeklyMonitor.consistencyPct}% consistency
              </p>
            </div>
            <button
              onClick={() => navigateProgressTab('analytics')}
              className="min-h-[36px] text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-0.5 whitespace-nowrap shrink-0"
            >
              Report <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-[144px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData} margin={{ top: 6, right: 2, left: 2, bottom: 0 }}>
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#8B95A5', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(234,88,12,0.08)' }}
                  contentStyle={{
                    backgroundColor: '#13161B',
                    border: '1px solid #262C36',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#F2F4F7',
                  }}
                  formatter={(value) => [`${Number(value)} min`, 'Active']}
                />
                <Bar dataKey="minutes" radius={[6, 6, 4, 4]} maxBarSize={28}>
                  {weeklyChartData.map((entry) => (
                    <Cell
                      key={entry.date}
                      fill={
                        entry.hasWorkout
                          ? '#EA580C'
                          : entry.minutes > 0
                          ? '#10B981'
                          : db.settings.theme === 'dark'
                          ? '#262D38'
                          : '#E2E5EA'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-1.5 text-[11px] text-[#5A6270] dark:text-[#949BA6] pt-2 border-t border-[#E2E5EA] dark:border-[#1E232B]">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">
                Last: <strong className="text-[#111318] dark:text-white font-semibold">
                  {synced.lastSession
                    ? `${synced.lastSession.title} (${shortDateLabel(synced.lastSession.finishedAt.slice(0, 10))})`
                    : 'No sessions yet'}
                </strong>
              </span>
              <span className="font-mono-num text-[#111318] dark:text-white font-semibold shrink-0">
                {weeklyChartData.reduce((s, d) => s + d.minutes, 0)} min
              </span>
            </div>
            {synced.nextScheduledDay && (
              <p className="truncate">
                Next up: <strong className="text-[#111318] dark:text-white font-semibold">{synced.nextScheduledDay.title}</strong>
              </p>
            )}
          </div>
        </section>
      </div>

      {/* COMPACT COLLAPSIBLE MORE TOOLS (preserves every existing secondary tool without clutter) */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden">
        <button
          onClick={() => setMoreToolsOpen((o) => !o)}
          className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#171B22] transition-colors"
        >
          <span className="text-xs font-semibold text-[#5A6270] dark:text-[#949BA6]">
            More tools · Motivation, Transformation Planner, Academy &amp; Updates
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#5A6270] dark:text-[#949BA6] shrink-0 transition-transform duration-200 ${
              moreToolsOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {moreToolsOpen && (
          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 border-t border-[#E2E5EA] dark:border-[#1E232B]">
            <button
              onClick={() => setShowTransformationPlanner(true)}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-emerald-500/40 border border-transparent text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-2.5 text-left"
            >
              <Target className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="truncate">Transformation Planner</span>
            </button>
            <button
              onClick={openBodyGarage}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/40 border border-transparent text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-2.5 text-left"
            >
              <Brain className="w-4 h-4 text-orange-500 shrink-0" />
              <span className="truncate">AI Adaptive Trainer</span>
            </button>
            <button
              onClick={() => setShowMotivationHub(true)}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-amber-500/40 border border-transparent text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-2.5 text-left"
            >
              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="truncate">Daily Motivation Hub</span>
            </button>
            <button
              onClick={() => setShowMorningGate(true)}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/40 border border-transparent text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-2.5 text-left"
            >
              <Clock className="w-4 h-4 text-sky-500 shrink-0" />
              <span className="truncate">Morning Check-In</span>
            </button>
            <button
              onClick={openAcademy}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/40 border border-transparent text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-2.5 text-left"
            >
              <Shield className="w-4 h-4 text-orange-500 shrink-0" />
              <span className="truncate">Military &amp; Police Academy</span>
            </button>
            <button
              onClick={() => setShowDownloadPage(true)}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/40 border border-transparent text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-2.5 text-left"
            >
              <Download className="w-4 h-4 text-orange-500 shrink-0" />
              <span className="truncate">Official APK / Updates</span>
            </button>
          </div>
        )}
      </section>

      {/* SUBTLE SYNC STATUS LINE */}
      <button
        onClick={() => setShowSettings(true)}
        className="w-full min-h-[40px] px-2 flex items-center justify-center gap-1.5 text-[11px] text-[#5A6270] dark:text-[#7E8693] hover:text-[#111318] dark:hover:text-white transition-colors"
      >
        <Cloud className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">
          {getSyncStatusLabel(syncMeta.status)}
          {syncMeta.pendingCount > 0 ? ` · ${syncMeta.pendingCount} pending` : ''}
        </span>
      </button>

      <NotificationsSheet
        open={showNotifications}
        onClose={() => setShowNotifications(false)}
        onStartWorkout={handleStartNextWorkout}
      />
    </div>
  );
}
