import { AlertTriangle, CheckCircle2, Dumbbell, ShieldCheck, Video, ArrowRightLeft } from 'lucide-react';
import { Exercise } from '../../types/fitness';
import { getExerciseById } from '../../data/exercises';
import { getSubMusclesForExercise } from '../../engines/muscleIntelligence';
import { ModalSheet, MetaRow } from '../ui/Primitives';
import { StickmanAnimator } from '../StickmanAnimator';

export function ExerciseKnowledgeModal({
  exercise,
  open,
  onClose,
  onOpenVideo,
  onSelectAlternative,
  prescribedSets,
  prescribedReps,
  prescribedRestSec,
}: {
  exercise: Exercise | null;
  open: boolean;
  onClose: () => void;
  onOpenVideo?: (exercise: Exercise) => void;
  onSelectAlternative?: (alternative: Exercise) => void;
  prescribedSets?: number;
  prescribedReps?: string;
  prescribedRestSec?: number;
}) {
  if (!exercise) return null;
  const subMuscles = getSubMusclesForExercise(exercise);
  const alternatives = exercise.alternatives
    .map((id) => getExerciseById(id))
    .filter((ex): ex is Exercise => Boolean(ex));

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={exercise.name}
      subtitle={`${exercise.primaryMuscle} · ${exercise.equipment} · ${exercise.difficulty}`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5 text-xs">
        {/* Top Action & Meta Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <MetaRow
            items={[
              `Sets: ${prescribedSets ?? exercise.defaultSets}`,
              `Reps: ${prescribedReps ?? exercise.defaultReps}`,
              `Rest: ${prescribedRestSec ?? exercise.defaultRestSec}s`,
              `Tempo: ${exercise.tempo}`,
            ]}
          />
          {onOpenVideo && (
            <button
              onClick={() => onOpenVideo(exercise)}
              className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-semibold flex items-center gap-2 whitespace-nowrap"
            >
              <Video className="w-4 h-4" />
              Watch Exact Demo Video
            </button>
          )}
        </div>

        {/* Live Stickman Visual Demo */}
        <div className="rounded-2xl overflow-hidden border border-[#E2E5EA] dark:border-[#262C36]">
          <StickmanAnimator exercise={exercise} autoPlay showControls />
        </div>

        {/* Target Sub-Muscles & Secondary Muscles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 space-y-2">
            <p className="font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <Dumbbell className="w-3.5 h-3.5 text-orange-500" /> Primary Target Muscles
            </p>
            <div className="flex flex-wrap gap-1.5">
              {subMuscles.primary.map((m) => (
                <span
                  key={m}
                  className="px-2.5 py-1 rounded-lg bg-orange-600/12 text-orange-700 dark:text-orange-300 font-semibold border border-orange-500/25"
                >
                  {m}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 space-y-2">
            <p className="font-bold text-[#111318] dark:text-white">Secondary Supporting Muscles</p>
            <div className="flex flex-wrap gap-1.5">
              {subMuscles.secondary.length > 0 ? (
                subMuscles.secondary.map((m) => (
                  <span
                    key={m}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#C5CBD6] font-medium border border-[#E2E5EA] dark:border-[#262C36]"
                  >
                    {m}
                  </span>
                ))
              ) : (
                <span className="text-[#5A6270] dark:text-[#949BA6]">Isolation focus — minimal secondary load.</span>
              )}
            </div>
          </div>
        </div>

        {/* Starting Position & Execution Steps */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-2">
            <h4 className="text-sm font-bold text-[#111318] dark:text-white">Starting Position</h4>
            <p className="text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">{exercise.startingPosition}</p>
            <div className="pt-2 border-t border-[#E2E5EA] dark:border-[#262C36]">
              <p className="font-semibold text-[#111318] dark:text-white">Breathing Cue</p>
              <p className="text-[#5A6270] dark:text-[#C5CBD6] mt-0.5">{exercise.breathing}</p>
            </div>
          </div>

          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-2">
            <h4 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Execution Steps
            </h4>
            <ol className="space-y-1.5 list-decimal list-inside text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">
              {exercise.execution.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
        </div>

        {/* Common Mistakes & Safety Notes */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-amber-500/8 border border-amber-500/25 p-4 space-y-2">
            <h4 className="text-sm font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" /> Common Mistakes
            </h4>
            <ul className="space-y-1 list-disc list-inside text-amber-900/90 dark:text-amber-100/90 leading-relaxed">
              {exercise.commonMistakes.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/25 p-4 space-y-2">
            <h4 className="text-sm font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Safety & Form Notes
            </h4>
            <ul className="space-y-1 list-disc list-inside text-emerald-900/90 dark:text-emerald-100/90 leading-relaxed">
              {exercise.safetyInstructions.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
              <li>Stop immediately if you feel sharp joint pain, numbness, or dizziness.</li>
            </ul>
          </div>
        </div>

        {/* Alternatives */}
        {alternatives.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <ArrowRightLeft className="w-4 h-4 text-orange-500" /> Recommended Alternatives
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {alternatives.map((alt) => (
                <button
                  key={alt.id}
                  onClick={() => onSelectAlternative?.(alt)}
                  className="min-h-[44px] text-left rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/45 px-3.5 py-2.5 transition-colors"
                >
                  <p className="font-bold text-[#111318] dark:text-white">{alt.name}</p>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                    {alt.equipment} · {alt.difficulty} · {alt.defaultSets}×{alt.defaultReps}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
