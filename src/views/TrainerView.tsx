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
import { formatDuration, formatWeight, inputToKg, todayISO, weightValue } from '../engines/science';
import { playSound, speakCue, triggerHaptic } from '../engines/audio';
import { StickmanAnimator } from '../components/StickmanAnimator';
import { CoreTrainerSuite } from '../components/CoreTrainerSuite';
import { BodyGarageView } from '../components/BodyGarageView';
import { EmptyState, MetaRow } from '../components/ui/Primitives';
import { ExerciseVideoModal, InlineVideoTriggerBar } from '../components/ExerciseVideoPlayer';
import { VideoSearchTarget } from '../engines/videoSearch';

interface SessionRowState {
  exerciseId: string;
  targetReps: string;
  restSec: number;
  sets: CompletedSet[];
  painReported: boolean;
  recoveryRating: 'poor' | 'fair' | 'good' | 'great';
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
        const rec = getOverloadRecommendation(ex, targetReps, db.workoutSessions, db.profile.hypertrophyMode);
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
          targetReps,
          restSec,
          sets,
          painReported: false,
          recoveryRating: 'good',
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
    return getOverloadRecommendation(
      currentExercise,
      currentRow.targetReps,
      db.workoutSessions,
      db.profile.hypertrophyMode
    );
  }, [currentExercise, currentRow, db.workoutSessions, db.profile.hypertrophyMode]);

  const totalCompletedSets = rows.reduce((sum, r) => sum + r.sets.filter((s) => s.completed).length, 0);
  const totalPlannedSets = rows.reduce((sum, r) => sum + r.sets.length, 0);
  const liveVolumeKg = Math.round(
    rows.reduce(
      (sum, r) => sum + r.sets.filter((s) => s.completed && !s.isWarmup).reduce((s2, st) => s2 + st.weightKg * st.reps, 0),
      0
    )
  );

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
    };

    addWorkoutSession(session);
    regenerateAdaptiveSchedule(true);
    if (programRef.programId) {
      const prog = getProgramById(programRef.programId);
      updateSettings({
        activeProgramDayIndex: (db.settings.activeProgramDayIndex + 1) % prog.days.length,
      });
    }
    if (prs.length > 0) {
      playSound('achievement', db.settings.soundEnabled);
      toast(`${prs.length} new Personal Record${prs.length > 1 ? 's' : ''} achieved!`, 'success');
    }
    setSessionActive(false);
    setRestRemaining(0);
  };

  const activeProgram = getProgramById(db.settings.activeProgramId);
  const activeDay = activeProgram.days[db.settings.activeProgramDayIndex % activeProgram.days.length];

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
              `${totalCompletedSets}/${totalPlannedSets} sets done`,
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

      {/* Progress strip */}
      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#222730] overflow-hidden">
        <div
          className="h-full bg-orange-600 transition-all duration-300"
          style={{ width: `${(totalCompletedSets / Math.max(1, totalPlannedSets)) * 100}%` }}
        />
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: ANIMATOR + FORM GUIDE */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3 sm:p-4 space-y-3 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-base font-bold text-[#111318] dark:text-white leading-snug min-w-0 break-words">{currentExercise.name}</h2>
                <div className="flex items-center gap-2.5 shrink-0">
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

          {/* RIGHT: SET LOGGER */}
          <div className="lg:col-span-7 space-y-4">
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
    </div>
  );
}
