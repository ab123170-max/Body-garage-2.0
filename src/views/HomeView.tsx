import { useMemo } from 'react';
import {
  AlarmClock,
  ArrowRight,
  Award,
  Brain,
  CheckCircle2,
  Clock,
  Droplets,
  Flame,
  Footprints,
  MessageSquareText,
  Play,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { APP_IMAGES } from '../assets/images';
import { getProgramById } from '../data/programs';
import { getExerciseById } from '../data/exercises';
import {
  calculateBMI,
  estimateBodyFatPct,
  formatDuration,
  formatWeight,
  todayISO,
} from '../engines/science';
import {
  calculateCurrentStreak,
  determineTransformationStage,
  evaluateAchievements,
  getWeeklyChallenges,
} from '../engines/analytics';
import { assessDeloadStatus } from '../engines/progression';
import { sumMacros } from '../engines/nutrition';
import { formatTime12h, getNextUpcomingRoutineItem } from '../engines/routineAlarmEngine';
import { buildMonitoringPeriodReport, checkMissedScheduledWorkout } from '../engines/workoutMonitoringEngine';
import { loadTransformationState } from '../engines/transformationPlannerEngine';
import { MetaRow, ProgressRing, SafeImage } from '../components/ui/Primitives';

export function HomeView() {
  const {
    db,
    nutritionTargets,
    setActiveTab,
    launchTrainerWithWorkout,
    setShowOnboarding,
    setShowMorningGate,
    setShowMotivationHub,
    setShowTransformationPlanner,
    openMentor,
    openAcademy,
    openBodyGarage,
    updateProfile,
    setWaterForDate,
    updateSettings,
  } = useApp();

  const today = todayISO();
  const activeProgram = getProgramById(db.settings.activeProgramId);
  const nextDayIndex = db.settings.activeProgramDayIndex % activeProgram.days.length;
  const nextDay = activeProgram.days[nextDayIndex];

  const todayFood = useMemo(() => sumMacros(db.foodLogs.filter((f) => f.date === today)), [db.foodLogs, today]);
  const todayWater = db.waterLogs.find((w) => w.date === today)?.liters || 0;
  const todaySteps = db.activityRecords
    .filter((a) => a.date === today)
    .reduce((sum, a) => sum + (a.steps || 0), 0);
  const todayCardioCal = db.activityRecords
    .filter((a) => a.date === today)
    .reduce((sum, a) => sum + a.estimatedCalories, 0);

  const bmi = calculateBMI(db.profile.currentWeightKg, db.profile.heightCm);
  const estBF = estimateBodyFatPct(bmi.value, db.profile.age, db.profile.gender);
  const streak = calculateCurrentStreak(db.workoutSessions, db.activityRecords);
  const { level, xp, nextLevelXp } = evaluateAchievements(
    db.workoutSessions,
    db.foodLogs,
    db.activityRecords,
    db.weightRecords
  );
  const deloadStatus = assessDeloadStatus(db.workoutSessions);
  const transformation = determineTransformationStage(db.profile, db.workoutSessions, db.weightRecords);
  const weeklyChallenges = getWeeklyChallenges(
    db.workoutSessions,
    db.foodLogs,
    db.activityRecords,
    db.profile.trainingDaysPerWeek
  );

  // Unified Daily Routine & AI Monitoring snapshot
  const routineNext = useMemo(() => getNextUpcomingRoutineItem(db), [db]);
  const routineSummary = useMemo(() => {
    const enabledItems = db.routineState.items.filter((i) => i.enabled);
    const doneSet = new Set(
      db.routineState.completions
        .filter((c) => c.date === today && c.status === 'completed')
        .map((c) => c.itemId)
    );
    const skipSet = new Set(
      db.routineState.completions
        .filter((c) => c.date === today && c.status === 'skipped')
        .map((c) => c.itemId)
    );
    const completed = enabledItems.filter((i) => doneSet.has(i.id)).length;
    const skipped = enabledItems.filter((i) => skipSet.has(i.id)).length;
    const pending = Math.max(0, enabledItems.length - completed - skipped);
    return { total: enabledItems.length, completed, skipped, pending };
  }, [db.routineState.items, db.routineState.completions, today]);
  const weeklyMonitor = useMemo(() => buildMonitoringPeriodReport(db, 'weekly'), [db]);
  const dailyMonitor = useMemo(() => buildMonitoringPeriodReport(db, 'daily'), [db]);
  const missedWorkoutToday = useMemo(() => checkMissedScheduledWorkout(db), [db]);

  const handleStartNextWorkout = () => {
    const targetRepsByEx: Record<string, string> = {};
    const targetSetsByEx: Record<string, number> = {};
    const restSecByEx: Record<string, number> = {};
    nextDay.slots.forEach((s) => {
      targetRepsByEx[s.exerciseId] = s.reps;
      targetSetsByEx[s.exerciseId] = s.sets;
      restSecByEx[s.exerciseId] = s.restSec;
    });
    launchTrainerWithWorkout({
      programId: activeProgram.id,
      programDayId: nextDay.id,
      title: nextDay.title,
      exerciseIds: nextDay.slots.map((s) => s.exerciseId),
      targetRepsByEx,
      targetSetsByEx,
      restSecByEx,
    });
  };

  return (
    <div className="space-y-6">
      {/* HERO SPLIT */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 relative rounded-2xl overflow-hidden border border-[#E2E5EA] dark:border-[#222730] min-h-[250px] flex flex-col justify-end">
          <SafeImage
            src={APP_IMAGES[activeProgram.coverImageKey]}
            alt={activeProgram.name}
            className="absolute inset-0 w-full h-full object-cover"
            fallbackTitle="Muscle Mania Training"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/25" />
          <div className="relative z-10 p-4 sm:p-8 flex flex-col justify-end gap-2.5 sm:gap-3">
            <div className="text-[11px] sm:text-xs font-medium text-orange-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{db.profile.hypertrophyMode ? 'Bodybuilding & Hypertrophy Mode' : 'Personal Fitness Ecosystem'}</span>
              <span aria-hidden="true">·</span>
              <span>Level {level}</span>
            </div>
            <h1 className="font-display text-2xl min-[380px]:text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-[1.05] text-balance max-w-2xl">
              {nextDay.title}
            </h1>
            <MetaRow
              className="!text-slate-300"
              items={[
                activeProgram.name,
                `${nextDay.slots.length} exercises`,
                `~${nextDay.estimatedMinutes} min`,
                nextDay.focusMuscles.slice(0, 3).join(', '),
              ]}
            />
            <div className="pt-1.5 sm:pt-2 flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                onClick={handleStartNextWorkout}
                className="min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                Start Workout
              </button>
              <button
                onClick={() => updateProfile({ hypertrophyMode: !db.profile.hypertrophyMode })}
                className="min-h-[44px] px-3.5 sm:px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 backdrop-blur-sm text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors"
              >
                <Flame className="w-4 h-4 shrink-0" />
                {db.profile.hypertrophyMode ? 'Hypertrophy: On' : 'Hypertrophy: Off'}
              </button>
              <button
                onClick={() =>
                  openMentor({
                    mode: 'plan_review',
                    prompt: 'Audit my current split, weekly muscle volume, nutrition targets, and tell me what to focus on today.',
                  })
                }
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 backdrop-blur-sm text-white text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <MessageSquareText className="w-4 h-4" />
                Ask Coach Gemini
              </button>
            </div>
          </div>
        </div>

        {/* ATHLETE SNAPSHOT */}
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">Active Profile</p>
              <h2 className="text-lg font-bold text-[#111318] dark:text-[#F2F4F7] mt-0.5">{db.profile.name}</h2>
              <MetaRow
                className="mt-0.5"
                items={[
                  transformation.stage,
                  `${db.profile.trainingDaysPerWeek}d/wk`,
                  db.profile.experience,
                ]}
              />
            </div>
            <button
              onClick={() => setShowOnboarding(true)}
              className="min-h-[42px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/50 text-xs font-bold text-[#111318] dark:text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-orange-500" />
              Edit Profile
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Current Weight</p>
              <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white mt-0.5">
                {formatWeight(db.profile.currentWeightKg, db.settings.units)}
              </p>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                Goal {formatWeight(db.profile.targetWeightKg, db.settings.units)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">BMI · Est. Body Fat</p>
              <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white mt-0.5">
                {bmi.value} <span className="text-sm font-medium text-[#5A6270] dark:text-[#949BA6]">/ {estBF}%</span>
              </p>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">{bmi.category} (estimate)</p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E5EA] dark:border-[#222730] flex items-center justify-between text-xs">
            <span className="text-[#5A6270] dark:text-[#949BA6]">
              Streak: <strong className="font-mono-num text-[#111318] dark:text-white">{streak} days</strong>
            </span>
            <span className="font-mono-num text-[#5A6270] dark:text-[#949BA6]">
              {xp} / {nextLevelXp} XP
            </span>
          </div>
        </div>
      </section>

      {/* DAILY MOTIVATION & ACCOUNTABILITY QUICK ACCESS */}
      <section className="rounded-2xl bg-gradient-to-r from-[#14171D] to-[#1D1814] border border-orange-500/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-white">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-orange-600/20 border border-orange-500/35 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-orange-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white">Daily Motivation & Accountability Coach</h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Mood check-in, EN/Nepali poems, motivational posters, and gentle workout delay reminders — saved locally offline.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowMorningGate(true)}
            className="min-h-[38px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold whitespace-nowrap"
          >
            Morning Check-In
          </button>
          <button
            onClick={() => setShowMotivationHub(true)}
            className="min-h-[38px] px-3.5 rounded-xl border border-white/20 hover:bg-white/10 text-white text-xs font-semibold whitespace-nowrap"
          >
            Open Hub
          </button>
        </div>
      </section>

      {/* AUTOMATIC BODY TRANSFORMATION PLANNER LAUNCH CARD */}
      {(() => {
        const tp = loadTransformationState();
        const isActive = tp?.status === 'active';
        return (
          <section className="rounded-2xl bg-gradient-to-r from-[#0F1B18] to-[#131820] border border-emerald-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-white">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/35 flex items-center justify-center shrink-0">
                <Target className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white">
                  Automatic Body Transformation Planner
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {isActive && tp
                    ? `Active: ${tp.startWeightKg} kg → ${tp.assessment.targetWeightKg} kg · ${tp.calculations.dailyCalorieTarget} kcal/day · ${tp.phases.length} phases · Est. ${tp.calculations.estimatedWeeks} wks`
                    : 'Phased weight roadmap, safe calorie targets, auto Nepali meals (dal, bhat, soya, chana), workouts & weekly AI coaching.'}
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowTransformationPlanner(true)}
              className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              {isActive ? 'Open My Plan' : 'Start Assessment'}
            </button>
          </section>
        );
      })()}

      {/* DELOAD OR SETUP BANNER (only actionable) */}
      {deloadStatus.recommendDeload ? (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-amber-800 dark:text-amber-200">Recovery & Deload Advisory</h3>
            <p className="text-xs text-amber-700/90 dark:text-amber-200/80 mt-0.5">{deloadStatus.message}</p>
          </div>
          <button
            onClick={() => {
              updateSettings({ activeProgramId: 'prog_mobility', activeProgramDayIndex: 0 });
            }}
            className="min-h-[40px] px-4 rounded-xl bg-amber-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 hover:bg-amber-500"
          >
            Switch to Recovery Flow
          </button>
        </div>
      ) : (
        !db.profile.onboardingCompleted && (
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#111318] dark:text-white">Personalize your calories & hypertrophy split</h3>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                Enter your height, weight, experience, equipment, and diet preference. All data stays stored offline on this device.
              </p>
            </div>
            <button
              onClick={() => setShowOnboarding(true)}
              className="min-h-[40px] px-4 rounded-xl bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90"
            >
              Guided Setup
            </button>
          </div>
        )
      )}

      {/* MISSED SCHEDULED WORKOUT ALERT (Gentle, non-shaming!) */}
      {missedWorkoutToday && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Missed Today&apos;s Scheduled Window: {missedWorkoutToday.title}
            </p>
            <p className="text-amber-800/90 dark:text-amber-200/80 mt-0.5">
              You can still train now, condense to a short session, or reschedule to recovery inside Muscle Mania.
            </p>
          </div>
          <button
            onClick={openBodyGarage}
            className="min-h-[40px] px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold whitespace-nowrap shrink-0"
          >
            Reschedule / Train
          </button>
        </div>
      )}

      {/* DAILY ROUTINE & AI WORKOUT MONITORING DASHBOARD CARD */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#111318] dark:text-white flex items-center gap-2">
              <AlarmClock className="w-4 h-4 text-orange-500" />
              Today&apos;s Routine &amp; Workout Compliance
            </h3>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
              {routineNext.item
                ? `Next up: ${routineNext.item.title} at ${formatTime12h(routineNext.item.timeHHMM)}`
                : 'All scheduled daily activities reviewed.'}
            </p>
          </div>
          <button
            onClick={openBodyGarage}
            className="min-h-[38px] px-3.5 rounded-xl bg-orange-600/12 text-orange-700 dark:text-orange-300 hover:bg-orange-600 hover:text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            Open Planner <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Routine Activities</p>
            <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
              {routineSummary.completed}/{routineSummary.total}
            </p>
            <p className="text-[10px] text-[#5A6270]">
              {routineSummary.pending} pending · {routineSummary.skipped} skipped
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Weekly Completion</p>
            <p className="font-mono-num text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
              {weeklyMonitor.consistencyPct}%
            </p>
            <p className="text-[10px] text-[#5A6270]">
              {weeklyMonitor.completedWorkouts}/{weeklyMonitor.plannedWorkouts} workouts (avg {weeklyMonitor.avgCompliancePct}% comp.)
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Workout Duration</p>
            <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
              {formatDuration(dailyMonitor.totalDurationSec)}
            </p>
            <p className="text-[10px] text-[#5A6270]">Today logged</p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Est. Burn Today</p>
            <p className="font-mono-num text-lg font-extrabold text-orange-600 dark:text-orange-400">
              ~{todayCardioCal + dailyMonitor.estimatedCalories} kcal
            </p>
            <p className="text-[10px] text-[#5A6270]">Cardio + training est.</p>
          </div>
        </div>
      </section>

      {/* BODY GARAGE ADAPTIVE AI TRAINER ENTRY CARD */}
      <div className="rounded-2xl bg-orange-600/8 border border-orange-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
            <Brain className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#111318] dark:text-white">
              Muscle Mania · AI Adaptive Personal Trainer
            </h3>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
              Automatic daily workouts, intelligent weight selection, progressive overload, safety swaps, and recovery-driven scheduling.
            </p>
          </div>
        </div>
        <button
          onClick={openBodyGarage}
          className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Open AI Trainer <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* CAREER FITNESS ACADEMY ENTRY CARD */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-600/12 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#111318] dark:text-white">
              Military, Police & Professional Fitness Academy
            </h3>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
              Prepare for Nepal Army, Nepal Police, APF, British Gurkha, Emergency Services, and timed running tests with practice mock exams.
            </p>
          </div>
        </div>
        <button
          onClick={openAcademy}
          className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Open Academy <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 4-COLUMN DAILY KPI STRIP */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          onClick={() => setActiveTab('nutrition')}
          className="text-left rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 hover:border-orange-500/40 transition-colors flex items-center gap-4"
        >
          <ProgressRing
            value={todayFood.calories}
            max={nutritionTargets.calories}
            size={62}
            label={`${Math.round((todayFood.calories / Math.max(1, nutritionTargets.calories)) * 100)}%`}
          />
          <div className="min-w-0">
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">Calories Today</p>
            <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white">{todayFood.calories}</p>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Target {nutritionTargets.calories} kcal</p>
          </div>
        </button>

        <button
          onClick={() => setActiveTab('nutrition')}
          className="text-left rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 hover:border-orange-500/40 transition-colors flex items-center gap-4"
        >
          <ProgressRing
            value={todayFood.proteinG}
            max={nutritionTargets.proteinG}
            size={62}
            color="#16A34A"
            label={`${Math.round(todayFood.proteinG)}g`}
          />
          <div className="min-w-0">
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">Protein Intake</p>
            <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white">{Math.round(todayFood.proteinG)} g</p>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Target {nutritionTargets.proteinG} g</p>
          </div>
        </button>

        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <ProgressRing
              value={todayWater}
              max={db.settings.waterTargetLiters}
              size={62}
              color="#0EA5E9"
              label={`${todayWater.toFixed(1)}L`}
            />
            <div className="min-w-0">
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">Hydration</p>
              <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white">{todayWater.toFixed(2)} L</p>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Goal {db.settings.waterTargetLiters} L</p>
            </div>
          </div>
          <button
            onClick={() => setWaterForDate(today, todayWater + 0.25)}
            aria-label="Add 250ml water"
            className="min-h-[40px] px-2.5 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 text-xs font-semibold flex items-center gap-1 hover:bg-sky-500/20 shrink-0"
          >
            <Droplets className="w-3.5 h-3.5" />
            +250ml
          </button>
        </div>

        <button
          onClick={() => setActiveTab('progress')}
          className="text-left rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 hover:border-orange-500/40 transition-colors flex items-center gap-4"
        >
          <ProgressRing
            value={todaySteps}
            max={db.settings.stepTargetDaily}
            size={62}
            color="#D97706"
            label={`${Math.round((todaySteps / Math.max(1, db.settings.stepTargetDaily)) * 100)}%`}
          />
          <div className="min-w-0">
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">Cardio & Steps</p>
            <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white">{todaySteps.toLocaleString()}</p>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1">
              <Footprints className="w-3 h-3" /> {todayCardioCal} kcal burned est.
            </p>
          </div>
        </button>
      </section>

      {/* LOWER 2-COLUMN SECTION: Today's Exercise Preview + Weekly Challenges */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E5EA] dark:border-[#222730] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#111318] dark:text-white">Today’s Session Lineup</h2>
              <MetaRow items={[`Day ${nextDay.dayNumber} of ${activeProgram.days.length}`, activeProgram.name]} />
            </div>
            <button
              onClick={() => setActiveTab('workout')}
              className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1 whitespace-nowrap"
            >
              Change split <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
            {nextDay.slots.map((slot, i) => {
              const ex = getExerciseById(slot.exerciseId);
              if (!ex) return null;
              return (
                <div key={slot.exerciseId} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="font-mono-num text-xs font-bold text-[#5A6270] dark:text-[#949BA6] w-5 shrink-0">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111318] dark:text-[#F2F4F7] truncate">{ex.name}</p>
                      <MetaRow items={[ex.primaryMuscle, ex.equipment, `RIR ${slot.intensityRir}`, `${slot.restSec}s rest`]} />
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono-num text-xs font-bold text-[#111318] dark:text-white">
                      {slot.sets} × {slot.reps}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          {/* Weekly Challenges */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111318] dark:text-white">Weekly Targets</h2>
              <button
                onClick={() => setActiveTab('progress')}
                className="text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:text-orange-500 flex items-center gap-1"
              >
                <Award className="w-3.5 h-3.5" /> Badges
              </button>
            </div>
            <div className="space-y-4">
              {weeklyChallenges.map((ch) => {
                const pct = Math.min(100, Math.round((ch.progress / Math.max(1, ch.target)) * 100));
                const done = ch.progress >= ch.target;
                return (
                  <div key={ch.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#111318] dark:text-[#F2F4F7] flex items-center gap-1.5">
                        {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                        {ch.title}
                      </span>
                      <span className="font-mono-num text-[#5A6270] dark:text-[#949BA6]">
                        {ch.progress}/{ch.target} {ch.unit}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-[#222730] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${done ? 'bg-emerald-500' : 'bg-orange-600'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Training Sessions */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-[#111318] dark:text-white">Recent Workouts</h2>
              <TrendingUp className="w-4 h-4 text-[#5A6270] dark:text-[#949BA6]" />
            </div>
            {db.workoutSessions.length === 0 ? (
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">
                No completed workouts logged yet. Tap <strong>Start Workout</strong> above to launch the interactive trainer with animated form guides and rest timers.
              </p>
            ) : (
              <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
                {db.workoutSessions.slice(0, 3).map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate text-[#111318] dark:text-white">{s.title}</p>
                      <MetaRow items={[s.finishedAt.slice(0, 10), `${s.totalSets} sets`, `${Math.round(s.durationSec / 60)} min`]} />
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-orange-600 dark:text-orange-400 shrink-0">
                      {Math.round(s.totalVolumeKg)} kg
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
