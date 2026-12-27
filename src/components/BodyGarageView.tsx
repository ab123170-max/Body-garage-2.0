import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlarmClock,
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  Brain,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  Database,
  Download,
  Flame,
  Info,
  Loader2,
  Minus,
  Play,
  Plus,
  RefreshCw,
  Scan,
  Send,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Timer,
  TrendingUp,
  Video,
  X,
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
import { useApp } from '../context/AppContext';
import {
  ADAPTIVE_PROGRAMS,
  LIMITATION_AVOID_MAP,
  answerTrainerDeterministically,
  buildAdaptiveReport,
  computeMuscleRecoveryMap,
} from '../engines/adaptiveEngine';
import {
  AdaptiveDailyWorkout,
  AdaptiveExercisePrescription,
  AdaptiveLimitation,
  AdaptiveProgramId,
  EquipmentType,
  Exercise,
  ExperienceLevel,
  Gender,
  RecoveryStatusLabel,
} from '../types/fitness';
import { ALL_EQUIPMENT_TYPES, getExerciseById } from '../data/exercises';
import {
  ALL_SUB_MUSCLES,
  computeSubMuscleRecoveryMap,
} from '../engines/muscleIntelligence';
import { computeSmartReminders } from '../engines/smartReminders';
import { formatDuration, formatWeight, lastNDaysISO, shortDateLabel, todayISO } from '../engines/science';
import { playSound, speakCue, triggerHaptic } from '../engines/audio';
import { downloadBackupFile, estimateStorageBytes } from '../storage/database';
import { EmptyState, MetaRow, ModalSheet, ProgressRing } from './ui/Primitives';
import { ExerciseVideoModal } from './ExerciseVideoPlayer';
import { VideoSearchTarget } from '../engines/videoSearch';
import { MentorMarkdown } from './MentorMarkdown';
import { LiveWorkoutAssistant } from './bodygarage/LiveWorkoutAssistant';
import { SubstitutionModal } from './bodygarage/SubstitutionModal';
import { GeminiTrainerDashboard } from './bodygarage/GeminiTrainerDashboard';
import { ExerciseKnowledgeModal } from './bodygarage/ExerciseKnowledgeModal';
import { AthletePerformanceDashboard } from './bodygarage/AthletePerformanceDashboard';
import { MuscleIntelligenceHub } from './bodygarage/MuscleIntelligenceHub';
import { RepTempoCoach } from './bodygarage/RepTempoCoach';
import { GuidedSopHub } from './bodygarage/GuidedSopHub';
import { DailyRoutineAlarmHub } from './bodygarage/DailyRoutineAlarmHub';
import { getBaseDefaultTempo, formatTempoNotation } from '../engines/tempoEngine';
import { SopDeepLinkTab } from '../engines/sopEngine';
import {
  WORKOUT_DAY_PRESETS,
  WorkoutDayPresetId,
  buildSmartWorkoutSequence,
  getStageMeta,
  sequenceExistingWorkout,
} from '../engines/workoutSequenceEngine';
import {
  buildMonitoringPeriodReport,
} from '../engines/workoutMonitoringEngine';

type BodyGarageTab = 'sop' | 'routine' | 'today' | 'tempo' | 'anatomy' | 'calories' | 'gemini' | 'schedule' | 'assessment' | 'reports' | 'coach';

const TABS: { id: BodyGarageTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'sop', label: 'Guide / SOP', icon: Compass },
  { id: 'routine', label: 'Routine & Alarms', icon: AlarmClock },
  { id: 'today', label: "Today's Plan", icon: Play },
  { id: 'tempo', label: 'Rep Tempo', icon: Timer },
  { id: 'anatomy', label: 'Muscle Intelligence', icon: Scan },
  { id: 'calories', label: 'Calories & Performance', icon: Flame },
  { id: 'gemini', label: 'Gemini Trainer', icon: Sparkles },
  { id: 'schedule', label: '7-Day Schedule', icon: CalendarDays },
  { id: 'assessment', label: 'Assessment', icon: ClipboardCheck },
  { id: 'reports', label: 'Reports & Recovery', icon: TrendingUp },
  { id: 'coach', label: 'AI Coach', icon: Brain },
];

const PROGRAM_ORDER: AdaptiveProgramId[] = [
  'aesthetic',
  'fat_loss',
  'muscle_building',
  'strength',
  'nepal_army',
  'nepal_police',
  'calisthenics',
  'general_fitness',
  'beginner_transformation',
  'athletic',
];

function statusBadgeStyle(status: RecoveryStatusLabel): string {
  if (status === 'NEEDS RECOVERY') return 'text-red-600 dark:text-red-400 bg-red-500/12 border-red-500/30';
  if (status === 'MODERATE FATIGUE') return 'text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-500/30';
  return 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 border-emerald-500/30';
}

const LIMITATION_IDS: AdaptiveLimitation[] = [
  'shoulder',
  'lower_back',
  'knee',
  'wrist',
  'elbow',
  'ankle',
];

export function BodyGarageView({ initialTab }: { initialTab?: BodyGarageTab }) {
  const {
    db,
    saveAdaptiveAssessment,
    regenerateAdaptiveSchedule,
    recordExerciseFeedback,
    replaceAdaptiveExercise,
    skipAdaptiveExercise,
    adjustAdaptiveWeight,
    toggleQuickEquipment,
    dismissSmartReminder,
    addAdaptiveCoachMessage,
    clearAdaptiveCoachMessages,
    clearActiveWorkoutDraft,
    markBackupCompleted,
    updateAdaptiveScheduleDay,
    setActiveTab,
    toast,
  } = useApp();

  const [tab, setTab] = useState<BodyGarageTab>(
    initialTab || (db.adaptiveAssessment.completed ? 'today' : 'assessment')
  );
  const [videoTarget, setVideoTarget] = useState<VideoSearchTarget | null>(null);
  const [activeFeedbackEx, setActiveFeedbackEx] = useState<AdaptiveExercisePrescription | null>(null);
  const [expandedWhyId, setExpandedWhyId] = useState<string | null>(null);
  const [liveWorkout, setLiveWorkout] = useState<AdaptiveDailyWorkout | null>(null);
  const [liveCustomDayId, setLiveCustomDayId] = useState<string | undefined>(undefined);
  const [selectedDayId, setSelectedDayId] = useState<WorkoutDayPresetId>('today');
  const [resumingDraft, setResumingDraft] = useState(false);
  const [swapTargetEx, setSwapTargetEx] = useState<Exercise | null>(null);
  const [knowledgeEx, setKnowledgeEx] = useState<{
    exercise: Exercise;
    sets?: number;
    reps?: string;
    restSec?: number;
  } | null>(null);
  const [showQuickEquip, setShowQuickEquip] = useState(false);
  const [tempoExerciseId, setTempoExerciseId] = useState<string>('db_hammer_curl');
  const [sopView, setSopView] = useState<'journey' | 'daily' | 'beginner' | 'dashboard'>('journey');

  const openTempoForExercise = (exerciseId: string) => {
    setTempoExerciseId(exerciseId);
    setTab('tempo');
  };

  const handleSopNavigate = (targetTab: SopDeepLinkTab, exerciseId?: string) => {
    if (targetTab === 'tempo' && exerciseId) {
      setTempoExerciseId(exerciseId);
    }
    setTab(targetTab);
  };

  // Rest timer inside Body Garage feedback modal / bar
  const [restRemaining, setRestRemaining] = useState(0);
  const restWarnedRef = useRef(false);

  // Auto-generate schedule once if empty so user always has an assigned workout
  useEffect(() => {
    if (db.adaptiveSchedule.length === 0) {
      regenerateAdaptiveSchedule(true);
    }
  }, [db.adaptiveSchedule.length, regenerateAdaptiveSchedule]);

  useEffect(() => {
    if (restRemaining <= 0) {
      restWarnedRef.current = false;
      return;
    }
    const id = window.setInterval(() => {
      setRestRemaining((prev) => {
        if (prev === 4 && !restWarnedRef.current) {
          restWarnedRef.current = true;
          playSound('rest_tick', db.settings.soundEnabled);
        }
        if (prev <= 1) {
          playSound('rest_complete', db.settings.soundEnabled);
          triggerHaptic([90, 50, 90], db.settings.vibrationEnabled);
          speakCue('Rest complete. Start your next set.', db.settings.voiceEnabled);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRemaining, db.settings.soundEnabled, db.settings.vibrationEnabled, db.settings.voiceEnabled]);

  const program = ADAPTIVE_PROGRAMS[db.adaptiveAssessment.programId] || ADAPTIVE_PROGRAMS.muscle_building;
  const today = todayISO();
  const scheduledTodayWorkout: AdaptiveDailyWorkout | undefined =
    db.adaptiveSchedule.find((d) => d.date === today) || db.adaptiveSchedule[0];

  const recoveryMap = useMemo(
    () => computeMuscleRecoveryMap(db.workoutSessions, db.exerciseFeedback, db.coreTrainerLogs),
    [db.workoutSessions, db.exerciseFeedback, db.coreTrainerLogs]
  );

  const subMuscleMap = useMemo(
    () =>
      computeSubMuscleRecoveryMap(
        db.workoutSessions,
        db.exerciseFeedback,
        db.coreTrainerLogs,
        db.muscleSoreness
      ),
    [db.workoutSessions, db.exerciseFeedback, db.coreTrainerLogs, db.muscleSoreness]
  );

  const reminders = useMemo(
    () => computeSmartReminders(db, subMuscleMap),
    [db, subMuscleMap]
  );

  const avgRecoveryPct = useMemo(() => {
    const vals = Object.values(subMuscleMap).map((r) => r.recoveryScore);
    return Math.round(vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length));
  }, [subMuscleMap]);

  const todayWorkout: AdaptiveDailyWorkout | undefined = useMemo(() => {
    if (selectedDayId !== 'today') {
      return buildSmartWorkoutSequence(selectedDayId, db, subMuscleMap);
    }
    if (!scheduledTodayWorkout || scheduledTodayWorkout.isRecoveryDay) {
      return scheduledTodayWorkout;
    }
    return sequenceExistingWorkout(scheduledTodayWorkout, db, subMuscleMap);
  }, [selectedDayId, scheduledTodayWorkout, db, subMuscleMap]);

  const startGuidedSession = (workout: AdaptiveDailyWorkout, customDayId?: string) => {
    if (workout.exercises.length === 0) return;
    const activeExercises = workout.exercises.filter((e) => !e.skipped);
    if (activeExercises.length === 0) {
      toast('All exercises are skipped — unskip at least one to start', 'warning');
      return;
    }
    setLiveCustomDayId(customDayId);
    setLiveWorkout(workout);
  };

  if (liveWorkout) {
    return (
      <LiveWorkoutAssistant
        workout={liveWorkout}
        customWorkoutDayId={liveCustomDayId}
        resumeDraft={resumingDraft ? db.activeWorkoutDraft : undefined}
        onExit={() => {
          setLiveWorkout(null);
          setLiveCustomDayId(undefined);
          setResumingDraft(false);
        }}
        onFinished={() => {
          setLiveWorkout(null);
          setLiveCustomDayId(undefined);
          setResumingDraft(false);
          setTab('calories');
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
            Muscle Mania · Adaptive Decision Engine
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111318] dark:text-white">
            AI Personal Trainer
          </h1>
          <MetaRow
            className="mt-1"
            items={[
              program.name,
              `${db.adaptiveAssessment.daysPerWeek} days/wk`,
              `Avg Recovery ${avgRecoveryPct}%`,
              `${db.exerciseFeedback.length} feedback logs`,
            ]}
          />
        </div>
        <button
          onClick={() => regenerateAdaptiveSchedule(false)}
          className="min-h-[42px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-white dark:bg-[#13161B] hover:border-orange-500/45 text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-1.5 self-start md:self-auto whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5 text-orange-500" />
          Recalculate Plan
        </button>
      </div>

      {/* REST TIMER BANNER */}
      {restRemaining > 0 && (
        <div className="rounded-2xl bg-orange-600 text-white p-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs opacity-90">Guided Rest Period</p>
            <p className="font-mono-num text-3xl font-extrabold">{formatDuration(restRemaining)}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setRestRemaining((r) => r + 15)}
              className="min-h-[40px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold"
            >
              +15s
            </button>
            <button
              onClick={() => setRestRemaining(0)}
              className="min-h-[40px] px-4 rounded-xl bg-white text-orange-700 text-xs font-semibold flex items-center gap-1"
            >
              <SkipForward className="w-3.5 h-3.5" /> Ready
            </button>
          </div>
        </div>
      )}

      {/* CRASH-PROOF RESUME INTERRUPTED WORKOUT BANNER */}
      {db.activeWorkoutDraft && (
        <div className="rounded-2xl bg-orange-600/12 border border-orange-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-bold text-[#111318] dark:text-white">
              Interrupted workout saved: {db.activeWorkoutDraft.workoutTitle}
            </p>
            <p className="text-[#5A6270] dark:text-[#C5CBD6] mt-0.5">
              {formatDuration(db.activeWorkoutDraft.elapsedSec)} elapsed · ~{db.activeWorkoutDraft.liveEstimatedCalories} kcal est.
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={() => {
                const draft = db.activeWorkoutDraft;
                const match =
                  draft?.customWorkout ||
                  db.adaptiveSchedule.find((d) => d.date === draft?.workoutDate) ||
                  todayWorkout;
                if (match) {
                  setResumingDraft(true);
                  setLiveCustomDayId(draft?.customWorkoutDayId);
                  setLiveWorkout(match);
                }
              }}
              className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold"
            >
              Resume Workout
            </button>
            <button
              onClick={() => {
                clearActiveWorkoutDraft();
                toast('Draft discarded');
              }}
              className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-white dark:bg-[#13161B] font-semibold"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* SUB-NAV TABS */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730] overflow-x-auto">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                active
                  ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                  : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ================== 1. TODAY'S ADAPTIVE WORKOUT ================== */}
      {tab === 'today' && todayWorkout && (
        <div className="space-y-5">
          {/* Smart In-App Reminders (quiet, max 3) */}
          {reminders.length > 0 && (
            <div className="space-y-2">
              {reminders.map((rem) => {
                const toneCls =
                  rem.tone === 'warning'
                    ? 'bg-amber-500/10 border-amber-500/30'
                    : rem.tone === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : rem.tone === 'accent'
                    ? 'bg-orange-600/8 border-orange-500/25'
                    : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730]';
                return (
                  <div
                    key={rem.id}
                    className={`rounded-xl border px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs ${toneCls}`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Bell className="w-3.5 h-3.5 mt-0.5 shrink-0 text-orange-500" />
                      <div className="min-w-0">
                        <p className="font-bold text-[#111318] dark:text-white">{rem.title}</p>
                        <p className="text-[#5A6270] dark:text-[#949BA6] text-[11px]">{rem.message}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {rem.actionLabel && rem.targetTab && rem.targetTab !== 'today' && (
                        <button
                          onClick={() => setTab(rem.targetTab!)}
                          className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 px-2 py-1 hover:underline"
                        >
                          {rem.actionLabel}
                        </button>
                      )}
                      <button
                        aria-label="Dismiss reminder"
                        onClick={() => dismissSmartReminder(rem.id)}
                        className="p-1 text-[#949BA6] hover:text-[#111318] dark:hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Prompt assessment if never completed */}
          {!db.adaptiveAssessment.completed && (
            <div className="rounded-2xl bg-orange-600/10 border border-orange-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#111318] dark:text-white">Complete your 10-point assessment</h3>
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                  Personalize starting weights, equipment filters, injury swaps, and program logic.
                </p>
              </div>
              <button
                onClick={() => setTab('assessment')}
                className="min-h-[40px] px-4 rounded-xl bg-orange-600 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Open Assessment
              </button>
            </div>
          )}

          {program.officialStandardDisclaimer && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{program.officialStandardDisclaimer}</span>
            </div>
          )}

          {/* Smart Workout Day Selector */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-orange-500" /> Smart Workout Sequence · Pick a Day
              </p>
              <span className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                Auto-ordered: Warm-Up → Primary → Secondary → Isolation → Finisher → Cool-Down
              </span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {WORKOUT_DAY_PRESETS.map((preset) => {
                const active = selectedDayId === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => setSelectedDayId(preset.id)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition-colors ${
                      active
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-[#E5E9F0] hover:border-orange-500/45'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Session Summary Briefing Card */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                  {todayWorkout.isRecoveryDay
                    ? 'Scheduled Recovery'
                    : selectedDayId !== 'today'
                    ? `Smart Ordered · ${todayWorkout.focusLabel}`
                    : `Assigned for ${todayWorkout.date}`}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111318] dark:text-white tracking-tight">
                  {todayWorkout.title}
                </h2>
                <MetaRow
                  items={[
                    todayWorkout.focusLabel,
                    `~${todayWorkout.estimatedMinutes} min`,
                    `${todayWorkout.exercises.length} exercises`,
                    `Status: ${todayWorkout.status}`,
                  ]}
                />
              </div>

              {!todayWorkout.isRecoveryDay && todayWorkout.exercises.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                  <button
                    onClick={() =>
                      startGuidedSession(
                        todayWorkout,
                        selectedDayId !== 'today' ? selectedDayId : undefined
                      )
                    }
                    className="min-h-[48px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold flex items-center gap-2 whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" /> START WORKOUT
                  </button>
                  <button
                    onClick={() => setShowQuickEquip((v) => !v)}
                    className="min-h-[44px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2027]"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-orange-500" /> Equipment
                  </button>
                  <button
                    onClick={() => setTab('coach')}
                    className="min-h-[44px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2027]"
                  >
                    <Brain className="w-4 h-4 text-orange-500" /> Ask Coach
                  </button>
                  <button
                    onClick={() => {
                      setSopView('daily');
                      setTab('sop');
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-orange-500/35 bg-orange-600/8 text-orange-700 dark:text-orange-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-orange-600 hover:text-white transition-colors"
                  >
                    <Compass className="w-4 h-4" /> Daily SOP
                  </button>
                </div>
              )}
            </div>

            {showQuickEquip && (
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 space-y-2">
                <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6]">
                  Quick equipment update — today&apos;s plan adapts immediately:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_EQUIPMENT_TYPES.map((eq) => {
                    const active = db.adaptiveAssessment.availableEquipment.includes(eq);
                    return (
                      <button
                        key={eq}
                        onClick={() => toggleQuickEquipment(eq)}
                        className={`min-h-[36px] px-3 rounded-lg text-[11px] font-semibold border transition-colors ${
                          active
                            ? 'bg-orange-600 text-white border-orange-600'
                            : 'bg-white dark:bg-[#13161B] text-[#5A6270] border-[#E2E5EA] dark:border-[#262C36]'
                        }`}
                      >
                        {eq}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 text-xs text-[#111318] dark:text-[#E5E9F0] leading-relaxed">
              <strong className="text-orange-600 dark:text-orange-400">Coach Briefing: </strong>
              {todayWorkout.coachBriefing}
            </div>

            {todayWorkout.recoveryWarnings.length > 0 && (
              <div className="space-y-1.5">
                {todayWorkout.recoveryWarnings.map((w, i) => (
                  <p
                    key={i}
                    className="text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Exercise Prescriptions List */}
          {todayWorkout.isRecoveryDay ? (
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-6 space-y-2 text-sm">
              <h3 className="font-bold text-[#111318] dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-500" /> Rest & Adaptation Day
              </h3>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">
                Muscle growth and tendon adaptation happen during recovery, not only during lifting. Hit your daily hydration target, walk 20–30 minutes, and sleep 7–9 hours. If you feel fresh and want to preview upcoming sessions, check the 7-Day Schedule tab.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {todayWorkout.exercises.map((ex, idx) => {
                const isExpanded = expandedWhyId === ex.exerciseId;
                const exMeta = getExerciseById(ex.exerciseId);
                const primarySubKey = (ex.targetSubMuscles?.[0] || ex.primaryMuscle) as keyof typeof subMuscleMap;
                const subSnap = subMuscleMap[primarySubKey];
                const actionColor =
                  ex.progressionAction === 'increase_weight'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : ex.progressionAction === 'deload'
                    ? 'text-amber-600 dark:text-amber-400'
                    : ex.progressionAction === 'swapped_safety'
                    ? 'text-sky-600 dark:text-sky-400'
                    : 'text-[#5A6270] dark:text-[#949BA6]';
                const actionLabel =
                  ex.progressionAction === 'increase_weight'
                    ? 'Earned Load Increase'
                    : ex.progressionAction === 'increase_reps'
                    ? 'Double Progression (+Reps)'
                    : ex.progressionAction === 'deload'
                    ? 'Safety / Recovery Deload'
                    : ex.progressionAction === 'hold'
                    ? 'Consolidate Load'
                    : ex.progressionAction === 'swapped_safety'
                    ? 'Smart Substitution'
                    : 'Calibration Baseline';

                return (
                  <article
                    key={ex.exerciseId}
                    className={`rounded-2xl border p-5 space-y-3 transition-colors ${
                      ex.completed
                        ? 'bg-emerald-500/6 border-emerald-500/35'
                        : ex.skipped
                        ? 'bg-[#F5F6F8] dark:bg-[#101318] border-[#E2E5EA] dark:border-[#222730] opacity-70'
                        : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="font-mono-num text-xs font-bold text-[#5A6270] dark:text-[#949BA6] w-6 shrink-0 pt-0.5">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {ex.sequenceStage && (
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                                  getStageMeta(ex.sequenceStage).badgeClass
                                }`}
                              >
                                {getStageMeta(ex.sequenceStage).shortLabel}
                              </span>
                            )}
                            <h3 className={`text-base font-bold text-[#111318] dark:text-white leading-snug ${ex.skipped ? 'line-through' : ''}`}>
                              {ex.exerciseName}
                            </h3>
                            {subSnap && (
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${statusBadgeStyle(subSnap.status)}`}>
                                {subSnap.status}
                              </span>
                            )}
                            {ex.completed && (
                              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Logged
                              </span>
                            )}
                          </div>
                          <MetaRow
                            items={[
                              (ex.targetSubMuscles || [ex.primaryMuscle]).slice(0, 2).join(' / '),
                              ex.equipment,
                              ex.role,
                              `Tempo ${ex.tempo}`,
                              `RIR ${ex.targetRir}`,
                            ]}
                          />
                          <p className={`text-xs font-semibold ${actionColor}`}>
                            {actionLabel}
                            {ex.qualifyingCleanStreak !== undefined && ex.qualifyingCleanStreak > 0 && ex.requiredCleanStreak && (
                              <span className="font-mono-num text-[#5A6270] dark:text-[#949BA6] font-normal">
                                {' '}· Clean streak {ex.qualifyingCleanStreak}/{ex.requiredCleanStreak}
                              </span>
                            )}
                            {ex.replacedFromName && (
                              <span className="text-[#5A6270] dark:text-[#949BA6] font-normal">
                                {' '}· Replaces {ex.replacedFromName}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      {/* Prescribed metrics with quick weight adjust */}
                      <div className="grid grid-cols-3 gap-3 sm:text-right shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-[#E2E5EA] dark:border-[#222730]">
                        <div>
                          <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Weight</p>
                          <div className="flex sm:justify-end items-center gap-1">
                            {ex.equipment !== 'Bodyweight' && ex.equipment !== 'Cardio' && (
                              <button
                                aria-label="Decrease recommended weight"
                                onClick={() => adjustAdaptiveWeight(todayWorkout.date, ex.exerciseId, ex.recommendedWeightKg - 2.5)}
                                className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-[#262C36]"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                            )}
                            <p className="font-mono-num text-sm font-extrabold text-orange-600 dark:text-orange-400">
                              {ex.recommendedWeightKg > 0
                                ? formatWeight(ex.recommendedWeightKg, db.settings.units)
                                : 'BW'}
                            </p>
                            {ex.equipment !== 'Bodyweight' && ex.equipment !== 'Cardio' && (
                              <button
                                aria-label="Increase recommended weight"
                                onClick={() => adjustAdaptiveWeight(todayWorkout.date, ex.exerciseId, ex.recommendedWeightKg + 2.5)}
                                className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-[#262C36]"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Sets × Reps</p>
                          <p className="font-mono-num text-sm font-bold text-[#111318] dark:text-white">
                            {ex.sets}×{ex.repRange}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Rest</p>
                          <p className="font-mono-num text-sm font-bold text-[#111318] dark:text-white">
                            {ex.restSec}s
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Previous session & next progression target */}
                    <div className="sm:ml-9 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] px-3 py-2">
                      <p className="text-[#5A6270] dark:text-[#949BA6]">
                        <strong className="text-[#111318] dark:text-white">Previous: </strong>
                        {ex.previousSessionSummary || 'No prior record logged.'}
                      </p>
                      <p className="text-[#5A6270] dark:text-[#949BA6]">
                        <strong className="text-orange-600 dark:text-orange-400">Next Target: </strong>
                        {ex.nextTargetLabel || `${ex.sets}×${ex.repRange}`}
                      </p>
                    </div>

                    {/* Transparent explanation */}
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed sm:pl-9">
                      {ex.progressionReason}
                    </p>

                    {isExpanded && (
                      <div className="sm:ml-9 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 space-y-2 text-xs">
                        <p className="font-semibold text-[#111318] dark:text-white">Pre-Start Instructions & Basis</p>
                        <p className="text-[#5A6270] dark:text-[#949BA6]">
                          <strong className="text-[#111318] dark:text-white">Load basis:</strong> {ex.startingWeightBasis}
                        </p>
                        <ul className="space-y-1 list-disc list-inside text-[#5A6270] dark:text-[#949BA6]">
                          {ex.preStartCues.map((cue, cIdx) => (
                            <li key={cIdx}>{cue}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Action bar */}
                    <div className="flex flex-wrap items-center gap-2 sm:pl-9 pt-1">
                      <button
                        onClick={() => setActiveFeedbackEx(ex)}
                        className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" /> Log Sets & Feedback
                      </button>
                      {exMeta && (
                        <button
                          onClick={() => setSwapTargetEx(exMeta)}
                          className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2027]"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5 text-orange-500" /> Replace
                        </button>
                      )}
                      <button
                        onClick={() => skipAdaptiveExercise(todayWorkout.date, ex.exerciseId)}
                        className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2027]"
                      >
                        <SkipForward className="w-3.5 h-3.5" /> {ex.skipped ? 'Unskip' : 'Skip'}
                      </button>
                      <button
                        onClick={() => setRestRemaining(ex.restSec)}
                        className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2027]"
                      >
                        <Clock className="w-3.5 h-3.5 text-orange-500" /> {ex.restSec}s Rest
                      </button>
                      <button
                        onClick={() => openTempoForExercise(ex.exerciseId)}
                        className="min-h-[40px] px-3 rounded-xl border border-orange-500/35 bg-orange-600/8 text-orange-700 dark:text-orange-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-orange-600 hover:text-white transition-colors"
                      >
                        <Timer className="w-3.5 h-3.5" />
                        Tempo {exMeta ? formatTempoNotation(getBaseDefaultTempo(exMeta)) : ex.tempo}
                      </button>
                      {exMeta && (
                        <button
                          onClick={() =>
                            setKnowledgeEx({
                              exercise: exMeta,
                              sets: ex.sets,
                              reps: ex.repRange,
                              restSec: ex.restSec,
                            })
                          }
                          className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2027]"
                        >
                          <Info className="w-3.5 h-3.5 text-orange-500" /> Guide
                        </button>
                      )}
                      <button
                        onClick={() =>
                          setVideoTarget({
                            exerciseName: ex.exerciseName,
                            muscleGroup: ex.primaryMuscle,
                            equipment: ex.equipment,
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2027]"
                      >
                        <Video className="w-3.5 h-3.5 text-orange-500" /> Video
                      </button>
                      <button
                        onClick={() => setExpandedWhyId(isExpanded ? null : ex.exerciseId)}
                        className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:text-orange-500"
                      >
                        {isExpanded ? 'Hide cues' : 'Why this load & cues'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================== 2. AUTOMATIC 7-DAY SCHEDULE ================== */}
      {tab === 'schedule' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6270] dark:text-[#949BA6]">
            <p className="max-w-2xl">
              Automatically organized by muscle group, exercise order (warm-up → compounds → isolation → cool-down), recovery windows, and equipment. Swap any day below without losing workout history.
            </p>
            <button
              onClick={() => setTab('routine')}
              className="min-h-[34px] px-3 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] font-semibold text-[#111318] dark:text-white flex items-center gap-1.5"
            >
              <AlarmClock className="w-3.5 h-3.5 text-orange-500" />
              Daily Food &amp; Water Schedule
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {db.adaptiveSchedule.map((day) => {
              const isToday = day.date === today;
              return (
                <div
                  key={day.id}
                  className={`rounded-2xl border p-5 space-y-3 ${
                    isToday
                      ? 'border-orange-500 bg-white dark:bg-[#13161B]'
                      : day.isRecoveryDay
                      ? 'bg-[#F5F6F8] dark:bg-[#101318] border-[#E2E5EA] dark:border-[#222730]'
                      : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono-num text-[11px] font-bold text-orange-600 dark:text-orange-400">
                        {day.date} {isToday ? '· TODAY' : ''}
                      </p>
                      <h3 className="text-sm font-bold text-[#111318] dark:text-white mt-0.5 truncate">{day.title}</h3>
                      <MetaRow items={[day.focusLabel, `~${day.estimatedMinutes} min`, day.status]} />
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        aria-label={`Change workout plan for ${day.date}`}
                        defaultValue=""
                        onChange={(e) => {
                          const val = e.target.value as Exclude<WorkoutDayPresetId, 'today'> | 'recovery' | '';
                          if (!val) return;
                          updateAdaptiveScheduleDay(day.date, val);
                          e.target.value = '';
                        }}
                        className="min-h-[34px] px-2 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold"
                      >
                        <option value="">Change Day…</option>
                        <option value="recovery">Recovery Day</option>
                        {WORKOUT_DAY_PRESETS.filter((p) => p.id !== 'today').map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      {!day.isRecoveryDay && day.exercises.length > 0 && (
                        <button
                          onClick={() => startGuidedSession(day)}
                          className="min-h-[34px] px-3 rounded-lg bg-orange-600/12 text-orange-700 dark:text-orange-300 hover:bg-orange-600 hover:text-white text-[11px] font-semibold whitespace-nowrap shrink-0"
                        >
                          Train
                        </button>
                      )}
                    </div>
                  </div>

                  {day.exercises.length > 0 ? (
                    <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B] text-xs">
                      {day.exercises.map((ex) => (
                        <div key={ex.exerciseId} className="py-2 flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-[#111318] dark:text-[#E5E9F0]">
                            {ex.exerciseName}
                            {ex.replacedFromName && (
                              <span className="text-sky-600 dark:text-sky-400 ml-1" title={`Replaced ${ex.replacedFromName}`}>
                                <ArrowLeftRight className="w-3 h-3 inline" />
                              </span>
                            )}
                          </span>
                          <span className="font-mono-num text-[#5A6270] dark:text-[#949BA6] shrink-0">
                            {ex.recommendedWeightKg > 0 ? `${ex.recommendedWeightKg}kg · ` : ''}
                            {ex.sets}×{ex.repRange}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">
                      {day.coachBriefing}
                    </p>
                  )}

                  <div className="pt-2 border-t border-[#E2E5EA] dark:border-[#1E232B] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                    <span>
                      Water Goal: <strong className="text-sky-600 dark:text-sky-400">{db.settings.waterTargetLiters.toFixed(1)} L</strong>
                    </span>
                    <span>
                      Diet Plan: <strong className="capitalize">{db.profile.dietPreference.replace('_', ' ')}</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================== 3. 10-POINT ASSESSMENT ================== */}
      {tab === 'assessment' && (
        <AssessmentPanel
          dbProfile={db.profile}
          assessment={db.adaptiveAssessment}
          onSave={(patch, profilePatch) => {
            saveAdaptiveAssessment(patch, profilePatch);
            setTab('today');
          }}
        />
      )}

      {/* ================== 4. REPORTS, RECOVERY & DB INSPECTOR ================== */}
      {tab === 'reports' && (
        <ReportsAndRecoveryPanel
          recoveryMap={recoveryMap}
          subMuscleMap={subMuscleMap}
          onExportBackup={() => {
            downloadBackupFile(db);
            markBackupCompleted();
          }}
        />
      )}

      {/* ================== 5. INTERACTIVE AI COACH ================== */}
      {tab === 'coach' && (
        <AdaptiveCoachPanel
          onClear={() => {
            clearAdaptiveCoachMessages();
            toast('Conversation cleared');
          }}
          onAddMessage={addAdaptiveCoachMessage}
        />
      )}

      {/* ================== 6. GEMINI AI TRAINER DASHBOARD ================== */}
      {tab === 'gemini' && (
        <GeminiTrainerDashboard onStartWorkout={startGuidedSession} />
      )}

      {/* ================== 7. SMART CALORIES, RUNNING & PERFORMANCE ================== */}
      {tab === 'calories' && <AthletePerformanceDashboard />}

      {/* ================== 8. AI MUSCLE INTELLIGENCE, IMPACT & CALIBRATION ================== */}
      {tab === 'anatomy' && (
        <MuscleIntelligenceHub onOpenTempoCoach={openTempoForExercise} />
      )}

      {/* ================== 9. AI REP TEMPO & MOVEMENT SPEED COACH ================== */}
      {tab === 'tempo' && (
        <RepTempoCoach initialExerciseId={tempoExerciseId} />
      )}

      {/* ================== 10. GUIDED USER STANDARD OPERATING PROCEDURE (SOP) ================== */}
      {tab === 'sop' && (
        <GuidedSopHub onNavigateTab={handleSopNavigate} initialView={sopView} />
      )}

      {/* ================== 11. DAILY ROUTINE, FOOD, WATER & ALARM AUTOMATION ================== */}
      {tab === 'routine' && (
        <DailyRoutineAlarmHub
          onOpenWorkout={() => setTab('today')}
          onOpenNutrition={() => setActiveTab('nutrition')}
        />
      )}

      {/* SMART SUBSTITUTION MODAL */}
      <SubstitutionModal
        open={Boolean(swapTargetEx)}
        exercise={swapTargetEx}
        availableEquipment={db.adaptiveAssessment.availableEquipment}
        limitations={db.adaptiveAssessment.limitations}
        experience={db.profile.experience}
        onClose={() => setSwapTargetEx(null)}
        onSelect={(newEx, reason, remember) => {
          if (swapTargetEx && todayWorkout) {
            replaceAdaptiveExercise(todayWorkout.date, swapTargetEx.id, newEx.id, reason, remember);
          }
          setSwapTargetEx(null);
        }}
      />

      {/* POST-EXERCISE FEEDBACK MODAL */}
      <ExerciseFeedbackModal
        exercise={activeFeedbackEx}
        units={db.settings.units}
        onClose={() => setActiveFeedbackEx(null)}
        onSubmit={(payload) => {
          if (!activeFeedbackEx) return;
          const saved = recordExerciseFeedback({
            date: today,
            exerciseId: activeFeedbackEx.exerciseId,
            exerciseName: activeFeedbackEx.exerciseName,
            prescribedWeightKg: activeFeedbackEx.recommendedWeightKg,
            actualWeightKg: payload.actualWeightKg,
            prescribedReps: activeFeedbackEx.repRange,
            completedReps: payload.completedReps,
            completedSets: payload.completedSets,
            difficultyRating: payload.difficultyRating,
            techniqueClean: payload.techniqueClean,
            painReported: payload.painReported,
            painLocation: payload.painLocation || undefined,
            recoveryRating: payload.recoveryRating,
            notes: payload.notes || undefined,
          });
          if (saved) {
            setRestRemaining(activeFeedbackEx.restSec);
          }
          setActiveFeedbackEx(null);
        }}
      />

      <ExerciseKnowledgeModal
        open={Boolean(knowledgeEx)}
        exercise={knowledgeEx?.exercise || null}
        prescribedSets={knowledgeEx?.sets}
        prescribedReps={knowledgeEx?.reps}
        prescribedRestSec={knowledgeEx?.restSec}
        onClose={() => setKnowledgeEx(null)}
        onOpenVideo={(ex) => {
          setKnowledgeEx(null);
          setVideoTarget({
            exerciseName: ex.name,
            muscleGroup: ex.primaryMuscle,
            equipment: ex.equipment,
          });
        }}
        onSelectAlternative={(alt) =>
          setKnowledgeEx({
            exercise: alt,
            sets: alt.defaultSets,
            reps: alt.defaultReps,
            restSec: alt.defaultRestSec,
          })
        }
      />

      <ExerciseVideoModal
        open={Boolean(videoTarget)}
        onClose={() => setVideoTarget(null)}
        target={videoTarget}
        autoPlayFirst
      />
    </div>
  );
}

/* ============================================================================
 * SUB-COMPONENT: 10-POINT INITIAL FITNESS ASSESSMENT
 * ============================================================================ */

function AssessmentPanel({
  dbProfile,
  assessment,
  onSave,
}: {
  dbProfile: ReturnType<typeof useApp>['db']['profile'];
  assessment: ReturnType<typeof useApp>['db']['adaptiveAssessment'];
  onSave: (
    patch: Partial<ReturnType<typeof useApp>['db']['adaptiveAssessment']>,
    profilePatch?: Partial<ReturnType<typeof useApp>['db']['profile']>
  ) => void;
}) {
  const [age, setAge] = useState(dbProfile.age);
  const [gender, setGender] = useState<Gender>(dbProfile.gender);
  const [heightCm, setHeightCm] = useState(dbProfile.heightCm);
  const [weightKg, setWeightKg] = useState(dbProfile.currentWeightKg);
  const [experience, setExperience] = useState<ExperienceLevel>(dbProfile.experience);
  const [programId, setProgramId] = useState<AdaptiveProgramId>(assessment.programId);
  const [equipment, setEquipment] = useState<EquipmentType[]>(assessment.availableEquipment);
  const [daysPerWeek, setDaysPerWeek] = useState(assessment.daysPerWeek);
  const [minutesPerSession, setMinutesPerSession] = useState(assessment.minutesPerSession);
  const [limitations, setLimitations] = useState<AdaptiveLimitation[]>(assessment.limitations);
  const [limitationNotes, setLimitationNotes] = useState(assessment.limitationNotes);
  const [strength, setStrength] = useState(assessment.strength);

  const toggleEquip = (eq: EquipmentType) => {
    setEquipment((prev) => (prev.includes(eq) ? prev.filter((x) => x !== eq) : [...prev, eq]));
  };

  const toggleLimitation = (lim: AdaptiveLimitation) => {
    setLimitations((prev) => (prev.includes(lim) ? prev.filter((x) => x !== lim) : [...prev, lim]));
  };

  return (
    <div className="space-y-5">
      {/* 1. Demographics & Experience */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <h2 className="text-base font-bold text-[#111318] dark:text-white">
          1. Trainee Profile & Experience
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
            Age
            <input
              type="number"
              min={14}
              max={85}
              value={age}
              onChange={(e) => setAge(Math.max(14, Number(e.target.value) || 20))}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
            />
          </label>
          <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
            Gender
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender)}
              className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-semibold text-[#111318] dark:text-white"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
            Height (cm)
            <input
              type="number"
              min={120}
              max={240}
              value={heightCm}
              onChange={(e) => setHeightCm(Math.max(120, Number(e.target.value) || 170))}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
            />
          </label>
          <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
            Weight (kg)
            <input
              type="number"
              min={35}
              max={250}
              value={weightKg}
              onChange={(e) => setWeightKg(Math.max(35, Number(e.target.value) || 70))}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
            />
          </label>
          <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6] col-span-2 sm:col-span-1">
            Experience
            <select
              value={experience}
              onChange={(e) => setExperience(e.target.value as ExperienceLevel)}
              className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-semibold text-[#111318] dark:text-white"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </label>
        </div>
      </div>

      {/* 2. Personalized Training Program (10 distinct logics) */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <h2 className="text-base font-bold text-[#111318] dark:text-white">
          2. Choose Your Training Program (10 Specialized Logics)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {PROGRAM_ORDER.map((id) => {
            const p = ADAPTIVE_PROGRAMS[id];
            const selected = programId === id;
            return (
              <button
                key={id}
                onClick={() => setProgramId(id)}
                className={`text-left rounded-xl p-4 border transition-colors space-y-1 ${
                  selected
                    ? 'bg-orange-600/10 border-orange-500 text-[#111318] dark:text-white'
                    : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/40'
                }`}
              >
                <p className="text-xs font-bold flex items-center justify-between gap-2">
                  <span>{p.name}</span>
                  {selected && <CheckCircle2 className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />}
                </p>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] leading-snug">{p.goalSummary}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Equipment & Availability */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <h2 className="text-base font-bold text-[#111318] dark:text-white">
          3. Available Equipment & Weekly Schedule
        </h2>
        <div className="flex flex-wrap gap-2">
          {ALL_EQUIPMENT_TYPES.map((eq) => {
            const active = equipment.includes(eq);
            return (
              <button
                key={eq}
                onClick={() => toggleEquip(eq)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-[#F5F6F8] dark:bg-[#171B22] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#262C36]'
                }`}
              >
                {eq}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-xs">
          <div className="space-y-2">
            <p className="font-semibold text-[#111318] dark:text-white">Training Days per Week</p>
            <div className="flex gap-2">
              {[2, 3, 4, 5, 6].map((d) => (
                <button
                  key={d}
                  onClick={() => setDaysPerWeek(d)}
                  className={`flex-1 min-h-[40px] rounded-xl font-mono-num font-bold border ${
                    daysPerWeek === d
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36]'
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[#111318] dark:text-white">Session Duration</p>
            <div className="flex gap-2">
              {[30, 45, 60, 75, 90].map((m) => (
                <button
                  key={m}
                  onClick={() => setMinutesPerSession(m)}
                  className={`flex-1 min-h-[40px] rounded-xl font-mono-num font-bold border ${
                    minutesPerSession === m
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36]'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Current Strength Baseline (Optional) */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
        <div>
          <h2 className="text-base font-bold text-[#111318] dark:text-white">
            4. Current Strength Baseline (Optional — Used for Starting Weights)
          </h2>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
            Leave 0 if unknown — Muscle Mania will assign a conservative beginner calibration load instead of guessing.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {[
            { key: 'benchPressKg', label: 'Bench Press (kg)' },
            { key: 'squatKg', label: 'Back Squat (kg)' },
            { key: 'deadliftKg', label: 'Deadlift (kg)' },
            { key: 'overheadPressKg', label: 'Overhead Press (kg)' },
            { key: 'pushupMax', label: 'Max Push-Ups' },
            { key: 'pullupMax', label: 'Max Pull-Ups' },
            { key: 'situpMax', label: 'Max Sit-Ups' },
            { key: 'plankSec', label: 'Max Plank (sec)' },
          ].map(({ key, label }) => (
            <label key={key} className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              {label}
              <input
                type="number"
                min={0}
                value={strength[key as keyof typeof strength]}
                onChange={(e) =>
                  setStrength({
                    ...strength,
                    [key]: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
              />
            </label>
          ))}
        </div>
      </div>

      {/* 5. Physical Limitations & Safety */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
        <div>
          <h2 className="text-base font-bold text-[#111318] dark:text-white">
            5. Physical Limitations & Joint Safety
          </h2>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
            Selecting any area automatically swaps aggravating movements for safer alternatives.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {LIMITATION_IDS.map((lim) => {
            const active = limitations.includes(lim);
            return (
              <button
                key={lim}
                onClick={() => toggleLimitation(lim)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-[#F5F6F8] dark:bg-[#171B22] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#262C36]'
                }`}
              >
                {LIMITATION_AVOID_MAP[lim].label}
              </button>
            );
          })}
        </div>
        <input
          type="text"
          value={limitationNotes}
          onChange={(e) => setLimitationNotes(e.target.value)}
          placeholder="Optional notes (e.g. previous sprain, doctor restrictions)..."
          className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs text-[#111318] dark:text-white"
        />
      </div>

      <button
        onClick={() =>
          onSave(
            {
              programId,
              availableEquipment: equipment.length > 0 ? equipment : ['Bodyweight'],
              daysPerWeek,
              minutesPerSession,
              limitations,
              limitationNotes,
              strength,
            },
            { age, gender, heightCm, currentWeightKg: weightKg, experience }
          )
        }
        className="w-full min-h-[48px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
      >
        <Sparkles className="w-4 h-4" /> Save Assessment & Generate Adaptive Plan
      </button>
    </div>
  );
}

/* ============================================================================
 * SUB-COMPONENT: POST-EXERCISE FEEDBACK MODAL
 * ============================================================================ */

function ExerciseFeedbackModal({
  exercise,
  units,
  onClose,
  onSubmit,
}: {
  exercise: AdaptiveExercisePrescription | null;
  units: 'metric' | 'imperial';
  onClose: () => void;
  onSubmit: (data: {
    actualWeightKg: number;
    completedReps: number;
    completedSets: number;
    difficultyRating: 1 | 2 | 3 | 4 | 5;
    techniqueClean: boolean;
    painReported: boolean;
    painLocation: string;
    recoveryRating: 'poor' | 'fair' | 'good' | 'great';
    notes: string;
  }) => void;
}) {
  const [actualWeightKg, setActualWeightKg] = useState(0);
  const [completedReps, setCompletedReps] = useState(10);
  const [completedSets, setCompletedSets] = useState(3);
  const [difficultyRating, setDifficultyRating] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [techniqueClean, setTechniqueClean] = useState(true);
  const [painReported, setPainReported] = useState(false);
  const [painLocation, setPainLocation] = useState('');
  const [recoveryRating, setRecoveryRating] = useState<'poor' | 'fair' | 'good' | 'great'>('good');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!exercise) return;
    setActualWeightKg(exercise.recommendedWeightKg);
    setCompletedReps(exercise.targetRepsMax);
    setCompletedSets(exercise.sets);
    setDifficultyRating(3);
    setTechniqueClean(true);
    setPainReported(false);
    setPainLocation('');
    setRecoveryRating('good');
    setNotes('');
  }, [exercise]);

  return (
    <ModalSheet
      open={Boolean(exercise)}
      onClose={onClose}
      title={exercise ? `Log Feedback: ${exercise.exerciseName}` : ''}
      subtitle={
        exercise
          ? `Prescribed: ${exercise.recommendedWeightKg > 0 ? formatWeight(exercise.recommendedWeightKg, units) : 'Bodyweight'} · ${exercise.sets} × ${exercise.repRange}`
          : ''
      }
      maxWidth="max-w-lg"
    >
      {exercise && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2.5 sm:gap-3">
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Actual Weight (kg)
              <input
                type="number"
                step="0.5"
                min={0}
                value={actualWeightKg}
                onChange={(e) => setActualWeightKg(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-sm font-bold text-[#111318] dark:text-white"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Completed Reps
              <input
                type="number"
                min={0}
                value={completedReps}
                onChange={(e) => setCompletedReps(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-sm font-bold text-[#111318] dark:text-white"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Completed Sets
              <input
                type="number"
                min={1}
                value={completedSets}
                onChange={(e) => setCompletedSets(Math.max(1, Number(e.target.value) || 1))}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-sm font-bold text-[#111318] dark:text-white"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <p className="font-semibold text-[#111318] dark:text-white">Effort / Difficulty (1 = Very Easy · 5 = Maximal)</p>
            <div className="grid grid-cols-5 gap-2">
              {([1, 2, 3, 4, 5] as const).map((n) => (
                <button
                  key={n}
                  onClick={() => setDifficultyRating(n)}
                  className={`min-h-[40px] rounded-xl font-mono-num font-bold border ${
                    difficultyRating === n
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-[#F5F6F8] dark:bg-[#1A1E26] border-[#E2E5EA] dark:border-[#262C36]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => setTechniqueClean((v) => !v)}
              className={`min-h-[42px] px-3 rounded-xl font-semibold border transition-colors ${
                techniqueClean
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300'
              }`}
            >
              {techniqueClean ? 'Technique: Clean' : 'Technique: Breakdown'}
            </button>
            <button
              onClick={() => setPainReported((v) => !v)}
              className={`min-h-[42px] px-3 rounded-xl font-semibold border transition-colors ${
                painReported
                  ? 'bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-400'
                  : 'bg-[#F5F6F8] dark:bg-[#1A1E26] border-[#E2E5EA] dark:border-[#262C36]'
              }`}
            >
              {painReported ? 'Pain Reported (Stop +Load)' : 'No Pain / Discomfort'}
            </button>
          </div>

          {painReported && (
            <input
              type="text"
              value={painLocation}
              onChange={(e) => setPainLocation(e.target.value)}
              placeholder="Where did you feel discomfort? (e.g. front shoulder, lower back)"
              className="w-full min-h-[40px] px-3 rounded-xl bg-red-500/8 border border-red-500/30 text-[#111318] dark:text-white"
            />
          )}

          <div className="space-y-1.5">
            <p className="font-semibold text-[#111318] dark:text-white">How recovered do you feel today?</p>
            <div className="grid grid-cols-2 min-[380px]:grid-cols-4 gap-2">
              {(['poor', 'fair', 'good', 'great'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRecoveryRating(r)}
                  className={`min-h-[38px] rounded-xl font-semibold capitalize border ${
                    recoveryRating === r
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-[#F5F6F8] dark:bg-[#1A1E26] border-[#E2E5EA] dark:border-[#262C36]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional session note..."
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white"
          />

          <button
            onClick={() =>
              onSubmit({
                actualWeightKg,
                completedReps,
                completedSets,
                difficultyRating,
                techniqueClean,
                painReported,
                painLocation,
                recoveryRating,
                notes,
              })
            }
            className="w-full min-h-[46px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold"
          >
            Save Feedback & Update Next Workout
          </button>
        </div>
      )}
    </ModalSheet>
  );
}

/* ============================================================================
 * SUB-COMPONENT: REPORTS, MUSCLE RECOVERY & LOCAL DB INSPECTOR
 * ============================================================================ */

function ReportsAndRecoveryPanel({
  recoveryMap: _recoveryMap,
  subMuscleMap,
  onExportBackup,
}: {
  recoveryMap: ReturnType<typeof computeMuscleRecoveryMap>;
  subMuscleMap: ReturnType<typeof computeSubMuscleRecoveryMap>;
  onExportBackup: () => void;
}) {
  const { db, setMuscleSoreness, updateNotificationSettings } = useApp();
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [showInspector, setShowInspector] = useState(false);

  const report = useMemo(() => buildAdaptiveReport(db, period), [db, period]);
  const [monitorPeriod, setMonitorPeriod] = useState<'daily' | 'weekly'>('weekly');
  const monitorReport = useMemo(
    () => buildMonitoringPeriodReport(db, monitorPeriod),
    [db, monitorPeriod]
  );

  const chartData = useMemo(() => {
    const days = lastNDaysISO(period === 'weekly' ? 7 : 14);
    return days.map((date) => ({
      label: shortDateLabel(date),
      volume: Math.round(
        db.workoutSessions
          .filter((s) => s.finishedAt.slice(0, 10) === date)
          .reduce((sum, s) => sum + s.totalVolumeKg, 0)
      ),
    }));
  }, [db.workoutSessions, period]);

  const hasVolume = chartData.some((d) => d.volume > 0);
  const storageKB = Math.round(estimateStorageBytes(db) / 1024);

  return (
    <div className="space-y-5">
      {/* Daily & Weekly AI Workout Monitoring Report */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#111318] dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              AI Workout Monitoring Report ({monitorPeriod === 'daily' ? 'Today' : 'Last 7 Days'})
            </h2>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
              Compares planned vs completed workouts, skipped exercises, verified sets/reps, and recovery cues.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730]">
            {(['daily', 'weekly'] as const).map((mp) => (
              <button
                key={mp}
                onClick={() => setMonitorPeriod(mp)}
                className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold capitalize ${
                  monitorPeriod === mp ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm' : 'text-[#5A6270]'
                }`}
              >
                {mp}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22]">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Workouts</p>
            <p className="font-mono-num text-xl font-extrabold text-[#111318] dark:text-white">
              {monitorReport.completedWorkouts}/{monitorReport.plannedWorkouts}
            </p>
            <p className="text-[10px] text-[#5A6270]">
              {monitorReport.consistencyPct}% consistency
              {monitorPeriod === 'weekly' && monitorReport.weekDeltaWorkouts !== 0
                ? ` (${monitorReport.weekDeltaWorkouts > 0 ? '+' : ''}${monitorReport.weekDeltaWorkouts} vs last wk)`
                : ''}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22]">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Compliance Avg</p>
            <p className="font-mono-num text-xl font-extrabold text-orange-600 dark:text-orange-400">
              {monitorReport.avgCompliancePct}%
            </p>
            <p className="text-[10px] text-[#5A6270]">
              {monitorReport.exercisesFollowed} followed · {monitorReport.exercisesSkipped} skipped
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22]">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Sets / Reps</p>
            <p className="font-mono-num text-xl font-extrabold text-[#111318] dark:text-white">
              {monitorReport.totalSets} / {monitorReport.totalReps}
            </p>
            <p className="text-[10px] text-[#5A6270]">{formatDuration(monitorReport.totalDurationSec)} total</p>
          </div>
          <div className="p-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22]">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Est. Calories</p>
            <p className="font-mono-num text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
              ~{monitorReport.estimatedCalories}
            </p>
            <p className="text-[10px] text-[#5A6270]">
              Manual {monitorReport.monitoringSources.manual} · Sensor {monitorReport.monitoringSources.motion_sensor} · Cam {monitorReport.monitoringSources.camera_pose}
            </p>
          </div>
        </div>

        <p className="text-xs text-[#111318] dark:text-[#E5E9F0] bg-[#F5F6F8] dark:bg-[#171B22] rounded-xl p-3">
          <strong>Recovery Recommendation:</strong> {monitorReport.recoveryRecommendation}
        </p>
      </div>

      {/* Period toggle + Report Summary */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#111318] dark:text-white">
              Evidence-Based Progress Report ({report.periodLabel})
            </h2>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
              Generated strictly from recorded workouts and feedback — never fabricated.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730]">
            {(['weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold capitalize ${
                  period === p ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm' : 'text-[#5A6270]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22]">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Adherence</p>
            <p className="font-mono-num text-xl font-extrabold text-[#111318] dark:text-white mt-0.5">
              {report.adherencePct}%
            </p>
            <p className="text-[11px] text-[#5A6270]">{report.sessionsCompleted}/{report.sessionsTarget} sessions</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22]">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Total Volume</p>
            <p className="font-mono-num text-xl font-extrabold text-orange-600 dark:text-orange-400 mt-0.5">
              {report.totalVolumeKg.toLocaleString()} kg
            </p>
            <p className="text-[11px] text-[#5A6270]">
              {report.volumeDeltaPct !== null
                ? `${report.volumeDeltaPct >= 0 ? '+' : ''}${report.volumeDeltaPct}% vs prior`
                : 'No prior baseline'}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22]">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Personal Records</p>
            <p className="font-mono-num text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {report.prsCount}
            </p>
            <p className="text-[11px] text-[#5A6270]">{report.totalFeedbackLogged} feedback logs</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22]">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Safety Flags</p>
            <p className="font-mono-num text-xl font-extrabold text-[#111318] dark:text-white mt-0.5">
              {report.painIncidents}
            </p>
            <p className="text-[11px] text-[#5A6270]">pain reports</p>
          </div>
        </div>

        <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 text-xs space-y-1">
          <p className="text-[#111318] dark:text-[#E5E9F0]">{report.summary}</p>
          <p className="text-orange-600 dark:text-orange-400 font-semibold">Next recommendation: {report.nextAction}</p>
        </div>

        {hasVolume ? (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#949BA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#949BA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#13161B', border: '1px solid #262C36', borderRadius: '12px', fontSize: '12px', color: '#F2F4F7' }}
                  formatter={(v) => [`${v ?? 0} kg`, 'Volume']}
                />
                <Bar dataKey="volume" fill="#EA580C" radius={[6, 6, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            title="No volume recorded yet"
            description="Complete a workout session or submit feedback to populate real progression graphs and plateau alerts."
          />
        )}
      </div>

      {/* Plateau Detector */}
      {report.plateaus.length > 0 && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-5 space-y-2.5 text-xs">
          <h3 className="text-sm font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" /> Plateaus Detected ({report.plateaus.length})
          </h3>
          {report.plateaus.map((p) => (
            <div key={p.exerciseId} className="space-y-0.5">
              <p className="font-bold text-[#111318] dark:text-white">
                {p.exerciseName} · Est. 1RM {p.best1RM} kg ({p.exposures} sessions)
              </p>
              <p className="text-[#5A6270] dark:text-amber-100/80">{p.suggestion}</p>
            </div>
          ))}
        </div>
      )}

      {/* Granular 21-Sub-Muscle Recovery Map + Soreness Check-In */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-orange-500" /> 21-Muscle Recovery Map
            </h3>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">
              Estimates derived from logged volume, intensity, date, and your reported soreness — <strong>not medical measurements</strong>. Tap soreness level (0–3) to adjust today&apos;s plan.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ALL_SUB_MUSCLES.map((meta) => {
            const snap = subMuscleMap[meta.id];
            const color =
              snap.status === 'NEEDS RECOVERY'
                ? '#DC2626'
                : snap.status === 'MODERATE FATIGUE'
                ? '#D97706'
                : '#16A34A';
            return (
              <div
                key={meta.id}
                className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 space-y-2"
              >
                <div className="flex items-center gap-3">
                  <ProgressRing
                    value={snap.recoveryScore}
                    max={100}
                    size={42}
                    strokeWidth={4.5}
                    color={color}
                    label={`${snap.recoveryScore}%`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#111318] dark:text-white truncate">{meta.id}</p>
                    <p className="text-[10px] font-semibold mt-0.5">
                      <span className={`px-1.5 py-0.5 rounded border ${statusBadgeStyle(snap.status)}`}>
                        {snap.status}
                      </span>
                    </p>
                    <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6] mt-1">
                      {snap.setsLast7Days} sets/7d{snap.hoursSinceTrained !== null ? ` · ${Math.round(snap.hoursSinceTrained)}h ago` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1 text-[10px] pt-1 border-t border-[#E2E5EA] dark:border-[#222730]">
                  <span className="text-[#5A6270] dark:text-[#949BA6]">Soreness:</span>
                  <div className="flex gap-1">
                    {([0, 1, 2, 3] as const).map((lvl) => (
                      <button
                        key={lvl}
                        onClick={() => setMuscleSoreness(meta.id, lvl)}
                        className={`min-h-[26px] min-w-[26px] rounded font-mono-num font-bold border ${
                          snap.sorenessLevel === lvl
                            ? lvl === 0
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : lvl === 3
                              ? 'bg-red-600 text-white border-red-600'
                              : 'bg-amber-600 text-white border-amber-600'
                            : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270]'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Smart Reminder Settings */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3 text-xs">
        <h3 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
          <Bell className="w-4 h-4 text-orange-500" /> Smart Reminders (Quiet In-App)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {([
            ['enabled', 'Enable reminders'],
            ['workoutReminders', 'Today & upcoming workouts'],
            ['recoveryReminders', 'Recovery & fatigue alerts'],
            ['prReminders', 'PRs & progression ready'],
            ['missedWorkoutReminders', 'Gentle missed-workout nudge'],
          ] as const).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-2 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] px-3 py-2.5 cursor-pointer"
            >
              <span className="font-medium text-[#111318] dark:text-[#E5E9F0]">{label}</span>
              <input
                type="checkbox"
                checked={db.notificationSettings[key]}
                onChange={(e) => updateNotificationSettings({ [key]: e.target.checked })}
                className="w-4 h-4 accent-orange-600"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Recent Exercise Feedback Table */}
      {db.exerciseFeedback.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E5EA] dark:border-[#222730]">
            <h3 className="text-sm font-bold text-[#111318] dark:text-white">
              Recorded Exercise Feedback ({db.exerciseFeedback.length})
            </h3>
          </div>
          <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B] max-h-80 overflow-y-auto">
            {db.exerciseFeedback.slice(0, 25).map((fb) => (
              <div key={fb.id} className="px-5 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-[#111318] dark:text-white">
                    {fb.exerciseName}{' '}
                    <span className="font-mono-num text-[#5A6270] font-normal">({fb.date})</span>
                  </p>
                  <MetaRow
                    items={[
                      `${fb.actualWeightKg} kg`,
                      `${fb.completedSets}×${fb.completedReps} reps`,
                      `Effort ${fb.difficultyRating}/5`,
                      fb.painReported ? 'PAIN FLAGGED' : fb.techniqueClean ? 'Clean form' : 'Form breakdown',
                    ]}
                  />
                  <p className="text-[11px] text-orange-600 dark:text-orange-400 mt-0.5">{fb.nextActionSummary}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Local Database Inspector */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <Database className="w-4 h-4 text-orange-500" /> Local Device Storage (Schema v{db.schemaVersion})
            </h3>
            <p className="text-[#5A6270] dark:text-[#949BA6] mt-0.5">
              Web build stores structured tables locally in browser storage (~{storageKB} KB). Native Android SQLite is not available inside a browser sandbox.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onExportBackup}
              className="min-h-[36px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] font-semibold flex items-center gap-1.5 hover:border-orange-500/40"
            >
              <Download className="w-3.5 h-3.5" /> Export JSON
            </button>
            <button
              onClick={() => setShowInspector((v) => !v)}
              className="min-h-[36px] px-3 rounded-xl text-orange-600 dark:text-orange-400 font-semibold"
            >
              {showInspector ? 'Hide tables' : 'Inspect tables'}
            </button>
          </div>
        </div>

        {showInspector && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E2E5EA] dark:border-[#222730] font-mono-num">
            {[
              ['workout_sessions', db.workoutSessions.length],
              ['exercise_feedback', db.exerciseFeedback.length],
              ['adaptive_schedule', db.adaptiveSchedule.length],
              ['muscle_soreness', Object.keys(db.muscleSoreness).length],
              ['exercise_swaps_log', db.exerciseSwapsLog.length],
              ['exercise_preferences', Object.keys(db.exercisePreferences).length],
              ['weight_records', db.weightRecords.length],
              ['coach_messages', db.adaptiveCoachMessages.length],
            ].map(([name, count]) => (
              <div key={String(name)} className="rounded-lg bg-[#F5F6F8] dark:bg-[#171B22] px-3 py-2 flex items-center justify-between">
                <span className="text-[#5A6270] dark:text-[#949BA6] truncate">{name}</span>
                <span className="font-bold text-[#111318] dark:text-white">{count}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * SUB-COMPONENT: INTERACTIVE AI COACH (Gemini + Deterministic Fallback)
 * ============================================================================ */

const QUICK_PROMPTS = [
  'Why did my weights change?',
  'Audit my muscle recovery',
  'Check for strength plateaus',
  'Give me my weekly progress report',
  'Explain today’s assigned workout',
];

function AdaptiveCoachPanel({
  onAddMessage,
  onClear,
}: {
  onAddMessage: ReturnType<typeof useApp>['addAdaptiveCoachMessage'];
  onClear: () => void;
}) {
  const { db } = useApp();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const buildContextSummary = () => {
    const prog = ADAPTIVE_PROGRAMS[db.adaptiveAssessment.programId];
    const weekly = buildAdaptiveReport(db, 'weekly');
    const recovery = computeMuscleRecoveryMap(db.workoutSessions, db.exerciseFeedback, db.coreTrainerLogs);
    const fatigued = Object.values(recovery)
      .filter((r) => r.status !== 'recovered')
      .map((r) => `${r.muscleGroup}: ${r.recoveryPct}% (${r.status})`)
      .join(', ');
    const todayPlan = db.adaptiveSchedule[0];
    const planLines = todayPlan
      ? todayPlan.exercises
          .map((e) => `${e.exerciseName}: ${e.recommendedWeightKg}kg ${e.sets}x${e.repRange} [${e.progressionAction}] (${e.progressionReason})`)
          .join('\n')
      : 'None';
    const recentFb = db.exerciseFeedback
      .slice(0, 6)
      .map((f) => `${f.date} ${f.exerciseName}: ${f.actualWeightKg}kg ${f.completedSets}x${f.completedReps}, diff ${f.difficultyRating}/5, clean=${f.techniqueClean}, pain=${f.painReported}`)
      .join('\n');

    return [
      `Program: ${prog.name} (${db.adaptiveAssessment.daysPerWeek} days/wk, ${db.adaptiveAssessment.minutesPerSession} min)`,
      `Experience: ${db.profile.experience}, Age ${db.profile.age}, Weight ${db.profile.currentWeightKg}kg`,
      `Limitations: ${db.adaptiveAssessment.limitations.join(', ') || 'none'}`,
      `Total recorded workouts: ${db.workoutSessions.length}, feedback entries: ${db.exerciseFeedback.length}`,
      `Weekly report: ${weekly.sessionsCompleted}/${weekly.sessionsTarget} sessions, volume ${weekly.totalVolumeKg}kg, PRs ${weekly.prsCount}, pain flags ${weekly.painIncidents}`,
      `Fatigued/pain muscles: ${fatigued || 'All recovered'}`,
      `Today's plan:\n${planLines}`,
      `Recent feedback:\n${recentFb || 'None recorded yet'}`,
    ].join('\n');
  };

  const askCoach = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || sending) return;
    setInput('');
    onAddMessage({ role: 'user', text: q, source: 'user' });
    setSending(true);

    try {
      const res = await fetch('/api/adaptive/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          contextSummary: buildContextSummary(),
        }),
      });
      const data = (await res.json()) as { reply?: string; fallback?: boolean };
      if (res.ok && !data.fallback && data.reply) {
        onAddMessage({ role: 'trainer', text: data.reply, source: 'gemini' });
      } else {
        onAddMessage({
          role: 'trainer',
          text: answerTrainerDeterministically(q, db),
          source: 'deterministic',
        });
      }
    } catch {
      onAddMessage({
        role: 'trainer',
        text: answerTrainerDeterministically(q, db),
        source: 'deterministic',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
            <Brain className="w-4 h-4 text-orange-500" /> Muscle Mania AI Coach
          </h2>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
            Explains decisions, adjusts loads safely, and automatically falls back to the offline deterministic engine when AI is unavailable.
          </p>
        </div>
        {db.adaptiveCoachMessages.length > 0 && (
          <button onClick={onClear} className="text-xs font-semibold text-[#5A6270] hover:text-red-500 shrink-0">
            Clear
          </button>
        )}
      </div>

      {/* Quick prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            onClick={() => void askCoach(qp)}
            disabled={sending}
            className="min-h-[34px] px-3 rounded-lg bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold text-[#111318] dark:text-[#E5E9F0] hover:border-orange-500/45 disabled:opacity-50"
          >
            {qp}
          </button>
        ))}
      </div>

      {/* Chat thread */}
      <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
        {db.adaptiveCoachMessages.length === 0 ? (
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-5 text-xs text-[#5A6270] dark:text-[#949BA6]">
            Ask anything about today’s weights, exercise swaps, muscle recovery, plateaus, or your weekly progress. All advice strictly references your recorded workouts and feedback.
          </div>
        ) : (
          db.adaptiveCoachMessages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-2xl p-4 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-orange-600 text-white ml-8'
                  : 'bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] mr-4'
              }`}
            >
              {msg.role === 'trainer' && (
                <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 mb-1">
                  {msg.source === 'gemini' ? 'Muscle Mania · Gemini Enhanced' : 'Muscle Mania · Deterministic Engine'}
                </p>
              )}
              {msg.role === 'trainer' ? (
                <MentorMarkdown text={msg.text} />
              ) : (
                <p>{msg.text}</p>
              )}
            </div>
          ))
        )}
        {sending && (
          <div className="flex items-center gap-2 text-xs text-[#5A6270] dark:text-[#949BA6] pl-2">
            <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
            Analyzing recorded logs & progression...
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askCoach(input);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask why your weight changed, check recovery, or request adjustments..."
          className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs text-[#111318] dark:text-white focus:outline-none focus:border-orange-500"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send message to Muscle Mania coach"
          className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-white flex items-center justify-center"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
