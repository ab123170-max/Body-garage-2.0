import { useState } from 'react';
import { ArrowDown, ArrowUp, Play, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ALL_MUSCLE_GROUPS, EXERCISES, getExerciseById } from '../../data/exercises';
import { MuscleGroup, ProgramDay, ProgramExerciseSlot } from '../../types/fitness';
import { buildSyncedTrainerDraft, getEffectiveProgram } from '../../engines/workoutSyncEngine';
import { ModalSheet } from '../ui/Primitives';
import { AnimatedExerciseIcon } from '../visuals/AnimatedExerciseIcon';

interface CustomRoutineModalProps {
  open: boolean;
  onClose: () => void;
}

export function CustomRoutineModal({ open, onClose }: CustomRoutineModalProps) {
  const { db, saveCustomProgramDay, launchTrainerWithWorkout, toast } = useApp();
  const activeProgram = getEffectiveProgram(db.settings.activeProgramId, db.customProgramDays);
  const currentDay =
    activeProgram.days[db.settings.activeProgramDayIndex % activeProgram.days.length] || activeProgram.days[0];

  const [title, setTitle] = useState('Custom Workout Routine');
  const [selectedMuscles, setSelectedMuscles] = useState<MuscleGroup[]>(['Chest', 'Triceps']);
  const [targetDayId, setTargetDayId] = useState(currentDay?.id || '');
  const [slots, setSlots] = useState<ProgramExerciseSlot[]>([
    { exerciseId: 'bb_bench_press', sets: 3, reps: '8-12', restSec: 90, intensityRir: 2 },
    { exerciseId: 'db_incline_press', sets: 3, reps: '10-12', restSec: 75, intensityRir: 2 },
  ]);
  const [addExerciseId, setAddExerciseId] = useState(
    EXERCISES.find((e) => !slots.some((s) => s.exerciseId === e.id))?.id || EXERCISES[0].id
  );

  const toggleMuscle = (m: MuscleGroup) => {
    setSelectedMuscles((prev) =>
      prev.includes(m) ? (prev.length > 1 ? prev.filter((x) => x !== m) : prev) : [...prev, m]
    );
  };

  const addExercise = () => {
    const ex = getExerciseById(addExerciseId);
    if (!ex || slots.some((s) => s.exerciseId === ex.id)) return;
    setSlots((prev) => [
      ...prev,
      {
        exerciseId: ex.id,
        sets: ex.defaultSets,
        reps: ex.defaultReps,
        restSec: ex.defaultRestSec || 90,
        intensityRir: 2,
      },
    ]);
  };

  const move = (idx: number, dir: -1 | 1) => {
    setSlots((prev) => {
      const next = idx + dir;
      if (next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      const tmp = copy[idx];
      copy[idx] = copy[next];
      copy[next] = tmp;
      return copy;
    });
  };

  const buildDay = (): ProgramDay => {
    const baseDay = activeProgram.days.find((d) => d.id === targetDayId) || currentDay;
    return {
      ...baseDay,
      title: title.trim() || baseDay.title,
      focusMuscles: selectedMuscles.length > 0 ? selectedMuscles : baseDay.focusMuscles,
      slots,
      estimatedMinutes: Math.max(15, Math.round(slots.length * 7.5)),
    };
  };

  const handleSave = () => {
    if (slots.length === 0) {
      toast('Add at least one exercise first.', 'warning');
      return;
    }
    const day = buildDay();
    saveCustomProgramDay(activeProgram.id, day);
    onClose();
  };

  const handleStartNow = () => {
    if (slots.length === 0) {
      toast('Add at least one exercise first.', 'warning');
      return;
    }
    const day = buildDay();
    saveCustomProgramDay(activeProgram.id, day);
    onClose();
    launchTrainerWithWorkout(buildSyncedTrainerDraft(activeProgram, day));
  };

  const filteredAddOptions = EXERCISES.filter(
    (ex) => !slots.some((s) => s.exerciseId === ex.id)
  );

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Create Workout Routine"
      subtitle="Build once, save to your active plan, and start training in one tap."
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-xs">
            <span className="font-semibold text-[#5A6270] dark:text-[#949BA6] block mb-1">Routine Name</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Push Day Basics"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] text-sm text-[#111318] dark:text-white"
            />
          </label>
          <label className="block text-xs">
            <span className="font-semibold text-[#5A6270] dark:text-[#949BA6] block mb-1">Save Into Plan Day</span>
            <select
              value={targetDayId}
              onChange={(e) => setTargetDayId(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] text-xs text-[#111318] dark:text-white"
            >
              {activeProgram.days.map((d) => (
                <option key={d.id} value={d.id}>
                  Day {d.dayNumber}: {d.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Muscle Groups */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#5A6270] dark:text-[#949BA6]">Select Muscle Groups</p>
          <div className="flex flex-wrap gap-1.5">
            {ALL_MUSCLE_GROUPS.slice(0, 10).map((m) => {
              const active = selectedMuscles.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => toggleMuscle(m)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>
        </div>

        {/* Ordered Exercise Slots */}
        <div className="space-y-2 max-h-[36vh] overflow-y-auto pr-1">
          {slots.map((slot, idx) => {
            const ex = getExerciseById(slot.exerciseId);
            if (!ex) return null;
            return (
              <div
                key={slot.exerciseId}
                className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AnimatedExerciseIcon exercise={ex} size="sm" animated={false} />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#111318] dark:text-white truncate">
                        {idx + 1}. {ex.name}
                      </p>
                      <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                        {ex.primaryMuscle} · {ex.equipment}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => move(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move up"
                      className="min-h-[32px] min-w-[32px] rounded-lg border border-[#E2E5EA] dark:border-[#2D3542] flex items-center justify-center disabled:opacity-35"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => move(idx, 1)}
                      disabled={idx === slots.length - 1}
                      aria-label="Move down"
                      className="min-h-[32px] min-w-[32px] rounded-lg border border-[#E2E5EA] dark:border-[#2D3542] flex items-center justify-center disabled:opacity-35"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setSlots((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove"
                      className="min-h-[32px] min-w-[32px] rounded-lg border border-[#E2E5EA] dark:border-[#2D3542] text-red-500 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <label>
                    <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6] block">Sets</span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={slot.sets}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, sets: Math.max(1, Number(e.target.value) || 1) } : s))
                        )
                      }
                      className="w-full min-h-[34px] px-2 rounded-lg bg-white dark:bg-[#111419] border border-[#E2E5EA] dark:border-[#2A313D] font-mono-num text-xs"
                    />
                  </label>
                  <label>
                    <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6] block">Reps</span>
                    <input
                      type="text"
                      value={slot.reps}
                      onChange={(e) =>
                        setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, reps: e.target.value } : s)))
                      }
                      className="w-full min-h-[34px] px-2 rounded-lg bg-white dark:bg-[#111419] border border-[#E2E5EA] dark:border-[#2A313D] font-mono-num text-xs"
                    />
                  </label>
                  <label>
                    <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6] block">Rest (s)</span>
                    <input
                      type="number"
                      step={15}
                      min={0}
                      max={600}
                      value={slot.restSec}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, restSec: Math.max(0, Number(e.target.value) || 0) } : s))
                        )
                      }
                      className="w-full min-h-[34px] px-2 rounded-lg bg-white dark:bg-[#111419] border border-[#E2E5EA] dark:border-[#2A313D] font-mono-num text-xs"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Exercise */}
        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#E2E5EA] dark:border-[#1E232B]">
          <select
            value={addExerciseId}
            onChange={(e) => setAddExerciseId(e.target.value)}
            className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
          >
            {filteredAddOptions.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name} · {ex.primaryMuscle} ({ex.equipment})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={addExercise}
            className="min-h-[40px] px-4 rounded-xl bg-slate-200 dark:bg-[#232934] hover:bg-orange-600 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E2E5EA] dark:border-[#1E232B]">
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[44px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#2A313D] text-xs font-bold text-[#111318] dark:text-white hover:border-orange-500/40"
          >
            Save to Plan
          </button>
          <button
            type="button"
            onClick={handleStartNow}
            className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5 fill-current" /> Save &amp; Start Training
          </button>
        </div>
      </div>
    </ModalSheet>
  );
}
