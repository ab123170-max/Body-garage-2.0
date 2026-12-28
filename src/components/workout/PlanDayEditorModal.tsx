import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EXERCISES, getExerciseById } from '../../data/exercises';
import { ProgramDay, ProgramExerciseSlot } from '../../types/fitness';
import { isProgramDayCustomized } from '../../engines/workoutSyncEngine';
import { ModalSheet } from '../ui/Primitives';
import { AnimatedExerciseIcon } from '../visuals/AnimatedExerciseIcon';

interface PlanDayEditorModalProps {
  open: boolean;
  onClose: () => void;
  programId: string;
  day: ProgramDay | null;
}

export function PlanDayEditorModal({ open, onClose, programId, day }: PlanDayEditorModalProps) {
  const { db, saveCustomProgramDay, resetCustomProgramDay } = useApp();
  const [slots, setSlots] = useState<ProgramExerciseSlot[]>([]);
  const [addExerciseId, setAddExerciseId] = useState(EXERCISES[0]?.id || '');

  useEffect(() => {
    if (open && day) {
      setSlots(day.slots.map((s) => ({ ...s })));
    }
  }, [open, day]);

  if (!day) return null;

  const isCustom = isProgramDayCustomized(programId, day.id, db.customProgramDays);

  const moveSlot = (idx: number, dir: -1 | 1) => {
    setSlots((prev) => {
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[nextIdx];
      copy[nextIdx] = temp;
      return copy;
    });
  };

  const updateSlot = (idx: number, patch: Partial<ProgramExerciseSlot>) => {
    setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const removeSlot = (idx: number) => {
    setSlots((prev) => prev.filter((_, i) => i !== idx));
  };

  const addSlot = () => {
    if (!addExerciseId) return;
    if (slots.some((s) => s.exerciseId === addExerciseId)) return;
    const ex = getExerciseById(addExerciseId);
    if (!ex) return;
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

  const handleSave = () => {
    saveCustomProgramDay(programId, { ...day, slots });
    onClose();
  };

  const handleReset = () => {
    resetCustomProgramDay(programId, day.id);
    onClose();
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={`Edit Day ${day.dayNumber}: ${day.title}`}
      subtitle="Future plan changes only — past workout history stays untouched."
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="space-y-2.5 max-h-[52vh] overflow-y-auto pr-1">
          {slots.map((slot, idx) => {
            const ex = getExerciseById(slot.exerciseId);
            if (!ex) return null;
            const sameMuscleOptions = EXERCISES.filter(
              (cand) =>
                cand.primaryMuscle === ex.primaryMuscle &&
                (cand.id === ex.id || !slots.some((s) => s.exerciseId === cand.id))
            );
            return (
              <div
                key={`${slot.exerciseId}_${idx}`}
                className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <AnimatedExerciseIcon exercise={ex} size="sm" animated={false} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#111318] dark:text-white truncate">
                        {idx + 1}. {ex.name}
                      </p>
                      <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] truncate">
                        {ex.primaryMuscle} · {ex.equipment}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => moveSlot(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move exercise up"
                      className="min-h-[34px] min-w-[34px] rounded-lg border border-[#E2E5EA] dark:border-[#2D3542] flex items-center justify-center text-[#5A6270] dark:text-slate-300 disabled:opacity-35 hover:border-orange-500/40"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => moveSlot(idx, 1)}
                      disabled={idx === slots.length - 1}
                      aria-label="Move exercise down"
                      className="min-h-[34px] min-w-[34px] rounded-lg border border-[#E2E5EA] dark:border-[#2D3542] flex items-center justify-center text-[#5A6270] dark:text-slate-300 disabled:opacity-35 hover:border-orange-500/40"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => removeSlot(idx)}
                      disabled={slots.length <= 1}
                      aria-label="Remove exercise"
                      className="min-h-[34px] min-w-[34px] rounded-lg border border-[#E2E5EA] dark:border-[#2D3542] flex items-center justify-center text-red-500 disabled:opacity-35 hover:bg-red-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Substitute machine/exercise for same muscle group */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                  <label className="sm:col-span-5 block">
                    <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6] block mb-0.5">
                      Exercise / Machine Substitute
                    </span>
                    <select
                      value={slot.exerciseId}
                      onChange={(e) => updateSlot(idx, { exerciseId: e.target.value })}
                      className="w-full min-h-[36px] px-2 rounded-lg bg-white dark:bg-[#111419] border border-[#E2E5EA] dark:border-[#2A313D] text-xs text-[#111318] dark:text-white"
                    >
                      {sameMuscleOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name} ({opt.equipment})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="sm:col-span-2 block">
                    <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6] block mb-0.5">Sets</span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={slot.sets}
                      onChange={(e) => updateSlot(idx, { sets: Math.max(1, Math.min(12, Number(e.target.value) || 1)) })}
                      className="w-full min-h-[36px] px-2 rounded-lg bg-white dark:bg-[#111419] border border-[#E2E5EA] dark:border-[#2A313D] font-mono-num text-xs text-[#111318] dark:text-white"
                    />
                  </label>

                  <label className="sm:col-span-3 block">
                    <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6] block mb-0.5">Reps</span>
                    <input
                      type="text"
                      value={slot.reps}
                      onChange={(e) => updateSlot(idx, { reps: e.target.value })}
                      placeholder="8-12"
                      className="w-full min-h-[36px] px-2 rounded-lg bg-white dark:bg-[#111419] border border-[#E2E5EA] dark:border-[#2A313D] font-mono-num text-xs text-[#111318] dark:text-white"
                    />
                  </label>

                  <label className="sm:col-span-2 block">
                    <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6] block mb-0.5">Rest (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={600}
                      step={15}
                      value={slot.restSec}
                      onChange={(e) => updateSlot(idx, { restSec: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full min-h-[36px] px-2 rounded-lg bg-white dark:bg-[#111419] border border-[#E2E5EA] dark:border-[#2A313D] font-mono-num text-xs text-[#111318] dark:text-white"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Exercise Row */}
        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#E2E5EA] dark:border-[#1E232B]">
          <select
            value={addExerciseId}
            onChange={(e) => setAddExerciseId(e.target.value)}
            aria-label="Select exercise to add"
            className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] text-xs text-[#111318] dark:text-white"
          >
            {EXERCISES.filter((ex) => !slots.some((s) => s.exerciseId === ex.id)).map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name} · {ex.primaryMuscle} ({ex.equipment})
              </option>
            ))}
          </select>
          <button
            onClick={addSlot}
            className="min-h-[40px] px-4 rounded-xl bg-slate-200 dark:bg-[#232934] hover:bg-orange-600 hover:text-white text-xs font-semibold text-[#111318] dark:text-white flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Plus className="w-4 h-4" /> Add Exercise
          </button>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E5EA] dark:border-[#1E232B]">
          {isCustom ? (
            <button
              onClick={handleReset}
              className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#2A313D] text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:text-white hover:bg-slate-700 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Default
            </button>
          ) : (
            <span className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
              Synced with Trainer &amp; Home
            </span>
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#2A313D] text-xs font-semibold text-[#111318] dark:text-white"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="min-h-[42px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold"
            >
              Save Plan Day
            </button>
          </div>
        </div>
      </div>
    </ModalSheet>
  );
}
