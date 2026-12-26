import { useState } from 'react';
import { Video, ArrowRightLeft, Activity } from 'lucide-react';
import { Exercise } from '../../types/fitness';
import { getExerciseById } from '../../data/exercises';
import { useApp } from '../../context/AppContext';
import { ModalSheet, MetaRow } from '../ui/Primitives';
import { StickmanAnimator } from '../StickmanAnimator';
import { IsolatedMuscleVisualizer } from './IsolatedMuscleVisualizer';
import { BeginnerCoachingGuide } from '../BeginnerCoachingGuide';
import { ExerciseDevelopmentModal } from './ExerciseDevelopmentModal';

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
  const { db } = useApp();
  const [devOpen, setDevOpen] = useState(false);
  if (!exercise) return null;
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

        {/* Isolated Exercise Muscle Visualizer (auto-synced to selected exercise) */}
        <IsolatedMuscleVisualizer exercise={exercise} compact />

        <button
          onClick={() => setDevOpen(true)}
          className="w-full min-h-[44px] px-4 rounded-xl bg-[#0F131A] hover:bg-[#19202B] border border-orange-500/45 text-orange-300 text-xs font-bold flex items-center justify-center gap-2"
        >
          <Activity className="w-4 h-4" /> Progressive Anatomy Timeline (Wk 1–24) & AI Coach
        </button>

        {/* Complete 10-Point Beginner Coaching Guide & Practice Mode */}
        <BeginnerCoachingGuide
          exercise={exercise}
          beginnerMode={db.sopProgress.beginnerMode}
          voiceEnabled={db.settings.voiceEnabled}
        />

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
      <ExerciseDevelopmentModal
        exercise={exercise}
        open={devOpen}
        onClose={() => setDevOpen(false)}
        onSelectExercise={(alt) => {
          setDevOpen(false);
          onSelectAlternative?.(alt);
        }}
      />
    </ModalSheet>
  );
}
