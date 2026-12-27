import { useMemo, useState } from 'react';
import {
  Activity,
  Camera,
  Dumbbell,
  Ruler,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Exercise } from '../../types/fitness';
import { useApp } from '../../context/AppContext';
import { getExerciseById } from '../../data/exercises';
import { ModalSheet } from '../ui/Primitives';
import {
  ExerciseCoachRecommendation,
  HYPERTROPHY_SCIENCE_NOTE,
  SCIENTIFIC_SHAPE_DISCLOSURE,
  buildExerciseTimelineSnapshots,
  buildOfflineExerciseCoachFallback,
  buildWeeklyExerciseReport,
  computeExerciseStrengthProgression,
  computeMuscleBalanceAnalysis,
  computeMuscleSizeProgression,
  getExerciseMuscleNarrative,
} from '../../engines/exerciseMuscleEngine';
import {
  ProgressiveLoadGraphic,
  ProgressiveMuscleVisualizer,
} from './ProgressiveMuscleVisualizer';
import { formatWeight, shortDateLabel, todayISO } from '../../engines/science';

type DevTab = 'anatomy' | 'size' | 'shape' | 'strength' | 'report';

interface ExerciseDevelopmentModalProps {
  exercise: Exercise | null;
  open: boolean;
  onClose: () => void;
  onSelectExercise?: (ex: Exercise) => void;
}

export function ExerciseDevelopmentModal({
  exercise,
  open,
  onClose,
  onSelectExercise,
}: ExerciseDevelopmentModalProps) {
  const { db, addBodyMeasurement, toast } = useApp();
  const [tab, setTab] = useState<DevTab>('anatomy');
  const [tapeInput, setTapeInput] = useState('');
  const [coachResult, setCoachResult] = useState<ExerciseCoachRecommendation | null>(null);
  const [coachLoading, setCoachLoading] = useState(false);

  const data = useMemo(() => {
    if (!exercise) return null;
    const narrative = getExerciseMuscleNarrative(exercise);
    const strength = computeExerciseStrengthProgression(db.workoutSessions, exercise.id);
    const size = computeMuscleSizeProgression(
      db.bodyMeasurements,
      narrative.primaryMeasurementField,
      narrative.primaryMeasurementLabel
    );
    const timeline = buildExerciseTimelineSnapshots(db, exercise.id);
    const weekly = buildWeeklyExerciseReport(db, exercise.id);
    const balance = computeMuscleBalanceAnalysis(db);
    return { narrative, strength, size, timeline, weekly, balance };
  }, [exercise, db]);

  if (!exercise || !data) return null;

  const { narrative, strength, size, timeline, weekly, balance } = data;

  const handleSaveTape = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(tapeInput);
    if (!Number.isFinite(val) || val < 10 || val > 250) {
      toast('Enter a valid measurement in centimeters (10–250 cm).', 'warning');
      return;
    }
    addBodyMeasurement({
      date: todayISO(),
      [narrative.primaryMeasurementField]: Number(val.toFixed(1)),
    });
    setTapeInput('');
    toast(`Saved ${narrative.primaryMeasurementLabel}: ${val.toFixed(1)} cm`, 'success');
  };

  const handleAskExerciseCoach = async () => {
    setCoachLoading(true);
    try {
      const res = await fetch('/api/gemini-trainer/exercise-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          primaryMuscles: narrative.primaryMuscles.map((m) => m.name),
          secondaryMuscles: narrative.secondaryMuscles.map((m) => m.name),
          weeklyReport: weekly,
          strengthSummary: {
            totalSessions: strength.totalSessions,
            previousMaxWeightKg: strength.previousMaxWeightKg,
            currentMaxWeightKg: strength.currentMaxWeightKg,
            currentEst1RMKg: strength.currentEst1RMKg,
            weeklyWeightDeltaKg: strength.weeklyWeightDeltaKg,
            weeklyVolumeDeltaPct: strength.weeklyVolumeDeltaPct,
          },
          sizeSummary: {
            label: size.label,
            previousCm: size.previousCm,
            currentCm: size.currentCm,
            totalDeltaCm: size.totalDeltaCm,
          },
          photosCount: db.progressPhotos.length,
        }),
      });
      if (!res.ok) throw new Error('Coach endpoint unavailable');
      const json = (await res.json()) as { recommendation?: ExerciseCoachRecommendation };
      if (!json.recommendation) throw new Error('Missing coach response');
      setCoachResult(json.recommendation);
    } catch {
      const fallback = buildOfflineExerciseCoachFallback(db, exercise.id);
      setCoachResult(fallback);
      toast('Using offline exercise progression coach.', 'neutral');
    } finally {
      setCoachLoading(false);
    }
  };

  const sortedPhotos = db.progressPhotos.slice().sort((a, b) => a.date.localeCompare(b.date));
  const firstPhoto = sortedPhotos[0] || null;
  const latestPhoto = sortedPhotos.length >= 2 ? sortedPhotos[sortedPhotos.length - 1] : null;

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={`${exercise.name} — Progression Lab`}
      subtitle={`${exercise.primaryMuscle} · ${exercise.equipment} · Tempo ${exercise.tempo}`}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4 text-xs">
        {/* Sub-navigation */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730] overflow-x-auto">
          {(
            [
              { id: 'anatomy', label: 'Anatomy & Timeline', icon: Activity },
              { id: 'size', label: 'A. Muscle Size', icon: Ruler },
              { id: 'shape', label: 'B. Shape & Balance', icon: Camera },
              { id: 'strength', label: 'C. Strength', icon: Dumbbell },
              { id: 'report', label: 'Weekly Report & AI', icon: Sparkles },
            ] as { id: DevTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`min-h-[38px] px-3 rounded-lg font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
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

        {/* TAB 1: PROGRESSIVE MUSCLE ANATOMY & TIMELINE */}
        {tab === 'anatomy' && (
          <div className="space-y-4">
            <ProgressiveMuscleVisualizer
              exercise={exercise}
              snapshots={timeline.snapshots}
              currentStageId={timeline.currentStageId}
              measurementLabel={timeline.measurementLabel}
              units={db.settings.units}
            />

            <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-3">
              <h3 className="font-bold text-sm text-[#111318] dark:text-white">
                How {exercise.name} Develops Associated Muscles
              </h3>
              <p className="text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">{narrative.howItDevelops}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                    Primary Muscles ({narrative.primaryMuscles.length})
                  </p>
                  {narrative.primaryMuscles.map((m) => (
                    <div key={m.id} className="rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-2.5">
                      <p className="font-bold text-[#111318] dark:text-white">{m.name}</p>
                      <p className="text-[10px] text-orange-600 dark:text-orange-400">{m.scientificName}</p>
                      <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">{m.roleNote}</p>
                    </div>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Secondary & Assisting ({narrative.secondaryMuscles.length})
                  </p>
                  {narrative.secondaryMuscles.length === 0 ? (
                    <p className="text-[#5A6270] dark:text-[#949BA6]">Direct isolation focus with minimal secondary movers.</p>
                  ) : (
                    narrative.secondaryMuscles.map((m) => (
                      <div key={m.id} className="rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-2.5">
                        <p className="font-bold text-[#111318] dark:text-white">{m.name}</p>
                        <p className="text-[10px] text-amber-600 dark:text-amber-400">{m.scientificName}</p>
                        <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">{m.roleNote}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] pt-1 border-t border-[#E2E5EA] dark:border-[#262C36]">
                {HYPERTROPHY_SCIENCE_NOTE}
              </p>
            </div>
          </div>
        )}

        {/* TAB 2: A. MUSCLE SIZE PROGRESSION (Independent tape measurements) */}
        {tab === 'size' && (
          <div className="space-y-4">
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 p-3 text-sky-900 dark:text-sky-200">
              <strong>Measured Circumference Only:</strong> {size.note} Never assume muscle growth purely from lifting heavier weights.
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Starting</p>
                <p className="font-mono-num text-base font-extrabold text-[#111318] dark:text-white">
                  {size.firstCm !== null ? `${size.firstCm} cm` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Current</p>
                <p className="font-mono-num text-base font-extrabold text-orange-600 dark:text-orange-400">
                  {size.currentCm !== null ? `${size.currentCm} cm` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Total Change</p>
                <p className="font-mono-num text-base font-extrabold text-[#111318] dark:text-white">
                  {size.totalDeltaCm !== null ? `${size.totalDeltaCm >= 0 ? '+' : ''}${size.totalDeltaCm} cm` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">30-Day Trend</p>
                <p className="font-mono-num text-base font-extrabold text-[#111318] dark:text-white">
                  {size.monthlyDeltaCm !== null ? `${size.monthlyDeltaCm >= 0 ? '+' : ''}${size.monthlyDeltaCm} cm` : '—'}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveTape} className="flex flex-wrap gap-2">
              <input
                type="number"
                step="0.1"
                value={tapeInput}
                onChange={(e) => setTapeInput(e.target.value)}
                placeholder={`Log ${size.label} (cm)...`}
                className="w-full sm:w-auto sm:flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
              />
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold"
              >
                Save Measurement
              </button>
            </form>

            {size.points.length >= 2 && (
              <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={size.points.map((p) => ({ date: shortDateLabel(p.date), cm: p.valueCm }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,155,166,0.2)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                    <YAxis domain={['dataMin - 1', 'dataMax + 1']} tick={{ fontSize: 11, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#13161B', borderColor: '#262C36', borderRadius: 12, fontSize: 12, color: '#fff' }} />
                    <Line type="monotone" dataKey="cm" name="cm (Measured)" stroke="#EA580C" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Before & After Photos */}
            {firstPhoto && (
              <div className="space-y-2">
                <p className="font-bold text-[#111318] dark:text-white">Actual Progress Photo Comparison</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl overflow-hidden border border-[#E2E5EA] dark:border-[#262C36]">
                    <img src={firstPhoto.dataUrl} alt="First progress photo" className="w-full h-44 object-cover" />
                    <p className="p-2 text-[11px] font-semibold">Earliest · {firstPhoto.pose} · {firstPhoto.date}</p>
                  </div>
                  {latestPhoto && (
                    <div className="rounded-xl overflow-hidden border border-orange-500/40">
                      <img src={latestPhoto.dataUrl} alt="Latest progress photo" className="w-full h-44 object-cover" />
                      <p className="p-2 text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                        Latest · {latestPhoto.pose} · {latestPhoto.date}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: B. MUSCLE DEVELOPMENT, SHAPE & BALANCE */}
        {tab === 'shape' && (
          <div className="space-y-4">
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-amber-900 dark:text-amber-200">
              <strong>Important Note:</strong> {SCIENTIFIC_SHAPE_DISCLOSURE}
            </div>

            <div className="space-y-2">
              <h3 className="font-bold text-sm text-[#111318] dark:text-white">
                Undertrained Regions This Week ({balance.underdeveloped.length})
              </h3>
              <p className="text-[#5A6270] dark:text-[#949BA6]">
                Based strictly on your logged sets over the last 7 days vs balanced weekly reference ranges.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {balance.underdeveloped.slice(0, 6).map((item) => (
                  <div
                    key={item.muscleId}
                    className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#111318] dark:text-white">{item.name}</span>
                      <span className="font-mono-num text-[10px] font-bold text-orange-600 dark:text-orange-400">
                        {item.weeklyEffectiveSets}/{item.weeklyTargetSets} sets
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {item.recommendedExerciseIds.map((exId) => {
                        const alt = getExerciseById(exId);
                        if (!alt) return null;
                        return (
                          <button
                            key={exId}
                            onClick={() => onSelectExercise?.(alt)}
                            className="px-2 py-1 rounded-md bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-[10px] font-semibold hover:border-orange-500/50"
                          >
                            {alt.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: C. STRENGTH PROGRESSION */}
        {tab === 'strength' && (
          <div className="space-y-4">
            <ProgressiveLoadGraphic
              currentWeightKg={strength.currentMaxWeightKg}
              previousWeightKg={strength.previousMaxWeightKg}
              prWeightKg={strength.prWeightKg}
              units={db.settings.units}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Latest Top Load</p>
                <p className="font-mono-num text-base font-extrabold text-[#111318] dark:text-white">
                  {strength.currentMaxWeightKg > 0 ? formatWeight(strength.currentMaxWeightKg, db.settings.units) : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Est. 1RM (Estimate)</p>
                <p className="font-mono-num text-base font-extrabold text-orange-600 dark:text-orange-400">
                  {strength.currentEst1RMKg > 0 ? formatWeight(strength.currentEst1RMKg, db.settings.units) : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">All-Time PR Load</p>
                <p className="font-mono-num text-base font-extrabold text-amber-600 dark:text-amber-400">
                  {strength.prWeightKg > 0 ? formatWeight(strength.prWeightKg, db.settings.units) : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Sessions Logged</p>
                <p className="font-mono-num text-base font-extrabold text-[#111318] dark:text-white">
                  {strength.totalSessions}
                </p>
              </div>
            </div>

            {strength.points.length >= 1 ? (
              <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-orange-500" /> Strength & Est. 1RM Progression
                  </p>
                  <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">{strength.est1RMLabel}</span>
                </div>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={strength.points.map((p) => ({ date: shortDateLabel(p.date), load: p.maxWeightKg, e1rm: p.est1RMKg }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,155,166,0.2)" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ backgroundColor: '#13161B', borderColor: '#262C36', borderRadius: 12, fontSize: 12, color: '#fff' }} />
                      <Line type="monotone" dataKey="load" name="Top Load (kg, Measured)" stroke="#EA580C" strokeWidth={2.5} dot={{ r: 3 }} />
                      <Line type="monotone" dataKey="e1rm" name="Est. 1RM (kg, Estimate)" stroke="#F59E0B" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 2 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <p className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-5 text-center text-[#5A6270] dark:text-[#949BA6]">
                Log your first {exercise.name} session in Workout or Live Trainer to populate real strength charts and PR tracking.
              </p>
            )}
          </div>
        )}

        {/* TAB 5: WEEKLY EXERCISE DEVELOPMENT REPORT & AI COACH */}
        {tab === 'report' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-sm text-[#111318] dark:text-white">
                  Weekly Exercise Development Report
                </h3>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                    weekly.safetyHoldActive
                      ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                  }`}
                >
                  Recovery: {weekly.recoveryStatus}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-white dark:bg-[#13161B] p-2.5">
                  <p className="text-[10px] text-[#5A6270]">Sessions (7d vs prev)</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                    {weekly.currentWeekSessions} vs {weekly.prevWeekSessions}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#13161B] p-2.5">
                  <p className="text-[10px] text-[#5A6270]">Volume Change</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                    {weekly.volumeDeltaPct !== null ? `${weekly.volumeDeltaPct >= 0 ? '+' : ''}${weekly.volumeDeltaPct}%` : 'Baseline'}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#13161B] p-2.5">
                  <p className="text-[10px] text-[#5A6270]">Load Change</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                    {weekly.weightDeltaKg !== 0 ? `${weekly.weightDeltaKg >= 0 ? '+' : ''}${weekly.weightDeltaKg} kg` : 'Steady'}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#13161B] p-2.5">
                  <p className="text-[10px] text-[#5A6270]">{weekly.measurementLabel}</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                    {weekly.currentMeasurementCm !== null ? `${weekly.currentMeasurementCm} cm` : '—'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3 flex items-start gap-2">
                {weekly.safetyHoldActive && <ShieldAlert className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />}
                <p className="text-[#111318] dark:text-[#E5E9F0] leading-relaxed">
                  <strong>Next-Week Target:</strong> {weekly.nextWeekTargetSummary}
                </p>
              </div>
            </div>

            <button
              onClick={handleAskExerciseCoach}
              disabled={coachLoading}
              className="w-full min-h-[46px] rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white font-bold flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {coachLoading ? 'Analyzing Real Progress...' : `Analyze ${exercise.name} with Gemini AI Coach`}
            </button>

            {coachResult && (
              <div className="rounded-2xl bg-[#0F131A] border border-orange-500/40 text-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-sm text-orange-400">
                    Exercise-Wise AI Coach Recommendation
                  </p>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-white/10 border border-white/15 uppercase font-bold">
                    {coachResult.source === 'gemini' ? `Gemini Estimate (${coachResult.model || 'AI'})` : 'Offline Estimate'}
                  </span>
                </div>
                <p className="leading-relaxed text-[#E5E9F0]">{coachResult.summary}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-white/5 p-3 space-y-1">
                    <p className="text-[10px] font-bold uppercase text-emerald-400">Actual Observed Data</p>
                    <p className="text-[#C5CBD6] leading-relaxed">{coachResult.actualChangesObserved}</p>
                  </div>
                  <div className="rounded-xl bg-white/5 p-3 space-y-1">
                    <p className="text-[10px] font-bold uppercase text-amber-400">Next Target (Estimate)</p>
                    <p className="font-mono-num font-bold text-white">
                      {coachResult.nextWeightKg > 0 ? formatWeight(coachResult.nextWeightKg, db.settings.units) : 'Bodyweight / Baseline'} · {coachResult.nextSets}×{coachResult.nextReps}
                    </p>
                    <p className="text-[#949BA6] text-[11px]">{coachResult.recoveryAdjustment}</p>
                  </div>
                </div>
                <p className="text-[11px] text-[#C5CBD6]">{coachResult.developingMusclesNote}</p>
                <p className="text-[10px] text-[#949BA6] border-t border-white/10 pt-2">
                  {coachResult.distinctionNote}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
