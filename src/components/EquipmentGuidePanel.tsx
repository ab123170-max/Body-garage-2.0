import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Dumbbell,
  History,
  ListOrdered,
  Play,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  SlidersHorizontal,
  Video,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { WORKOUT_PROGRAMS, getProgramById } from '../data/programs';
import { Exercise } from '../types/fitness';
import {
  EQUIPMENT_CATALOG,
  EQUIPMENT_CATEGORIES,
  EquipmentCheckStatus,
  GymPresetId,
  SEQUENCE_PHASES,
  buildAvailableGearSubstitutionMap,
  buildEquipmentGuideForDay,
  buildGymAvailabilityPreset,
  getExerciseSubstitutions,
  loadEquipmentGuideDayState,
  loadGymAvailability,
  saveEquipmentGuideDayState,
  saveGymAvailability,
} from '../engines/equipmentGuideEngine';
import { EquipmentIllustration } from './visuals/EquipmentIllustration';
import { ExerciseIllustration } from './visuals/ExerciseIllustration';
import { ModalSheet } from './ui/Primitives';

type GuideSubTab = 'equipment' | 'sequence' | 'gym' | 'substitutes';

interface EquipmentGuidePanelProps {
  onSelectExercise: (ex: Exercise) => void;
  onOpenVideo: (ex: Exercise) => void;
  onOpenAnatomy: (ex: Exercise) => void;
  onOpenHistory?: (ex: Exercise) => void;
}

const STATUS_META: Record<
  EquipmentCheckStatus,
  { label: string; activeClass: string; badgeClass: string }
> = {
  available: {
    label: 'Available',
    activeClass: 'bg-emerald-600 text-white border-emerald-600',
    badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  in_use: {
    label: 'Using',
    activeClass: 'bg-sky-600 text-white border-sky-600',
    badgeClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  unavailable: {
    label: 'Not Avail.',
    activeClass: 'bg-rose-600 text-white border-rose-600',
    badgeClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  completed: {
    label: 'Done',
    activeClass: 'bg-orange-600 text-white border-orange-600',
    badgeClass: 'bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/30',
  },
};

export function EquipmentGuidePanel({
  onSelectExercise,
  onOpenVideo,
  onOpenAnatomy,
  onOpenHistory,
}: EquipmentGuidePanelProps) {
  const { db, updateSettings, launchTrainerWithWorkout, toast } = useApp();

  // Sync automatically with active program & daily workout day
  const [selectedProgramId, setSelectedProgramId] = useState(db.settings.activeProgramId);
  const activeProgram = useMemo(() => getProgramById(selectedProgramId), [selectedProgramId]);
  const [selectedDayIdx, setSelectedDayIdx] = useState(
    db.settings.activeProgramDayIndex % Math.max(1, getProgramById(db.settings.activeProgramId).days.length)
  );

  useEffect(() => {
    setSelectedProgramId(db.settings.activeProgramId);
    const prog = getProgramById(db.settings.activeProgramId);
    setSelectedDayIdx(db.settings.activeProgramDayIndex % Math.max(1, prog.days.length));
  }, [db.settings.activeProgramId, db.settings.activeProgramDayIndex]);

  const selectedDay = activeProgram.days[selectedDayIdx % activeProgram.days.length] || activeProgram.days[0];
  const dayKey = `${activeProgram.id}__${selectedDay.id}`;

  const [guideTab, setGuideTab] = useState<GuideSubTab>('equipment');
  const [gymAvailability, setGymAvailability] = useState<Record<string, boolean>>(() =>
    loadGymAvailability()
  );
  const [dayState, setDayState] = useState(() => loadEquipmentGuideDayState(dayKey));
  const [swapModalTarget, setSwapModalTarget] = useState<{
    originalExerciseId: string;
    exercise: Exercise;
  } | null>(null);

  useEffect(() => {
    setDayState(loadEquipmentGuideDayState(dayKey));
  }, [dayKey]);

  const updateDayState = (updater: (prev: typeof dayState) => typeof dayState) => {
    setDayState((prev) => {
      const next = updater(prev);
      saveEquipmentGuideDayState(dayKey, next);
      return next;
    });
  };

  const guide = useMemo(
    () =>
      buildEquipmentGuideForDay(
        selectedDay,
        gymAvailability,
        dayState.checklist,
        dayState.sequence,
        dayState.substitutions
      ),
    [selectedDay, gymAvailability, dayState]
  );

  const setEquipmentStatus = (equipmentId: string, status: EquipmentCheckStatus) => {
    updateDayState((prev) => ({
      ...prev,
      checklist: { ...prev.checklist, [equipmentId]: status },
    }));
  };

  const setSequenceStatus = (origId: string, status: 'pending' | 'completed' | 'skipped') => {
    updateDayState((prev) => ({
      ...prev,
      sequence: { ...prev.sequence, [origId]: status },
    }));
  };

  const applySubstitution = (originalExerciseId: string, replacement: Exercise) => {
    updateDayState((prev) => ({
      ...prev,
      substitutions: { ...prev.substitutions, [originalExerciseId]: replacement.id },
    }));
    setSwapModalTarget(null);
    toast(`Swapped to ${replacement.name}`, 'success');
  };

  const resetSubstitutions = () => {
    updateDayState((prev) => ({ ...prev, substitutions: {} }));
    toast('Restored original program exercises', 'neutral');
  };

  const toggleGymItem = (id: string) => {
    setGymAvailability((prev) => {
      const next = { ...prev, [id]: prev[id] === false };
      saveGymAvailability(next);
      return next;
    });
  };

  const applyGymPreset = (preset: GymPresetId, label: string) => {
    const next = buildGymAvailabilityPreset(preset);
    setGymAvailability(next);
    saveGymAvailability(next);
    toast(`Applied "${label}" equipment preset`, 'success');
  };

  const handleAutoAdaptToGym = () => {
    const { substitutions, swappedCount } = buildAvailableGearSubstitutionMap(
      selectedDay,
      gymAvailability
    );
    updateDayState((prev) => ({
      ...prev,
      substitutions,
      checklist: {},
    }));
    if (swappedCount > 0) {
      toast(`Auto-swapped ${swappedCount} exercise(s) to match your available gym gear`, 'success');
    } else {
      toast('All exercises in this workout match your available gym gear', 'success');
    }
    setGuideTab('sequence');
  };

  const handleLaunchWorkout = () => {
    const playable = guide.sequenced.filter(
      (s) => s.phase !== 'warmup' && s.phase !== 'cooldown'
    );
    const list = playable.length > 0 ? playable : guide.sequenced;
    const targetRepsByEx: Record<string, string> = {};
    const targetSetsByEx: Record<string, number> = {};
    const restSecByEx: Record<string, number> = {};
    list.forEach((s) => {
      targetRepsByEx[s.exercise.id] = s.reps;
      targetSetsByEx[s.exercise.id] = s.sets;
      restSecByEx[s.exercise.id] = s.restSec;
    });
    updateSettings({
      activeProgramId: activeProgram.id,
      activeProgramDayIndex: selectedDayIdx,
    });
    launchTrainerWithWorkout({
      programId: activeProgram.id,
      programDayId: selectedDay.id,
      title: selectedDay.title,
      exerciseIds: list.map((s) => s.exercise.id),
      targetRepsByEx,
      targetSetsByEx,
      restSecByEx,
    });
  };

  const unavailableExercises = useMemo(
    () => guide.sequenced.filter((s) => s.hasUnavailableEquipment),
    [guide.sequenced]
  );

  const gymAvailableTotal = useMemo(
    () => EQUIPMENT_CATALOG.filter((e) => gymAvailability[e.id] !== false).length,
    [gymAvailability]
  );

  return (
    <div className="space-y-4">
      {/* SMART WORKOUT DETECTION & SYNC HEADER */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                <Wrench className="w-3.5 h-3.5" /> Workout Equipment Guide
              </span>
              <span className="px-2 py-0.5 rounded-md bg-orange-600/12 border border-orange-500/30 text-[10px] font-bold text-orange-700 dark:text-orange-300">
                {guide.archetype}
              </span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#111318] dark:text-white mt-1 leading-snug">
              {selectedDay.title}
            </h2>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
              {activeProgram.name} · Day {selectedDay.dayNumber} · Focus: {selectedDay.focusMuscles.join(', ')}
            </p>
          </div>
          <button
            onClick={handleLaunchWorkout}
            className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-current" /> Start This Workout
          </button>
        </div>

        {/* Synced program/day picker */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <select
            value={selectedProgramId}
            onChange={(e) => {
              setSelectedProgramId(e.target.value);
              setSelectedDayIdx(0);
            }}
            aria-label="Select workout program"
            className="min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#191D24] border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold text-[#111318] dark:text-white focus:outline-none focus:border-orange-500"
          >
            {WORKOUT_PROGRAMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            value={selectedDayIdx}
            onChange={(e) => setSelectedDayIdx(Number(e.target.value))}
            aria-label="Select daily workout"
            className="min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#191D24] border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold text-[#111318] dark:text-white focus:outline-none focus:border-orange-500"
          >
            {activeProgram.days.map((d, idx) => (
              <option key={d.id} value={idx}>
                Day {d.dayNumber}: {d.title}
              </option>
            ))}
          </select>
        </div>

        {/* Preparation Progress Bar & Live Tracking Metrics */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#111318] dark:text-white">Equipment Preparation Progress</span>
            <span className="font-mono-num font-bold text-orange-600 dark:text-orange-400">
              {guide.metrics.prepPct}% ({guide.metrics.readyCount}/{guide.metrics.requiredEquipmentCount} required ready)
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-[#222730] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-orange-600 to-emerald-500 transition-all duration-300"
              style={{ width: `${guide.metrics.prepPct}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#181C23] border border-[#E2E5EA] dark:border-[#252B36] p-2.5">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Equipment Used</p>
              <p className="font-mono-num text-sm font-bold text-[#111318] dark:text-white mt-0.5">
                {guide.metrics.equipmentUsedCount}/{guide.metrics.totalEquipment}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#181C23] border border-[#E2E5EA] dark:border-[#252B36] p-2.5">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Exercises Done</p>
              <p className="font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {guide.metrics.completedEx}/{guide.metrics.totalExercises}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#181C23] border border-[#E2E5EA] dark:border-[#252B36] p-2.5">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Skipped</p>
              <p className="font-mono-num text-sm font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                {guide.metrics.skippedEx}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#181C23] border border-[#E2E5EA] dark:border-[#252B36] p-2.5">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Availability</p>
              <p className="font-mono-num text-sm font-bold text-sky-600 dark:text-sky-400 mt-0.5">
                {guide.metrics.availabilityPct}%
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-xl bg-orange-600/10 border border-orange-500/25 p-2.5">
              <p className="text-[10px] text-orange-700 dark:text-orange-300">Workout %</p>
              <p className="font-mono-num text-sm font-bold text-orange-700 dark:text-orange-300 mt-0.5">
                {guide.metrics.workoutCompletionPct}%
              </p>
            </div>
          </div>
        </div>

        {/* Inner navigation rail */}
        <div className="scroll-rail flex items-center gap-1.5 p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730]">
          {[
            { id: 'equipment' as const, label: `Equipment (${guide.metrics.totalEquipment})`, icon: Dumbbell },
            { id: 'sequence' as const, label: `Sequence (${guide.metrics.totalExercises})`, icon: ListOrdered },
            { id: 'gym' as const, label: `My Gym (${gymAvailableTotal}/${EQUIPMENT_CATALOG.length})`, icon: SlidersHorizontal },
            {
              id: 'substitutes' as const,
              label: `Swaps${unavailableExercises.length ? ` (${unavailableExercises.length})` : ''}`,
              icon: ArrowLeftRight,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = guideTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setGuideTab(tab.id)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                    : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: CATEGORIZED EQUIPMENT CARDS (A–H) */}
      {guideTab === 'equipment' && (
        <div className="space-y-4">
          {guide.metrics.unavailableCount > 0 && (
            <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <p className="text-xs text-[#111318] dark:text-rose-100 leading-relaxed">
                  <strong>{guide.metrics.unavailableCount}</strong> equipment item(s) marked unavailable. Auto-swap affected exercises to match your gym.
                </p>
              </div>
              <button
                onClick={() => setGuideTab('substitutes')}
                className="min-h-[36px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap self-start sm:self-auto"
              >
                View Substitutions
              </button>
            </div>
          )}

          {guide.categorized.map(({ meta, items }) => (
            <section
              key={meta.id}
              className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden"
            >
              <header className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#171B22] border-b border-[#E2E5EA] dark:border-[#222730] flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-2">
                  <span
                    className="w-6 h-6 rounded-md text-[11px] font-extrabold text-white flex items-center justify-center shrink-0"
                    style={{ backgroundColor: meta.accentHex }}
                  >
                    {meta.code}
                  </span>
                  {meta.label}
                </h3>
                <span className="font-mono-num text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6]">
                  {items.length} item{items.length === 1 ? '' : 's'}
                </span>
              </header>

              <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
                {items.map((entry) => (
                  <div key={entry.item.id} className="p-3.5 sm:p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <EquipmentIllustration artKey={entry.item.artKey} label={entry.item.name} size="md" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <h4 className="text-sm font-bold text-[#111318] dark:text-white leading-snug">
                            {entry.item.name}
                          </h4>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                              entry.isRequired
                                ? 'bg-orange-600/12 border-orange-500/35 text-orange-700 dark:text-orange-300'
                                : 'bg-slate-500/10 border-slate-500/25 text-[#5A6270] dark:text-slate-300'
                            }`}
                          >
                            {entry.isRequired ? 'Required' : 'Optional'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                          <strong className="text-[#111318] dark:text-slate-200">Muscles:</strong>{' '}
                          {entry.muscleGroups.join(', ')} ·{' '}
                          <strong className="font-mono-num text-orange-600 dark:text-orange-400">
                            {entry.exerciseIds.length} exercise{entry.exerciseIds.length === 1 ? '' : 's'}
                          </strong>
                        </p>
                        <p className="text-[11px] text-[#5A6270] dark:text-[#CBD5E1] leading-relaxed">
                          Used for: {entry.exerciseNames.join(' · ')}
                        </p>
                      </div>
                    </div>

                    {/* 4-state Equipment Checklist */}
                    <div className="grid grid-cols-2 min-[420px]:grid-cols-4 gap-1.5">
                      {(['available', 'in_use', 'unavailable', 'completed'] as const).map((st) => {
                        const isSelected = entry.status === st;
                        const stMeta = STATUS_META[st];
                        return (
                          <button
                            key={st}
                            onClick={() => setEquipmentStatus(entry.item.id, st)}
                            className={`min-h-[34px] px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                              isSelected
                                ? stMeta.activeClass
                                : 'bg-[#F5F6F8] dark:bg-[#191D24] border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6] hover:border-orange-500/40'
                            }`}
                          >
                            {stMeta.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* TAB 2: SMART 6-PHASE EXERCISE SEQUENCE */}
      {guideTab === 'sequence' && (
        <div className="space-y-4">
          {Object.keys(dayState.substitutions).length > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-sky-500/10 border border-sky-500/25 px-3.5 py-2.5 text-xs">
              <span className="text-sky-800 dark:text-sky-200 font-semibold">
                {Object.keys(dayState.substitutions).length} exercise substitution(s) active
              </span>
              <button
                onClick={resetSubstitutions}
                className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-300 font-bold hover:underline"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
          )}

          {SEQUENCE_PHASES.map((phaseMeta) => {
            const entries = guide.sequenced.filter((s) => s.phase === phaseMeta.id);
            if (entries.length === 0) return null;

            return (
              <section
                key={phaseMeta.id}
                className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden"
              >
                <header className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#171B22] border-b border-[#E2E5EA] dark:border-[#222730]">
                  <h3 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-orange-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      {phaseMeta.order}
                    </span>
                    {phaseMeta.label}
                  </h3>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">{phaseMeta.hint}</p>
                </header>

                <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
                  {entries.map((entry) => (
                    <div
                      key={`${phaseMeta.id}-${entry.originalExerciseId}-${entry.exercise.id}`}
                      className={`p-3.5 sm:p-4 space-y-2.5 ${
                        entry.status === 'completed'
                          ? 'bg-emerald-500/5'
                          : entry.status === 'skipped'
                          ? 'opacity-65'
                          : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          onClick={() => onSelectExercise(entry.exercise)}
                          className="shrink-0"
                          aria-label={`Inspect ${entry.exercise.name}`}
                        >
                          <ExerciseIllustration exercise={entry.exercise} size="thumb" />
                        </button>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              onClick={() => onSelectExercise(entry.exercise)}
                              className="text-left min-w-0"
                            >
                              <h4 className="text-sm font-bold text-[#111318] dark:text-white leading-snug hover:text-orange-500">
                                {entry.exercise.name}
                              </h4>
                            </button>
                            <span className="font-mono-num text-[11px] font-bold text-[#5A6270] dark:text-[#949BA6] shrink-0">
                              {entry.sets}×{entry.reps}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                            Primary: <strong className="text-orange-600 dark:text-orange-400">{entry.exercise.primaryMuscle}</strong>
                            {entry.isSubstituted && (
                              <span className="ml-1.5 text-sky-600 dark:text-sky-400 font-semibold">(Substituted)</span>
                            )}
                          </p>
                          {/* Required equipment listed directly beside every exercise */}
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {entry.requiredEquipment.map((eq) => (
                              <span
                                key={eq.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F5F6F8] dark:bg-[#1B2029] border border-[#E2E5EA] dark:border-[#28303E] text-[10px] font-medium text-[#111318] dark:text-slate-200"
                              >
                                <Wrench className="w-2.5 h-2.5 text-orange-500" />
                                {eq.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Controls: Done | Skip | Swap | Video | Anatomy (preserves Stickman via detail click) */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={() =>
                            setSequenceStatus(
                              entry.originalExerciseId,
                              entry.status === 'completed' ? 'pending' : 'completed'
                            )
                          }
                          className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition-colors ${
                            entry.status === 'completed'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-[#F5F6F8] dark:bg-[#191D24] border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-slate-200'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {entry.status === 'completed' ? 'Done' : 'Complete'}
                        </button>
                        <button
                          onClick={() =>
                            setSequenceStatus(
                              entry.originalExerciseId,
                              entry.status === 'skipped' ? 'pending' : 'skipped'
                            )
                          }
                          className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition-colors ${
                            entry.status === 'skipped'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-[#F5F6F8] dark:bg-[#191D24] border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                          }`}
                        >
                          <SkipForward className="w-3.5 h-3.5" /> Skip
                        </button>
                        <button
                          onClick={() =>
                            setSwapModalTarget({
                              originalExerciseId: entry.originalExerciseId,
                              exercise: entry.exercise,
                            })
                          }
                          className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 ${
                            entry.hasUnavailableEquipment
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-[#F5F6F8] dark:bg-[#191D24] border-[#E2E5EA] dark:border-[#262C36] text-orange-600 dark:text-orange-400'
                          }`}
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                          {entry.hasUnavailableEquipment ? 'Swap (Unavail.)' : 'Swap'}
                        </button>
                        <button
                          onClick={() => onOpenVideo(entry.exercise)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-orange-600/10 hover:bg-orange-600 text-orange-600 dark:text-orange-400 hover:text-white text-[11px] font-semibold flex items-center gap-1 transition-colors"
                        >
                          <Video className="w-3.5 h-3.5" /> Video
                        </button>
                        <button
                          onClick={() => onOpenAnatomy(entry.exercise)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 dark:bg-[#1C2027] text-[#5A6270] dark:text-[#CBD5E1] text-[11px] font-semibold flex items-center gap-1 hover:text-orange-400"
                        >
                          <Activity className="w-3.5 h-3.5" /> Anatomy
                        </button>
                        {onOpenHistory && (
                          <button
                            onClick={() => onOpenHistory(entry.exercise)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-orange-600/10 hover:bg-orange-600 text-orange-600 dark:text-orange-300 hover:text-white text-[11px] font-semibold flex items-center gap-1 transition-colors"
                          >
                            <History className="w-3.5 h-3.5" /> History
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* TAB 3: GYM AVAILABILITY CONFIGURATOR */}
      {guideTab === 'gym' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h3 className="text-sm font-bold text-[#111318] dark:text-white">My Gym Equipment Availability</h3>
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                  Toggle what exists in your gym. Muscle Mania will never prescribe unavailable machines.
                </p>
              </div>
              <button
                onClick={handleAutoAdaptToGym}
                className="min-h-[40px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold whitespace-nowrap shrink-0"
              >
                Adapt Workout to My Gym
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'commercial' as const, label: 'Commercial Gym' },
                { id: 'home_dumbbells' as const, label: 'Home Dumbbells' },
                { id: 'calisthenics' as const, label: 'Bodyweight Park' },
                { id: 'bands_only' as const, label: 'Bands Only' },
              ].map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => applyGymPreset(preset.id, preset.label)}
                  className="min-h-[34px] px-3 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold text-[#111318] dark:text-white hover:border-orange-500/45"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {EQUIPMENT_CATEGORIES.map((cat) => {
            const catItems = EQUIPMENT_CATALOG.filter((e) => e.category === cat.id);
            return (
              <section
                key={cat.id}
                className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden"
              >
                <header className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#171B22] border-b border-[#E2E5EA] dark:border-[#222730] text-xs font-bold text-[#111318] dark:text-white flex items-center gap-2">
                  <span
                    className="w-5 h-5 rounded text-[10px] font-extrabold text-white flex items-center justify-center"
                    style={{ backgroundColor: cat.accentHex }}
                  >
                    {cat.code}
                  </span>
                  {cat.label}
                </header>
                <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:gap-2 p-2 sm:p-3">
                  {catItems.map((item) => {
                    const enabled = gymAvailability[item.id] !== false;
                    return (
                      <button
                        key={item.id}
                        onClick={() => toggleGymItem(item.id)}
                        className={`w-full p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors ${
                          enabled
                            ? 'bg-emerald-500/8 border-emerald-500/35'
                            : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#252B36] opacity-70'
                        }`}
                      >
                        <EquipmentIllustration artKey={item.artKey} label={item.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[#111318] dark:text-white truncate">{item.name}</p>
                          <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6] truncate">
                            {item.muscleGroups.slice(0, 3).join(', ')}
                          </p>
                        </div>
                        {enabled ? (
                          <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* TAB 4: QUICK SUBSTITUTIONS */}
      {guideTab === 'substitutes' && (
        <div className="space-y-3">
          {unavailableExercises.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-6 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <h3 className="text-sm font-bold text-[#111318] dark:text-white">All Equipment Ready!</h3>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                Every exercise in {selectedDay.title} has available equipment. Mark an item as unavailable or update My Gym to view automatic substitutions.
              </p>
            </div>
          ) : (
            unavailableExercises.map((entry) => {
              const subs = getExerciseSubstitutions(entry.exercise, gymAvailability);
              return (
                <div
                  key={entry.originalExerciseId}
                  className="rounded-2xl bg-white dark:bg-[#13161B] border border-rose-500/30 p-4 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <ExerciseIllustration exercise={entry.exercise} size="thumb" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase text-rose-500">Needs Substitution</p>
                      <h4 className="text-sm font-bold text-[#111318] dark:text-white">{entry.exercise.name}</h4>
                      <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                        Target: {entry.exercise.primaryMuscle}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {[
                      { label: 'Machine / Cable', items: subs.machine },
                      { label: 'Dumbbell', items: subs.dumbbell },
                      { label: 'Barbell', items: subs.barbell },
                      { label: 'Bodyweight / Band', items: subs.bodyweight },
                    ].map((group) => (
                      <div
                        key={group.label}
                        className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-2.5 space-y-1.5"
                      >
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[#5A6270] dark:text-[#949BA6]">
                          {group.label}
                        </p>
                        {group.items.length === 0 ? (
                          <p className="text-[11px] text-[#7A8290]">No direct match</p>
                        ) : (
                          group.items.map((alt) => (
                            <button
                              key={alt.id}
                              onClick={() => applySubstitution(entry.originalExerciseId, alt)}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1E242E] hover:border-orange-500 border border-[#E2E5EA] dark:border-[#2B3342] text-[11px] font-semibold text-[#111318] dark:text-white flex items-center justify-between gap-2"
                            >
                              <span className="truncate">{alt.name}</span>
                              <span className="text-orange-600 dark:text-orange-400 shrink-0">Use</span>
                            </button>
                          ))
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 4-CATEGORY SUBSTITUTION MODAL */}
      <ModalSheet
        open={Boolean(swapModalTarget)}
        onClose={() => setSwapModalTarget(null)}
        title={swapModalTarget ? `Replace: ${swapModalTarget.exercise.name}` : ''}
        subtitle={
          swapModalTarget
            ? `Choose an alternative targeting ${swapModalTarget.exercise.primaryMuscle}`
            : ''
        }
        maxWidth="max-w-xl"
      >
        {swapModalTarget && (() => {
          const subs = getExerciseSubstitutions(swapModalTarget.exercise, gymAvailability);
          return (
            <div className="space-y-3 text-xs">
              {[
                { label: 'Alternative Machine / Cable', items: subs.machine },
                { label: 'Alternative Dumbbell', items: subs.dumbbell },
                { label: 'Alternative Barbell', items: subs.barbell },
                { label: 'Alternative Bodyweight / Band', items: subs.bodyweight },
              ].map((group) => (
                <div key={group.label} className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[#111318] dark:text-white">{group.label}</p>
                  {group.items.length === 0 ? (
                    <p className="text-[11px] text-[#7A8290] px-2">No equivalent exercise in this category.</p>
                  ) : (
                    group.items.map((alt) => (
                      <button
                        key={alt.id}
                        onClick={() => applySubstitution(swapModalTarget.originalExerciseId, alt)}
                        className="w-full p-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#181D25] border border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500 flex items-center gap-3 text-left"
                      >
                        <ExerciseIllustration exercise={alt} size="thumb" className="!w-11 !h-11" />
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-[#111318] dark:text-white truncate">{alt.name}</p>
                          <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">
                            {alt.primaryMuscle} · {alt.equipment}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-orange-600 text-white text-[10px] font-bold shrink-0">
                          Swap
                        </span>
                      </button>
                    ))
                  )}
                </div>
              ))}
            </div>
          );
        })()}
      </ModalSheet>
    </div>
  );
}
