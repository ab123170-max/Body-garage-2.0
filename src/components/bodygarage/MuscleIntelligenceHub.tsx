import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Dumbbell,
  Play,
  RotateCcw,
  Save,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Timer,
  Video,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { EXERCISES, getExerciseById } from '../../data/exercises';
import { Exercise } from '../../types/fitness';
import {
  ANATOMY_MUSCLES,
  AnatomyMuscleId,
  MovementCategory,
  RecoveryZoneColor,
  calculateCalibratedWeight,
  computeAnatomyRecoveryMap,
  getAnatomyMuscleById,
  getExerciseImpactInfo,
  getExercisesForMuscle,
} from '../../engines/muscleAnatomyData';
import { formatDuration, formatWeight, todayISO } from '../../engines/science';
import { playSound, triggerHaptic } from '../../engines/audio';
import { StickmanAnimator } from '../StickmanAnimator';
import { ExerciseVideoModal } from '../ExerciseVideoPlayer';
import { VideoSearchTarget } from '../../engines/videoSearch';
import { AnatomicalBodyMap } from './AnatomicalBodyMap';
import { IsolatedMuscleVisualizer } from './IsolatedMuscleVisualizer';
import { BENCHMARK_EXERCISE_IDS } from '../../engines/isolatedMuscleData';
import { getBaseDefaultTempo, formatTempoNotation } from '../../engines/tempoEngine';

type HubSection = 'anatomy' | 'impact' | 'calibrate' | 'analytics';

const MOVEMENT_CATEGORIES: MovementCategory[] = [
  'All',
  'Curls',
  'Presses',
  'Pulls',
  'Pushes',
  'Squats',
  'Lunges',
  'Deadlifts',
  'Extensions',
  'Rows',
  'Raises',
];

function zoneBadgeClasses(zone: RecoveryZoneColor): string {
  switch (zone) {
    case 'RED':
      return 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40';
    case 'ORANGE':
      return 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/40';
    case 'YELLOW':
      return 'bg-yellow-500/15 text-yellow-800 dark:text-yellow-300 border-yellow-500/40';
    default:
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40';
  }
}

export function MuscleIntelligenceHub({
  onOpenTempoCoach,
}: {
  onOpenTempoCoach?: (exerciseId: string) => void;
} = {}) {
  const { db, addMuscleFatigueLog, saveCalibrationRecord, toast } = useApp();

  const [section, setSection] = useState<HubSection>('anatomy');
  const [selectedMuscleId, setSelectedMuscleId] = useState<AnatomyMuscleId>('biceps');
  const [mapMode, setMapMode] = useState<'anatomy' | 'recovery'>('recovery');
  const [bodyView, setBodyView] = useState<'both' | 'front' | 'back'>('both');
  const [videoTarget, setVideoTarget] = useState<VideoSearchTarget | null>(null);

  // Fatigue tracker form state
  const [fatigueRating, setFatigueRating] = useState(5);
  const [sorenessRating, setSorenessRating] = useState(3);
  const [difficultyRating, setDifficultyRating] = useState(6);
  const [painReported, setPainReported] = useState(false);
  const [performanceTrend, setPerformanceTrend] = useState<'better' | 'same' | 'lower'>('same');
  const [sleepQuality, setSleepQuality] = useState<'poor' | 'fair' | 'good'>('good');
  const [hydrationGood, setHydrationGood] = useState(true);
  const [nutritionGood, setNutritionGood] = useState(true);
  const [fatigueNotes, setFatigueNotes] = useState('');

  // Impact visualizer state (defaults to Hammer Curl so brachialis/brachioradialis is immediately showcased)
  const [movementFilter, setMovementFilter] = useState<MovementCategory>('All');
  const [impactExerciseId, setImpactExerciseId] = useState<string>('db_hammer_curl');

  // Smart weight & rep calibration state
  const [calExerciseId, setCalExerciseId] = useState<string>('db_hammer_curl');
  const [calOutcome, setCalOutcome] = useState<'too_easy' | 'manageable' | 'very_difficult'>('manageable');
  const [calCompletedAll, setCalCompletedAll] = useState(true);
  const [calPainReported, setCalPainReported] = useState(false);
  const [manualOverrideWeight, setManualOverrideWeight] = useState<string>('');

  // Smart Rest Timer state
  const [restSeconds, setRestSeconds] = useState(0);
  const [restTargetLabel, setRestTargetLabel] = useState('Muscle-Building (90s)');
  const restWarnedRef = useRef(false);

  // Analytics range state
  const [analyticsMuscleId, setAnalyticsMuscleId] = useState<AnatomyMuscleId>('biceps');
  const [analyticsRange, setAnalyticsRange] = useState<7 | 30>(30);

  useEffect(() => {
    if (restSeconds <= 0) {
      restWarnedRef.current = false;
      return;
    }
    const id = window.setInterval(() => {
      setRestSeconds((prev) => {
        if (prev === 4 && !restWarnedRef.current) {
          restWarnedRef.current = true;
          playSound('rest_tick', db.settings.soundEnabled);
        }
        if (prev <= 1) {
          playSound('rest_complete', db.settings.soundEnabled);
          triggerHaptic([90, 50, 90], db.settings.vibrationEnabled);
          toast('Rest finished — ready for next controlled set.', 'success');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restSeconds, db.settings.soundEnabled, db.settings.vibrationEnabled, toast]);

  const recoveryMap = useMemo(() => computeAnatomyRecoveryMap(db), [db]);
  const selectedMuscle = getAnatomyMuscleById(selectedMuscleId);
  const selectedRecovery = recoveryMap[selectedMuscleId];
  const selectedExercises = useMemo(() => getExercisesForMuscle(selectedMuscleId), [selectedMuscleId]);

  const zoneCounts = useMemo(() => {
    const counts: Record<RecoveryZoneColor, number> = { GREEN: 0, YELLOW: 0, ORANGE: 0, RED: 0 };
    for (const m of ANATOMY_MUSCLES) {
      counts[recoveryMap[m.id].zone] += 1;
    }
    return counts;
  }, [recoveryMap]);

  const filteredImpactExercises = useMemo(() => {
    if (movementFilter === 'All') return EXERCISES;
    return EXERCISES.filter((ex) => getExerciseImpactInfo(ex).category === movementFilter);
  }, [movementFilter]);

  const impactExercise: Exercise = useMemo(() => {
    return (
      getExerciseById(impactExerciseId) ||
      filteredImpactExercises[0] ||
      EXERCISES[0]
    );
  }, [impactExerciseId, filteredImpactExercises]);

  const impactInfo = useMemo(() => getExerciseImpactInfo(impactExercise), [impactExercise]);
  const impactCalibration = useMemo(
    () => calculateCalibratedWeight({ exercise: impactExercise, db }),
    [impactExercise, db]
  );

  const calExercise: Exercise = useMemo(
    () => getExerciseById(calExerciseId) || EXERCISES[0],
    [calExerciseId]
  );

  const calResult = useMemo(
    () =>
      calculateCalibratedWeight({
        exercise: calExercise,
        db,
        calibrationOutcome: calOutcome,
        completedAllReps: calCompletedAll,
        painReported: calPainReported,
      }),
    [calExercise, db, calOutcome, calCompletedAll, calPainReported]
  );

  const effectiveWeightKg = useMemo(() => {
    const parsed = Number(manualOverrideWeight);
    if (manualOverrideWeight.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
    return calResult.recommendedWeightKg;
  }, [manualOverrideWeight, calResult.recommendedWeightKg]);

  // Analytics datasets (strictly derived from real logged sessions & fatigue logs)
  const analyticsData = useMemo(() => {
    const cutoffMs = Date.now() - analyticsRange * 86400_000;
    const assoc = getExercisesForMuscle(analyticsMuscleId);
    const idSet = new Set([...assoc.primary, ...assoc.secondary].map((e) => e.id));

    const byDate = new Map<string, { date: string; maxWeightKg: number; avgReps: number; repSum: number; setCount: number; volumeKg: number }>();
    for (const ws of db.workoutSessions) {
      const ts = new Date(ws.finishedAt).getTime();
      if (ts < cutoffMs) continue;
      const dateKey = ws.finishedAt.slice(0, 10);
      for (const ex of ws.exercises) {
        if (!idSet.has(ex.exerciseId)) continue;
        const done = ex.sets.filter((s) => s.completed && !s.isWarmup);
        if (done.length === 0) continue;
        const prev = byDate.get(dateKey) || { date: dateKey, maxWeightKg: 0, avgReps: 0, repSum: 0, setCount: 0, volumeKg: 0 };
        for (const s of done) {
          const w = s.weightKg || 0;
          prev.maxWeightKg = Math.max(prev.maxWeightKg, w);
          prev.repSum += s.reps;
          prev.setCount += 1;
          prev.volumeKg += w * s.reps;
        }
        prev.avgReps = prev.setCount > 0 ? Math.round((prev.repSum / prev.setCount) * 10) / 10 : 0;
        byDate.set(dateKey, prev);
      }
    }

    const strengthSeries = Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({
        date: d.date.slice(5),
        weightKg: d.maxWeightKg,
        avgReps: d.avgReps,
        volumeKg: Math.round(d.volumeKg),
      }));

    const fatigueSeries = db.muscleFatigueLogs
      .filter((l) => l.muscleId === analyticsMuscleId && new Date(l.timestamp).getTime() >= cutoffMs)
      .slice()
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
      .map((l) => ({
        date: l.date.slice(5),
        fatigue: l.fatigueRating,
        soreness: l.sorenessRating,
        difficulty: l.difficultyRating,
      }));

    return { strengthSeries, fatigueSeries };
  }, [db.workoutSessions, db.muscleFatigueLogs, analyticsMuscleId, analyticsRange]);

  const handleSaveFatigue = () => {
    addMuscleFatigueLog({
      date: todayISO(),
      muscleId: selectedMuscleId,
      fatigueRating,
      sorenessRating,
      difficultyRating,
      painReported,
      performanceTrend,
      sleepQuality,
      hydrationGood,
      nutritionGood,
      notes: fatigueNotes.trim() || undefined,
    });
    setFatigueNotes('');
  };

  const handleSaveCalibration = () => {
    saveCalibrationRecord({
      exerciseId: calExercise.id,
      date: todayISO(),
      recommendedWeightKg: calResult.recommendedWeightKg,
      overrideWeightKg: manualOverrideWeight.trim() !== '' ? effectiveWeightKg : undefined,
      sets: calResult.sets,
      repRange: calResult.repRange,
      restSec: calResult.restSec,
      targetEffort: calResult.targetEffort,
      outcome: calOutcome,
      completedAllReps: calCompletedAll,
      painReported: calPainReported,
      progressionPlan: calResult.progressionStrategy,
    });
  };

  const openExerciseInImpact = (exId: string) => {
    setMovementFilter('All');
    setImpactExerciseId(exId);
    setSection('impact');
  };

  const openExerciseInCalibrate = (exId: string) => {
    setCalExerciseId(exId);
    setManualOverrideWeight('');
    setCalPainReported(false);
    setSection('calibrate');
  };

  const openVideoFor = (ex: Exercise) => {
    setVideoTarget({
      exerciseName: ex.name,
      muscleGroup: ex.primaryMuscle,
      equipment: ex.equipment,
    });
  };

  const startPresetTimer = (sec: number, label: string) => {
    setRestSeconds(sec);
    setRestTargetLabel(label);
  };

  return (
    <div className="space-y-5">
      {/* Safety framing banner */}
      <div className="rounded-2xl bg-sky-500/10 border border-sky-500/30 p-3.5 text-xs text-sky-900 dark:text-sky-200 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
        <p className="leading-relaxed">
          <strong>Training Intelligence Note:</strong> Recovery zones and percentages are <em>planning estimates</em> based on your logged workouts, recovery windows, and check-ins — not directly measured biological values. Soreness does not guarantee growth or equal injury. Stop loading immediately if you feel sharp or worsening pain.
        </p>
      </div>

      {/* Internal Hub Navigation */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730] overflow-x-auto">
        {([
          { id: 'anatomy', label: 'Anatomy & Recovery', icon: Activity },
          { id: 'impact', label: 'Exercise Impact', icon: Dumbbell },
          { id: 'calibrate', label: 'Smart Weight Selector', icon: Scale },
          { id: 'analytics', label: 'Muscle Analytics', icon: BarChart3 },
        ] as { id: HubSection; label: string; icon: React.ComponentType<{ className?: string }> }[]).map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setSection(item.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                active
                  ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                  : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-orange-500" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ================= 1. ANATOMY EXPLORER & LIVE RECOVERY MAP ================= */}
      {section === 'anatomy' && (
        <div className="space-y-5">
          {/* 4-Zone Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {([
              { zone: 'GREEN', label: 'Ready', sub: 'Normal training', dot: 'bg-emerald-500' },
              { zone: 'YELLOW', label: 'Recovering', sub: 'Adjust intensity', dot: 'bg-yellow-500' },
              { zone: 'ORANGE', label: 'High Fatigue', sub: 'Light / rotate', dot: 'bg-orange-500' },
              { zone: 'RED', label: 'Stop Loading', sub: 'Pain / severe', dot: 'bg-red-600' },
            ] as { zone: RecoveryZoneColor; label: string; sub: string; dot: string }[]).map((z) => (
              <div
                key={z.zone}
                className="rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${z.dot}`} />
                    <span className="text-xs font-bold text-[#111318] dark:text-white truncate">{z.label}</span>
                  </div>
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6] truncate">{z.sub}</p>
                </div>
                <span className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
                  {zoneCounts[z.zone]}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* LEFT: Interactive Front & Back Body Map */}
            <div className="xl:col-span-6 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1 p-1 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1F28]">
                  <button
                    onClick={() => setMapMode('recovery')}
                    className={`min-h-[34px] px-3 rounded-md text-xs font-semibold ${
                      mapMode === 'recovery'
                        ? 'bg-orange-600 text-white'
                        : 'text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    Live Recovery Map
                  </button>
                  <button
                    onClick={() => setMapMode('anatomy')}
                    className={`min-h-[34px] px-3 rounded-md text-xs font-semibold ${
                      mapMode === 'anatomy'
                        ? 'bg-orange-600 text-white'
                        : 'text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    Anatomy Explorer
                  </button>
                </div>

                <div className="flex gap-1 p-1 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1F28]">
                  {(['both', 'front', 'back'] as const).map((v) => (
                    <button
                      key={v}
                      onClick={() => setBodyView(v)}
                      className={`min-h-[34px] px-2.5 rounded-md text-[11px] font-semibold capitalize ${
                        bodyView === v
                          ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                          : 'text-[#5A6270] dark:text-[#949BA6]'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <AnatomicalBodyMap
                selectedMuscleId={selectedMuscleId}
                onSelectMuscle={setSelectedMuscleId}
                mode={mapMode}
                recoveryMap={recoveryMap}
                view={bodyView}
              />

              {/* Quick 18-Muscle Selector Grid (great for touch screens & exact naming) */}
              <div className="pt-2 border-t border-[#E2E5EA] dark:border-[#222730]">
                <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6] mb-2">
                  Select any of the 18 tracked muscle groups:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ANATOMY_MUSCLES.map((m) => {
                    const info = recoveryMap[m.id];
                    const active = selectedMuscleId === m.id;
                    const dotColor =
                      info.zone === 'RED'
                        ? 'bg-red-600'
                        : info.zone === 'ORANGE'
                        ? 'bg-orange-500'
                        : info.zone === 'YELLOW'
                        ? 'bg-yellow-500'
                        : 'bg-emerald-500';
                    return (
                      <button
                        key={m.id}
                        onClick={() => setSelectedMuscleId(m.id)}
                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1.5 transition-colors ${
                          active
                            ? 'bg-orange-600 text-white border-orange-600'
                            : 'bg-[#F5F6F8] dark:bg-[#1A1F28] text-[#111318] dark:text-[#E5E9F0] border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/50'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${active ? 'bg-white' : dotColor}`} />
                        {m.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT: Selected Muscle Intelligence & Fatigue Tracker */}
            <div className="xl:col-span-6 space-y-5">
              {/* Muscle Detail Card */}
              <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      {selectedMuscle.scientificName}
                    </p>
                    <h2 className="font-display text-2xl font-extrabold text-[#111318] dark:text-white">
                      {selectedMuscle.name}
                    </h2>
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-1 leading-relaxed">
                      {selectedMuscle.functionText}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`inline-block text-[11px] font-bold px-2.5 py-1 rounded-lg border ${zoneBadgeClasses(selectedRecovery.zone)}`}>
                      {selectedRecovery.zone} · {selectedRecovery.recoveryPct}% est.
                    </span>
                    <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6] mt-1">
                      {selectedRecovery.statusLabel}
                    </p>
                  </div>
                </div>

                {/* Key planning metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
                    <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Recovery Window</p>
                    <p className="font-bold text-[#111318] dark:text-white mt-0.5">{selectedMuscle.recoveryWindowLabel}</p>
                  </div>
                  <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
                    <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Last Trained</p>
                    <p className="font-bold text-[#111318] dark:text-white mt-0.5">
                      {selectedRecovery.lastTrainedDate || 'Not yet logged'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
                    <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Next Suggested</p>
                    <p className="font-bold text-orange-600 dark:text-orange-400 mt-0.5">
                      {selectedRecovery.recommendedNextDate}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
                    <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Sets (Last 7d)</p>
                    <p className="font-mono-num font-bold text-[#111318] dark:text-white mt-0.5">
                      {selectedRecovery.setsLast7Days}
                    </p>
                  </div>
                </div>

                {/* Explanation */}
                <div
                  className={`rounded-xl p-3 text-xs flex items-start gap-2 border ${
                    selectedRecovery.zone === 'RED'
                      ? 'bg-red-500/10 border-red-500/35 text-red-800 dark:text-red-200'
                      : selectedRecovery.zone === 'ORANGE'
                      ? 'bg-orange-500/10 border-orange-500/35 text-orange-900 dark:text-orange-200'
                      : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-[#E5E9F0]'
                  }`}
                >
                  {selectedRecovery.zone === 'RED' ? (
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  ) : (
                    <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-orange-500" />
                  )}
                  <p className="leading-relaxed">{selectedRecovery.explanation}</p>
                </div>

                {/* Primary & Secondary Exercises */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold text-[#111318] dark:text-white">
                    Primary Exercises ({selectedExercises.primary.length})
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedExercises.primary.slice(0, 8).map((ex) => (
                      <button
                        key={ex.id}
                        onClick={() => openExerciseInImpact(ex.id)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] bg-[#F5F6F8] dark:bg-[#1A1F28] hover:border-orange-500/50 text-[11px] font-semibold text-[#111318] dark:text-[#E5E9F0]"
                      >
                        {ex.name}
                      </button>
                    ))}
                  </div>

                  {selectedExercises.secondary.length > 0 && (
                    <>
                      <h3 className="text-xs font-bold text-[#5A6270] dark:text-[#949BA6] pt-1">
                        Secondary Involvement ({selectedExercises.secondary.length})
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedExercises.secondary.slice(0, 6).map((ex) => (
                          <button
                            key={ex.id}
                            onClick={() => openExerciseInImpact(ex.id)}
                            className="min-h-[32px] px-2.5 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-[11px] text-[#5A6270] dark:text-[#949BA6] hover:text-orange-500"
                          >
                            {ex.name}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Fresh Alternatives when ORANGE or RED */}
                {(selectedRecovery.zone === 'ORANGE' || selectedRecovery.zone === 'RED') &&
                  selectedRecovery.alternativeSuggestions.length > 0 && (
                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 space-y-2">
                      <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        Fresh-Muscle Alternatives (Train These Instead Today):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedRecovery.alternativeSuggestions.map((alt) => (
                          <button
                            key={alt.id}
                            onClick={() => openExerciseInImpact(alt.id)}
                            className="min-h-[34px] px-3 rounded-lg bg-white dark:bg-[#13161B] border border-emerald-500/30 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                          >
                            {alt.name} ({alt.primaryMuscle})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Recorded Training History */}
                <div className="space-y-2 pt-2 border-t border-[#E2E5EA] dark:border-[#222730]">
                  <h3 className="text-xs font-bold text-[#111318] dark:text-white">
                    Recorded Training History ({selectedRecovery.recentLogs.length})
                  </h3>
                  {selectedRecovery.recentLogs.length === 0 ? (
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                      No completed workouts logged for {selectedMuscle.name} yet. Log a workout to populate real history.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B] text-xs">
                      {selectedRecovery.recentLogs.map((log, i) => (
                        <div key={i} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#111318] dark:text-white truncate">{log.exerciseName}</p>
                            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">{log.date}</p>
                          </div>
                          <span className="font-mono-num font-bold text-orange-600 dark:text-orange-400 shrink-0">
                            {log.weightKg > 0 ? `${formatWeight(log.weightKg, db.settings.units)} · ` : ''}
                            {log.sets}×{log.reps}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Embedded Muscle Fatigue Tracker (1–10 Scales) */}
              <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                    Log Fatigue & Recovery Check-In: {selectedMuscle.name}
                  </h3>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                    Fatigue, soreness, and pain are tracked separately. Soreness alone does not mean muscle damage or poor growth.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="flex justify-between font-semibold">
                      <span>Fatigue</span>
                      <span className="font-mono-num text-orange-600 dark:text-orange-400">{fatigueRating}/10</span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={fatigueRating}
                      onChange={(e) => setFatigueRating(Number(e.target.value))}
                      className="w-full accent-orange-600"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="flex justify-between font-semibold">
                      <span>Soreness</span>
                      <span className="font-mono-num text-yellow-600 dark:text-yellow-400">{sorenessRating}/10</span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={sorenessRating}
                      onChange={(e) => setSorenessRating(Number(e.target.value))}
                      className="w-full accent-yellow-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="flex justify-between font-semibold">
                      <span>Difficulty</span>
                      <span className="font-mono-num text-[#111318] dark:text-white">{difficultyRating}/10</span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={difficultyRating}
                      onChange={(e) => setDifficultyRating(Number(e.target.value))}
                      className="w-full accent-slate-600"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <p className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Performance Trend</p>
                    <div className="flex gap-1.5">
                      {(['better', 'same', 'lower'] as const).map((t) => (
                        <button
                          key={t}
                          onClick={() => setPerformanceTrend(t)}
                          className={`flex-1 min-h-[36px] rounded-lg border text-[11px] font-semibold capitalize ${
                            performanceTrend === t
                              ? 'bg-orange-600 text-white border-orange-600'
                              : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Sleep Quality</p>
                    <div className="flex gap-1.5">
                      {(['poor', 'fair', 'good'] as const).map((s) => (
                        <button
                          key={s}
                          onClick={() => setSleepQuality(s)}
                          className={`flex-1 min-h-[36px] rounded-lg border text-[11px] font-semibold capitalize ${
                            sleepQuality === s
                              ? 'bg-orange-600 text-white border-orange-600'
                              : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer font-semibold">
                    <input
                      type="checkbox"
                      checked={hydrationGood}
                      onChange={(e) => setHydrationGood(e.target.checked)}
                      className="accent-emerald-600 w-4 h-4"
                    />
                    Hydration on track
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-semibold">
                    <input
                      type="checkbox"
                      checked={nutritionGood}
                      onChange={(e) => setNutritionGood(e.target.checked)}
                      className="accent-emerald-600 w-4 h-4"
                    />
                    Nutrition / protein solid
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-red-600 dark:text-red-400">
                    <input
                      type="checkbox"
                      checked={painReported}
                      onChange={(e) => setPainReported(e.target.checked)}
                      className="accent-red-600 w-4 h-4"
                    />
                    Pain or sharp discomfort
                  </label>
                </div>

                <input
                  type="text"
                  value={fatigueNotes}
                  onChange={(e) => setFatigueNotes(e.target.value)}
                  placeholder="Optional note (e.g., tight left shoulder during pressing)..."
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
                />

                <button
                  onClick={handleSaveFatigue}
                  className="w-full min-h-[44px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  Save {selectedMuscle.name} Fatigue Log
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= 2. EXERCISE IMPACT VISUALIZER ================= */}
      {section === 'impact' && (
        <div className="space-y-5">
          {/* Movement Category Filters */}
          <div className="flex flex-wrap gap-1.5">
            {MOVEMENT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setMovementFilter(cat)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                  movementFilter === cat
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#222730] hover:border-orange-500/50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Selector column */}
            <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-2 max-h-[560px] overflow-y-auto">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5A6270] dark:text-[#949BA6] px-1">
                {filteredImpactExercises.length} Exercises ({movementFilter})
              </p>
              {filteredImpactExercises.map((ex) => {
                const active = impactExercise.id === ex.id;
                return (
                  <button
                    key={ex.id}
                    onClick={() => setImpactExerciseId(ex.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors ${
                      active
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'bg-[#F5F6F8] dark:bg-[#171B22] border-transparent hover:border-orange-500/40 text-[#111318] dark:text-white'
                    }`}
                  >
                    <p className="text-xs font-bold">{ex.name}</p>
                    <p className={`text-[10px] mt-0.5 ${active ? 'text-white/85' : 'text-[#5A6270] dark:text-[#949BA6]'}`}>
                      {ex.primaryMuscle} · {ex.equipment} · {ex.difficulty}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Detail & Stickman Demo column */}
            <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                    {impactInfo.category} · {impactExercise.equipment} · {impactExercise.difficulty}
                  </span>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111318] dark:text-white mt-0.5">
                    {impactExercise.name}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    onClick={() => openVideoFor(impactExercise)}
                    className="min-h-[42px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 hover:border-orange-500/50"
                  >
                    <Video className="w-4 h-4 text-orange-500" /> Watch Video
                  </button>
                  {onOpenTempoCoach && (
                    <button
                      onClick={() => onOpenTempoCoach(impactExercise.id)}
                      className="min-h-[42px] px-4 rounded-xl border border-orange-500/40 bg-orange-600/10 text-orange-700 dark:text-orange-300 text-xs font-bold flex items-center gap-1.5 hover:bg-orange-600 hover:text-white transition-colors"
                    >
                      <Timer className="w-4 h-4" /> Tempo Coach
                    </button>
                  )}
                  <button
                    onClick={() => openExerciseInCalibrate(impactExercise.id)}
                    className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Scale className="w-4 h-4" /> Calibrate Weight
                  </button>
                </div>
              </div>

              {/* Quick Benchmark Exercise Switcher for instant isolated muscle comparison */}
              <div className="flex flex-wrap items-center gap-1.5">
                {BENCHMARK_EXERCISE_IDS.map((exId) => {
                  const ex = getExerciseById(exId);
                  if (!ex) return null;
                  const active = impactExercise.id === ex.id;
                  const shortLabel = ex.name
                    .replace('Dumbbell ', '')
                    .replace('Barbell ', '')
                    .replace('Flat ', '')
                    .replace('Standing ', '')
                    .replace('Seated ', '')
                    .replace('Wide-Grip ', '')
                    .replace('High-Bar ', '')
                    .replace(' (Pause Stretch)', '');
                  return (
                    <button
                      key={ex.id}
                      onClick={() => {
                        setMovementFilter('All');
                        setImpactExerciseId(ex.id);
                      }}
                      className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                        active
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-[#F5F6F8] dark:bg-[#171B22] text-[#5A6270] dark:text-[#C5CBD6] border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/45'
                      }`}
                    >
                      {shortLabel}
                    </button>
                  );
                })}
              </div>

              {/* Isolated Exercise Muscle Visualizer (ONLY muscles involved, auto view sync) */}
              <IsolatedMuscleVisualizer exercise={impactExercise} />

              {/* Animated Movement Demonstration */}
              <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 flex flex-col sm:flex-row items-center gap-5">
                <div className="shrink-0">
                  <StickmanAnimator exercise={impactExercise} autoPlay showControls />
                </div>
                <div className="grid grid-cols-1 gap-3 text-xs w-full">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      Primary Muscles Targeted
                    </p>
                    <p className="font-bold text-sm text-[#111318] dark:text-white">{impactInfo.primaryDetailed}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      Secondary Muscles
                    </p>
                    <p className="font-semibold text-[#111318] dark:text-[#E5E9F0]">{impactInfo.secondaryDetailed}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-[#5A6270] dark:text-[#949BA6]">Movement Pattern</p>
                      <p className="font-semibold text-[#111318] dark:text-white">{impactInfo.movementPattern}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-[#5A6270] dark:text-[#949BA6]">Training Purpose</p>
                      <p className="font-semibold text-[#111318] dark:text-white">{impactInfo.trainingPurpose}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Start / End Positions & Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5 space-y-1">
                  <p className="font-bold text-[#111318] dark:text-white">Starting Position</p>
                  <p className="text-[#5A6270] dark:text-[#949BA6] leading-relaxed">
                    {impactExercise.startingPosition || 'Set a balanced, braced stance with joint alignment checked before initiating movement.'}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5 space-y-1">
                  <p className="font-bold text-[#111318] dark:text-white">Ending Position</p>
                  <p className="text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{impactInfo.endingPosition}</p>
                </div>
              </div>

              {/* Recommended Sets / Reps / Suggested Starting Weight / Tempo */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="rounded-xl border border-[#E2E5EA] dark:border-[#262C36] p-3">
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Suggested Start</p>
                  <p className="font-mono-num text-base font-extrabold text-orange-600 dark:text-orange-400">
                    {impactCalibration.recommendedWeightKg > 0
                      ? formatWeight(impactCalibration.recommendedWeightKg, db.settings.units)
                      : 'Bodyweight'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E5EA] dark:border-[#262C36] p-3">
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Recommended</p>
                  <p className="font-mono-num text-base font-extrabold text-[#111318] dark:text-white">
                    {impactCalibration.sets}×{impactCalibration.repRange}
                  </p>
                </div>
                <div className="rounded-xl border border-orange-500/35 bg-orange-600/8 p-3">
                  <p className="text-[10px] font-bold text-orange-600 dark:text-orange-400">Target Tempo</p>
                  <p className="font-mono-num text-base font-extrabold text-orange-600 dark:text-orange-400">
                    {formatTempoNotation(getBaseDefaultTempo(impactExercise))}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E5EA] dark:border-[#262C36] p-3">
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Smart Rest</p>
                  <p className="font-mono-num text-base font-extrabold text-[#111318] dark:text-white">
                    {impactCalibration.restSec}s
                  </p>
                </div>
              </div>

              {/* Common Mistakes & Safety Notes */}
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 space-y-1.5 text-xs">
                <p className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> Common Mistakes & Safety Notes
                </p>
                <ul className="list-disc list-inside space-y-1 text-amber-900 dark:text-amber-200">
                  {impactExercise.commonMistakes.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= 3. SMART WEIGHT & REP SELECTOR (5-STEP CALIBRATION) ================= */}
      {section === 'calibrate' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: 5-Step Calibration Flow */}
          <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                5-Step Safe Calibration
              </p>
              <h2 className="font-display text-2xl font-extrabold text-[#111318] dark:text-white">
                Smart Weight & Rep Selector
              </h2>
            </div>

            {/* Step 1: Exercise Select */}
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#111318] dark:text-white">1. Select Exercise</p>
              <select
                value={calExerciseId}
                onChange={(e) => {
                  setCalExerciseId(e.target.value);
                  setManualOverrideWeight('');
                }}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold"
              >
                {EXERCISES.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.equipment} · {ex.primaryMuscle})
                  </option>
                ))}
              </select>
            </div>

            {/* Step 2: Profile Factors */}
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 text-xs space-y-1">
              <p className="font-bold text-[#111318] dark:text-white">2. Factors Automatically Applied</p>
              <p className="text-[#5A6270] dark:text-[#949BA6]">
                Experience: <strong className="text-[#111318] dark:text-white capitalize">{db.profile.experience}</strong> · Goal:{' '}
                <strong className="text-[#111318] dark:text-white">{db.adaptiveAssessment.programId.replace(/_/g, ' ')}</strong> · Weight:{' '}
                <strong className="text-[#111318] dark:text-white">{db.profile.currentWeightKg} kg</strong> · Limitations:{' '}
                <strong className="text-[#111318] dark:text-white">
                  {db.adaptiveAssessment.limitations.length > 0
                    ? db.adaptiveAssessment.limitations.join(', ')
                    : 'None reported'}
                </strong>
              </p>
            </div>

            {/* Step 3: Warm-up Cue */}
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 p-3.5 text-xs text-sky-900 dark:text-sky-200">
              <p className="font-bold">3. Safe Warm-Up Rehearsal</p>
              <p className="mt-0.5 leading-relaxed">{calResult.warmupCue}</p>
            </div>

            {/* Step 4: Calibration Feedback */}
            <div className="space-y-3">
              <p className="text-xs font-bold text-[#111318] dark:text-white">4. How Did Your Test Set Feel?</p>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'too_easy', label: 'Too Easy' },
                  { id: 'manageable', label: 'Manageable' },
                  { id: 'very_difficult', label: 'Very Difficult' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setCalOutcome(opt.id)}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold transition-colors ${
                      calOutcome === opt.id
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={calCompletedAll}
                    onChange={(e) => setCalCompletedAll(e.target.checked)}
                    className="accent-emerald-600 w-4 h-4"
                  />
                  Completed all target reps with clean control
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-bold text-red-600 dark:text-red-400">
                  <input
                    type="checkbox"
                    checked={calPainReported}
                    onChange={(e) => setCalPainReported(e.target.checked)}
                    className="accent-red-600 w-4 h-4"
                  />
                  Pain or joint discomfort felt
                </label>
              </div>
            </div>

            {/* Step 5: Recommendation + Manual Override + 5-Session Roadmap */}
            <div className="rounded-2xl border border-orange-500/35 bg-orange-600/8 p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-orange-600 dark:text-orange-400">
                    5. Recommended Starting Load
                  </p>
                  <p className="font-mono-num text-3xl font-extrabold text-[#111318] dark:text-white mt-0.5">
                    {effectiveWeightKg > 0 ? formatWeight(effectiveWeightKg, db.settings.units) : 'Bodyweight'}{' '}
                    <span className="text-base font-bold text-[#5A6270] dark:text-[#949BA6]">
                      · {calResult.sets}×{calResult.repRange}
                    </span>
                  </p>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">{calResult.basis}</p>
                </div>

                {calExercise.equipment !== 'Bodyweight' && calExercise.equipment !== 'Cardio' && (
                  <label className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6] space-y-1 shrink-0">
                    Manual Override (kg)
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={manualOverrideWeight}
                      onChange={(e) => setManualOverrideWeight(e.target.value)}
                      placeholder={String(calResult.recommendedWeightKg)}
                      className="block w-32 min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-sm font-bold text-[#111318] dark:text-white"
                    />
                  </label>
                )}
              </div>

              {calResult.safetyNote && (
                <div className="rounded-xl bg-red-500/15 border border-red-500/40 p-3 text-xs font-semibold text-red-800 dark:text-red-200 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{calResult.safetyNote}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-white dark:bg-[#13161B] p-3 border border-[#E2E5EA] dark:border-[#262C36]">
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Target Effort</p>
                  <p className="font-bold text-[#111318] dark:text-white mt-0.5">{calResult.targetEffort}</p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#13161B] p-3 border border-[#E2E5EA] dark:border-[#262C36]">
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Rest Guidance ({calResult.restSec}s)</p>
                  <p className="font-semibold text-[#111318] dark:text-white mt-0.5">{calResult.restReason}</p>
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                <p className="font-bold text-[#111318] dark:text-white">5-Session Progressive Overload Roadmap</p>
                <div className="space-y-1">
                  {calResult.progressionStrategy.map((step, i) => (
                    <div key={i} className="flex items-center gap-2 text-[#111318] dark:text-[#E5E9F0]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={handleSaveCalibration}
                className="w-full min-h-[46px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" /> Save Calibration to Device
              </button>
            </div>
          </div>

          {/* RIGHT: Smart Rest Timer + Recent Saved Calibrations */}
          <div className="lg:col-span-4 space-y-5">
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-orange-500" />
                <h3 className="text-sm font-bold text-[#111318] dark:text-white">Smart Rest Timer</h3>
              </div>

              <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#171B22] py-5 text-center">
                <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6]">{restTargetLabel}</p>
                <p className="font-mono-num text-4xl font-extrabold text-orange-600 dark:text-orange-400 mt-1">
                  {formatDuration(restSeconds)}
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setRestSeconds((s) => Math.max(0, s - 15))}
                  className="flex-1 min-h-[40px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold"
                >
                  -15s
                </button>
                <button
                  onClick={() => setRestSeconds((s) => s + 15)}
                  className="flex-1 min-h-[40px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold"
                >
                  +15s
                </button>
                <button
                  onClick={() => setRestSeconds(0)}
                  className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              </div>

              <div className="space-y-1.5 text-xs">
                <button
                  onClick={() => startPresetTimer(180, 'Heavy Strength (2–4 min)')}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/50 border border-transparent flex items-center justify-between font-semibold"
                >
                  <span className="flex items-center gap-1.5"><Play className="w-3.5 h-3.5 text-orange-500" /> Heavy Strength</span>
                  <span className="font-mono-num text-[#5A6270] dark:text-[#949BA6]">3:00</span>
                </button>
                <button
                  onClick={() => startPresetTimer(90, 'Muscle-Building (1–3 min)')}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/50 border border-transparent flex items-center justify-between font-semibold"
                >
                  <span className="flex items-center gap-1.5"><Play className="w-3.5 h-3.5 text-orange-500" /> Muscle-Building</span>
                  <span className="font-mono-num text-[#5A6270] dark:text-[#949BA6]">1:30</span>
                </button>
                <button
                  onClick={() => startPresetTimer(60, 'Endurance (30–90 sec)')}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/50 border border-transparent flex items-center justify-between font-semibold"
                >
                  <span className="flex items-center gap-1.5"><Play className="w-3.5 h-3.5 text-orange-500" /> Endurance</span>
                  <span className="font-mono-num text-[#5A6270] dark:text-[#949BA6]">1:00</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-2.5">
              <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                Saved Calibrations ({db.calibrationRecords.length})
              </h3>
              {db.calibrationRecords.length === 0 ? (
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                  Save a calibration to keep your verified starting load and progressive roadmap.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B] text-xs">
                  {db.calibrationRecords.slice(0, 6).map((rec) => {
                    const ex = getExerciseById(rec.exerciseId);
                    const w = rec.overrideWeightKg ?? rec.recommendedWeightKg;
                    return (
                      <div key={rec.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#111318] dark:text-white truncate">{ex?.name || rec.exerciseId}</p>
                          <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">
                            {rec.date} · {rec.painReported ? 'Pain flagged' : rec.outcome.replace(/_/g, ' ')}
                          </p>
                        </div>
                        <span className="font-mono-num font-bold text-orange-600 dark:text-orange-400 shrink-0">
                          {w > 0 ? `${w}kg` : 'BW'} · {rec.sets}×{rec.repRange}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= 4. PER-MUSCLE PROGRESS ANALYTICS ================= */}
      {section === 'analytics' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-[#5A6270] dark:text-[#949BA6]">Muscle:</label>
              <select
                value={analyticsMuscleId}
                onChange={(e) => setAnalyticsMuscleId(e.target.value as AnatomyMuscleId)}
                className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] text-xs font-bold"
              >
                {ANATOMY_MUSCLES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-1 p-1 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1F28] self-start sm:self-auto">
              {([7, 30] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setAnalyticsRange(r)}
                  className={`min-h-[34px] px-3 rounded-md text-xs font-semibold ${
                    analyticsRange === r
                      ? 'bg-orange-600 text-white'
                      : 'text-[#5A6270] dark:text-[#949BA6]'
                  }`}
                >
                  {r} Days
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Actual Recorded Weight & Volume */}
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                  Weight & Volume Trend
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  Actual Recorded
                </span>
              </div>
              {analyticsData.strengthSeries.length === 0 ? (
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6] py-12 text-center">
                  No completed {getAnatomyMuscleById(analyticsMuscleId).name} sessions recorded in the last {analyticsRange} days.
                </p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analyticsData.strengthSeries}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="volumeKg" name="Volume (kg)" fill="#EA580C" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Subjective Fatigue & Soreness Trend */}
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                  Fatigue & Soreness Check-Ins
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300">
                  Self-Reported (1–10)
                </span>
              </div>
              {analyticsData.fatigueSeries.length === 0 ? (
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6] py-12 text-center">
                  No fatigue check-ins logged for {getAnatomyMuscleById(analyticsMuscleId).name} yet. Log one in Anatomy & Recovery.
                </p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analyticsData.fatigueSeries}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 10]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="fatigue" name="Fatigue" stroke="#EA580C" strokeWidth={2} />
                      <Line type="monotone" dataKey="soreness" name="Soreness" stroke="#EAB308" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Current AI Recovery Planning Estimate Card */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300">
                AI Planning Estimate (Not Biological Measurement)
              </span>
              <h3 className="text-lg font-bold text-[#111318] dark:text-white mt-1.5">
                {getAnatomyMuscleById(analyticsMuscleId).name}: {recoveryMap[analyticsMuscleId].zone} ({recoveryMap[analyticsMuscleId].recoveryPct}% est.)
              </h3>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                {recoveryMap[analyticsMuscleId].explanation}
              </p>
            </div>
            <button
              onClick={() => {
                setSelectedMuscleId(analyticsMuscleId);
                setSection('anatomy');
              }}
              className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              Inspect Recovery Map
            </button>
          </div>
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
