import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Minus,
  Pause,
  Play,
  Plus,
  SkipForward,
  Timer,
  Video,
  X,
} from 'lucide-react';
import {
  AdaptiveDailyWorkout,
  AdaptiveExercisePrescription,
  CompletedSet,
  EquipmentType,
  Exercise,
  LoggedExercise,
  WorkoutSession,
} from '../../types/fitness';
import { ALL_EQUIPMENT_TYPES, getExerciseById } from '../../data/exercises';
import { useApp } from '../../context/AppContext';
import { estimate1RM, formatDuration, formatWeight, todayISO } from '../../engines/science';
import { estimateExerciseCalories } from '../../engines/calorieEngine';
import { ActiveWorkoutDraft } from '../../types/fitness';
import { playSound, speakCue, triggerHaptic } from '../../engines/audio';
import { StickmanAnimator } from '../StickmanAnimator';
import { ExerciseVideoModal } from '../ExerciseVideoPlayer';
import { VideoSearchTarget } from '../../engines/videoSearch';
import { SubstitutionModal } from './SubstitutionModal';
import { RepTempoCoach } from './RepTempoCoach';
import { ModalSheet } from '../ui/Primitives';

interface SetFeedbackDraft {
  weightKg: number;
  reps: number;
  rpe: number; // 6–10
  techniqueClean: boolean;
  painReported: boolean;
  completed: boolean;
  loggedAt?: string;
}

interface LiveWorkoutAssistantProps {
  workout: AdaptiveDailyWorkout;
  resumeDraft?: ActiveWorkoutDraft;
  onExit: () => void;
  onFinished: () => void;
}

export function LiveWorkoutAssistant({ workout, resumeDraft, onExit, onFinished }: LiveWorkoutAssistantProps) {
  const {
    db,
    addWorkoutSession,
    recordExerciseFeedback,
    markAdaptiveDayCompleted,
    replaceAdaptiveExercise,
    toggleQuickEquipment,
    saveActiveWorkoutDraft,
    clearActiveWorkoutDraft,
    toast,
  } = useApp();

  // Keep synced with latest schedule day so swaps immediately reflect
  const liveWorkout = useMemo(
    () => db.adaptiveSchedule.find((d) => d.date === workout.date) || workout,
    [db.adaptiveSchedule, workout]
  );

  const exercisesList = liveWorkout.exercises;
  const [activeIdx, setActiveIdx] = useState(resumeDraft?.activeIdx ?? 0);
  const [startedAt] = useState(() => resumeDraft?.startedAt || new Date().toISOString());
  const [elapsedSec, setElapsedSec] = useState(resumeDraft?.elapsedSec ?? 0);
  const [paused, setPaused] = useState(resumeDraft?.paused ?? false);
  const [totalRestSec, setTotalRestSec] = useState(resumeDraft?.totalRestSecAccumulated ?? 0);

  const [restRemaining, setRestRemaining] = useState(0);
  const restWarnedRef = useRef(false);

  const [showDemo, setShowDemo] = useState(true);
  const [showEquipBar, setShowEquipBar] = useState(false);
  const [videoTarget, setVideoTarget] = useState<VideoSearchTarget | null>(null);
  const [swapTargetEx, setSwapTargetEx] = useState<Exercise | null>(null);
  const [showTempoCoach, setShowTempoCoach] = useState(false);

  const [skippedIds, setSkippedIds] = useState<Record<string, boolean>>(resumeDraft?.skippedIds ?? {});
  const [setsByEx, setSetsByEx] = useState<Record<string, SetFeedbackDraft[]>>(() => {
    if (resumeDraft && Object.keys(resumeDraft.setsByEx).length > 0) {
      return resumeDraft.setsByEx;
    }
    const init: Record<string, SetFeedbackDraft[]> = {};
    for (const rx of workout.exercises) {
      init[rx.exerciseId] = Array.from({ length: rx.sets }, () => ({
        weightKg: rx.recommendedWeightKg,
        reps: rx.targetRepsMax,
        rpe: Math.min(10, Math.max(6, 10 - rx.targetRir)),
        techniqueClean: true,
        painReported: false,
        completed: false,
      }));
    }
    return init;
  });

  // Ensure any swapped exercise gets initialized set drafts
  useEffect(() => {
    setSetsByEx((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const rx of exercisesList) {
        if (!next[rx.exerciseId]) {
          changed = true;
          next[rx.exerciseId] = Array.from({ length: rx.sets }, () => ({
            weightKg: rx.recommendedWeightKg,
            reps: rx.targetRepsMax,
            rpe: Math.min(10, Math.max(6, 10 - rx.targetRir)),
            techniqueClean: true,
            painReported: false,
            completed: false,
          }));
        }
      }
      return changed ? next : prev;
    });
  }, [exercisesList]);

  // Workout elapsed timer (respects pause)
  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [paused]);

  // Rest countdown timer (also tracks cumulative rest intervals for accurate calorie split)
  useEffect(() => {
    if (paused || restRemaining <= 0) {
      if (restRemaining <= 0) restWarnedRef.current = false;
      return;
    }
    const id = window.setInterval(() => {
      setTotalRestSec((t) => t + 1);
      setRestRemaining((prev) => {
        if (prev === 4 && !restWarnedRef.current) {
          restWarnedRef.current = true;
          playSound('rest_tick', db.settings.soundEnabled);
        }
        if (prev <= 1) {
          playSound('rest_complete', db.settings.soundEnabled);
          triggerHaptic([90, 50, 90], db.settings.vibrationEnabled);
          speakCue('Rest complete. Next set ready.', db.settings.voiceEnabled);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [paused, restRemaining, db.settings.soundEnabled, db.settings.vibrationEnabled, db.settings.voiceEnabled]);

  const safeIdx = Math.min(activeIdx, Math.max(0, exercisesList.length - 1));
  const currentRx: AdaptiveExercisePrescription | undefined = exercisesList[safeIdx];
  const currentExerciseMeta = currentRx ? getExerciseById(currentRx.exerciseId) : undefined;
  const currentSets = currentRx ? setsByEx[currentRx.exerciseId] || [] : [];
  const activeSetIdx = currentSets.findIndex((s) => !s.completed);
  const completedSetsCount = currentSets.filter((s) => s.completed).length;

  const totalCompletedAll = useMemo(
    () =>
      Object.values(setsByEx).reduce(
        (sum, arr) => sum + arr.filter((st) => st.completed).length,
        0
      ),
    [setsByEx]
  );

  const liveCalorieEst = useMemo(() => {
    const durMin = Math.max(0.5, elapsedSec / 60);
    const restMin = Math.min(durMin * 0.75, totalRestSec / 60);
    return estimateExerciseCalories({
      exerciseOrId: exercisesList[safeIdx]?.exerciseName || 'bench_press',
      bodyWeightKg: db.profile.currentWeightKg,
      durationMinutes: durMin,
      restMinutes: restMin,
      intensityRpe: 7.5,
    });
  }, [elapsedSec, totalRestSec, exercisesList, safeIdx, db.profile.currentWeightKg]);

  // Crash-proof auto-save to local DB every 5 seconds or whenever sets/exercise change
  useEffect(() => {
    const shouldSave = elapsedSec > 0 && elapsedSec % 5 === 0 || totalCompletedAll > 0;
    if (!shouldSave) return;
    saveActiveWorkoutDraft({
      workoutDate: liveWorkout.date,
      workoutTitle: liveWorkout.title,
      programId: liveWorkout.programId,
      startedAt,
      lastSavedAt: new Date().toISOString(),
      elapsedSec,
      paused,
      activeIdx: safeIdx,
      totalRestSecAccumulated: totalRestSec,
      skippedIds,
      setsByEx,
      liveEstimatedCalories: liveCalorieEst.calories,
    });
  }, [
    elapsedSec,
    paused,
    safeIdx,
    totalRestSec,
    skippedIds,
    setsByEx,
    totalCompletedAll,
    liveWorkout.date,
    liveWorkout.title,
    liveWorkout.programId,
    startedAt,
    liveCalorieEst.calories,
    saveActiveWorkoutDraft,
  ]);

  const updateSetField = (
    exId: string,
    setIndex: number,
    patch: Partial<SetFeedbackDraft>
  ) => {
    setSetsByEx((prev) => ({
      ...prev,
      [exId]: (prev[exId] || []).map((st, idx) =>
        idx === setIndex ? { ...st, ...patch } : st
      ),
    }));
  };

  const applyRecommendedWeightToRemaining = (exId: string, weightKg: number) => {
    setSetsByEx((prev) => ({
      ...prev,
      [exId]: (prev[exId] || []).map((st) =>
        st.completed ? st : { ...st, weightKg: Math.max(0, Math.round(weightKg * 2) / 2) }
      ),
    }));
  };

  const completeSet = (exRx: AdaptiveExercisePrescription, setIndex: number) => {
    const draft = setsByEx[exRx.exerciseId]?.[setIndex];
    if (!draft) return;

    const nowCompleted = !draft.completed;
    updateSetField(exRx.exerciseId, setIndex, {
      completed: nowCompleted,
      loggedAt: nowCompleted ? new Date().toISOString() : undefined,
    });

    if (nowCompleted) {
      playSound('set_complete', db.settings.soundEnabled);
      triggerHaptic(draft.painReported ? [120, 60, 120] : [45], db.settings.vibrationEnabled);
      if (draft.painReported) {
        toast('Pain reported — progression stopped. Reduce weight or swap exercise.', 'warning');
      } else {
        setRestRemaining(exRx.restSec);
      }
    }
  };

  const addExtraSet = (exRx: AdaptiveExercisePrescription) => {
    setSetsByEx((prev) => {
      const existing = prev[exRx.exerciseId] || [];
      const last = existing[existing.length - 1];
      return {
        ...prev,
        [exRx.exerciseId]: [
          ...existing,
          {
            weightKg: last?.weightKg ?? exRx.recommendedWeightKg,
            reps: last?.reps ?? exRx.targetRepsMax,
            rpe: last?.rpe ?? 8,
            techniqueClean: true,
            painReported: false,
            completed: false,
          },
        ],
      };
    });
  };

  const finishWorkout = () => {
    const finishedAt = new Date().toISOString();
    const today = todayISO();
    const loggedExercises: LoggedExercise[] = [];
    let totalVolumeKg = 0;
    let totalSets = 0;
    const prsAchieved: WorkoutSession['prsAchieved'] = [];

    for (const rx of exercisesList) {
      if (skippedIds[rx.exerciseId]) continue;
      const drafts = (setsByEx[rx.exerciseId] || []).filter((s) => s.completed);
      if (drafts.length === 0) continue;

      const completedSets: CompletedSet[] = drafts.map((d, i) => {
        totalVolumeKg += (d.weightKg || 0) * (d.reps || 0);
        totalSets += 1;
        return {
          id: `st_${Date.now()}_${rx.exerciseId}_${i}`,
          setNumber: i + 1,
          weightKg: d.weightKg,
          reps: d.reps,
          rir: Math.max(0, Math.min(5, Math.round(10 - d.rpe))),
          completed: true,
          timestamp: d.loggedAt || finishedAt,
        };
      });

      const anyPain = drafts.some((d) => d.painReported);
      const allClean = drafts.every((d) => d.techniqueClean);
      const avgRpe = drafts.reduce((sum, d) => sum + d.rpe, 0) / drafts.length;
      const difficultyRating = Math.min(
        5,
        Math.max(1, Math.round(avgRpe - 5))
      ) as 1 | 2 | 3 | 4 | 5;

      // Detect real PR against prior sessions
      const priorBest1RM = db.workoutSessions.reduce((best, s) => {
        const match = s.exercises.find((e) => e.exerciseId === rx.exerciseId);
        if (!match) return best;
        const mBest = Math.max(
          0,
          ...match.sets
            .filter((st) => st.completed && !st.isWarmup && st.weightKg > 0 && st.reps > 0)
            .map((st) => estimate1RM(st.weightKg, st.reps))
        );
        return Math.max(best, mBest);
      }, 0);

      const todayBest1RM = Math.max(
        0,
        ...completedSets
          .filter((st) => st.weightKg > 0 && st.reps > 0)
          .map((st) => estimate1RM(st.weightKg, st.reps))
      );

      if (priorBest1RM > 0 && todayBest1RM > priorBest1RM + 0.5) {
        prsAchieved.push({
          exerciseId: rx.exerciseId,
          exerciseName: rx.exerciseName,
          metric: 'Est. 1RM',
          value: Math.round(todayBest1RM * 10) / 10,
        });
      }

      loggedExercises.push({
        exerciseId: rx.exerciseId,
        sets: completedSets,
        painReported: anyPain,
        recoveryRating: anyPain ? 'poor' : 'good',
      });

      // Record feedback for progression memory (avoiding duplicate WorkoutSession records)
      const topWeight = Math.max(...drafts.map((d) => d.weightKg));
      const minReps = Math.min(...drafts.map((d) => d.reps));
      recordExerciseFeedback({
        date: today,
        exerciseId: rx.exerciseId,
        exerciseName: rx.exerciseName,
        prescribedWeightKg: rx.recommendedWeightKg,
        actualWeightKg: topWeight,
        prescribedReps: rx.repRange,
        completedReps: minReps,
        completedSets: drafts.length,
        difficultyRating,
        techniqueClean: allClean,
        painReported: anyPain,
        recoveryRating: anyPain ? 'poor' : 'good',
      });
    }

    if (loggedExercises.length === 0) {
      toast('Complete at least one set before finishing the workout', 'warning');
      return;
    }

    const sessionId = `ws_bg_${Date.now()}`;
    const session: WorkoutSession = {
      id: sessionId,
      programId: `body_garage_${liveWorkout.programId}`,
      title: `Body Garage: ${liveWorkout.title}`,
      startedAt,
      finishedAt,
      durationSec: Math.max(60, elapsedSec),
      totalVolumeKg: Math.round(totalVolumeKg),
      totalSets,
      exercises: loggedExercises,
      prsAchieved,
      overallRecovery: loggedExercises.some((e) => e.painReported) ? 'poor' : 'good',
      hypertrophyModeUsed: liveWorkout.programId === 'muscle_building' || liveWorkout.programId === 'aesthetic',
    };

    addWorkoutSession(session);
    markAdaptiveDayCompleted(liveWorkout.date, sessionId);
    clearActiveWorkoutDraft();
    playSound(prsAchieved.length > 0 ? 'achievement' : 'workout_finish', db.settings.soundEnabled);
    toast(
      prsAchieved.length > 0
        ? `Session saved with ${prsAchieved.length} PR${prsAchieved.length > 1 ? 's' : ''}! Plan updated.`
        : 'Workout saved to history & adaptive progression updated.',
      'success'
    );
    onFinished();
  };

  if (!currentRx) {
    return null;
  }

  const isSkipped = Boolean(skippedIds[currentRx.exerciseId]);
  const painInCurrent = currentSets.some((s) => s.painReported);

  return (
    <div className="space-y-4 pb-8">
      {/* TOP LIVE BAR */}
      <div className="sticky top-0 z-20 -mx-1 px-3 py-3 rounded-2xl bg-white/95 dark:bg-[#13161B]/95 backdrop-blur border border-[#E2E5EA] dark:border-[#222730] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onExit}
            aria-label="Exit live workout assistant"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center hover:bg-slate-100 dark:hover:bg-[#1C2027]"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              Live Workout · {safeIdx + 1}/{exercisesList.length}
            </p>
            <h2 className="text-sm font-bold text-[#111318] dark:text-white truncate">
              {liveWorkout.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            title={liveCalorieEst.formulaNote}
            className="hidden sm:inline-flex font-mono-num text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-orange-600/12 text-orange-700 dark:text-orange-300"
          >
            ~{liveCalorieEst.calories} kcal est.
          </span>
          <span className="font-mono-num text-xs font-bold px-2.5 py-1.5 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1E26] text-[#111318] dark:text-white">
            {formatDuration(elapsedSec)}
          </span>
          <button
            onClick={() => setPaused((v) => !v)}
            aria-label={paused ? 'Resume workout' : 'Pause workout'}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center"
          >
            {paused ? <Play className="w-4 h-4 text-emerald-500" /> : <Pause className="w-4 h-4 text-orange-500" />}
          </button>
          <button
            onClick={finishWorkout}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap"
          >
            Finish ({totalCompletedAll})
          </button>
        </div>
      </div>

      {/* REST TIMER BANNER */}
      {restRemaining > 0 && (
        <div className="rounded-2xl bg-orange-600 text-white p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs opacity-90 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Rest Countdown {paused ? '(Paused)' : ''}
            </p>
            <p className="font-mono-num text-3xl font-extrabold">{formatDuration(restRemaining)}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setRestRemaining((r) => r + 15)}
              className="min-h-[44px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold"
            >
              +15s
            </button>
            <button
              onClick={() => setRestRemaining(0)}
              className="min-h-[44px] px-4 rounded-xl bg-white text-orange-700 text-xs font-bold flex items-center gap-1"
            >
              <SkipForward className="w-3.5 h-3.5" /> Ready
            </button>
          </div>
        </div>
      )}

      {/* QUICK PROGRESS STRIP */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {exercisesList.map((ex, i) => {
          const doneSets = (setsByEx[ex.exerciseId] || []).filter((s) => s.completed).length;
          const allDone = doneSets >= ex.sets;
          const skipped = Boolean(skippedIds[ex.exerciseId]);
          return (
            <button
              key={ex.exerciseId}
              onClick={() => setActiveIdx(i)}
              className={`min-h-[40px] px-3 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 border transition-colors flex items-center gap-1.5 ${
                i === safeIdx
                  ? 'bg-orange-600 text-white border-orange-600'
                  : allDone
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                  : skipped
                  ? 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36] text-[#949BA6] line-through'
                  : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730] text-[#5A6270] dark:text-[#949BA6]'
              }`}
            >
              <span>{i + 1}.</span>
              <span className="max-w-[110px] truncate">{ex.exerciseName}</span>
              {allDone && <CheckCircle2 className="w-3.5 h-3.5" />}
            </button>
          );
        })}
      </div>

      {/* ACTIVE EXERCISE CARD */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-2xl font-extrabold text-[#111318] dark:text-white tracking-tight">
                {currentRx.exerciseName}
              </h3>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                {(currentRx.targetSubMuscles || [currentRx.primaryMuscle]).join(' · ')} ·{' '}
                {currentRx.equipment}
              </p>
            </div>
            <span className="font-mono-num text-xs font-bold px-2.5 py-1 rounded-lg bg-orange-600/12 text-orange-700 dark:text-orange-300">
              {completedSetsCount}/{currentSets.length} sets
            </span>
          </div>

          {/* Previous session & next target */}
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 text-xs space-y-1">
            <p className="text-[#5A6270] dark:text-[#949BA6]">
              <strong className="text-[#111318] dark:text-white">Last session:</strong>{' '}
              {currentRx.previousSessionSummary || 'No prior record yet.'}
            </p>
            <p className="text-orange-600 dark:text-orange-400 font-semibold">
              Recommended: {currentRx.recommendedWeightKg > 0 ? formatWeight(currentRx.recommendedWeightKg, db.settings.units) : 'Bodyweight'} · {currentRx.sets}×{currentRx.repRange} · Rest {currentRx.restSec}s
            </p>
            {currentRx.nextTargetLabel && (
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                Target: {currentRx.nextTargetLabel}
              </p>
            )}
          </div>
        </div>

        {/* Pain safety warning */}
        {painInCurrent && (
          <div className="rounded-xl bg-red-500/12 border border-red-500/35 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Pain/discomfort flagged on this exercise. Never train through sharp pain — lower the load, replace the exercise, or stop for today.
            </span>
          </div>
        )}

        {/* Controls: Video, Demo toggle, Replace, Skip, Equipment */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowDemo((v) => !v)}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5"
          >
            {showDemo ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {showDemo ? 'Hide Demo' : 'Show Demo'}
          </button>
          <button
            onClick={() => setShowTempoCoach(true)}
            className="min-h-[44px] px-3.5 rounded-xl border border-orange-500/40 bg-orange-600/10 text-orange-700 dark:text-orange-300 text-xs font-bold flex items-center gap-1.5"
          >
            <Timer className="w-3.5 h-3.5" /> Tempo Coach
          </button>
          <button
            onClick={() =>
              setVideoTarget({
                exerciseName: currentRx.exerciseName,
                muscleGroup: currentRx.primaryMuscle,
                equipment: currentRx.equipment,
              })
            }
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5"
          >
            <Video className="w-3.5 h-3.5 text-orange-500" /> Video
          </button>
          {currentExerciseMeta && (
            <button
              onClick={() => setSwapTargetEx(currentExerciseMeta)}
              className="min-h-[44px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-orange-500" /> Replace
            </button>
          )}
          <button
            onClick={() => {
              setSkippedIds((p) => ({ ...p, [currentRx.exerciseId]: !p[currentRx.exerciseId] }));
              if (!isSkipped && safeIdx < exercisesList.length - 1) setActiveIdx(safeIdx + 1);
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5"
          >
            <SkipForward className="w-3.5 h-3.5" /> {isSkipped ? 'Unskip' : 'Skip'}
          </button>
          <button
            onClick={() => setShowEquipBar((v) => !v)}
            className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:text-orange-500"
          >
            Equipment
          </button>
        </div>

        {/* Inline Quick Equipment Toggle */}
        {showEquipBar && (
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3 space-y-2">
            <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6]">
              Tap to adjust available equipment right now:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_EQUIPMENT_TYPES.map((eq: EquipmentType) => {
                const active = db.adaptiveAssessment.availableEquipment.includes(eq);
                return (
                  <button
                    key={eq}
                    onClick={() => toggleQuickEquipment(eq)}
                    className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold border ${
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

        {/* Stickman Demonstration */}
        {showDemo && currentExerciseMeta && (
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#0E1116] border border-[#E2E5EA] dark:border-[#222730] p-2">
            <StickmanAnimator exercise={currentExerciseMeta} compact autoPlay showControls />
          </div>
        )}

        {/* Quick accept recommended load button */}
        {currentRx.recommendedWeightKg > 0 && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#5A6270] dark:text-[#949BA6]">
              {activeSetIdx >= 0 ? `Active: Set ${activeSetIdx + 1}` : 'All planned sets logged'}
            </span>
            <button
              onClick={() => applyRecommendedWeightToRemaining(currentRx.exerciseId, currentRx.recommendedWeightKg)}
              className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline"
            >
              Accept recommended ({currentRx.recommendedWeightKg} kg)
            </button>
          </div>
        )}

        {/* Per-Set Logger with Actual Weight, Reps, RPE, Form Quality, Pain */}
        <div className="space-y-2.5">
          {currentSets.map((st, sIdx) => (
            <div
              key={sIdx}
              className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                st.completed
                  ? 'bg-emerald-500/8 border-emerald-500/35'
                  : sIdx === activeSetIdx
                  ? 'bg-[#F5F6F8] dark:bg-[#171B22] border-orange-500/60'
                  : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-num text-xs font-extrabold text-[#111318] dark:text-white">
                  SET {sIdx + 1}
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Weight control */}
                  <div className="flex items-center gap-1 bg-white dark:bg-[#13161B] rounded-lg border border-[#E2E5EA] dark:border-[#262C36] px-1">
                    <button
                      aria-label="Decrease weight"
                      onClick={() =>
                        updateSetField(currentRx.exerciseId, sIdx, {
                          weightKg: Math.max(0, Math.round((st.weightKg - 2.5) * 2) / 2),
                        })
                      }
                      className="min-h-[38px] min-w-[32px] flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={st.weightKg}
                      onChange={(e) =>
                        updateSetField(currentRx.exerciseId, sIdx, {
                          weightKg: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-14 text-center font-mono-num text-xs font-bold bg-transparent text-[#111318] dark:text-white focus:outline-none"
                    />
                    <span className="text-[10px] text-[#5A6270] pr-0.5">kg</span>
                    <button
                      aria-label="Increase weight"
                      onClick={() =>
                        updateSetField(currentRx.exerciseId, sIdx, {
                          weightKg: Math.round((st.weightKg + 2.5) * 2) / 2,
                        })
                      }
                      className="min-h-[38px] min-w-[32px] flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Reps control */}
                  <div className="flex items-center gap-1 bg-white dark:bg-[#13161B] rounded-lg border border-[#E2E5EA] dark:border-[#262C36] px-1">
                    <button
                      aria-label="Decrease reps"
                      onClick={() =>
                        updateSetField(currentRx.exerciseId, sIdx, {
                          reps: Math.max(0, st.reps - 1),
                        })
                      }
                      className="min-h-[38px] min-w-[32px] flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      value={st.reps}
                      onChange={(e) =>
                        updateSetField(currentRx.exerciseId, sIdx, {
                          reps: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-10 text-center font-mono-num text-xs font-bold bg-transparent text-[#111318] dark:text-white focus:outline-none"
                    />
                    <span className="text-[10px] text-[#5A6270] pr-0.5">rep</span>
                    <button
                      aria-label="Increase reps"
                      onClick={() =>
                        updateSetField(currentRx.exerciseId, sIdx, {
                          reps: st.reps + 1,
                        })
                      }
                      className="min-h-[38px] min-w-[32px] flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Complete toggle */}
                  <button
                    onClick={() => completeSet(currentRx, sIdx)}
                    className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold flex items-center gap-1 ${
                      st.completed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-orange-600 hover:bg-orange-500 text-white'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" /> {st.completed ? 'Done' : 'Log'}
                  </button>
                </div>
              </div>

              {/* Per-set feedback row: RPE, form quality, pain */}
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <label className="inline-flex items-center gap-1.5 text-[#5A6270] dark:text-[#949BA6]">
                  RPE
                  <select
                    value={st.rpe}
                    onChange={(e) =>
                      updateSetField(currentRx.exerciseId, sIdx, { rpe: Number(e.target.value) })
                    }
                    className="min-h-[34px] px-2 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
                  >
                    {[6, 7, 8, 9, 10].map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  onClick={() =>
                    updateSetField(currentRx.exerciseId, sIdx, {
                      techniqueClean: !st.techniqueClean,
                    })
                  }
                  className={`min-h-[34px] px-2.5 rounded-lg font-semibold border ${
                    st.techniqueClean
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {st.techniqueClean ? 'Form: Clean' : 'Form: Breakdown'}
                </button>

                <button
                  onClick={() =>
                    updateSetField(currentRx.exerciseId, sIdx, {
                      painReported: !st.painReported,
                    })
                  }
                  className={`min-h-[34px] px-2.5 rounded-lg font-semibold border ${
                    st.painReported
                      ? 'bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-400'
                      : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                  }`}
                >
                  {st.painReported ? 'Pain Flagged' : 'No Pain'}
                </button>
              </div>
            </div>
          ))}

          <button
            onClick={() => addExtraSet(currentRx)}
            className="w-full min-h-[42px] rounded-xl border border-dashed border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:border-orange-500 hover:text-orange-500 flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Set
          </button>
        </div>

        {/* Previous / Next Exercise Navigation */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E2E5EA] dark:border-[#222730]">
          <button
            disabled={safeIdx === 0}
            onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
            className="min-h-[44px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold disabled:opacity-40 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Previous
          </button>
          {safeIdx < exercisesList.length - 1 ? (
            <button
              onClick={() => setActiveIdx((i) => Math.min(exercisesList.length - 1, i + 1))}
              className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5"
            >
              Next Exercise <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={finishWorkout}
              className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
            >
              Finish & Save Workout <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Substitution Modal */}
      <SubstitutionModal
        open={Boolean(swapTargetEx)}
        exercise={swapTargetEx}
        availableEquipment={db.adaptiveAssessment.availableEquipment}
        limitations={db.adaptiveAssessment.limitations}
        experience={db.profile.experience}
        onClose={() => setSwapTargetEx(null)}
        onSelect={(newEx, reason, remember) => {
          if (swapTargetEx) {
            replaceAdaptiveExercise(liveWorkout.date, swapTargetEx.id, newEx.id, reason, remember);
          }
          setSwapTargetEx(null);
        }}
      />

      {/* Video Modal */}
      <ExerciseVideoModal
        open={Boolean(videoTarget)}
        onClose={() => setVideoTarget(null)}
        target={videoTarget}
        autoPlayFirst
      />

      {/* Synchronized Rep Tempo Coach Modal */}
      <ModalSheet
        open={showTempoCoach}
        onClose={() => setShowTempoCoach(false)}
        title={`Tempo Coach · ${currentRx.exerciseName}`}
        maxWidth="max-w-4xl"
      >
        <RepTempoCoach initialExerciseId={currentRx.exerciseId} compactModal />
      </ModalSheet>
    </div>
  );
}
