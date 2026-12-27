import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Square,
  Timer,
  Vibrate,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { EXERCISES, getExerciseById } from '../../data/exercises';
import { Exercise, TempoGoalMode, TempoPhaseKey } from '../../types/fitness';
import {
  TEMPO_GOALS,
  TempoNumbers,
  calculateTempoConsistency,
  computeTempoAnalytics,
  computeTempoPhaseState,
  getRecommendedTempo,
  getTempoForExerciseWithDb,
  mapProgramToTempoGoal,
} from '../../engines/tempoEngine';
import { calculateCalibratedWeight } from '../../engines/muscleAnatomyData';
import { formatWeight, todayISO } from '../../engines/science';
import { playSound, speakCue, triggerHaptic } from '../../engines/audio';
import { StickmanAnimator } from '../StickmanAnimator';
import { ExerciseVideoModal } from '../ExerciseVideoPlayer';
import { VideoSearchTarget } from '../../engines/videoSearch';

interface RepTempoCoachProps {
  initialExerciseId?: string;
  compactModal?: boolean;
}

const POSITION_STAGES = ['Starting', 'Lifting', 'Top', 'Lowering', 'Ending'] as const;

const PHASE_KEYS: TempoPhaseKey[] = ['concentric', 'top_pause', 'eccentric', 'bottom_pause'];

export function RepTempoCoach({ initialExerciseId = 'db_hammer_curl', compactModal = false }: RepTempoCoachProps) {
  const { db, saveTempoSessionLog, updateTempoPreferences, toast } = useApp();

  const [selectedExId, setSelectedExId] = useState<string>(initialExerciseId);
  const [goalMode, setGoalMode] = useState<TempoGoalMode>(() =>
    mapProgramToTempoGoal(db.adaptiveAssessment.programId)
  );
  const [customOverride, setCustomOverride] = useState<TempoNumbers | null>(null);
  const [showCustomSliders, setShowCustomSliders] = useState(false);
  const [videoTarget, setVideoTarget] = useState<VideoSearchTarget | null>(null);

  // Timer & Rep state
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedRepSec, setElapsedRepSec] = useState(0);
  const [autoReps, setAutoReps] = useState(0);
  const [manualReps, setManualReps] = useState(0);
  const [actualRepDurations, setActualRepDurations] = useState<number[]>([]);
  const [repStartedAtMs, setRepStartedAtMs] = useState<number | null>(null);

  // Post-set logging state
  const [difficultyRating, setDifficultyRating] = useState(6);
  const [formHeldClean, setFormHeldClean] = useState(true);
  const [controlLostReported, setControlLostReported] = useState(false);
  const [notes, setNotes] = useState('');

  // Sync external initialExerciseId if changed
  useEffect(() => {
    setSelectedExId(initialExerciseId);
    setCustomOverride(null);
    stopTimer();
  }, [initialExerciseId]);

  const exercise: Exercise = useMemo(
    () => getExerciseById(selectedExId) || EXERCISES[0],
    [selectedExId]
  );

  // Integrated weight, sets, reps, rest, recovery & tempo calculation
  const calibration = useMemo(
    () => calculateCalibratedWeight({ exercise, db }),
    [exercise, db]
  );

  const { spec: aiSpec, recoveryZone } = useMemo(
    () => getTempoForExerciseWithDb(exercise, db, goalMode),
    [exercise, db, goalMode]
  );

  const activeSpec = useMemo(() => {
    if (!customOverride) return aiSpec;
    return getRecommendedTempo(exercise, {
      goalMode,
      experience: db.profile.experience,
      recoveryZone,
      override: customOverride,
    });
  }, [customOverride, aiSpec, exercise, goalMode, db.profile.experience, recoveryZone]);

  const phaseState = useMemo(
    () => computeTempoPhaseState(elapsedRepSec, activeSpec),
    [elapsedRepSec, activeSpec]
  );

  const prefs = db.tempoPreferences;
  const targetRepsMax = useMemo(() => {
    const nums = calibration.repRange.match(/\d+/g);
    return nums ? Number(nums[nums.length - 1]) : 10;
  }, [calibration.repRange]);

  const lastPhaseRef = useRef<TempoPhaseKey | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const lastSecMarkRef = useRef<number>(-1);
  const elapsedRef = useRef(0);

  // Sync ref for accurate phase transitions inside rAF loop
  useEffect(() => {
    elapsedRef.current = elapsedRepSec;
  }, [elapsedRepSec]);

  // Trigger audio / voice / haptic cues whenever phase changes while actively running
  useEffect(() => {
    if (!isRunning || isPaused || prefs.muted) {
      if (!isRunning) lastPhaseRef.current = null;
      return;
    }

    if (lastPhaseRef.current !== phaseState.phaseKey) {
      lastPhaseRef.current = phaseState.phaseKey;
      const cue = phaseState.voiceCue;
      speakCue(cue, prefs.voiceEnabled);
      if (phaseState.phaseKey === 'concentric') {
        playSound('tap', prefs.soundEnabled);
        triggerHaptic(35, prefs.vibrationEnabled);
      } else if (phaseState.phaseKey === 'top_pause') {
        playSound('rest_tick', prefs.soundEnabled);
        triggerHaptic(25, prefs.vibrationEnabled);
      } else if (phaseState.phaseKey === 'eccentric') {
        playSound('tap', prefs.soundEnabled);
        triggerHaptic([30, 30, 30], prefs.vibrationEnabled);
      }
    }

    const wholeSec = Math.ceil(phaseState.secondsLeftInPhase);
    if (wholeSec !== lastSecMarkRef.current && wholeSec >= 1 && wholeSec <= 3 && prefs.soundEnabled) {
      lastSecMarkRef.current = wholeSec;
      if (phaseState.phaseKey === 'eccentric' || phaseState.phaseKey === 'top_pause') {
        playSound('rest_tick', true);
      }
    }
  }, [isRunning, isPaused, phaseState.phaseKey, phaseState.voiceCue, phaseState.secondsLeftInPhase, prefs]);

  // High-precision rAF rep timer synchronized with speedMultiplier
  useEffect(() => {
    if (!isRunning || isPaused) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;
    const total = Math.max(0.5, activeSpec.totalRepSec);

    const tick = (now: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = now;
      const dtSec = Math.min(0.1, (now - lastFrameRef.current) / 1000) * prefs.speedMultiplier;
      lastFrameRef.current = now;

      const next = elapsedRef.current + dtSec;
      if (next >= total) {
        elapsedRef.current = next % total;
        setElapsedRepSec(elapsedRef.current);
        setAutoReps((r) => r + 1);
        lastSecMarkRef.current = -1;
        if (!prefs.muted) {
          playSound('set_complete', prefs.soundEnabled);
          triggerHaptic(60, prefs.vibrationEnabled);
        }
      } else {
        elapsedRef.current = next;
        setElapsedRepSec(next);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isRunning, isPaused, activeSpec.totalRepSec, prefs.speedMultiplier, prefs.muted, prefs.soundEnabled, prefs.vibrationEnabled]);

  // Clean up speechSynthesis on unmount
  useEffect(() => {
    return () => {
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore unavailable speech API
      }
    };
  }, []);

  const startTimer = () => {
    setElapsedRepSec(0);
    elapsedRef.current = 0;
    lastPhaseRef.current = null;
    lastSecMarkRef.current = -1;
    setRepStartedAtMs(Date.now());
    setIsRunning(true);
    setIsPaused(false);
    if (!prefs.muted) {
      playSound('workout_start', prefs.soundEnabled);
    }
  };

  const togglePause = () => {
    setIsPaused((p) => !p);
  };

  function stopTimer() {
    setIsRunning(false);
    setIsPaused(false);
    setElapsedRepSec(0);
    elapsedRef.current = 0;
    lastPhaseRef.current = null;
    setRepStartedAtMs(null);
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore
    }
  }

  const handleConfirmManualRep = () => {
    const now = Date.now();
    if (repStartedAtMs) {
      const actualSec = Math.max(0.5, Math.round(((now - repStartedAtMs) / 1000) * 10) / 10);
      setActualRepDurations((prev) => [...prev, actualSec]);
    }
    setRepStartedAtMs(now);
    setManualReps((r) => r + 1);
    if (!prefs.muted) {
      playSound('set_complete', prefs.soundEnabled);
      triggerHaptic(50, prefs.vibrationEnabled);
    }
  };

  const completedRepsTotal = Math.max(manualReps, autoReps);
  const avgActualSec = useMemo(() => {
    if (actualRepDurations.length === 0) return undefined;
    return Math.round((actualRepDurations.reduce((a, b) => a + b, 0) / actualRepDurations.length) * 10) / 10;
  }, [actualRepDurations]);

  const consistencyPct = useMemo(
    () => calculateTempoConsistency(activeSpec.totalRepSec / prefs.speedMultiplier, actualRepDurations),
    [activeSpec.totalRepSec, prefs.speedMultiplier, actualRepDurations]
  );

  const handleSaveSet = () => {
    if (completedRepsTotal === 0) {
      toast('Complete or confirm at least 1 repetition first.', 'warning');
      return;
    }
    saveTempoSessionLog({
      date: todayISO(),
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      goalMode,
      targetTempoNotation: activeSpec.notation,
      targetRepSec: activeSpec.totalRepSec,
      completedReps: completedRepsTotal,
      confirmedManualReps: manualReps,
      avgActualRepSec: avgActualSec,
      consistencyPct,
      difficultyRating,
      speedMultiplier: prefs.speedMultiplier,
      formHeldClean: formHeldClean && !controlLostReported,
      controlLostReported,
      notes: notes.trim() || undefined,
    });
    stopTimer();
    setAutoReps(0);
    setManualReps(0);
    setActualRepDurations([]);
    setNotes('');
  };

  const analytics = useMemo(
    () => computeTempoAnalytics(db.tempoLogs),
    [db.tempoLogs]
  );

  const updatePhaseSlider = (key: keyof TempoNumbers, val: number) => {
    const base: TempoNumbers = customOverride || {
      concentricSec: activeSpec.concentricSec,
      topPauseSec: activeSpec.topPauseSec,
      eccentricSec: activeSpec.eccentricSec,
      bottomPauseSec: activeSpec.bottomPauseSec,
    };
    setCustomOverride({ ...base, [key]: val });
  };

  const zoneBadge =
    recoveryZone === 'RED'
      ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40'
      : recoveryZone === 'ORANGE'
      ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/40'
      : recoveryZone === 'YELLOW'
      ? 'bg-yellow-500/15 text-yellow-800 dark:text-yellow-300 border-yellow-500/40'
      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40';

  const displayedWeight = controlLostReported && calibration.recommendedWeightKg > 0
    ? Math.max(2, Math.round(calibration.recommendedWeightKg * 0.85 * 2) / 2)
    : calibration.recommendedWeightKg;

  return (
    <div className="space-y-5">
      {/* Safety Principle Banner */}
      {!compactModal && (
        <div className="rounded-2xl bg-sky-500/10 border border-sky-500/30 p-3.5 text-xs text-sky-900 dark:text-sky-200 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
          <p className="leading-relaxed">
            <strong>Movement Speed Coach Safety:</strong> This timer guides your rhythm and teaches controlled lifting — it does <em>not</em> verify form automatically. Pause or stop anytime, never swing weights to beat the clock, and reduce load if you lose control.
          </p>
        </div>
      )}

      {/* Exercise Prescription Header Card (matches requested final experience) */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="flex-1 min-w-0 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5" /> AI Rep Tempo & Movement Speed Coach
            </p>
            <select
              aria-label="Select exercise for tempo coaching"
              value={selectedExId}
              onChange={(e) => {
                setSelectedExId(e.target.value);
                setCustomOverride(null);
                setControlLostReported(false);
                stopTimer();
                setAutoReps(0);
                setManualReps(0);
                setActualRepDurations([]);
              }}
              className="w-full max-w-md min-h-[44px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] text-sm font-bold text-[#111318] dark:text-white"
            >
              {EXERCISES.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.equipment} · {ex.primaryMuscle})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${zoneBadge}`}>
              Recovery: {recoveryZone}
            </span>
            <button
              onClick={() =>
                setVideoTarget({
                  exerciseName: exercise.name,
                  muscleGroup: exercise.primaryMuscle,
                  equipment: exercise.equipment,
                })
              }
              className="min-h-[40px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 hover:border-orange-500/50"
            >
              <Video className="w-3.5 h-3.5 text-orange-500" /> Demo Video
            </button>
          </div>
        </div>

        {/* Integrated Prescription Summary Strip: Exercise / Weight / Sets / Reps / Tempo / Rest */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">AI Weight</p>
            <p className="font-mono-num text-sm font-extrabold text-[#111318] dark:text-white mt-0.5">
              {displayedWeight > 0 ? formatWeight(displayedWeight, db.settings.units) : 'Bodyweight'}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">AI Sets</p>
            <p className="font-mono-num text-sm font-extrabold text-[#111318] dark:text-white mt-0.5">
              {calibration.sets}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">AI Reps</p>
            <p className="font-mono-num text-sm font-extrabold text-[#111318] dark:text-white mt-0.5">
              {calibration.repRange}
            </p>
          </div>
          <div className="rounded-xl bg-orange-600/12 border border-orange-500/35 p-3">
            <p className="text-[10px] font-bold text-orange-600 dark:text-orange-400">Tempo</p>
            <p className="font-mono-num text-base font-extrabold text-orange-600 dark:text-orange-400 mt-0.5">
              {activeSpec.notation}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3 col-span-2 sm:col-span-1">
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">AI Rest</p>
            <p className="font-mono-num text-sm font-extrabold text-[#111318] dark:text-white mt-0.5">
              {calibration.restSec}s
            </p>
          </div>
        </div>

        {/* Recovery / Control Warning */}
        {(activeSpec.recoveryAdjusted || controlLostReported) && (
          <div className="rounded-xl bg-red-500/12 border border-red-500/35 p-3 text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>
              {controlLostReported
                ? 'Control loss reported — suggested load lowered ~15%. Slow down, keep elbows/spine stable, and avoid swinging.'
                : activeSpec.rationale}
            </span>
          </div>
        )}

        {/* Training Goal Mode Selector */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold text-[#5A6270] dark:text-[#949BA6]">
              Training Goal Tempo Adjustment:
            </p>
            <button
              onClick={() => setShowCustomSliders((v) => !v)}
              className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline"
            >
              {showCustomSliders ? 'Hide custom sliders' : 'Customize phase seconds'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TEMPO_GOALS.map((g) => (
              <button
                key={g.id}
                onClick={() => {
                  setGoalMode(g.id);
                  setCustomOverride(null);
                }}
                className={`min-h-[36px] px-3 rounded-lg text-[11px] font-semibold border transition-colors ${
                  goalMode === g.id && !customOverride
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-[#F5F6F8] dark:bg-[#171B22] text-[#111318] dark:text-[#E5E9F0] border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/40'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] leading-relaxed">
            {activeSpec.rationale}
          </p>
        </div>

        {/* Optional Custom 4-Phase Sliders */}
        {showCustomSliders && (
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#111318] dark:text-white">Custom 4-Phase Tempo</p>
              {customOverride && (
                <button
                  onClick={() => setCustomOverride(null)}
                  className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline"
                >
                  Reset to AI Default ({aiSpec.notation})
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {([
                { key: 'concentricSec', label: '1. Lift', min: 0.5, max: 5, val: activeSpec.concentricSec },
                { key: 'topPauseSec', label: '2. Hold', min: 0, max: 4, val: activeSpec.topPauseSec },
                { key: 'eccentricSec', label: '3. Lower', min: 0.5, max: 6, val: activeSpec.eccentricSec },
                { key: 'bottomPauseSec', label: '4. Reset', min: 0, max: 4, val: activeSpec.bottomPauseSec },
              ] as const).map((s) => (
                <label key={s.key} className="space-y-1">
                  <span className="flex justify-between font-semibold">
                    <span>{s.label}</span>
                    <span className="font-mono-num text-orange-600 dark:text-orange-400">{s.val}s</span>
                  </span>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={0.5}
                    value={s.val}
                    onChange={(e) => updatePhaseSlider(s.key, Number(e.target.value))}
                    className="w-full accent-orange-600"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ================= SYNCHRONIZED VISUAL TEMPO ANIMATOR + REP TIMER ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
          {/* Synchronized Stickman */}
          <StickmanAnimator
            exercise={exercise}
            showControls={false}
            compact={compactModal}
            externalPhase={phaseState.animPhase}
            externalCycleLabel={`${phaseState.phaseLabel} · ${phaseState.secondsLeftInPhase.toFixed(1)}s`}
            externalTempoLabel={activeSpec.notation}
          />

          {/* 5-Stage Position Highlight Strip */}
          <div className="grid grid-cols-3 min-[390px]:grid-cols-5 gap-1.5 text-center">
            {POSITION_STAGES.map((stage) => {
              const active = phaseState.positionStage === stage;
              return (
                <div
                  key={stage}
                  className={`py-1.5 rounded-lg text-[10px] font-bold transition-colors border ${
                    active
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-[#F5F6F8] dark:bg-[#171B22] text-[#5A6270] dark:text-[#949BA6] border-transparent'
                  }`}
                >
                  {stage}
                </div>
              );
            })}
          </div>

          {/* 4-Phase Notation Breakdown + Synchronized Progress Bar */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 min-[380px]:grid-cols-4 gap-2">
              {PHASE_KEYS.map((key, idx) => {
                const dur =
                  idx === 0
                    ? activeSpec.concentricSec
                    : idx === 1
                    ? activeSpec.topPauseSec
                    : idx === 2
                    ? activeSpec.eccentricSec
                    : activeSpec.bottomPauseSec;
                const active = phaseState.phaseKey === key && isRunning;
                const title =
                  idx === 0 ? 'Lift' : idx === 1 ? 'Hold' : idx === 2 ? 'Lower' : 'Reset';
                return (
                  <div
                    key={key}
                    className={`rounded-xl p-2.5 border text-center transition-all ${
                      active
                        ? 'border-orange-500 bg-orange-600/12'
                        : 'border-[#E2E5EA] dark:border-[#262C36] bg-[#F5F6F8] dark:bg-[#171B22]'
                    } ${dur === 0 ? 'opacity-50' : ''}`}
                  >
                    <p className="text-[10px] font-bold uppercase text-[#5A6270] dark:text-[#949BA6]">{title}</p>
                    <p className={`font-mono-num text-lg font-extrabold ${active ? 'text-orange-600 dark:text-orange-400' : 'text-[#111318] dark:text-white'}`}>
                      {dur}s
                    </p>
                    <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6] truncate">
                      {activeSpec.phaseLabels[key]}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Full-rep moving progress bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-semibold">
                <span className="text-orange-600 dark:text-orange-400">
                  {isRunning ? `Now: ${phaseState.voiceCue}...` : 'Ready to start guided rep'}
                </span>
                <span className="font-mono-num text-[#5A6270] dark:text-[#949BA6]">
                  {elapsedRepSec.toFixed(1)}s / {activeSpec.totalRepSec}s per rep
                </span>
              </div>
              <div className="h-3 rounded-full bg-[#EBECEF] dark:bg-[#1C212A] overflow-hidden relative">
                <div
                  className="h-full rounded-full bg-orange-600 transition-[width] duration-75"
                  style={{ width: `${Math.round(phaseState.repProgress * 100)}%` }}
                />
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            {activeSpec.safetyCue}
          </p>
        </div>

        {/* RIGHT: Rep Timer Controls, Audio Coach & Set Logger */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Completed / Target Reps</p>
                <p className="font-mono-num text-3xl font-extrabold text-[#111318] dark:text-white">
                  {completedRepsTotal} <span className="text-base text-[#5A6270] dark:text-[#949BA6]">/ {targetRepsMax}</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Pacing Consistency</p>
                <p className="font-mono-num text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {actualRepDurations.length > 0 ? `${consistencyPct}%` : '—'}
                </p>
              </div>
            </div>

            {/* Primary Controls */}
            <div className="grid grid-cols-2 gap-2">
              {!isRunning ? (
                <button
                  onClick={startTimer}
                  className="col-span-2 min-h-[46px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4 fill-current" /> Start Tempo Coach
                </button>
              ) : (
                <>
                  <button
                    onClick={togglePause}
                    className="min-h-[44px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    {isPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    onClick={stopTimer}
                    className="min-h-[44px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5" /> Stop
                  </button>
                </>
              )}
              <button
                onClick={handleConfirmManualRep}
                className="col-span-2 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> Confirm Completed Rep ({manualReps} manual)
              </button>
              <button
                onClick={() => {
                  stopTimer();
                  setAutoReps(0);
                  setManualReps(0);
                  setActualRepDurations([]);
                }}
                className="col-span-2 min-h-[38px] rounded-xl text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6] hover:text-orange-500 flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Counters
              </button>
            </div>

            {/* Audio Tempo Coach Settings */}
            <div className="pt-3 border-t border-[#E2E5EA] dark:border-[#222730] space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#111318] dark:text-white">Audio Tempo Coach</span>
                <button
                  onClick={() => updateTempoPreferences({ muted: !prefs.muted })}
                  className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 border ${
                    prefs.muted
                      ? 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/35'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                  }`}
                >
                  {prefs.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {prefs.muted ? 'Muted' : 'Active'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => updateTempoPreferences({ voiceEnabled: !prefs.voiceEnabled })}
                  className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold ${
                    prefs.voiceEnabled
                      ? 'bg-orange-600/15 border-orange-500/40 text-orange-700 dark:text-orange-300'
                      : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                  }`}
                >
                  Voice Cues
                </button>
                <button
                  onClick={() => updateTempoPreferences({ soundEnabled: !prefs.soundEnabled })}
                  className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold ${
                    prefs.soundEnabled
                      ? 'bg-orange-600/15 border-orange-500/40 text-orange-700 dark:text-orange-300'
                      : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                  }`}
                >
                  Countdown Beeps
                </button>
                <button
                  onClick={() => updateTempoPreferences({ vibrationEnabled: !prefs.vibrationEnabled })}
                  className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                    prefs.vibrationEnabled
                      ? 'bg-orange-600/15 border-orange-500/40 text-orange-700 dark:text-orange-300'
                      : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                  }`}
                >
                  <Vibrate className="w-3 h-3" /> Vibrate
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Playback Speed:</span>
                <div className="flex gap-1">
                  {[0.75, 1, 1.25, 1.5].map((s) => (
                    <button
                      key={s}
                      onClick={() => updateTempoPreferences({ speedMultiplier: s })}
                      className={`min-h-[30px] px-2 rounded-md text-[11px] font-mono-num font-bold ${
                        prefs.speedMultiplier === s
                          ? 'bg-orange-600 text-white'
                          : 'bg-[#F5F6F8] dark:bg-[#1A1F28] text-[#5A6270] dark:text-[#949BA6]'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Save Tempo Set Form */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-3 text-xs">
            <p className="font-bold text-[#111318] dark:text-white">Log Set Quality & Tempo Feedback</p>
            <label className="block space-y-1">
              <span className="flex justify-between font-semibold">
                <span>Difficulty</span>
                <span className="font-mono-num text-orange-600 dark:text-orange-400">{difficultyRating}/10</span>
              </span>
              <input
                type="range"
                min={1}
                max={10}
                value={difficultyRating}
                onChange={(e) => setDifficultyRating(Number(e.target.value))}
                className="w-full accent-orange-600"
              />
            </label>
            <div className="flex flex-wrap gap-3">
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={formHeldClean}
                  onChange={(e) => setFormHeldClean(e.target.checked)}
                  className="accent-emerald-600 w-4 h-4"
                />
                Strict control (no swinging)
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer font-bold text-red-600 dark:text-red-400">
                <input
                  type="checkbox"
                  checked={controlLostReported}
                  onChange={(e) => setControlLostReported(e.target.checked)}
                  className="accent-red-600 w-4 h-4"
                />
                Lost control / reduce weight
              </label>
            </div>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional cue (e.g., elbows stayed pinned)..."
              className="w-full min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
            />
            <button
              onClick={handleSaveSet}
              className="w-full min-h-[42px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Save className="w-4 h-4" /> Save Tempo Set
            </button>
          </div>
        </div>
      </div>

      {/* ================= TEMPO ANALYTICS (Hidden inside compact in-workout modal) ================= */}
      {!compactModal && (
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-orange-500" />
              <h3 className="text-sm font-bold text-[#111318] dark:text-white">Tempo Consistency & Speed Analytics</h3>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              Saved locally ({analytics.totalSetsLogged} sets)
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Guided Reps</p>
              <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">{analytics.totalRepsGuided}</p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Avg Consistency</p>
              <p className="font-mono-num text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                {analytics.totalSetsLogged > 0 ? `${analytics.avgConsistencyPct}%` : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Avg Actual Rep</p>
              <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
                {analytics.avgActualRepSec !== null ? `${analytics.avgActualRepSec}s` : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Avg Difficulty</p>
              <p className="font-mono-num text-lg font-extrabold text-orange-600 dark:text-orange-400">
                {analytics.avgDifficulty !== null ? `${analytics.avgDifficulty}/10` : '—'}
              </p>
            </div>
          </div>

          {analytics.chartSeries.length === 0 ? (
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6] py-8 text-center">
              Start a tempo-guided set and tap Save Tempo Set to build your target-vs-actual speed and consistency trends.
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.chartSeries}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} unit="s" />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="targetSec" name="Target (s)" fill="#64748B" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="actualSec" name="Actual (s)" fill="#EA580C" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analytics.chartSeries}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} unit="%" />
                    <Tooltip />
                    <Line type="monotone" dataKey="consistencyPct" name="Consistency %" stroke="#16A34A" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      <ExerciseVideoModal
        open={Boolean(videoTarget)}
        onClose={() => setVideoTarget(null)}
        target={videoTarget}
        autoPlayFirst
      />
    </div>
  );
}
