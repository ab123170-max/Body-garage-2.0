import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cog,
  Dumbbell,
  Edit3,
  History,
  Play,
  Plus,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getExerciseById } from '../data/exercises';
import { Exercise, ProgramDay, WorkoutSession } from '../types/fitness';
import { formatDuration, formatWeight, shortDateLabel, todayISO } from '../engines/science';
import { getLastSessionSnapshot } from '../engines/workoutMemoryEngine';
import {
  adaptSlotForProfile,
  buildSyncedTrainerDraft,
  formatPreviousRepsList,
  getEffectiveProgram,
  getSyncedDashboardSnapshot,
  getWeeklyVolumeGuard,
  isCardioOrMobilityExercise,
  isCompoundExercise,
  isProgramDayCustomized,
} from '../engines/workoutSyncEngine';
import { sumMacros } from '../engines/nutrition';
import { WorkoutCategoryIcon, resolveCategoryIdFromMuscle } from '../components/visuals/WorkoutCategoryIcon';
import { AnimatedExerciseIcon } from '../components/visuals/AnimatedExerciseIcon';
import { ExerciseHistoryModal } from '../components/memory/ExerciseHistoryModal';
import { PlanDayEditorModal } from '../components/workout/PlanDayEditorModal';
import { CustomRoutineModal } from '../components/workout/CustomRoutineModal';
import { TrainerView } from './TrainerView';
import { WorkoutSubTab, WorkoutView } from './WorkoutView';

type TrainPlanSection = 'today' | 'weekly' | 'program' | 'library' | 'history';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function TrainPlanView() {
  const {
    db,
    nutritionTargets,
    trainerDraft,
    launchTrainerWithWorkout,
    openAcademyRequest,
    openBodyGarageRequest,
    openBodyGarage,
    openAcademy,
    setActiveTab,
    updateSettings,
  } = useApp();

  const [section, setSection] = useState<TrainPlanSection>('today');
  const [programSubTab, setProgramSubTab] = useState<WorkoutSubTab>('programs');
  const [liveSessionOpen, setLiveSessionOpen] = useState(false);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [historyExercise, setHistoryExercise] = useState<Exercise | null>(null);
  const [editingDay, setEditingDay] = useState<{ programId: string; dayId: string } | null>(null);
  const [showCustomRoutine, setShowCustomRoutine] = useState(false);

  // Route incoming workout deep-links seamlessly into the unified workspace
  useEffect(() => {
    const applyDeepLink = () => {
      try {
        if (sessionStorage.getItem('mm_open_equipment_tab') === '1') {
          sessionStorage.removeItem('mm_open_equipment_tab');
          setSection('program');
          setProgramSubTab('equipment');
          return;
        }
        const req = sessionStorage.getItem('mm_open_workout_subtab') as WorkoutSubTab | null;
        if (!req) return;
        sessionStorage.removeItem('mm_open_workout_subtab');
        if (req === 'library') {
          setSection('library');
        } else {
          setSection('program');
          setProgramSubTab(req);
        }
      } catch {
        // ignore
      }
    };
    applyDeepLink();
    window.addEventListener('mm:workout-subtab', applyDeepLink);
    return () => window.removeEventListener('mm:workout-subtab', applyDeepLink);
  }, []);

  // Automatically open the live Trainer view whenever a workout draft is launched
  useEffect(() => {
    if (trainerDraft || openBodyGarageRequest) {
      setLiveSessionOpen(true);
    }
  }, [trainerDraft, openBodyGarageRequest]);

  useEffect(() => {
    if (openAcademyRequest) {
      setLiveSessionOpen(false);
      setSection('program');
      setProgramSubTab('academy');
    }
  }, [openAcademyRequest]);

  const synced = useMemo(() => getSyncedDashboardSnapshot(db), [db]);
  const activeProgram = synced.activeProgram;
  const todayDay = synced.todayDay;
  const today = todayISO();
  const volumeGuard = useMemo(() => getWeeklyVolumeGuard(db), [db]);
  const todayFood = useMemo(
    () => sumMacros(db.foodLogs.filter((f) => f.date === today)),
    [db.foodLogs, today]
  );
  const todaySteps = useMemo(
    () => db.activityRecords.filter((a) => a.date === today).reduce((sum, a) => sum + (a.steps || 0), 0),
    [db.activityRecords, today]
  );
  const remainingKg = Math.max(0, Number((db.profile.currentWeightKg - db.profile.targetWeightKg).toFixed(1)));

  // Map Monday–Sunday cleanly to the active program's training days & recovery day
  const weeklyPlan = useMemo(() => {
    const isExactWeek = activeProgram.days.length === 7;
    const trainingDays = activeProgram.days.filter((d) => !d.isRecovery);
    const totalPerWeek = Math.max(1, Math.min(7, trainingDays.length));
    const spreadIndices =
      totalPerWeek === 7
        ? [0, 1, 2, 3, 4, 5, 6]
        : totalPerWeek === 6
        ? [0, 1, 2, 3, 4, 5]
        : totalPerWeek === 5
        ? [0, 1, 2, 4, 5]
        : totalPerWeek === 4
        ? [0, 1, 3, 4]
        : totalPerWeek === 3
        ? [0, 2, 4]
        : totalPerWeek === 2
        ? [0, 3]
        : [0];

    const todayJs = new Date().getDay(); // 0=Sun..6=Sat
    const todayMonIdx = todayJs === 0 ? 6 : todayJs - 1;
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - todayMonIdx);

    return WEEKDAYS.map((label, weekIdx) => {
      const slotPos = spreadIndices.indexOf(weekIdx);
      const dayDate = new Date(startOfWeek);
      dayDate.setDate(startOfWeek.getDate() + weekIdx);
      const iso = dayDate.toISOString().slice(0, 10);
      const planDay: ProgramDay | null = isExactWeek
        ? activeProgram.days[weekIdx] || null
        : slotPos >= 0
        ? trainingDays[slotPos] || null
        : null;
      const doneSession = db.workoutSessions.find(
        (s) => (s.finishedAt || s.startedAt || '').slice(0, 10) === iso
      );
      return {
        label,
        weekIdx,
        iso,
        isToday: weekIdx === todayMonIdx,
        planDay,
        doneSession,
        planDayIndex: planDay ? activeProgram.days.findIndex((d) => d.id === planDay.id) : -1,
      };
    });
  }, [activeProgram, db.workoutSessions]);

  const startDay = (day: ProgramDay, dayIdx?: number) => {
    if (typeof dayIdx === 'number' && dayIdx >= 0) {
      updateSettings({ activeProgramDayIndex: dayIdx });
    }
    setLiveSessionOpen(true);
    launchTrainerWithWorkout(buildSyncedTrainerDraft(activeProgram, day, db.profile));
  };

  // When a live workout session is running (or requested), render the clean focused TrainerView
  if (liveSessionOpen) {
    return (
      <div className="space-y-3">
        <button
          onClick={() => setLiveSessionOpen(false)}
          className="min-h-[38px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-white dark:bg-[#13161B] text-xs font-semibold text-[#111318] dark:text-white hover:border-orange-500/40"
        >
          ← Back to Train &amp; Plan
        </button>
        <TrainerView />
      </div>
    );
  }

  const tabs: { id: TrainPlanSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'today', label: 'Today', icon: Play },
    { id: 'weekly', label: 'Weekly', icon: CalendarDays },
    { id: 'program', label: 'Program', icon: Dumbbell },
    { id: 'library', label: 'Library', icon: BookOpen },
    { id: 'history', label: 'History', icon: History },
  ];

  const todayMuscleCategory = resolveCategoryIdFromMuscle(todayDay?.focusMuscles?.[0] || 'Full Body');
  const todayHasDraft = Boolean(db.activeWorkoutDraft && Object.keys(db.activeWorkoutDraft.setsByEx || {}).length > 0);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Unified Header + Section Switcher */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#111318] dark:text-white leading-none">
              Train &amp; Plan
            </h1>
            <p className="text-xs sm:text-sm text-[#5A6270] dark:text-[#949BA6] mt-1">
              One place to plan, start, log, and review every workout.
            </p>
          </div>
          <button
            onClick={() => setShowCustomRoutine(true)}
            className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/40 text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-orange-500" />
            New Routine
          </button>
        </div>

        <nav
          aria-label="Train and Plan sections"
          className="scroll-rail flex items-center gap-1 p-1 rounded-xl bg-[#EBECEF] dark:bg-[#14181F] border border-[#E2E5EA] dark:border-[#222730]"
        >
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = section === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setSection(t.id)}
                className={`flex-1 min-w-[72px] min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                    : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-orange-500' : ''}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* A. TODAY'S WORKOUT */}
      {section === 'today' && todayDay && (
        <div className="space-y-4">
          <section
            className={`rounded-2xl border p-4 sm:p-6 space-y-4 text-white ${
              synced.isTodayCompleted
                ? 'bg-gradient-to-br from-[#0F1B16] to-[#13181D] border-emerald-500/35'
                : 'bg-gradient-to-br from-[#181B22] via-[#14171D] to-[#1E140F] border-orange-500/30'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <p className={`text-xs font-semibold ${synced.isTodayCompleted ? 'text-emerald-300' : 'text-orange-300'}`}>
                  {synced.isTodayCompleted
                    ? "Completed Today"
                    : todayHasDraft
                    ? 'Workout In Progress'
                    : `Today's Workout · Day ${todayDay.dayNumber}`}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold leading-tight text-balance">
                  {todayDay.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 tabular-nums">
                  {todayDay.focusMuscles.slice(0, 3).join(', ')} · {todayDay.slots.length} exercises · ~{todayDay.estimatedMinutes} min
                </p>
              </div>
              <div className="shrink-0 rounded-2xl bg-black/35 border border-white/10 p-1.5">
                <WorkoutCategoryIcon
                  categoryId={todayMuscleCategory}
                  size="lg"
                  animated={!synced.isTodayCompleted}
                  active={!synced.isTodayCompleted}
                />
              </div>
            </div>

            <button
              onClick={() => (todayHasDraft ? openBodyGarage() : startDay(todayDay))}
              className={`w-full min-h-[52px] rounded-xl text-white text-sm sm:text-base font-extrabold tracking-wide flex items-center justify-center gap-2 transition-colors ${
                synced.isTodayCompleted
                  ? 'bg-emerald-600 hover:bg-emerald-500'
                  : todayDay.isRecovery
                  ? 'bg-sky-600 hover:bg-sky-500'
                  : 'bg-orange-600 hover:bg-orange-500'
              }`}
            >
              <Play className="w-5 h-5 fill-current" />
              {todayHasDraft
                ? 'RESUME TRAINING'
                : synced.isTodayCompleted
                ? 'TRAIN AGAIN'
                : todayDay.isRecovery
                ? 'START MOBILITY & WALK'
                : 'START TRAINING'}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setEditingDay({ programId: activeProgram.id, dayId: todayDay.id })}
                className="min-h-[42px] rounded-xl bg-white/10 hover:bg-white/18 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit Today
              </button>
              <button
                onClick={() => {
                  setSection('program');
                  setProgramSubTab('equipment');
                }}
                className="min-h-[42px] rounded-xl bg-white/10 hover:bg-white/18 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Cog className="w-3.5 h-3.5" /> Machines Needed
              </button>
            </div>
          </section>

          {/* Fat-Loss Transformation Strip (Links Nutrition, Steps, Weight & Recovery Guard) */}
          <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3.5 sm:p-4 space-y-2.5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <button
                onClick={() => setActiveTab('progress')}
                className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/40 border border-transparent p-2.5 transition-colors min-w-0"
              >
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Weight Goal</p>
                <p className="font-mono-num text-xs sm:text-sm font-bold text-[#111318] dark:text-white truncate">
                  {db.profile.currentWeightKg} → {db.profile.targetWeightKg} kg
                </p>
                <p className="text-[10px] text-orange-600 dark:text-orange-400 font-semibold truncate">
                  {remainingKg > 0 ? `${remainingKg} kg left` : 'At target'}
                </p>
              </button>
              <button
                onClick={() => setActiveTab('nutrition')}
                className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-emerald-500/40 border border-transparent p-2.5 transition-colors min-w-0"
              >
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Calories</p>
                <p className="font-mono-num text-xs sm:text-sm font-bold text-[#111318] dark:text-white truncate">
                  {todayFood.calories}/{nutritionTargets.calories}
                </p>
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                  {Math.round(todayFood.proteinG)}g/{nutritionTargets.proteinG}g prot
                </p>
              </button>
              <button
                onClick={() => setActiveTab('progress')}
                className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-sky-500/40 border border-transparent p-2.5 transition-colors min-w-0"
              >
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Steps Today</p>
                <p className="font-mono-num text-xs sm:text-sm font-bold text-[#111318] dark:text-white truncate">
                  {todaySteps.toLocaleString()}
                </p>
                <p className="text-[10px] text-sky-600 dark:text-sky-400 font-semibold truncate">
                  Goal {db.settings.stepTargetDaily.toLocaleString()}
                </p>
              </button>
            </div>
            <div
              className={`rounded-xl px-3 py-2 text-[11px] flex items-center justify-between gap-2 ${
                volumeGuard.status === 'high'
                  ? 'bg-amber-500/12 text-amber-800 dark:text-amber-200'
                  : volumeGuard.status === 'caution'
                  ? 'bg-orange-500/10 text-orange-800 dark:text-orange-200'
                  : 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              <span className="truncate">
                <strong>{volumeGuard.headline}:</strong> {volumeGuard.detail}
              </span>
            </div>
          </section>

          {/* Planned Exercise Order + Smart Memory Preview */}
          <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E5EA] dark:border-[#1E232B] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                  Planned Exercise Order
                </h3>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                  Auto-loaded into live training when you tap Start Training
                </p>
              </div>
              {isProgramDayCustomized(activeProgram.id, todayDay.id, db.customProgramDays) && (
                <span className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                  Customized
                </span>
              )}
            </div>

            <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
              {todayDay.slots.map((rawSlot, idx) => {
                const ex = getExerciseById(rawSlot.exerciseId);
                if (!ex) return null;
                const slot = adaptSlotForProfile(rawSlot, db.profile);
                const lastSnap = getLastSessionSnapshot(ex.id, db.workoutSessions);
                const moveLabel = isCardioOrMobilityExercise(ex)
                  ? 'Cardio / Mobility'
                  : isCompoundExercise(ex)
                  ? 'Compound'
                  : 'Isolation';
                return (
                  <div
                    key={slot.exerciseId}
                    className="px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <AnimatedExerciseIcon exercise={ex} size="md" animated={idx === 0} active={idx === 0} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-[#111318] dark:text-white truncate">
                          {idx + 1}. {ex.name}
                        </p>
                        <p className="text-xs text-[#5A6270] dark:text-[#949BA6] font-mono-num">
                          {slot.sets} sets × {slot.reps} · {slot.restSec > 0 ? `${slot.restSec}s rest` : 'Steady pace'} · {moveLabel}
                        </p>
                        <p className="text-[11px] text-orange-600 dark:text-orange-400 truncate mt-0.5">
                          {lastSnap
                            ? `Previous: ${formatWeight(lastSnap.topWeightKg, db.settings.units)} × ${lastSnap.repsAtTopWeight} reps · ${lastSnap.setsCompleted} sets`
                            : 'First session — record baseline today'}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => setHistoryExercise(ex)}
                      aria-label={`View ${ex.name} history`}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-[#F5F6F8] dark:bg-[#1A2029] hover:bg-orange-600 text-[#5A6270] dark:text-slate-300 hover:text-white flex items-center justify-center shrink-0 transition-colors"
                    >
                      <History className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* B. MY WEEKLY PLAN (Monday – Sunday) */}
      {section === 'weekly' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#111318] dark:text-white">
                My Weekly Plan
              </h2>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                Active split: {activeProgram.name}
              </p>
            </div>
            <button
              onClick={() => {
                setSection('program');
                setProgramSubTab('programs');
              }}
              className="min-h-[38px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold text-[#111318] dark:text-white hover:border-orange-500/40"
            >
              Change Split
            </button>
          </div>

          <div className="space-y-2.5">
            {weeklyPlan.map((wd) => {
              const isRest = !wd.planDay || Boolean(wd.planDay.isRecovery);
              const categoryId = wd.planDay && !wd.planDay.isRecovery
                ? resolveCategoryIdFromMuscle(wd.planDay.focusMuscles[0] || 'Full Body')
                : 'stretching_mobility';
              return (
                <div
                  key={wd.label}
                  className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    wd.isToday
                      ? 'bg-orange-600/[0.06] border-orange-500/45'
                      : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 text-center shrink-0">
                      <p className={`text-xs font-extrabold ${wd.isToday ? 'text-orange-600 dark:text-orange-400' : 'text-[#5A6270] dark:text-[#949BA6]'}`}>
                        {wd.label}
                      </p>
                      <p className="font-mono-num text-[10px] text-[#5A6270] dark:text-[#949BA6]">
                        {wd.iso.slice(5)}
                      </p>
                    </div>
                    <WorkoutCategoryIcon categoryId={categoryId} size="sm" animated={!isRest && wd.isToday} active={wd.isToday} />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5 truncate">
                        <span className="truncate">{wd.planDay ? wd.planDay.title : 'Rest & Recovery Day'}</span>
                        {wd.doneSession && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                      </p>
                      <p className="text-xs text-[#5A6270] dark:text-[#949BA6] truncate">
                        {isRest
                          ? 'Mobility, easy incline walk, hydration & weekly weigh-in'
                          : `${wd.planDay?.focusMuscles.slice(0, 3).join(', ')} · ${wd.planDay?.slots.length} ex · ~${wd.planDay?.estimatedMinutes} min`}
                      </p>
                    </div>
                  </div>

                  {wd.planDay && (
                    <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                      <button
                        onClick={() => setEditingDay({ programId: activeProgram.id, dayId: wd.planDay!.id })}
                        className="min-h-[38px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#2A313D] text-xs font-semibold text-[#111318] dark:text-white hover:border-orange-500/40"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => startDay(wd.planDay!, wd.planDayIndex)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" /> Start
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* C. MY TRAINING PROGRAM */}
      {section === 'program' && (
        <div className="space-y-4">
          <div className="scroll-rail flex items-center gap-1.5">
            {(
              [
                { id: 'programs', label: 'Splits & Plans' },
                { id: 'equipment', label: 'Machines & Equipment' },
                { id: 'adaptive', label: 'AI Adaptive' },
                { id: 'trainers', label: '5 Trainers' },
                { id: 'academy', label: 'Academy' },
              ] as { id: WorkoutSubTab; label: string }[]
            ).map((sub) => (
              <button
                key={sub.id}
                onClick={() => setProgramSubTab(sub.id)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors ${
                  programSubTab === sub.id
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730] text-[#5A6270] dark:text-[#949BA6]'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          <WorkoutView embedded initialSubTab={programSubTab} />

          {/* Quick secondary launch cards */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              onClick={openBodyGarage}
              className="min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] hover:border-orange-500/40 text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-orange-500 shrink-0" />
              <span className="truncate">AI Adaptive Trainer</span>
            </button>
            <button
              onClick={openAcademy}
              className="min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] hover:border-orange-500/40 text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-2"
            >
              <Shield className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="truncate">Fitness Academy</span>
            </button>
          </div>
        </div>
      )}

      {/* D. EXERCISE LIBRARY */}
      {section === 'library' && (
        <WorkoutView embedded initialSubTab="library" />
      )}

      {/* E. TRAINING HISTORY */}
      {section === 'history' && (
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-bold text-[#111318] dark:text-white">
              Training History
            </h2>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
              Saved separately from plans — editing future workouts never changes these logs.
            </p>
          </div>

          {db.workoutSessions.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-6 text-center space-y-2">
              <History className="w-7 h-7 text-orange-500 mx-auto" />
              <p className="text-sm font-bold text-[#111318] dark:text-white">No workouts recorded yet</p>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                Tap Start Training on Today&apos;s Workout to log your first session.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {db.workoutSessions.map((session: WorkoutSession, sIdx: number) => {
                const expanded = expandedSessionId === session.id;
                const skippedCount = session.skippedExerciseIds?.length || 0;
                const prevSessions = db.workoutSessions.slice(sIdx + 1);
                return (
                  <div
                    key={session.id}
                    className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden"
                  >
                    <button
                      onClick={() => setExpandedSessionId(expanded ? null : session.id)}
                      className="w-full p-4 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#171B22] transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#111318] dark:text-white truncate">
                          {session.title}
                        </p>
                        <p className="text-xs text-[#5A6270] dark:text-[#949BA6] font-mono-num mt-0.5">
                          {shortDateLabel(session.finishedAt.slice(0, 10))} · {formatDuration(session.durationSec)} · {session.exercises.length} done
                          {skippedCount > 0 ? ` · ${skippedCount} skipped` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num text-xs font-bold text-orange-600 dark:text-orange-400">
                          {Math.round(session.totalVolumeKg)} kg
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#5A6270] dark:text-[#949BA6] transition-transform ${
                            expanded ? 'rotate-180' : ''
                          }`}
                        />
                      </div>
                    </button>

                    {expanded && (
                      <div className="px-4 pb-4 pt-1 border-t border-[#E2E5EA] dark:border-[#1E232B] space-y-2.5 text-xs">
                        {session.exercises.map((entry) => {
                          const ex = getExerciseById(entry.exerciseId);
                          const completedSets = entry.sets.filter((st) => st.completed);
                          const topWeight = completedSets.reduce((m, s) => Math.max(m, s.weightKg), 0);
                          const prevSnap = getLastSessionSnapshot(entry.exerciseId, prevSessions);
                          return (
                            <div
                              key={entry.exerciseId}
                              className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-[#111318] dark:text-white truncate">
                                  {ex?.name || entry.exerciseId}
                                </p>
                                <p className="font-mono-num text-[11px] text-[#111318] dark:text-slate-200">
                                  Recorded: <strong>{formatWeight(topWeight, db.settings.units)}</strong> · {completedSets.length} sets · Reps: {completedSets.map((s) => s.reps).join(', ')}
                                </p>
                                {prevSnap && (
                                  <p className="font-mono-num text-[10px] text-[#5A6270] dark:text-[#949BA6]">
                                    Previous: {formatWeight(prevSnap.topWeightKg, db.settings.units)} · {prevSnap.setsCompleted} sets · Reps: {formatPreviousRepsList(prevSnap)}
                                  </p>
                                )}
                              </div>
                              {ex && (
                                <button
                                  onClick={() => setHistoryExercise(ex)}
                                  className="min-h-[34px] px-3 rounded-lg border border-[#E2E5EA] dark:border-[#2A313D] text-[11px] font-semibold text-orange-600 dark:text-orange-400 self-start sm:self-center shrink-0"
                                >
                                  Compare
                                </button>
                              )}
                            </div>
                          );
                        })}

                        {session.skippedExerciseIds && session.skippedExerciseIds.length > 0 && (
                          <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                            Skipped: {session.skippedExerciseIds.map((id) => getExerciseById(id)?.name || id).join(', ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <ExerciseHistoryModal
        exercise={historyExercise}
        open={Boolean(historyExercise)}
        onClose={() => setHistoryExercise(null)}
      />

      <PlanDayEditorModal
        open={Boolean(editingDay)}
        onClose={() => setEditingDay(null)}
        programId={editingDay?.programId || activeProgram.id}
        day={
          editingDay
            ? getEffectiveProgram(editingDay.programId, db.customProgramDays).days.find(
                (d) => d.id === editingDay.dayId
              ) || null
            : null
        }
      />

      <CustomRoutineModal
        open={showCustomRoutine}
        onClose={() => setShowCustomRoutine(false)}
      />

      {/* Quiet safety footnote on History/Today */}
      {section === 'today' && synced.lastSession && (
        <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] text-center flex items-center justify-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />
          Last completed: {synced.lastSession.title} ({shortDateLabel(synced.lastSession.finishedAt.slice(0, 10))})
        </p>
      )}
    </div>
  );
}
