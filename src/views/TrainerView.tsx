import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  MessageSquareText,
  Pause,
  Play,
  Plus,
  SkipForward,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  Vibrate,
  Mic,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getProgramById } from '../data/programs';
import { EXERCISES, getExerciseById } from '../data/exercises';
import { CORE_TRAINERS } from '../data/coreTrainers';
import { CompletedSet, LoggedExercise, WorkoutSession } from '../types/fitness';
import { detectSessionPRs, getOverloadRecommendation, parseTargetRepRange } from '../engines/progression';
import { formatDuration, formatWeight, inputToKg, shortDateLabel, todayISO, weightValue } from '../engines/science';
import { playSound, speakCue, triggerHaptic } from '../engines/audio';
import { StickmanAnimator } from '../components/StickmanAnimator';
import { CoreTrainerSuite } from '../components/CoreTrainerSuite';
import { BodyGarageView } from '../components/BodyGarageView';
import { EmptyState, MetaRow } from '../components/ui/Primitives';
import { ExerciseVideoModal, InlineVideoTriggerBar } from '../components/ExerciseVideoPlayer';
import { VideoSearchTarget } from '../engines/videoSearch';
import { ExerciseIllustration } from '../components/visuals/ExerciseIllustration';
import { AnimatedExerciseIcon } from '../components/visuals/AnimatedExerciseIcon';
import { ExerciseHistoryModal } from '../components/memory/ExerciseHistoryModal';
import {
  compareCurrentVsPrevious,
  computeSmartWeightRecommendation,
  getExerciseHistory,
  getLastSessionSnapshot,
} from '../engines/workoutMemoryEngine';
import {
  buildSyncedTrainerDraft,
  computePlanCompletion,
  computeSafeOverloadRecommendation,
  formatPreviousRepsList,
  getEffectiveProgram,
  getTodayWeekdayMonIndex,
  isCalendarLockedProgram,
  isCompoundExercise,
} from '../engines/workoutSyncEngine';

interface SessionRowState {
  exerciseId: string;
  plannedExerciseId?: string;
  targetReps: string;
  restSec: number;
  sets: CompletedSet[];
  painReported: boolean;
  recoveryRating: 'poor' | 'fair' | 'good' | 'great';
  skipped?: boolean;
}

export function TrainerView() {
  const {
    db,
    trainerDraft,
    clearTrainerDraft,
    addWorkoutSession,
    deleteWorkoutSession,
    updateSettings,
    openMentor,
    activeCoreTrainerId,
    setActiveCoreTrainerId,
    openBodyGarageRequest,
    setOpenBodyGarageRequest,
    regenerateAdaptiveSchedule,
    toast,
  } = useApp();

  const [showPlannerInline, setShowPlannerInline] = useState(false);
  const [showBodyGarage, setShowBodyGarage] = useState(false);

  useEffect(() => {
    if (openBodyGarageRequest) {
      setShowBodyGarage(true);
      setActiveCoreTrainerId(null);
      setShowPlannerInline(false);
      setOpenBodyGarageRequest(false);
    }
  }, [openBodyGarageRequest, setActiveCoreTrainerId, setOpenBodyGarageRequest]);
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionPaused, setSessionPaused] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('');
  const [programRef, setProgramRef] = useState<{ programId?: string; programDayId?: string }>({});
  const [rows, setRows] = useState<SessionRowState[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restRemaining, setRestRemaining] = useState(0);
  const [restTotal, setRestTotal] = useState(90);
  const [overallRecovery, setOverallRecovery] = useState<'poor' | 'fair' | 'good' | 'great'>('good');
  const [startedAtIso, setStartedAtIso] = useState<string>('');
  const [repPulseCount, setRepPulseCount] = useState(0);
  const [addExerciseId, setAddExerciseId] = useState(EXERCISES[0].id);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [showVideoMode, setShowVideoMode] = useState(false);
  const [videoModal, setVideoModal] = useState<{ target: VideoSearchTarget; autoPlay: boolean } | null>(null);
  const [historyExerciseId, setHistoryExerciseId] = useState<string | null>(null);
  const restWarnedRef = useRef(false);

  const initSession = (
    title: string,
    exerciseIds: string[],
    targetRepsByEx?: Record<string, string>,
    targetSetsByEx?: Record<string, number>,
    restSecByEx?: Record<string, number>,
    meta?: { programId?: string; programDayId?: string }
  ) => {
    const builtRows: SessionRowState[] = exerciseIds
      .map((exId): SessionRowState | null => {
        const ex = getExerciseById(exId);
        if (!ex) return null;
        const targetReps = targetRepsByEx?.[exId] || ex.defaultReps;
        const targetSets = targetSetsByEx?.[exId] || ex.defaultSets;
        const restSec = restSecByEx?.[exId] || ex.defaultRestSec || db.settings.defaultRestSec;
        const rec = computeSafeOverloadRecommendation(
          ex,
          targetReps,
          db.workoutSessions,
          db.profile.hypertrophyMode
        );
        const repRange = parseTargetRepRange(rec.suggestedReps);

        const defaultWeight = rec.suggestedWeightKg > 0 ? rec.suggestedWeightKg : ex.equipment === 'Bodyweight' ? 0 : 20;

        const sets: CompletedSet[] = Array.from({ length: targetSets }).map((_, i) => ({
          id: `s_${exId}_${i}_${Date.now()}`,
          setNumber: i + 1,
          weightKg: defaultWeight,
          reps: repRange.min,
          rir: db.profile.hypertrophyMode ? 1 : 2,
          completed: false,
          timestamp: new Date().toISOString(),
        }));

        return {
          exerciseId: exId,
          plannedExerciseId: exId,
          targetReps,
          restSec,
          sets,
          painReported: false,
          recoveryRating: 'good',
          skipped: false,
        };
      })
      .filter((x): x is SessionRowState => x !== null);

    setSessionTitle(title);
    setProgramRef(meta || {});
    setRows(builtRows);
    setCurrentIdx(0);
    setElapsedSec(0);
    setRestRemaining(0);
    setSessionPaused(false);
    setSessionActive(true);
    setStartedAtIso(new Date().toISOString());
    playSound('workout_start', db.settings.soundEnabled);
    triggerHaptic(60, db.settings.vibrationEnabled);
    speakCue(`Starting ${title}`, db.settings.voiceEnabled);
  };

  // Consume incoming draft from Home or WorkoutView
  useEffect(() => {
    if (trainerDraft) {
      initSession(
        trainerDraft.title,
        trainerDraft.exerciseIds,
        trainerDraft.targetRepsByEx,
        trainerDraft.targetSetsByEx,
        trainerDraft.restSecByEx,
        { programId: trainerDraft.programId, programDayId: trainerDraft.programDayId }
      );
      clearTrainerDraft();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trainerDraft]);

  // Elapsed workout timer
  useEffect(() => {
    if (!sessionActive || sessionPaused) return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [sessionActive, sessionPaused]);

  // Rest countdown timer
  useEffect(() => {
    if (restRemaining <= 0) {
      restWarnedRef.current = false;
      return;
    }
    if (sessionPaused) return;
    const t = setInterval(() => {
      setRestRemaining((prev) => {
        if (prev === 4 && !restWarnedRef.current) {
          restWarnedRef.current = true;
          playSound('rest_tick', db.settings.soundEnabled);
        }
        if (prev <= 1) {
          playSound('rest_complete', db.settings.soundEnabled);
          triggerHaptic([100, 60, 100], db.settings.vibrationEnabled);
          speakCue('Rest complete. Start your next set.', db.settings.voiceEnabled);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [restRemaining, sessionPaused, db.settings.soundEnabled, db.settings.vibrationEnabled, db.settings.voiceEnabled]);

  const currentRow = rows[currentIdx];
  const currentExercise = currentRow ? getExerciseById(currentRow.exerciseId) : undefined;

  const currentRec = useMemo(() => {
    if (!currentExercise || !currentRow) return null;
    return computeSafeOverloadRecommendation(
      currentExercise,
      currentRow.targetReps,
      db.workoutSessions,
      db.profile.hypertrophyMode,
      currentRow.recoveryRating
    );
  }, [currentExercise, currentRow, db.workoutSessions, db.profile.hypertrophyMode]);

  const planCompletion = useMemo(() => computePlanCompletion(rows), [rows]);

  const liveVolumeKg = Math.round(
    rows.reduce(
      (sum, r) => sum + r.sets.filter((s) => s.completed && !s.isWarmup).reduce((s2, st) => s2 + st.weightKg * st.reps, 0),
      0
    )
  );

  const toggleSkipCurrentExercise = () => {
    setRows((prev) =>
      prev.map((r, idx) => (idx === currentIdx ? { ...r, skipped: !r.skipped } : r))
    );
  };

  const substituteCurrentExercise = (newExerciseId: string) => {
    const newEx = getExerciseById(newExerciseId);
    if (!newEx) return;
    const rec = computeSafeOverloadRecommendation(
      newEx,
      currentRow?.targetReps || newEx.defaultReps,
      db.workoutSessions,
      db.profile.hypertrophyMode
    );
    const defaultWeight = rec.suggestedWeightKg > 0 ? rec.suggestedWeightKg : newEx.equipment === 'Bodyweight' ? 0 : 20;
    const repRange = parseTargetRepRange(rec.suggestedReps);
    setRows((prev) =>
      prev.map((r, idx) => {
        if (idx !== currentIdx) return r;
        return {
          ...r,
          exerciseId: newEx.id,
          plannedExerciseId: r.plannedExerciseId || r.exerciseId,
          skipped: false,
          sets: r.sets.map((s) => ({
            ...s,
            weightKg: s.completed ? s.weightKg : defaultWeight,
            reps: s.completed ? s.reps : repRange.min,
          })),
        };
      })
    );
    toast(`Swapped to ${newEx.name} (${newEx.equipment})`, 'neutral');
  };

  const toggleSetComplete = (setIndex: number) => {
    setRows((prev) =>
      prev.map((row, rIdx) => {
        if (rIdx !== currentIdx) return row;
        const updated = row.sets.map((s, sIdx) =>
          sIdx === setIndex ? { ...s, completed: !s.completed, timestamp: new Date().toISOString() } : s
        );
        const nowDone = updated[setIndex].completed;
        if (nowDone) {
          playSound('set_complete', db.settings.soundEnabled);
          triggerHaptic(50, db.settings.vibrationEnabled);
          if (row.restSec > 0) {
            setRestTotal(row.restSec);
            setRestRemaining(row.restSec);
          }
        }
        return { ...row, sets: updated };
      })
    );
  };

  const updateSetField = (setIndex: number, field: 'weightKg' | 'reps' | 'rir', val: number) => {
    setRows((prev) =>
      prev.map((row, rIdx) => {
        if (rIdx !== currentIdx) return row;
        return {
          ...row,
          sets: row.sets.map((s, sIdx) => (sIdx === setIndex ? { ...s, [field]: Math.max(0, val) } : s)),
        };
      })
    );
  };

  const addSetToCurrent = () => {
    setRows((prev) =>
      prev.map((row, rIdx) => {
        if (rIdx !== currentIdx) return row;
        const last = row.sets[row.sets.length - 1];
        return {
          ...row,
          sets: [
            ...row.sets,
            {
              id: `s_${row.exerciseId}_${Date.now()}`,
              setNumber: row.sets.length + 1,
              weightKg: last?.weightKg || 20,
              reps: last?.reps || 10,
              rir: last?.rir ?? 1,
              completed: false,
              timestamp: new Date().toISOString(),
            },
          ],
        };
      })
    );
  };

  const finishWorkout = () => {
    const loggedExercises: LoggedExercise[] = rows.map((r) => ({
      exerciseId: r.exerciseId,
      sets: r.sets.filter((s) => s.completed),
      painReported: r.painReported,
      recoveryRating: r.recoveryRating,
    }));

    const completedSetsCount = loggedExercises.reduce((sum, e) => sum + e.sets.length, 0);
    if (completedSetsCount === 0) {
      toast('Check off at least one completed set before finishing.', 'warning');
      return;
    }

    const prs = detectSessionPRs(
      loggedExercises.map((e) => ({
        exerciseId: e.exerciseId,
        exerciseName: getExerciseById(e.exerciseId)?.name || e.exerciseId,
        sets: e.sets,
      })),
      db.workoutSessions
    );

    const skippedExerciseIds = rows
      .filter((r) => r.skipped && !r.sets.some((s) => s.completed))
      .map((r) => r.exerciseId);

    const substitutedExercises = rows
      .filter((r) => r.plannedExerciseId && r.plannedExerciseId !== r.exerciseId)
      .map((r) => ({
        plannedExerciseId: r.plannedExerciseId as string,
        actualExerciseId: r.exerciseId,
      }));

    const session: WorkoutSession = {
      id: `ws_${Date.now()}`,
      programId: programRef.programId,
      programDayId: programRef.programDayId,
      title: sessionTitle || 'Training Session',
      startedAt: startedAtIso || new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      durationSec: Math.max(60, elapsedSec),
      totalVolumeKg: liveVolumeKg,
      totalSets: completedSetsCount,
      exercises: loggedExercises.filter((e) => e.sets.length > 0),
      prsAchieved: prs,
      overallRecovery,
      hypertrophyModeUsed: db.profile.hypertrophyMode,
      skippedExerciseIds: skippedExerciseIds.length > 0 ? skippedExerciseIds : undefined,
      substitutedExercises: substitutedExercises.length > 0 ? substitutedExercises : undefined,
      planCompletionPct: planCompletion.completionPct,
    };

    addWorkoutSession(session);
    regenerateAdaptiveSchedule(true);
    if (programRef.programId) {
      const prog = getProgramById(programRef.programId);
      if (isCalendarLockedProgram(prog)) {
        updateSettings({ activeProgramDayIndex: getTodayWeekdayMonIndex() });
      } else {
        updateSettings({
          activeProgramDayIndex: (db.settings.activeProgramDayIndex + 1) % prog.days.length,
        });
      }
    }
    if (prs.length > 0) {
      playSound('achievement', db.settings.soundEnabled);
      toast(`${prs.length} new Personal Record${prs.length > 1 ? 's' : ''} achieved!`, 'success');
    }
    setSessionActive(false);
    setRestRemaining(0);
  };

  const activeProgram = getEffectiveProgram(db.settings.activeProgramId, db.customProgramDays);
  const activeDay = isCalendarLockedProgram(activeProgram)
    ? activeProgram.days[getTodayWeekdayMonIndex()]
    : activeProgram.days[db.settings.activeProgramDayIndex % activeProgram.days.length];

  if (!sessionActive && showBodyGarage) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => setShowBodyGarage(false)}
          className="min-h-[40px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold inline-flex items-center gap-1.5 text-[#111318] dark:text-white hover:bg-slate-100 dark:hover:bg-[#1C2027]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Trainer Hub
        </button>
        <BodyGarageView />
      </div>
    );
  }

  if (!sessionActive && (activeCoreTrainerId || showPlannerInline)) {
    return (
      <div className="space-y-6">
        <CoreTrainerSuite
          initialTrainerId={activeCoreTrainerId}
          defaultSubView={showPlannerInline ? 'planner' : 'hub'}
          onBackToHub={() => {
            setActiveCoreTrainerId(null);
            setShowPlannerInline(false);
          }}
        />
      </div>
    );
  }

  if (!sessionActive) {
    const today = todayISO();
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111318] dark:text-white">
              Interactive Personal Trainer
            </h1>
            <p className="text-sm text-[#5A6270] dark:text-[#949BA6] mt-1">
              Animated form guides, progressive overload suggestions, RIR tracking, and rest timers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => updateSettings({ soundEnabled: !db.settings.soundEnabled })}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 ${
                db.settings.soundEnabled
                  ? 'bg-orange-600/10 border-orange-500/30 text-orange-600 dark:text-orange-400'
                  : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
              }`}
            >
              {db.settings.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              Sound
            </button>
            <button
              onClick={() => updateSettings({ vibrationEnabled: !db.settings.vibrationEnabled })}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 ${
                db.settings.vibrationEnabled
                  ? 'bg-orange-600/10 border-orange-500/30 text-orange-600 dark:text-orange-400'
                  : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
              }`}
            >
              <Vibrate className="w-3.5 h-3.5" />
              Haptics
            </button>
            <button
              onClick={() => updateSettings({ voiceEnabled: !db.settings.voiceEnabled })}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 ${
                db.settings.voiceEnabled
                  ? 'bg-orange-600/10 border-orange-500/30 text-orange-600 dark:text-orange-400'
                  : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              Voice
            </button>
          </div>
        </div>

        {/* BODY GARAGE AI ADAPTIVE TRAINER ENTRY */}
        <div className="rounded-2xl bg-orange-600/8 border border-orange-500/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111318] dark:text-white">
                Muscle Mania AI Adaptive Trainer
              </h2>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5 leading-relaxed">
                Automatic exercise selection, calculated starting weights, progressive overload, safety swaps, muscle recovery monitoring, and weekly reports across 9 specialized programs.
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowBodyGarage(true)}
            className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Brain className="w-4 h-4" /> Open AI Trainer
          </button>
        </div>

        {/* QUICK START CARD */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-6 space-y-4">
            <div>
              <p className="text-xs text-orange-600 dark:text-orange-400 font-semibold">Up Next in {activeProgram.name}</p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#111318] dark:text-white mt-1">{activeDay.title}</h2>
              <MetaRow
                className="mt-1"
                items={[`${activeDay.slots.length} exercises`, `~${activeDay.estimatedMinutes} min`, activeDay.focusMuscles.join(', ')]}
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => {
                  const draft = buildSyncedTrainerDraft(activeProgram, activeDay, db.profile);
                  initSession(
                    draft.title,
                    draft.exerciseIds,
                    draft.targetRepsByEx,
                    draft.targetSetsByEx,
                    draft.restSecByEx,
                    { programId: draft.programId, programDayId: draft.programDayId }
                  );
                }}
                className="min-h-[46px] px-6 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold flex items-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4 fill-current" /> Start Scheduled Session
              </button>
              <button
                onClick={() => initSession('Freestyle Hypertrophy Session', ['db_incline_press', 'pullup_wide', 'bb_back_squat'])}
                className="min-h-[46px] px-5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white text-sm font-semibold hover:bg-slate-100 dark:hover:bg-[#1C2027] transition-colors"
              >
                Quick Freestyle
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#111318] dark:text-white">How Progressive Overload Works</h3>
            <ul className="space-y-2 text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">
              <li>1. Hit the upper rep target across all working sets with clean form.</li>
              <li>2. Next session automatically suggests +2.5 kg or +1 controlled rep.</li>
              <li>3. Flag <strong>Pain</strong> or <strong>Poor Recovery</strong> on any exercise to trigger a safe deload instead of increasing load.</li>
            </ul>
          </div>
        </div>

        {/* 5 DEDICATED CORE EXERCISE TRAINERS */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#111318] dark:text-white">5 Core Exercise Trainers</h2>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                Dedicated animated form guides, hold timers, and manual rep counters.
              </p>
            </div>
            <button
              onClick={() => setShowPlannerInline(true)}
              className="min-h-[38px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 text-[#111318] dark:text-white hover:border-orange-500/45 whitespace-nowrap shrink-0"
            >
              <CalendarDays className="w-3.5 h-3.5 text-orange-500" /> 7-Day Planner
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {CORE_TRAINERS.map((trainer) => {
              const doneToday = db.coreTrainerLogs
                .filter((l) => l.trainerId === trainer.id && l.date === today)
                .reduce((sum, l) => sum + (l.mode === 'time' ? l.durationSec : l.repsCompleted), 0);
              const target = db.coreDailyTargets[trainer.id] ?? trainer.defaultDailyTarget;
              const bestPR = db.coreTrainerPRs
                .filter((p) => p.trainerId === trainer.id)
                .sort((a, b) => b.bestValue - a.bestValue)[0];

              return (
                <button
                  key={trainer.id}
                  onClick={() => setActiveCoreTrainerId(trainer.id)}
                  className="text-left rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 hover:border-orange-500/50 transition-colors flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#111318] dark:text-white">{trainer.shortTitle}</span>
                    <ChevronRight className="w-3.5 h-3.5 text-[#5A6270] shrink-0" />
                  </div>
                  <p className="font-mono-num text-xs font-semibold text-orange-600 dark:text-orange-400">
                    {doneToday}/{target} {trainer.targetUnitLabel}
                  </p>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                    {bestPR
                      ? `PR: ${bestPR.bestValue}${bestPR.metric === 'seconds' ? 's' : ' reps'}`
                      : `${trainer.variations.length} variants`}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* WORKOUT HISTORY */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-[#111318] dark:text-white">Workout History</h2>
          {db.workoutSessions.length === 0 ? (
            <EmptyState
              title="No sessions recorded yet"
              description="Complete your first guided workout to unlock personal record tracking, volume charts, and automated progressive overload."
              actionLabel="Start Scheduled Session"
              onAction={() => {
                const r: Record<string, string> = {};
                const st: Record<string, number> = {};
                const rs: Record<string, number> = {};
                activeDay.slots.forEach((s) => {
                  r[s.exerciseId] = s.reps;
                  st[s.exerciseId] = s.sets;
                  rs[s.exerciseId] = s.restSec;
                });
                initSession(activeDay.title, activeDay.slots.map((s) => s.exerciseId), r, st, rs, {
                  programId: activeProgram.id,
                  programDayId: activeDay.id,
                });
              }}
            />
          ) : (
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] divide-y divide-[#E2E5EA] dark:divide-[#1E232B] overflow-hidden">
              {db.workoutSessions.map((s) => (
                <div key={s.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-[#111318] dark:text-white">{s.title}</h4>
                    <MetaRow
                      items={[
                        s.finishedAt.slice(0, 10),
                        formatDuration(s.durationSec),
                        `${s.totalSets} sets`,
                        `Recovery: ${s.overallRecovery}`,
                        s.hypertrophyModeUsed ? 'Hypertrophy Mode' : undefined,
                      ]}
                    />
                    {s.prsAchieved.length > 0 && (
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold mt-1 flex items-center gap-1">
                        <Trophy className="w-3.5 h-3.5" />
                        {s.prsAchieved.map((p) => `${p.exerciseName} ${p.metric} ${formatWeight(p.value, db.settings.units)}`).join(' · ')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono-num text-sm font-bold text-orange-600 dark:text-orange-400">
                      {Math.round(s.totalVolumeKg).toLocaleString()} kg
                    </span>
                    <button
                      onClick={() => deleteWorkoutSession(s.id)}
                      aria-label="Delete workout session"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5A6270] hover:text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  /* ACTIVE INTERACTIVE WORKOUT VIEW */
  return (
    <div className="space-y-5">
      {/* Sticky session progress bar */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-[#111318] dark:text-white truncate">{sessionTitle}</h1>
          <MetaRow
            items={[
              `Exercise ${currentIdx + 1} of ${rows.length}`,
              `${rows.reduce((sum, r) => sum + r.sets.filter((s) => s.completed).length, 0)}/${rows.reduce((sum, r) => sum + r.sets.length, 0)} sets done`,
              `${liveVolumeKg.toLocaleString()} kg volume`,
            ]}
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-xl bg-[#EBECEF] dark:bg-[#1C2027] font-mono-num text-sm font-bold flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-orange-500" />
            {formatDuration(elapsedSec)}
          </div>
          <button
            onClick={() => setSessionPaused((p) => !p)}
            aria-label={sessionPaused ? 'Resume workout' : 'Pause workout'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#E2E5EA] dark:border-[#262C36] hover:bg-slate-100 dark:hover:bg-[#1C2027]"
          >
            {sessionPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
          <button
            onClick={finishWorkout}
            className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
          >
            Finish
          </button>
        </div>
      </div>

      {/* Plan Completion Monitoring */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[#5A6270] dark:text-[#949BA6]">
          <span>
            Planned <strong className="text-[#111318] dark:text-white">{planCompletion.planned}</strong>
            {' · '}Completed <strong className="text-emerald-600 dark:text-emerald-400">{planCompletion.completed}</strong>
            {' · '}Skipped <strong className="text-amber-600 dark:text-amber-400">{planCompletion.skipped}</strong>
            {' · '}Remaining <strong className="text-[#111318] dark:text-white">{planCompletion.remaining}</strong>
          </span>
          <strong className="text-orange-600 dark:text-orange-400">{planCompletion.completionPct}% done</strong>
        </div>
        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#222730] overflow-hidden">
          <div
            className="h-full bg-orange-600 transition-all duration-300"
            style={{ width: `${planCompletion.completionPct}%` }}
          />
        </div>
      </div>

      {/* Animated Exercise Sequence Strip (Active animated · Completed check · Skipped muted · Upcoming subtle) */}
      <div className="scroll-rail flex items-center gap-2 pb-1">
        {rows.map((r, idx) => {
          const ex = getExerciseById(r.exerciseId);
          if (!ex) return null;
          const isActive = idx === currentIdx;
          const isDone = r.sets.some((s) => s.completed);
          const isSkipped = Boolean(r.skipped && !isDone);
          return (
            <button
              key={`${r.exerciseId}_${idx}`}
              type="button"
              onClick={() => setCurrentIdx(idx)}
              className={`shrink-0 flex items-center gap-2 p-1.5 pr-2.5 rounded-xl border text-left transition-all ${
                isActive
                  ? 'bg-orange-600/12 border-orange-500 text-[#111318] dark:text-white'
                  : isDone
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : isSkipped
                  ? 'bg-amber-500/10 border-amber-500/35 text-amber-700 dark:text-amber-300 opacity-80'
                  : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730] text-[#5A6270] dark:text-[#949BA6] opacity-85'
              }`}
            >
              <div className="relative shrink-0">
                <AnimatedExerciseIcon
                  exercise={ex}
                  size="xs"
                  animated={isActive}
                  active={isActive}
                />
                {isDone && (
                  <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center border border-[#0E1217]">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
              <div className="min-w-0 max-w-[115px]">
                <p className="text-[10px] font-bold leading-tight truncate">{idx + 1}. {ex.name}</p>
                <p className="text-[9px] font-mono-num opacity-80">
                  {isDone ? 'Completed' : isSkipped ? 'Skipped' : isActive ? 'Active Now' : `${r.sets.length} sets`}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* REST TIMER BANNER */}
      {restRemaining > 0 && (
        <div className="rounded-2xl bg-orange-600 text-white p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs opacity-90">Rest Timer</p>
            <p className="font-mono-num text-2xl sm:text-3xl font-extrabold">{formatDuration(restRemaining)}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setRestRemaining((r) => Math.max(0, r + 15))}
              className="min-h-[40px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold"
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

      {currentExercise && currentRow && (
        <div key={currentExercise.id} className="mm-anim-slide-in grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: ANIMATOR + FORM GUIDE */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3 sm:p-4 space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AnimatedExerciseIcon exercise={currentExercise} size="sm" animated active />
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-[#111318] dark:text-white leading-snug min-w-0 break-words">{currentExercise.name}</h2>
                    <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] truncate">
                      {currentExercise.primaryMuscle} · {currentExercise.equipment}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    onClick={() => setHistoryExerciseId(currentExercise.id)}
                    className="min-h-[30px] px-2.5 rounded-lg bg-orange-600/12 hover:bg-orange-600 text-orange-600 dark:text-orange-300 hover:text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors"
                  >
                    <History className="w-3.5 h-3.5" /> History
                  </button>
                  <button
                    onClick={() =>
                      openMentor({
                        mode: 'form_check',
                        prompt: currentRow.painReported
                          ? `I just flagged pain while doing ${currentExercise.name}. What should I adjust right now, and what safer alternative should I try?`
                          : `Give me strict form cues and a quick YouTube tutorial for ${currentExercise.name}.`,
                        extraContext: {
                          activeExerciseName: currentExercise.name,
                          painReported: currentRow.painReported,
                          sessionVolumeKg: liveVolumeKg,
                        },
                      })
                    }
                    className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1 whitespace-nowrap"
                  >
                    <MessageSquareText className="w-3.5 h-3.5" /> Mentor
                  </button>
                  <button
                    onClick={() => setShowVideoMode((v) => !v)}
                    className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6] hover:text-orange-500 whitespace-nowrap"
                  >
                    {showVideoMode ? 'Stickman' : 'Video URL'}
                  </button>
                </div>
              </div>

              {/* Live Exercise Actions: Substitute Machine / Skip */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <select
                  value={currentExercise.id}
                  onChange={(e) => substituteCurrentExercise(e.target.value)}
                  aria-label="Substitute exercise or machine"
                  className="flex-1 min-w-[170px] min-h-[36px] px-2.5 rounded-lg bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-medium text-[#111318] dark:text-white"
                >
                  {(() => {
                    const sameMuscle = EXERCISES.filter((ex) => ex.primaryMuscle === currentExercise.primaryMuscle);
                    const avail = sameMuscle.filter(
                      (alt) => alt.equipment === 'Bodyweight' || db.profile.equipment.includes(alt.equipment)
                    );
                    const others = sameMuscle.filter(
                      (alt) => alt.equipment !== 'Bodyweight' && !db.profile.equipment.includes(alt.equipment)
                    );
                    const fmt = (alt: (typeof sameMuscle)[number]) =>
                      `Swap: ${alt.name} (${alt.equipment}${isCompoundExercise(alt) ? ' · Compound' : ''})`;
                    return (
                      <>
                        {avail.length > 0 && (
                          <optgroup label="Your Available Equipment">
                            {avail.map((alt) => (
                              <option key={alt.id} value={alt.id}>
                                {fmt(alt)}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {others.length > 0 && (
                          <optgroup label="Other Machines & Equipment">
                            {others.map((alt) => (
                              <option key={alt.id} value={alt.id}>
                                {fmt(alt)}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </>
                    );
                  })()}
                </select>
                <button
                  type="button"
                  onClick={toggleSkipCurrentExercise}
                  className={`min-h-[36px] px-3 rounded-lg text-[11px] font-semibold border whitespace-nowrap transition-colors ${
                    currentRow.skipped
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                      : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6] hover:border-amber-500/40'
                  }`}
                >
                  {currentRow.skipped ? 'Unskip' : 'Skip Exercise'}
                </button>
              </div>

              {showVideoMode ? (
                <div className="space-y-2">
                  <input
                    type="url"
                    value={videoUrlInput}
                    onChange={(e) => setVideoUrlInput(e.target.value)}
                    placeholder="Paste direct MP4 workout video URL..."
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
                  />
                  {videoUrlInput ? (
                    <video src={videoUrlInput} controls className="w-full rounded-xl aspect-video bg-black" />
                  ) : (
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6] py-6 text-center">
                      Enter an optional MP4 link to play alongside your sets, or switch back to the animated stickman guide.
                    </p>
                  )}
                </div>
              ) : (
                <StickmanAnimator
                  exercise={currentExercise}
                  onRepComplete={() => setRepPulseCount((c) => c + 1)}
                />
              )}

              <InlineVideoTriggerBar
                compact
                onWatch={() =>
                  setVideoModal({
                    autoPlay: true,
                    target: {
                      exerciseName: currentExercise.name,
                      muscleGroup: currentExercise.primaryMuscle,
                      equipment: currentExercise.equipment,
                      difficulty: currentExercise.difficulty,
                    },
                  })
                }
                onSearchMore={() =>
                  setVideoModal({
                    autoPlay: false,
                    target: {
                      exerciseName: currentExercise.name,
                      muscleGroup: currentExercise.primaryMuscle,
                      equipment: currentExercise.equipment,
                      difficulty: currentExercise.difficulty,
                    },
                  })
                }
              />

              <div className="flex items-center justify-between text-xs text-[#5A6270] dark:text-[#949BA6]">
                <span>Demo cycles: <strong className="font-mono-num text-[#111318] dark:text-white">{repPulseCount}</strong></span>
                <button
                  onClick={() => setRepPulseCount(0)}
                  className="text-xs hover:text-orange-500"
                >
                  Reset counter
                </button>
              </div>

              <div className="pt-2 border-t border-[#E2E5EA] dark:border-[#222730] space-y-2">
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">
                  <strong className="text-[#111318] dark:text-white">Breathing:</strong> {currentExercise.breathing}
                </p>
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">
                  <strong className="text-[#111318] dark:text-white">Cue:</strong> {currentExercise.hypertrophyFocusNote}
                </p>
              </div>
            </div>

            {/* Progressive Overload Card */}
            {currentRec && (
              <div
                className={`rounded-2xl border p-4 space-y-1.5 ${
                  currentRec.action === 'deload'
                    ? 'bg-amber-500/10 border-amber-500/30'
                    : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#111318] dark:text-white">{currentRec.headline}</span>
                  {currentRec.estimated1RM > 0 && (
                    <span className="font-mono-num text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                      Est. 1RM {formatWeight(currentRec.estimated1RM, db.settings.units)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{currentRec.reason}</p>
              </div>
            )}
          </div>

          {/* RIGHT: MEMORY + COMPARISON + SET LOGGER */}
          <div className="lg:col-span-7 space-y-4">
            {(() => {
              const exHistory = getExerciseHistory(currentExercise.id, db.workoutSessions);
              const lastSnap = getLastSessionSnapshot(currentExercise.id, db.workoutSessions);
              const smartRec = computeSmartWeightRecommendation(lastSnap, db.settings.units);
              const comparison = compareCurrentVsPrevious(currentRow.sets, lastSnap, exHistory);
              return (
                <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3.5 sm:p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold uppercase tracking-wide text-[10px] text-orange-600 dark:text-orange-400">
                      {lastSnap ? `Last Session · ${shortDateLabel(lastSnap.date)}` : 'First Session Baseline'}
                    </span>
                    <button
                      onClick={() => setHistoryExerciseId(currentExercise.id)}
                      className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
                    >
                      <History className="w-3 h-3" /> All History ({exHistory.length})
                    </button>
                  </div>

                  {lastSnap && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#181C24] border border-[#E2E5EA] dark:border-[#252C38] p-2.5 space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[#5A6270] dark:text-[#949BA6]">
                          Previous Session ({shortDateLabel(lastSnap.date)})
                        </p>
                        <div className="font-mono-num space-y-0.5 text-[11px]">
                          <p className="text-[#111318] dark:text-white">
                            Weight: <strong>{formatWeight(lastSnap.topWeightKg, db.settings.units)}</strong> · Sets: <strong>{lastSnap.setsCompleted}</strong>
                          </p>
                          <p className="text-[#5A6270] dark:text-slate-300">
                            Reps: <strong className="text-[#111318] dark:text-white">{formatPreviousRepsList(lastSnap)}</strong>
                          </p>
                          <p className="text-orange-600 dark:text-orange-400">
                            PR: <strong>{formatWeight(lastSnap.personalRecordWeightKg, db.settings.units)}</strong>
                          </p>
                        </div>
                      </div>
                      <div className="rounded-xl bg-orange-600/8 border border-orange-500/25 p-2.5 space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-orange-600 dark:text-orange-400">
                          Current Session (Live)
                        </p>
                        <div className="font-mono-num space-y-0.5 text-[11px]">
                          <p className="text-[#111318] dark:text-white">
                            Weight: <strong>{formatWeight(Math.max(0, ...currentRow.sets.map((s) => s.weightKg)), db.settings.units)}</strong> · Sets: <strong>{currentRow.sets.length}</strong>
                          </p>
                          <p className="text-[#5A6270] dark:text-slate-300">
                            Reps: <strong className="text-[#111318] dark:text-white">
                              {currentRow.sets.some((s) => s.completed)
                                ? currentRow.sets.filter((s) => s.completed).map((s) => s.reps).join(', ')
                                : 'Live recording'}
                            </strong>
                          </p>
                          <p className="text-emerald-600 dark:text-emerald-400">
                            Done: <strong>{currentRow.sets.filter((s) => s.completed).length}/{currentRow.sets.length} sets</strong>
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Weekly / Session Live Comparison */}
                  {lastSnap && (
                    <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171C24] border border-[#E2E5EA] dark:border-[#252C38] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#111318] dark:text-white flex items-center gap-1.5">
                        {comparison.achievedWeightPR || comparison.achieved1RMPR ? (
                          <span className="px-1.5 py-0.5 rounded bg-orange-600 text-white text-[9px] font-extrabold">PR!</span>
                        ) : null}
                        {comparison.summaryLabel}
                      </span>
                      <div className="flex items-center gap-2.5 font-mono-num text-[10px]">
                        <span className={comparison.weightDeltaKg > 0 ? 'text-emerald-500 font-bold' : comparison.weightDeltaKg < 0 ? 'text-amber-500' : 'text-[#949BA6]'}>
                          Wt {comparison.weightDeltaKg >= 0 ? '+' : ''}{comparison.weightDeltaKg} kg
                        </span>
                        <span className={comparison.repsDelta > 0 ? 'text-emerald-500 font-bold' : comparison.repsDelta < 0 ? 'text-amber-500' : 'text-[#949BA6]'}>
                          Reps {comparison.repsDelta >= 0 ? '+' : ''}{comparison.repsDelta}
                        </span>
                        <span className={comparison.volumeDeltaPct > 0 ? 'text-emerald-500 font-bold' : comparison.volumeDeltaPct < 0 ? 'text-amber-500' : 'text-[#949BA6]'}>
                          Vol {comparison.volumeDeltaPct >= 0 ? '+' : ''}{comparison.volumeDeltaPct}%
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Gentle Smart Weight Recommendation */}
                  <div className="rounded-xl bg-sky-500/8 border border-sky-500/20 px-3 py-2 text-[11px] text-sky-800 dark:text-sky-200 leading-relaxed">
                    <strong>Smart Recommendation:</strong> {smartRec.detail}
                  </div>
                </div>
              );
            })()}
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden">
              <div className="px-3 sm:px-4 py-3 border-b border-[#E2E5EA] dark:border-[#222730] flex flex-wrap items-center justify-between gap-2">
                <MetaRow items={[`Target ${currentRow.targetReps} reps`, `Rest ${currentRow.restSec}s`, `Units: ${db.settings.units === 'imperial' ? 'lb' : 'kg'}`]} />
                <button
                  onClick={() => {
                    setRestTotal(currentRow.restSec || 90);
                    setRestRemaining(currentRow.restSec || 90);
                  }}
                  className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
                >
                  Start {currentRow.restSec || 90}s Timer
                </button>
              </div>

              <div className="overflow-x-auto scroll-rail">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-[11px] text-[#5A6270] dark:text-[#949BA6] border-b border-[#E2E5EA] dark:border-[#222730]">
                      <th className="py-2.5 px-2.5 sm:px-4 font-semibold">Set</th>
                      <th className="py-2.5 px-1.5 sm:px-2 font-semibold">Wt ({db.settings.units === 'imperial' ? 'lb' : 'kg'})</th>
                      <th className="py-2.5 px-1.5 sm:px-2 font-semibold">Reps</th>
                      <th className="py-2.5 px-1.5 sm:px-2 font-semibold">RIR</th>
                      <th className="py-2.5 px-2.5 sm:px-4 font-semibold text-right">Done</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
                    {currentRow.sets.map((s, sIdx) => (
                      <tr key={s.id} className={s.completed ? 'bg-emerald-500/8' : ''}>
                        <td className="py-2.5 px-2.5 sm:px-4 font-mono-num text-xs font-bold">{s.setNumber}</td>
                        <td className="py-2 px-1 sm:px-2">
                          <input
                            type="number"
                            step="0.5"
                            value={weightValue(s.weightKg, db.settings.units)}
                            onChange={(e) =>
                              updateSetField(sIdx, 'weightKg', inputToKg(Number(e.target.value) || 0, db.settings.units))
                            }
                            aria-label={`Set ${s.setNumber} weight`}
                            className="w-20 min-h-[40px] px-2.5 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-sm font-semibold focus:outline-none focus:border-orange-500"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            step="1"
                            value={s.reps}
                            onChange={(e) => updateSetField(sIdx, 'reps', Number(e.target.value) || 0)}
                            aria-label={`Set ${s.setNumber} reps`}
                            className="w-16 min-h-[40px] px-2.5 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-sm font-semibold focus:outline-none focus:border-orange-500"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <select
                            value={s.rir}
                            onChange={(e) => updateSetField(sIdx, 'rir', Number(e.target.value))}
                            aria-label={`Set ${s.setNumber} reps in reserve`}
                            className="min-h-[40px] px-2 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-xs font-semibold focus:outline-none focus:border-orange-500"
                          >
                            {[0, 1, 2, 3, 4, 5].map((r) => (
                              <option key={r} value={r}>
                                {r} RIR
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-4 text-right">
                          <button
                            onClick={() => toggleSetComplete(sIdx)}
                            aria-label={s.completed ? 'Mark set incomplete' : 'Complete set'}
                            className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl transition-colors ${
                              s.completed
                                ? 'bg-emerald-600 text-white'
                                : 'bg-[#EBECEF] dark:bg-[#222730] text-[#5A6270] dark:text-[#949BA6] hover:bg-orange-600 hover:text-white'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-4 border-t border-[#E2E5EA] dark:border-[#222730] flex flex-wrap items-center justify-between gap-3">
                <button
                  onClick={addSetToCurrent}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#EBECEF] dark:bg-[#1E232B] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-300/70 dark:hover:bg-[#282E38]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Set
                </button>

                <button
                  onClick={() => {
                    setRows((prev) =>
                      prev.map((row, idx) => (idx === currentIdx ? { ...row, painReported: !row.painReported } : row))
                    );
                  }}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                    currentRow.painReported
                      ? 'bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-400'
                      : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {currentRow.painReported ? 'Pain Flagged (Deload Next)' : 'Report Pain / Discomfort'}
                </button>
              </div>
            </div>

            {/* One-Hand Exercise Navigation */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="min-h-[48px] px-4 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-xs sm:text-sm font-bold text-[#111318] dark:text-white flex items-center justify-center gap-1.5 disabled:opacity-40 hover:border-orange-500/40 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" /> Previous
              </button>
              {currentIdx < rows.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(rows.length - 1, i + 1))}
                  className="min-h-[48px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  Next Exercise <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={finishWorkout}
                  className="min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Check className="w-4 h-4" /> Finish Workout
                </button>
              )}
            </div>

            {/* Session Recovery + Add Exercise */}
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#5A6270] dark:text-[#949BA6] font-medium">Session Recovery:</span>
                {(['poor', 'fair', 'good', 'great'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => setOverallRecovery(lvl)}
                    className={`min-h-[32px] px-2.5 rounded-lg capitalize font-semibold transition-colors ${
                      overallRecovery === lvl
                        ? 'bg-orange-600 text-white'
                        : 'bg-[#EBECEF] dark:bg-[#1C2027] text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={addExerciseId}
                  onChange={(e) => setAddExerciseId(e.target.value)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs max-w-[170px]"
                >
                  {EXERCISES.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => {
                    const ex = getExerciseById(addExerciseId);
                    if (!ex) return;
                    setRows((prev) => [
                      ...prev,
                      {
                        exerciseId: ex.id,
                        targetReps: ex.defaultReps,
                        restSec: ex.defaultRestSec || 90,
                        sets: [
                          {
                            id: `s_${ex.id}_${Date.now()}`,
                            setNumber: 1,
                            weightKg: ex.equipment === 'Bodyweight' ? 0 : 20,
                            reps: 10,
                            rir: 2,
                            completed: false,
                            timestamp: new Date().toISOString(),
                          },
                        ],
                        painReported: false,
                        recoveryRating: 'good',
                      },
                    ]);
                    setCurrentIdx(rows.length);
                    toast(`Added ${ex.name}`);
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] text-xs font-semibold whitespace-nowrap"
                >
                  + Add
                </button>
              </div>
            </div>

            {/* Prev / Next Navigation */}
            <div className="flex items-center justify-between gap-3">
              <button
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                disabled={currentIdx === 0}
                className="min-h-[44px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" /> Previous
              </button>
              <button
                onClick={() => {
                  if (currentIdx < rows.length - 1) setCurrentIdx((i) => i + 1);
                  else finishWorkout();
                }}
                className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                {currentIdx < rows.length - 1 ? (
                  <>
                    Next Exercise <ChevronRight className="w-4 h-4" />
                  </>
                ) : (
                  'Finish & Save Workout'
                )}
              </button>
            </div>

            {/* Avoid unused var */}
            <span className="hidden">{restTotal}</span>
          </div>
        </div>
      )}

      <ExerciseVideoModal
        open={Boolean(videoModal)}
        onClose={() => setVideoModal(null)}
        target={videoModal?.target || null}
        autoPlayFirst={videoModal?.autoPlay ?? true}
      />

      <ExerciseHistoryModal
        exercise={historyExerciseId ? getExerciseById(historyExerciseId) || null : null}
        open={Boolean(historyExerciseId)}
        onClose={() => setHistoryExerciseId(null)}
      />
    </div>
  );
}
