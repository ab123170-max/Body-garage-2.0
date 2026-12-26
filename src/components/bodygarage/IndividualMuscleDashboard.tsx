import { useMemo, useState } from 'react';
import { Activity, Dumbbell, Ruler, Sparkles, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { APP_IMAGES } from '../../assets/images';
import { EXERCISES } from '../../data/exercises';
import { Exercise } from '../../types/fitness';
import {
  ISOLATED_MUSCLE_CATALOG,
  IsolatedMuscleId,
} from '../../engines/isolatedMuscleData';
import {
  SCIENTIFIC_SHAPE_DISCLOSURE,
  buildIndividualMuscleDashboard,
} from '../../engines/exerciseMuscleEngine';
import { formatWeight } from '../../engines/science';
import { ExerciseDevelopmentModal } from './ExerciseDevelopmentModal';

const FEATURED_MUSCLES: IsolatedMuscleId[] = [
  'biceps_brachii',
  'brachialis',
  'brachioradialis',
  'pectoralis_major_sternal',
  'pectoralis_major_clavicular',
  'anterior_deltoid',
  'lateral_deltoid',
  'posterior_deltoid',
  'triceps_brachii',
  'latissimus_dorsi',
  'rhomboids',
  'trapezius_mid_lower',
  'rectus_abdominis',
  'quadriceps',
  'hamstrings',
  'gluteus_maximus',
  'gastrocnemius',
  'soleus',
];

export function IndividualMuscleDashboard() {
  const { db } = useApp();
  const [selectedMuscleId, setSelectedMuscleId] = useState<IsolatedMuscleId>('brachialis');
  const [inspectExercise, setInspectExercise] = useState<Exercise | null>(null);

  const dashboard = useMemo(
    () => buildIndividualMuscleDashboard(db, selectedMuscleId),
    [db, selectedMuscleId]
  );

  const allMuscleIds = Object.keys(ISOLATED_MUSCLE_CATALOG) as IsolatedMuscleId[];

  return (
    <div className="space-y-5">
      {/* Hero Banner using generated orthographic Front/Side/Back reference render */}
      <div className="relative rounded-2xl overflow-hidden border border-[#232833] bg-[#0D1016]">
        <img
          src={APP_IMAGES.anatomyTriView}
          alt="Front, side, and back anatomical muscle views"
          className="w-full h-44 sm:h-56 object-cover opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14] via-[#0B0E14]/45 to-transparent" />
        <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-orange-400">
              Progressive Muscle Lab · {EXERCISES.length} Mapped Exercises
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
              Individual Muscle Dashboard
            </h2>
          </div>
          <button
            onClick={() => setInspectExercise(dashboard.primaryExercises[0] || EXERCISES[0])}
            className="min-h-[38px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" /> Open Progressive Timeline
          </button>
        </div>
      </div>

      {/* Muscle Picker Pills */}
      <div className="space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#5A6270] dark:text-[#949BA6]">
          Select Any Anatomical Muscle ({allMuscleIds.length})
        </p>
        <div className="flex flex-wrap gap-1.5">
          {FEATURED_MUSCLES.map((id) => {
            const spec = ISOLATED_MUSCLE_CATALOG[id];
            const active = selectedMuscleId === id;
            return (
              <button
                key={id}
                onClick={() => setSelectedMuscleId(id)}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-semibold border transition-colors ${
                  active
                    ? 'bg-orange-600 text-white border-orange-500'
                    : 'bg-white dark:bg-[#13161B] text-[#111318] dark:text-[#C5CBD6] border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/50'
                }`}
              >
                {spec.name}
              </button>
            );
          })}
          <select
            value={selectedMuscleId}
            onChange={(e) => setSelectedMuscleId(e.target.value as IsolatedMuscleId)}
            aria-label="Choose any anatomical muscle"
            className="min-h-[34px] px-2.5 rounded-lg bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold"
          >
            {allMuscleIds.map((id) => (
              <option key={id} value={id}>
                {ISOLATED_MUSCLE_CATALOG[id].name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Active Muscle Summary */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              {dashboard.scientificName} · {dashboard.region}
            </p>
            <h3 className="font-display text-2xl font-extrabold text-[#111318] dark:text-white">
              {dashboard.name}
            </h3>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-1">{dashboard.functionText}</p>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-1">
              <strong className="text-[#111318] dark:text-white">Location:</strong> {dashboard.location}
            </p>
          </div>
          <span className="px-3 py-1 rounded-lg border text-xs font-bold bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/35">
            {dashboard.recoveryStatus} · {dashboard.recoveryScore}% est.
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] text-[#5A6270] flex items-center gap-1">
              <Activity className="w-3 h-3 text-orange-500" /> Sets (7d)
            </p>
            <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
              {dashboard.setsLast7Days}
              <span className="text-xs font-normal text-[#5A6270]"> / {dashboard.weeklyTargetSets}</span>
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] text-[#5A6270] flex items-center gap-1">
              <Dumbbell className="w-3 h-3 text-amber-500" /> Frequency (7d)
            </p>
            <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
              {dashboard.trainingFrequencySessions7d} session{dashboard.trainingFrequencySessions7d === 1 ? '' : 's'}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] text-[#5A6270] flex items-center gap-1">
              <Ruler className="w-3 h-3 text-sky-500" /> {dashboard.sizeProgression.label}
            </p>
            <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
              {dashboard.sizeProgression.currentCm !== null ? `${dashboard.sizeProgression.currentCm} cm` : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] text-[#5A6270] flex items-center gap-1">
              <TrendingUp className="w-3 h-3 text-emerald-500" /> Size Change
            </p>
            <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
              {dashboard.sizeProgression.totalDeltaCm !== null
                ? `${dashboard.sizeProgression.totalDeltaCm >= 0 ? '+' : ''}${dashboard.sizeProgression.totalDeltaCm} cm`
                : '—'}
            </p>
          </div>
        </div>

        <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
          <strong>Balanced Development:</strong> {dashboard.balancedNote} {SCIENTIFIC_SHAPE_DISCLOSURE}
        </p>

        {/* Primary & Secondary Exercises */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E2E5EA] dark:border-[#222730]">
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-orange-600 dark:text-orange-400">
              Primary Exercises ({dashboard.primaryExercises.length})
            </h4>
            <div className="space-y-1.5">
              {dashboard.primaryExercises.map((ex) => (
                <button
                  key={ex.id}
                  onClick={() => setInspectExercise(ex)}
                  className="w-full text-left rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/50 border border-transparent px-3 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors"
                >
                  <div>
                    <p className="font-bold text-[#111318] dark:text-white">{ex.name}</p>
                    <p className="text-[10px] text-[#5A6270]">{ex.equipment} · {ex.defaultSets}×{ex.defaultReps}</p>
                  </div>
                  <span className="text-[10px] font-bold text-orange-600 dark:text-orange-400 shrink-0">
                    Timeline →
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-bold text-amber-600 dark:text-amber-400">
              Secondary / Assisting ({dashboard.secondaryExercises.length})
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {dashboard.secondaryExercises.slice(0, 10).map((ex) => (
                <button
                  key={ex.id}
                  onClick={() => setInspectExercise(ex)}
                  className="min-h-[34px] px-2.5 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold text-[#5A6270] dark:text-[#C5CBD6] hover:border-orange-500/50"
                >
                  {ex.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Logged Strength History for this Muscle */}
        {dashboard.strengthHistory.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[#E2E5EA] dark:border-[#222730]">
            <h4 className="text-xs font-bold text-[#111318] dark:text-white">
              Recorded Strength History ({dashboard.strengthHistory.length})
            </h4>
            <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B] text-xs max-h-48 overflow-y-auto">
              {dashboard.strengthHistory.slice().reverse().map((row, idx) => (
                <div key={idx} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#111318] dark:text-white">{row.exerciseName}</p>
                    <p className="text-[10px] text-[#5A6270]">{row.date}</p>
                  </div>
                  <span className="font-mono-num font-bold text-orange-600 dark:text-orange-400">
                    {formatWeight(row.maxWeightKg, db.settings.units)} · e1RM {formatWeight(row.est1RMKg, db.settings.units)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <ExerciseDevelopmentModal
        exercise={inspectExercise}
        open={Boolean(inspectExercise)}
        onClose={() => setInspectExercise(null)}
        onSelectExercise={(ex) => setInspectExercise(ex)}
      />
    </div>
  );
}
