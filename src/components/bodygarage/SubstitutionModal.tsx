import { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Dumbbell } from 'lucide-react';
import { AdaptiveLimitation, EquipmentType, Exercise, ExperienceLevel } from '../../types/fitness';
import { LIMITATION_AVOID_MAP } from '../../engines/adaptiveEngine';
import { getSmartSubstitutions } from '../../engines/muscleIntelligence';
import { ModalSheet } from '../ui/Primitives';

interface SubstitutionModalProps {
  open: boolean;
  exercise: Exercise | null;
  availableEquipment: EquipmentType[];
  limitations: AdaptiveLimitation[];
  experience: ExperienceLevel;
  onClose: () => void;
  onSelect: (newExercise: Exercise, reason: string, rememberPreference: boolean) => void;
}

export function SubstitutionModal({
  open,
  exercise,
  availableEquipment,
  limitations,
  experience,
  onClose,
  onSelect,
}: SubstitutionModalProps) {
  const [showAllEquipment, setShowAllEquipment] = useState(false);
  const [rememberSwap, setRememberSwap] = useState(true);

  const avoidIds = useMemo(() => {
    const s = new Set<string>();
    for (const lim of limitations) {
      LIMITATION_AVOID_MAP[lim]?.avoidIds.forEach((id) => s.add(id));
    }
    return s;
  }, [limitations]);

  const candidates = useMemo(() => {
    if (!exercise) return [];
    return getSmartSubstitutions(exercise, availableEquipment, avoidIds, experience, {
      ignoreEquipmentFilter: showAllEquipment,
      maxResults: 8,
    });
  }, [exercise, availableEquipment, avoidIds, experience, showAllEquipment]);

  return (
    <ModalSheet
      open={open && Boolean(exercise)}
      onClose={onClose}
      title={exercise ? `Replace ${exercise.name}` : 'Replace Exercise'}
      subtitle={
        exercise
          ? `Matched alternatives for ${exercise.primaryMuscle} · preserves muscle stimulus safely`
          : undefined
      }
      maxWidth="max-w-lg"
    >
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E2E5EA] dark:border-[#222730]">
          <label className="inline-flex items-center gap-2 cursor-pointer text-[#111318] dark:text-[#E5E9F0] font-medium">
            <input
              type="checkbox"
              checked={rememberSwap}
              onChange={(e) => setRememberSwap(e.target.checked)}
              className="w-4 h-4 accent-orange-600 rounded"
            />
            Remember preference for future sessions
          </label>
          <button
            type="button"
            onClick={() => setShowAllEquipment((v) => !v)}
            className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline"
          >
            {showAllEquipment ? 'Filter to my equipment' : 'Show all equipment'}
          </button>
        </div>

        {candidates.length === 0 ? (
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-4 text-center text-[#5A6270] dark:text-[#949BA6]">
            No matching alternatives found with current equipment filter. Try enabling &ldquo;Show all equipment&rdquo;.
          </div>
        ) : (
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {candidates.map((cand) => (
              <button
                key={cand.exercise.id}
                type="button"
                onClick={() => onSelect(cand.exercise, cand.reason, rememberSwap)}
                className="w-full min-h-[56px] text-left rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500 p-3.5 transition-colors flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-[#111318] dark:text-white">
                      {cand.exercise.name}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] flex flex-wrap items-center gap-x-2">
                    <span className="inline-flex items-center gap-1">
                      <Dumbbell className="w-3 h-3 text-orange-500" />
                      {cand.exercise.equipment}
                    </span>
                    <span className="capitalize">{cand.exercise.difficulty}</span>
                    <span>{cand.targetSubMuscles.slice(0, 2).join(' · ')}</span>
                  </p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    {cand.reason}
                  </p>
                </div>
                <span className="shrink-0 mt-1 w-8 h-8 rounded-lg bg-orange-600/12 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                  {cand.matchScore >= 92 ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <ArrowLeftRight className="w-4 h-4" />
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
