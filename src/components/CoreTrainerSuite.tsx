import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  MessageSquareText,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Timer,
  Trash2,
  Trophy,
  Vibrate,
  Volume2,
  VolumeX,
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
  CORE_TRAINERS,
  CoreTrainerSpec,
  CoreVariation,
  getCoreTrainerById,
} from '../data/coreTrainers';
import {
  CoreTrainerId,
  DailyScheduleDay,
  DailyScheduleSlot,
  ExperienceLevel,
} from '../types/fitness';
import { formatDuration, lastNDaysISO, shortDateLabel, todayISO } from '../engines/science';
import { playSound, speakCue, triggerHaptic } from '../engines/audio';
import { StickmanDemo } from './StickmanAnimator';
import { EmptyState, MetaRow, ProgressRing } from './ui/Primitives';
import { ExerciseVideoModal, InlineVideoTriggerBar } from './ExerciseVideoPlayer';
import { VideoSearchTarget } from '../engines/videoSearch';

export interface CoreTrainerSuiteProps {
  initialTrainerId?: CoreTrainerId | null;
  defaultSubView?: 'hub' | 'planner';
  onBackToHub?: () => void;
}

interface LaunchPrefill {
  variationId?: string;
  target?: number;
  sets?: number;
}

export function CoreTrainerSuite({
  initialTrainerId = null,
  defaultSubView = 'hub',
  onBackToHub,
}: CoreTrainerSuiteProps) {
  const {
    db,
    updateSettings,
    addCoreTrainerLog,
    deleteCoreTrainerLog,
    setCoreDailyTarget,
    updateCoreWeeklyScheduleDay,
    resetCoreWeeklySchedule,
    openMentor,
    toast,
  } = useApp();

  const [subView, setSubView] = useState<'hub' | 'planner'>(defaultSubView);
  const [selectedTrainerId, setSelectedTrainerId] = useState<CoreTrainerId | null>(initialTrainerId);
  const [launchPrefill, setLaunchPrefill] = useState<LaunchPrefill | null>(null);

  useEffect(() => {
    if (initialTrainerId) {
      setSelectedTrainerId(initialTrainerId);
    }
  }, [initialTrainerId]);

  const handleOpenTrainer = (id: CoreTrainerId, prefill?: LaunchPrefill) => {
    setLaunchPrefill(prefill || null);
    setSelectedTrainerId(id);
  };

  const handleCloseTrainer = () => {
    setSelectedTrainerId(null);
    setLaunchPrefill(null);
    onBackToHub?.();
  };

  const today = todayISO();

  const getDailyTotalForTrainer = (trainer: CoreTrainerSpec) => {
    return db.coreTrainerLogs
      .filter((l) => l.trainerId === trainer.id && l.date === today)
      .reduce((sum, l) => sum + (l.mode === 'time' ? l.durationSec : l.repsCompleted), 0);
  };

  const getBestPRForTrainer = (trainerId: CoreTrainerId) => {
    const matching = db.coreTrainerPRs.filter((p) => p.trainerId === trainerId);
    if (matching.length === 0) return null;
    // Prefer rep PRs or longest hold clearly
    return [...matching].sort((a, b) => b.bestValue - a.bestValue)[0];
  };

  if (selectedTrainerId) {
    const trainer = getCoreTrainerById(selectedTrainerId);
    return (
      <DedicatedCoreTrainer
        trainer={trainer}
        prefill={launchPrefill}
        onBack={handleCloseTrainer}
        onSwitchTrainer={(id) => {
          setLaunchPrefill(null);
          setSelectedTrainerId(id);
        }}
        dbLogs={db.coreTrainerLogs}
        dbPRs={db.coreTrainerPRs}
        dailyTarget={db.coreDailyTargets[trainer.id] ?? trainer.defaultDailyTarget}
        defaultLevel={db.profile.experience}
        soundEnabled={db.settings.soundEnabled}
        vibrationEnabled={db.settings.vibrationEnabled}
        voiceEnabled={db.settings.voiceEnabled}
        onToggleSound={() => updateSettings({ soundEnabled: !db.settings.soundEnabled })}
        onToggleVibration={() => updateSettings({ vibrationEnabled: !db.settings.vibrationEnabled })}
        onUpdateDailyTarget={(val) => {
          setCoreDailyTarget(trainer.id, val);
          toast(`Daily ${trainer.shortTitle} target set to ${val} ${trainer.targetUnitLabel}`, 'success');
        }}
        onLogSet={addCoreTrainerLog}
        onDeleteLog={deleteCoreTrainerLog}
        openMentor={openMentor}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Switcher bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#111318] dark:text-white">
            {subView === 'hub' ? '5 Core Exercise Trainers' : '7-Day Daily Workout Planner'}
          </h2>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
            {subView === 'hub'
              ? 'Dedicated Plank, Chin-Up, Sit-Up, Push-Up, and Squat trainers with animated form demos and PR tracking.'
              : 'Customizable weekly bodyweight routine with level scaling and recovery adjustments.'}
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730] self-start sm:self-auto">
          <button
            onClick={() => setSubView('hub')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subView === 'hub'
                ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
            }`}
          >
            5 Trainers
          </button>
          <button
            onClick={() => setSubView('planner')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              subView === 'planner'
                ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" /> 7-Day Planner
          </button>
        </div>
      </div>

      {subView === 'hub' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {CORE_TRAINERS.map((trainer) => {
            const doneToday = getDailyTotalForTrainer(trainer);
            const target = db.coreDailyTargets[trainer.id] ?? trainer.defaultDailyTarget;
            const pct = Math.min(100, (doneToday / Math.max(1, target)) * 100);
            const bestPR = getBestPRForTrainer(trainer.id);
            const modeLabel =
              trainer.id === 'chinup'
                ? 'Reps & Hold'
                : trainer.defaultMode === 'time'
                ? 'Time Mode'
                : 'Rep Mode';

            return (
              <div
                key={trainer.id}
                className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 flex flex-col gap-4 hover:border-orange-500/45 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-[#111318] dark:text-white">{trainer.name}</h3>
                    <MetaRow
                      className="mt-1"
                      items={[
                        trainer.primaryMuscle,
                        `${trainer.variations.length} variants`,
                        modeLabel,
                      ]}
                    />
                  </div>
                  <ProgressRing
                    value={pct}
                    max={100}
                    size={54}
                    strokeWidth={5}
                    label={`${Math.round(pct)}%`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E2E5EA] dark:border-[#222730] text-xs">
                  <div>
                    <p className="text-[#5A6270] dark:text-[#949BA6]">Today vs Target</p>
                    <p className="font-mono-num font-bold text-[#111318] dark:text-white mt-0.5">
                      {doneToday} / {target} {trainer.targetUnitLabel}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#5A6270] dark:text-[#949BA6]">Personal Best</p>
                    <p className="font-mono-num font-bold text-orange-600 dark:text-orange-400 mt-0.5">
                      {bestPR
                        ? `${bestPR.bestValue} ${bestPR.metric === 'seconds' ? 'sec' : 'reps'}`
                        : 'Not set'}
                    </p>
                  </div>
                </div>

                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] leading-relaxed flex-1">
                  {trainer.id === 'plank'
                    ? 'Beginner 10–20s · Intermediate 30–60s · Advanced 60–120s'
                    : trainer.progressionNote}
                </p>

                <button
                  onClick={() => handleOpenTrainer(trainer.id)}
                  className="w-full min-h-[44px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" /> Open {trainer.shortTitle} Trainer
                </button>
              </div>
            );
          })}

          {/* Planner shortcut card */}
          <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#161A21] border border-dashed border-[#CBD2DC] dark:border-[#2E3542] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="w-9 h-9 rounded-xl bg-orange-600/12 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                <CalendarDays className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#111318] dark:text-white pt-1">
                7-Day Routine Template
              </h3>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">
                Follow the balanced weekly split pairing Planks, Push-Ups, Chin-Up progressions, Sit-Ups, Squats, and recovery days.
              </p>
            </div>
            <button
              onClick={() => setSubView('planner')}
              className="w-full min-h-[44px] rounded-xl border border-[#E2E5EA] dark:border-[#2E3542] bg-white dark:bg-[#13161B] hover:border-orange-500/45 text-xs font-semibold text-[#111318] dark:text-white transition-colors"
            >
              Open 7-Day Planner
            </button>
          </div>
        </div>
      ) : (
        <WeeklyPlannerView
          schedule={db.coreWeeklySchedule}
          defaultLevel={db.profile.experience}
          onSaveDay={updateCoreWeeklyScheduleDay}
          onReset={resetCoreWeeklySchedule}
          onLaunchSlot={(slot) =>
            handleOpenTrainer(slot.trainerId ?? 'plank', {
              variationId: slot.variationId,
              target: slot.target,
              sets: slot.sets,
            })
          }
          onApplyScale={(factor, label) => {
            db.coreWeeklySchedule.forEach((day) => {
              if (day.isRecovery || day.slots.length === 0) return;
              const scaled: DailyScheduleDay = {
                ...day,
                slots: day.slots.map((s) => ({
                  ...s,
                  target: Math.max(
                    s.mode === 'time' ? 10 : 3,
                    Math.round((s.target * factor) / (s.mode === 'time' ? 5 : 1)) * (s.mode === 'time' ? 5 : 1)
                  ),
                })),
              };
              updateCoreWeeklyScheduleDay(day.dayNumber, scaled);
            });
            toast(`Weekly volume scaled for ${label}`, 'success');
          }}
        />
      )}
    </div>
  );
}

/* ============================================================================
 * DEDICATED TRAINER SCREEN (Plank / Chin-Up / Sit-Up / Push-Up / Squat)
 * Supports TIME MODE (Date.now precision) and REP MODE (honest manual counter)
 * ============================================================================ */

interface DedicatedCoreTrainerProps {
  trainer: CoreTrainerSpec;
  prefill: LaunchPrefill | null;
  onBack: () => void;
  onSwitchTrainer: (id: CoreTrainerId) => void;
  dbLogs: ReturnType<typeof useApp>['db']['coreTrainerLogs'];
  dbPRs: ReturnType<typeof useApp>['db']['coreTrainerPRs'];
  dailyTarget: number;
  defaultLevel: ExperienceLevel;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  voiceEnabled: boolean;
  onToggleSound: () => void;
  onToggleVibration: () => void;
  onUpdateDailyTarget: (val: number) => void;
  onLogSet: ReturnType<typeof useApp>['addCoreTrainerLog'];
  onDeleteLog: (id: string) => void;
  openMentor: ReturnType<typeof useApp>['openMentor'];
}

function DedicatedCoreTrainer({
  trainer,
  prefill,
  onBack,
  onSwitchTrainer,
  dbLogs,
  dbPRs,
  dailyTarget,
  defaultLevel,
  soundEnabled,
  vibrationEnabled,
  voiceEnabled,
  onToggleSound,
  onToggleVibration,
  onUpdateDailyTarget,
  onLogSet,
  onDeleteLog,
  openMentor,
}: DedicatedCoreTrainerProps) {
  const [level, setLevel] = useState<ExperienceLevel>(defaultLevel);
  const [variationIdx, setVariationIdx] = useState(() => {
    if (prefill?.variationId) {
      const idx = trainer.variations.findIndex((v) => v.id === prefill.variationId);
      if (idx >= 0) return idx;
    }
    return 0;
  });

  const variation: CoreVariation = trainer.variations[variationIdx] || trainer.variations[0];
  const recommended = variation.defaultTarget[level];
  const targetSets = prefill?.variationId === variation.id && prefill.sets ? prefill.sets : recommended.sets;
  const targetValue = prefill?.variationId === variation.id && prefill.target ? prefill.target : recommended.target;

  // Session counters
  const [currentSet, setCurrentSet] = useState(1);
  const [sessionSetsLogged, setSessionSetsLogged] = useState<
    { id: string; variationName: string; mode: 'time' | 'reps'; value: number }[]
  >([]);
  const [repCount, setRepCount] = useState(targetValue);
  const [manualSecInput, setManualSecInput] = useState(String(targetValue));

  // Accurate Date.now() stopwatch for TIME mode
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const timerStartRef = useRef<number | null>(null);
  const accBeforePauseRef = useRef<number>(0);

  // Rest timer
  const [restRemaining, setRestRemaining] = useState(0);
  const restWarnedRef = useRef(false);

  // Daily target editor
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetDraft, setTargetDraft] = useState(String(dailyTarget));

  // Progress chart range
  const [chartRange, setChartRange] = useState<'week' | 'month'>('week');

  // Exact-match video player modal
  const [videoModal, setVideoModal] = useState<{ target: VideoSearchTarget; autoPlay: boolean } | null>(null);

  // Reset variation state when variation or level changes
  useEffect(() => {
    setTimerRunning(false);
    setElapsedMs(0);
    accBeforePauseRef.current = 0;
    timerStartRef.current = null;
    setRepCount(targetValue);
    setManualSecInput(String(targetValue));
  }, [variation.id, level, targetValue]);

  useEffect(() => {
    setTargetDraft(String(dailyTarget));
  }, [dailyTarget]);

  // High-precision stopwatch tick using Date.now() delta
  useEffect(() => {
    if (!timerRunning) return;
    timerStartRef.current = Date.now();
    const id = setInterval(() => {
      if (timerStartRef.current === null) return;
      const nowMs = accBeforePauseRef.current + (Date.now() - timerStartRef.current);
      setElapsedMs(nowMs);
    }, 100);
    return () => clearInterval(id);
  }, [timerRunning]);

  // Rest timer tick
  useEffect(() => {
    if (restRemaining <= 0) {
      restWarnedRef.current = false;
      return;
    }
    const id = setInterval(() => {
      setRestRemaining((prev) => {
        if (prev === 4 && !restWarnedRef.current) {
          restWarnedRef.current = true;
          playSound('rest_tick', soundEnabled);
        }
        if (prev <= 1) {
          playSound('rest_complete', soundEnabled);
          triggerHaptic([100, 60, 100], vibrationEnabled);
          speakCue('Rest complete. Begin your next set.', voiceEnabled);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [restRemaining, soundEnabled, vibrationEnabled, voiceEnabled]);

  const elapsedSec = Math.floor(elapsedMs / 1000);
  const elapsedTenths = Math.floor((elapsedMs % 1000) / 100);

  const startOrResumeTimer = () => {
    if (timerRunning) return;
    setTimerRunning(true);
    playSound('workout_start', soundEnabled);
    triggerHaptic(40, vibrationEnabled);
  };

  const pauseTimer = () => {
    if (!timerRunning) return;
    accBeforePauseRef.current = elapsedMs;
    timerStartRef.current = null;
    setTimerRunning(false);
  };

  const resetTimer = () => {
    setTimerRunning(false);
    setElapsedMs(0);
    accBeforePauseRef.current = 0;
    timerStartRef.current = null;
  };

  const logCurrentSet = (overrideValue?: number) => {
    const isTime = variation.mode === 'time';
    const val = Math.max(
      0,
      Math.round(
        overrideValue !== undefined
          ? overrideValue
          : isTime
          ? elapsedSec
          : repCount
      )
    );
    if (val <= 0) return;

    if (timerRunning) pauseTimer();

    onLogSet({
      trainerId: trainer.id,
      variationId: variation.id,
      variationName: variation.name,
      date: todayISO(),
      mode: variation.mode,
      setsCompleted: 1,
      repsCompleted: isTime ? 0 : val,
      durationSec: isTime ? val : 0,
      difficulty: level,
      note: `Target ${targetValue}`,
    });

    setSessionSetsLogged((prev) => [
      { id: `${Date.now()}`, variationName: variation.name, mode: variation.mode, value: val },
      ...prev,
    ]);
    setCurrentSet((s) => s + 1);
    setRestRemaining(variation.recommendedRestSec);
    if (isTime) {
      resetTimer();
      setManualSecInput(String(val));
    }
  };

  const openVariationVideo = (autoPlay: boolean) => {
    setVideoModal({
      autoPlay,
      target: {
        exerciseName: variation.name,
        muscleGroup: trainer.primaryMuscle,
        equipment: trainer.id === 'chinup' ? 'Pull-up bar' : 'Bodyweight',
        variation: variation.name,
        difficulty: level,
      },
    });
  };

  const trainerLogs = useMemo(
    () => dbLogs.filter((l) => l.trainerId === trainer.id),
    [dbLogs, trainer.id]
  );

  const todayTotal = useMemo(() => {
    const today = todayISO();
    return trainerLogs
      .filter((l) => l.date === today)
      .reduce((sum, l) => sum + (l.mode === 'time' ? l.durationSec : l.repsCompleted), 0);
  }, [trainerLogs]);

  const variationPR = useMemo(
    () => dbPRs.find((p) => p.trainerId === trainer.id && p.variationId === variation.id) || null,
    [dbPRs, trainer.id, variation.id]
  );

  const chartData = useMemo(() => {
    const days = lastNDaysISO(chartRange === 'week' ? 7 : 30);
    return days.map((date) => {
      const total = trainerLogs
        .filter((l) => l.date === date)
        .reduce((sum, l) => sum + (l.mode === 'time' ? l.durationSec : l.repsCompleted), 0);
      return {
        date,
        label: chartRange === 'week' ? shortDateLabel(date) : date.slice(5),
        value: total,
      };
    });
  }, [trainerLogs, chartRange]);

  const hasChartData = chartData.some((d) => d.value > 0);
  const dailyPct = Math.min(100, (todayTotal / Math.max(1, dailyTarget)) * 100);
  const timePct = Math.min(100, (elapsedSec / Math.max(1, targetValue)) * 100);

  return (
    <div className="space-y-5">
      {/* Top navigation & quick switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onBack}
            className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 text-[#111318] dark:text-white hover:bg-slate-100 dark:hover:bg-[#1C2027]"
          >
            <ArrowLeft className="w-4 h-4" /> All Trainers
          </button>
          <div className="hidden md:flex items-center gap-1 overflow-x-auto">
            {CORE_TRAINERS.map((t) => (
              <button
                key={t.id}
                onClick={() => onSwitchTrainer(t.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  t.id === trainer.id
                    ? 'bg-orange-600 text-white'
                    : 'text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-200/70 dark:hover:bg-[#1C2027]'
                }`}
              >
                {t.shortTitle}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleSound}
            aria-label="Toggle sound cues"
            className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 ${
              soundEnabled
                ? 'bg-orange-600/10 border-orange-500/30 text-orange-600 dark:text-orange-400'
                : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            Sound
          </button>
          <button
            onClick={onToggleVibration}
            aria-label="Toggle vibration cues"
            className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 ${
              vibrationEnabled
                ? 'bg-orange-600/10 border-orange-500/30 text-orange-600 dark:text-orange-400'
                : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
            }`}
          >
            <Vibrate className="w-3.5 h-3.5" />
            Haptics
          </button>
        </div>
      </div>

      {/* Trainer Header + Daily Target + Level */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111318] dark:text-white">
            {trainer.name}
          </h2>
          <MetaRow
            items={[
              trainer.primaryMuscle,
              `Level: ${trainer.levelTargets[level]}`,
              variationPR
                ? `PR: ${variationPR.bestValue} ${variationPR.metric === 'seconds' ? 'sec' : 'reps'}`
                : 'No PR recorded yet',
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* Level segmented selector */}
          <div className="inline-flex items-center p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730]">
            {(['beginner', 'intermediate', 'advanced'] as ExperienceLevel[]).map((lvl) => (
              <button
                key={lvl}
                onClick={() => setLevel(lvl)}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-semibold capitalize transition-colors ${
                  level === lvl
                    ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                    : 'text-[#5A6270] dark:text-[#949BA6]'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          {/* Daily Target ring + inline edit */}
          <div className="flex items-center gap-3">
            <ProgressRing value={dailyPct} max={100} size={46} strokeWidth={4.5} label={`${Math.round(dailyPct)}%`} />
            <div>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Daily Target</p>
              {editingTarget ? (
                <div className="flex items-center gap-1 mt-0.5">
                  <input
                    type="number"
                    min={5}
                    value={targetDraft}
                    onChange={(e) => setTargetDraft(e.target.value)}
                    className="w-16 min-h-[28px] px-2 rounded-md bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-xs font-bold"
                  />
                  <button
                    onClick={() => {
                      const num = Number(targetDraft);
                      if (num >= 5) onUpdateDailyTarget(num);
                      setEditingTarget(false);
                    }}
                    aria-label="Save daily target"
                    className="min-h-[28px] min-w-[28px] rounded-md bg-orange-600 text-white flex items-center justify-center"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setEditingTarget(true)}
                  className="font-mono-num text-xs font-bold text-[#111318] dark:text-white hover:text-orange-500 flex items-center gap-1"
                >
                  {todayTotal} / {dailyTarget} {trainer.targetUnitLabel}
                  <Edit3 className="w-3 h-3 text-[#5A6270]" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Variation progression selector */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {trainer.variations.map((v, i) => (
          <button
            key={v.id}
            onClick={() => setVariationIdx(i)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
              i === variationIdx
                ? 'bg-orange-600 text-white border-orange-600'
                : 'bg-white dark:bg-[#13161B] text-[#111318] dark:text-[#E5E9F0] border-[#E2E5EA] dark:border-[#222730] hover:border-orange-500/45'
            }`}
          >
            <span className={`font-mono-num text-[10px] ${i === variationIdx ? 'opacity-90' : 'text-[#5A6270] dark:text-[#949BA6]'}`}>
              {i + 1}
            </span>
            {v.name}
          </button>
        ))}
      </div>

      {/* Rest timer banner */}
      {restRemaining > 0 && (
        <div className="rounded-2xl bg-orange-600 text-white p-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs opacity-90">Rest Timer</p>
            <p className="font-mono-num text-3xl font-extrabold">{formatDuration(restRemaining)}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setRestRemaining((r) => r + 15)}
              className="min-h-[40px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold"
            >
              +15s
            </button>
            <button
              onClick={() => setRestRemaining(0)}
              className="min-h-[40px] px-4 rounded-xl bg-white text-orange-700 text-xs font-semibold flex items-center gap-1"
            >
              <SkipForward className="w-3.5 h-3.5" /> Skip Rest
            </button>
          </div>
        </div>
      )}

      {/* MAIN SPLIT: ANIMATION & CUES | TIME/REP TRACKER */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-6 space-y-4">
          <StickmanDemo
            animationType={variation.animationType}
            label={variation.name}
            primaryMuscle={trainer.primaryMuscle}
            tempo={variation.tempo}
            isIsometric={variation.mode === 'time'}
          />

          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#111318] dark:text-white">{variation.name}</h3>
                <p className="text-[#5A6270] dark:text-[#949BA6] mt-0.5 leading-relaxed">{variation.description}</p>
              </div>
              <span className="font-mono-num text-[11px] font-semibold capitalize text-orange-600 dark:text-orange-400 shrink-0">
                {variation.difficulty}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#E2E5EA] dark:border-[#222730]">
              <div>
                <p className="font-semibold text-[#111318] dark:text-white mb-0.5">Starting Position</p>
                <p className="text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{variation.startingPosition}</p>
              </div>
              <div>
                <p className="font-semibold text-[#111318] dark:text-white mb-0.5">Movement Execution</p>
                <p className="text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{variation.executionCue}</p>
              </div>
              <div>
                <p className="font-semibold text-[#111318] dark:text-white mb-0.5">Ending Position</p>
                <p className="text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{variation.endingPosition}</p>
              </div>
              <div>
                <p className="font-semibold text-[#111318] dark:text-white mb-0.5">Body Alignment</p>
                <p className="text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{variation.alignmentCue}</p>
              </div>
            </div>

            <div className="pt-2 border-t border-[#E2E5EA] dark:border-[#222730]">
              <p className="font-semibold text-[#111318] dark:text-white mb-1">Common Mistakes</p>
              <ul className="list-disc list-inside space-y-0.5 text-[#5A6270] dark:text-[#949BA6]">
                {variation.commonMistakes.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>

            <p className="pt-2 border-t border-[#E2E5EA] dark:border-[#222730] text-[11px] text-[#5A6270] dark:text-[#949BA6]">
              <strong className="text-[#111318] dark:text-white">Progression:</strong> {trainer.progressionNote}
            </p>

            {/* Exact-Match Video Player & Mentor Actions */}
            <div className="space-y-2.5 pt-2">
              <InlineVideoTriggerBar
                compact
                onWatch={() => openVariationVideo(true)}
                onSearchMore={() => openVariationVideo(false)}
              />
              <button
                onClick={() =>
                  openMentor({
                    mode: 'form_check',
                    prompt: `Coach me on ${variation.name} (${trainer.name}) for my ${level} level. Share posture corrections, breathing cues, and a verified YouTube tutorial.`,
                    extraContext: { activeExerciseName: variation.name },
                  })
                }
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2027]"
              >
                <MessageSquareText className="w-3.5 h-3.5" /> Ask Coach Gemini
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: ACTIVE SESSION TRACKER */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-5">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E2E5EA] dark:border-[#222730]">
              <div>
                <p className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 uppercase tracking-wider">
                  {variation.mode === 'time' ? 'Time Mode' : 'Rep Mode'}
                </p>
                <h3 className="text-lg font-bold text-[#111318] dark:text-white">
                  Set {currentSet} <span className="text-[#5A6270] dark:text-[#949BA6] font-normal text-sm">of {targetSets}</span>
                </h3>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Target</p>
                <p className="font-mono-num text-sm font-bold text-[#111318] dark:text-white">
                  {targetValue} {variation.mode === 'time' ? 'sec' : 'reps'}
                </p>
              </div>
            </div>

            {variation.mode === 'time' ? (
              /* TIME MODE STOPWATCH */
              <div className="space-y-5">
                <div className="text-center py-4 rounded-2xl bg-[#F5F6F8] dark:bg-[#0E1116] border border-[#E2E5EA] dark:border-[#222730]">
                  <div className="flex items-center justify-center gap-1.5 text-xs text-[#5A6270] dark:text-[#949BA6] mb-1">
                    <Timer className="w-3.5 h-3.5 text-orange-500" />
                    <span>{timerRunning ? 'Hold in progress' : elapsedMs > 0 ? 'Paused' : 'Ready to time hold'}</span>
                  </div>
                  <p className="font-mono-num text-4xl sm:text-6xl font-extrabold text-[#111318] dark:text-white tracking-tight">
                    {formatDuration(elapsedSec)}
                    <span className="text-2xl text-[#5A6270] dark:text-[#949BA6]">.{elapsedTenths}</span>
                  </p>
                  <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-2">
                    {elapsedSec >= targetValue ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        Target reached (+{elapsedSec - targetValue}s bonus)
                      </span>
                    ) : (
                      <span>{targetValue - elapsedSec}s remaining to reach target</span>
                    )}
                  </p>
                  <div className="mx-6 mt-3 h-2 rounded-full bg-slate-200 dark:bg-[#222730] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${elapsedSec >= targetValue ? 'bg-emerald-500' : 'bg-orange-600'}`}
                      style={{ width: `${timePct}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {timerRunning ? (
                    <button
                      onClick={pauseTimer}
                      className="min-h-[48px] px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Pause className="w-4 h-4" /> Pause
                    </button>
                  ) : (
                    <button
                      onClick={startOrResumeTimer}
                      className="min-h-[48px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-4 h-4 fill-current" /> {elapsedMs > 0 ? 'Resume' : 'Start Hold'}
                    </button>
                  )}
                  <button
                    onClick={() => logCurrentSet(elapsedSec)}
                    disabled={elapsedSec <= 0}
                    className="min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" /> Log {elapsedSec}s
                  </button>
                  <button
                    onClick={resetTimer}
                    className="col-span-2 sm:col-span-1 min-h-[48px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2027]"
                  >
                    <RotateCcw className="w-4 h-4" /> Reset
                  </button>
                </div>

                {/* Manual duration correction */}
                <div className="pt-3 border-t border-[#E2E5EA] dark:border-[#222730] flex flex-wrap items-center justify-between gap-3">
                  <label className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                    Manual duration correction (sec)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={1800}
                      value={manualSecInput}
                      onChange={(e) => setManualSecInput(e.target.value)}
                      className="w-20 min-h-[40px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-sm font-bold text-center"
                    />
                    <button
                      onClick={() => logCurrentSet(Number(manualSecInput) || 0)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] text-xs font-semibold"
                    >
                      Save Hold
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* REP MODE MANUAL COUNTER */
              <div className="space-y-5">
                <div className="text-center py-5 rounded-2xl bg-[#F5F6F8] dark:bg-[#0E1116] border border-[#E2E5EA] dark:border-[#222730]">
                  <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mb-2">Completed Repetitions</p>
                  <div className="flex items-center justify-center gap-4">
                    <button
                      onClick={() => setRepCount((c) => Math.max(0, c - 1))}
                      aria-label="Decrease reps"
                      className="min-h-[52px] min-w-[52px] rounded-2xl bg-white dark:bg-[#1C2027] border border-[#E2E5EA] dark:border-[#2B323E] flex items-center justify-center hover:border-orange-500/50 active:scale-95 transition"
                    >
                      <Minus className="w-5 h-5" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={repCount}
                      onChange={(e) => setRepCount(Math.max(0, Number(e.target.value) || 0))}
                      aria-label="Repetitions completed"
                      className="w-20 sm:w-24 min-h-[52px] sm:min-h-[56px] text-center rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#2B323E] font-mono-num text-3xl sm:text-4xl font-extrabold text-[#111318] dark:text-white focus:outline-none focus:border-orange-500"
                    />
                    <button
                      onClick={() => setRepCount((c) => c + 1)}
                      aria-label="Increase reps"
                      className="min-h-[52px] min-w-[52px] rounded-2xl bg-white dark:bg-[#1C2027] border border-[#E2E5EA] dark:border-[#2B323E] flex items-center justify-center hover:border-orange-500/50 active:scale-95 transition"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-center gap-2 mt-4">
                    {[-5, +5, targetValue].map((val, i) => (
                      <button
                        key={i}
                        onClick={() =>
                          i === 2
                            ? setRepCount(targetValue)
                            : setRepCount((c) => Math.max(0, c + val))
                        }
                        className="min-h-[34px] px-3 rounded-lg bg-white dark:bg-[#1C2027] border border-[#E2E5EA] dark:border-[#2B323E] text-xs font-mono-num font-semibold text-[#5A6270] dark:text-[#949BA6] hover:text-orange-500"
                      >
                        {i === 2 ? `Target (${targetValue})` : `${val > 0 ? '+' : ''}${val}`}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-3">
                    Manual tracking — no camera or sensor auto-counting.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    onClick={() => logCurrentSet(repCount)}
                    disabled={repCount <= 0}
                    className="min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" /> Log {repCount} Reps & Rest
                  </button>
                  <button
                    onClick={() => setRestRemaining(variation.recommendedRestSec)}
                    className="min-h-[48px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2027]"
                  >
                    <Clock className="w-4 h-4 text-orange-500" /> Start {variation.recommendedRestSec}s Rest
                  </button>
                </div>
              </div>
            )}

            {/* Current Session Logged Sets */}
            {sessionSetsLogged.length > 0 && (
              <div className="pt-3 border-t border-[#E2E5EA] dark:border-[#222730] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#111318] dark:text-white">
                    Logged this session ({sessionSetsLogged.length})
                  </span>
                  <button
                    onClick={() => {
                      setSessionSetsLogged([]);
                      setCurrentSet(1);
                      setRestRemaining(0);
                    }}
                    className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline"
                  >
                    Finish & Reset Session
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {sessionSetsLogged.map((s) => (
                    <span
                      key={s.id}
                      className="font-mono-num text-xs px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20"
                    >
                      {s.value} {s.mode === 'time' ? 's' : 'reps'}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Previous / Next Variation Navigation */}
            <div className="pt-3 border-t border-[#E2E5EA] dark:border-[#222730] flex items-center justify-between gap-2">
              <button
                onClick={() => setVariationIdx((i) => Math.max(0, i - 1))}
                disabled={variationIdx === 0}
                className="min-h-[42px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" /> Previous
              </button>
              <button
                onClick={() => setVariationIdx((i) => Math.min(trainer.variations.length - 1, i + 1))}
                disabled={variationIdx >= trainer.variations.length - 1}
                className="min-h-[42px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1 disabled:opacity-40"
              >
                Next Variation <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* PROGRESS CHART (WEEKLY / MONTHLY) */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#111318] dark:text-white">
              {trainer.shortTitle} Progress ({chartRange === 'week' ? 'Last 7 Days' : 'Last 30 Days'})
            </h3>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
              Total daily {trainer.targetUnitLabel} from saved sessions.
            </p>
          </div>
          <div className="inline-flex items-center p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730] self-start sm:self-auto">
            {(['week', 'month'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setChartRange(r)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold capitalize ${
                  chartRange === r
                    ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                    : 'text-[#5A6270] dark:text-[#949BA6]'
                }`}
              >
                {r === 'week' ? 'Weekly' : 'Monthly'}
              </button>
            ))}
          </div>
        </div>

        {hasChartData ? (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#949BA6', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  interval={chartRange === 'month' ? 4 : 0}
                />
                <YAxis tick={{ fill: '#949BA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(249,115,22,0.08)' }}
                  contentStyle={{
                    backgroundColor: '#13161B',
                    border: '1px solid #262C36',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#F2F4F7',
                  }}
                  formatter={(v) => [`${v ?? 0} ${trainer.targetUnitLabel}`, trainer.shortTitle]}
                />
                <Bar dataKey="value" fill="#EA580C" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            title={`No ${trainer.shortTitle.toLowerCase()} logs yet`}
            description={`Log your first set above to start building your ${chartRange === 'week' ? 'weekly' : 'monthly'} progress graph and personal bests.`}
          />
        )}
      </div>

      {/* TRAINER HISTORY */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E5EA] dark:border-[#222730] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#111318] dark:text-white">
            {trainer.shortTitle} History ({trainerLogs.length})
          </h3>
          {dbPRs.filter((p) => p.trainerId === trainer.id).length > 0 && (
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5" />
              {dbPRs.filter((p) => p.trainerId === trainer.id).length} variation PRs
            </span>
          )}
        </div>
        {trainerLogs.length === 0 ? (
          <p className="px-5 py-6 text-xs text-[#5A6270] dark:text-[#949BA6]">
            Completed holds and rep sets for {trainer.name} will appear here automatically.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B] max-h-80 overflow-y-auto">
            {trainerLogs.slice(0, 40).map((log) => {
              const score = log.mode === 'time' ? log.durationSec : log.repsCompleted;
              const pr = dbPRs.find(
                (p) => p.trainerId === log.trainerId && p.variationId === log.variationId
              );
              const isBest = pr && pr.bestValue === score;
              return (
                <div key={log.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-1.5">
                      {log.variationName}
                      {isBest && (
                        <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                          <Trophy className="w-3 h-3" /> PR
                        </span>
                      )}
                    </p>
                    <MetaRow items={[log.date, log.mode === 'time' ? 'Timed hold' : 'Rep set', log.difficulty, log.note]} />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-num text-sm font-bold text-orange-600 dark:text-orange-400">
                      {score} {log.mode === 'time' ? 'sec' : 'reps'}
                    </span>
                    <button
                      onClick={() => onDeleteLog(log.id)}
                      aria-label="Delete log entry"
                      className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-[#5A6270] hover:text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <ExerciseVideoModal
        open={Boolean(videoModal)}
        onClose={() => setVideoModal(null)}
        target={videoModal?.target || null}
        autoPlayFirst={videoModal?.autoPlay ?? true}
      />
    </div>
  );
}

/* ============================================================================
 * 7-DAY DAILY WORKOUT PLANNER (Editable Days 1–7 + Level & Recovery Scaling)
 * ============================================================================ */

interface WeeklyPlannerViewProps {
  schedule: DailyScheduleDay[];
  defaultLevel: ExperienceLevel;
  onSaveDay: (dayNumber: number, updated: DailyScheduleDay) => void;
  onReset: () => void;
  onLaunchSlot: (slot: DailyScheduleSlot) => void;
  onApplyScale: (factor: number, label: string) => void;
}

function WeeklyPlannerView({
  schedule,
  defaultLevel,
  onSaveDay,
  onReset,
  onLaunchSlot,
  onApplyScale,
}: WeeklyPlannerViewProps) {
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [draft, setDraft] = useState<DailyScheduleDay | null>(null);

  const beginEdit = (day: DailyScheduleDay) => {
    setEditingDay(day.dayNumber);
    setDraft({
      ...day,
      slots: day.slots.map((s) => ({ ...s })),
    });
  };

  const addSlotToDraft = () => {
    if (!draft) return;
    const t = CORE_TRAINERS[0];
    const v = t.variations[0];
    setDraft({
      ...draft,
      isRecovery: false,
      slots: [
        ...draft.slots,
        {
          id: `slot_${Date.now()}`,
          label: t.shortTitle,
          trainerId: t.id,
          variationId: v.id,
          sets: 3,
          target: v.defaultTarget[defaultLevel].target,
          mode: v.mode,
        },
      ],
    });
  };

  return (
    <div className="space-y-4">
      {/* Scaling helper bar */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-[#111318] dark:text-white mr-1">Adjust Volume:</span>
          <button
            onClick={() => onApplyScale(0.75, 'Recovery (-25%)')}
            className="min-h-[36px] px-3 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/40 font-medium"
          >
            Recovery (-25%)
          </button>
          <button
            onClick={() => onApplyScale(1.15, 'Progressive (+15%)')}
            className="min-h-[36px] px-3 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/40 font-medium"
          >
            Level Up (+15%)
          </button>
        </div>
        <button
          onClick={onReset}
          className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:text-orange-500 flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset Default 7-Day Split
        </button>
      </div>

      {/* Days 1–7 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {schedule.map((day) => {
          const isEditing = editingDay === day.dayNumber && draft;

          return (
            <div
              key={day.dayNumber}
              className={`rounded-2xl border p-5 space-y-3 ${
                day.isRecovery
                  ? 'bg-[#F5F6F8] dark:bg-[#101318] border-[#E2E5EA] dark:border-[#222730]'
                  : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730]'
              }`}
            >
              {isEditing ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-bold text-orange-600 dark:text-orange-400">
                      Day {draft.dayNumber}
                    </span>
                    <label className="text-xs flex items-center gap-1.5 text-[#5A6270] dark:text-[#949BA6]">
                      <input
                        type="checkbox"
                        checked={draft.isRecovery}
                        onChange={(e) => setDraft({ ...draft, isRecovery: e.target.checked })}
                      />
                      Recovery / Rest Day
                    </label>
                  </div>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold"
                  />
                  <textarea
                    rows={2}
                    value={draft.notes}
                    onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
                  />

                  <div className="space-y-2">
                    {draft.slots.map((slot, sIdx) => {
                      const trainerSpec = getCoreTrainerById(slot.trainerId ?? 'plank');
                      return (
                        <div key={slot.id} className="grid grid-cols-12 gap-1.5 items-center">
                          <select
                            value={slot.trainerId}
                            onChange={(e) => {
                              const nextTrainer = getCoreTrainerById(e.target.value as CoreTrainerId);
                              const nextVar = nextTrainer.variations[0];
                              setDraft({
                                ...draft,
                                slots: draft.slots.map((item, idx) =>
                                  idx === sIdx
                                    ? {
                                        ...item,
                                        trainerId: nextTrainer.id,
                                        variationId: nextVar.id,
                                        label: nextTrainer.shortTitle,
                                        mode: nextVar.mode,
                                      }
                                    : item
                                ),
                              });
                            }}
                            className="col-span-4 min-h-[34px] px-2 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-[11px]"
                          >
                            {CORE_TRAINERS.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.shortTitle}
                              </option>
                            ))}
                          </select>
                          <select
                            value={slot.variationId}
                            onChange={(e) => {
                              const foundVar = trainerSpec.variations.find((v) => v.id === e.target.value);
                              if (!foundVar) return;
                              setDraft({
                                ...draft,
                                slots: draft.slots.map((item, idx) =>
                                  idx === sIdx
                                    ? { ...item, variationId: foundVar.id, mode: foundVar.mode }
                                    : item
                                ),
                              });
                            }}
                            className="col-span-4 min-h-[34px] px-2 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-[11px]"
                          >
                            {trainerSpec.variations.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={slot.sets}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                slots: draft.slots.map((item, idx) =>
                                  idx === sIdx ? { ...item, sets: Math.max(1, Number(e.target.value) || 1) } : item
                                ),
                              })
                            }
                            aria-label="Sets"
                            className="col-span-1 min-h-[34px] px-1 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-[11px] text-center"
                          />
                          <input
                            type="number"
                            min={1}
                            max={600}
                            value={slot.target}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                slots: draft.slots.map((item, idx) =>
                                  idx === sIdx ? { ...item, target: Math.max(1, Number(e.target.value) || 1) } : item
                                ),
                              })
                            }
                            aria-label="Target reps or seconds"
                            className="col-span-2 min-h-[34px] px-1 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-[11px] text-center"
                          />
                          <button
                            onClick={() =>
                              setDraft({
                                ...draft,
                                slots: draft.slots.filter((_, idx) => idx !== sIdx),
                              })
                            }
                            aria-label="Remove slot"
                            className="col-span-1 min-h-[34px] flex items-center justify-center text-[#5A6270] hover:text-red-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E5EA] dark:border-[#222730]">
                    <button
                      onClick={addSlotToDraft}
                      className="min-h-[34px] px-2.5 rounded-lg text-xs font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-600/10 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Exercise
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setEditingDay(null);
                          setDraft(null);
                        }}
                        className="min-h-[34px] px-3 rounded-lg text-xs font-semibold border border-[#E2E5EA] dark:border-[#262C36]"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => {
                          onSaveDay(draft.dayNumber, draft);
                          setEditingDay(null);
                          setDraft(null);
                        }}
                        className="min-h-[34px] px-3 rounded-lg text-xs font-semibold bg-orange-600 text-white"
                      >
                        Save Day
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono-num text-[11px] font-bold text-orange-600 dark:text-orange-400">
                        Day {day.dayNumber} {day.isRecovery ? '· Recovery' : ''}
                      </p>
                      <h3 className="text-sm font-bold text-[#111318] dark:text-white mt-0.5">{day.title}</h3>
                    </div>
                    <button
                      onClick={() => beginEdit(day)}
                      className="min-h-[34px] px-2.5 rounded-lg text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-200/70 dark:hover:bg-[#1C2027] flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  </div>

                  {day.notes && (
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{day.notes}</p>
                  )}

                  {day.slots.length > 0 ? (
                    <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B] pt-1">
                      {day.slots.map((slot) => {
                        const t = getCoreTrainerById(slot.trainerId ?? 'plank');
                        const v = t.variations.find((x) => x.id === slot.variationId) || t.variations[0];
                        return (
                          <div key={slot.id} className="py-2.5 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#111318] dark:text-white truncate">{v.name}</p>
                              <MetaRow
                                items={[
                                  t.shortTitle,
                                  `${slot.sets} × ${slot.target}${slot.mode === 'time' ? 's' : ''}`,
                                ]}
                              />
                            </div>
                            <button
                              onClick={() => onLaunchSlot(slot)}
                              className="min-h-[34px] px-3 rounded-lg bg-orange-600/12 text-orange-700 dark:text-orange-300 hover:bg-orange-600 hover:text-white text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1"
                            >
                              <Play className="w-3 h-3 fill-current" /> Train
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6] pt-1">
                      No structured sets scheduled — prioritize mobility, hydration, and sleep.
                    </p>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
