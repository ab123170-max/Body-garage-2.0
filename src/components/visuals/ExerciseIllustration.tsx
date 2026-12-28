import { memo } from 'react';
import { Exercise } from '../../types/fitness';
import { getExerciseIllustrationSpec } from '../../engines/exerciseIllustrationEngine';
import { renderExerciseScene } from './exerciseScenes';

export interface ExerciseIllustrationProps {
  exercise?: Exercise | null;
  size?: 'thumb' | 'card' | 'detail';
  className?: string;
}

export const ExerciseIllustration = memo(function ExerciseIllustration({
  exercise,
  size = 'card',
  className = '',
}: ExerciseIllustrationProps) {
  const spec = getExerciseIllustrationSpec(exercise);
  const title = exercise?.name || 'Exercise Demonstration';

  if (size === 'thumb') {
    return (
      <div
        data-exercise-id={exercise?.id || 'fallback'}
        data-scene-id={spec.scene}
        className={`relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-[#0E1217] border border-[#262D38] shrink-0 ${className}`}
      >
        <svg
          viewBox="0 0 220 144"
          className="w-full h-full"
          role="img"
          aria-label={`${title} illustration`}
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <radialGradient id={`ex-bg-${spec.scene}`} cx="50%" cy="42%" r="65%">
              <stop offset="0%" stopColor="#F97316" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0E1217" stopOpacity="1" />
            </radialGradient>
          </defs>
          <rect width="220" height="144" fill={`url(#ex-bg-${spec.scene})`} />
          {renderExerciseScene(spec.scene)}
        </svg>
      </div>
    );
  }

  const isDetail = size === 'detail';

  return (
    <figure
      data-exercise-id={exercise?.id || 'fallback'}
      data-scene-id={spec.scene}
      className={`relative w-full max-w-full overflow-hidden rounded-2xl bg-[#0E1217] border border-[#262D38] ${className}`}
    >
      <div className={isDetail ? 'aspect-[16/9] w-full' : 'aspect-[4/3] w-full'}>
        <svg
          viewBox="0 0 220 144"
          className="w-full h-full"
          role="img"
          aria-label={`${title} — ${spec.primaryLabel}`}
        >
          <defs>
            <radialGradient id={`ex-stage-${spec.scene}`} cx="50%" cy="38%" r="68%">
              <stop offset="0%" stopColor="#F97316" stopOpacity="0.18" />
              <stop offset="60%" stopColor="#121821" stopOpacity="0.96" />
              <stop offset="100%" stopColor="#0B0F14" stopOpacity="1" />
            </radialGradient>
          </defs>
          <rect width="220" height="144" fill={`url(#ex-stage-${spec.scene})`} />
          {/* Subtle gym floor grid */}
          <line x1="0" y1="128" x2="220" y2="128" stroke="#1E2633" strokeWidth="1" />
          <line x1="20" y1="134" x2="200" y2="134" stroke="#161D28" strokeWidth="1" />
          {renderExerciseScene(spec.scene)}
        </svg>
      </div>

      {/* Subtle corner view-angle badge */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
        <span className="px-2 py-0.5 rounded-md bg-black/70 border border-white/10 text-[10px] font-bold tracking-wider text-slate-200">
          {spec.angleTag} VIEW
        </span>
      </div>

      {/* Muscle color legend footer */}
      <figcaption className="px-3 py-2 bg-[#0B0E13] border-t border-[#1E2530] flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1 text-orange-300 font-semibold truncate">
            <span className="w-2 h-2 rounded-full bg-[#F97316] shrink-0" />
            {spec.primaryLabel}
          </span>
          <span className="hidden min-[380px]:inline-flex items-center gap-1 text-sky-300/90 truncate">
            <span className="w-2 h-2 rounded-full bg-[#38BDF8] shrink-0" />
            {spec.secondaryLabel}
          </span>
        </div>
        <span className="text-slate-400 font-medium truncate">{spec.equipmentLabel}</span>
      </figcaption>
    </figure>
  );
});
