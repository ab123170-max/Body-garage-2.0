import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Exercise } from '../../types/fitness';
import { buildPose } from '../StickmanAnimator';
import { getExerciseIllustrationSpec } from '../../engines/exerciseIllustrationEngine';
import { ExerciseIllustration } from './ExerciseIllustration';

export interface AnimatedExerciseIconProps {
  exercise?: Exercise | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /** Set false for upcoming/subtle icons or static previews */
  animated?: boolean;
  /** Highlight frame when this is the currently active workout exercise */
  active?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AnimatedExerciseIconProps['size']>, string> = {
  xs: 'w-10 h-10 rounded-lg',
  sm: 'w-12 h-12 rounded-xl',
  md: 'w-14 h-14 sm:w-16 sm:h-16 rounded-xl',
  lg: 'w-20 h-20 sm:w-24 sm:h-24 rounded-2xl',
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Lightweight offline biomechanical animated icon driven by Muscle Mania's
 * real pose engine (`buildPose`). Animates true starting → finishing exercise
 * movement, apparatus, and targeted muscle contraction glow.
 * Automatically pauses when scrolled off-screen via IntersectionObserver.
 */
export const AnimatedExerciseIcon = memo(function AnimatedExerciseIcon({
  exercise,
  size = 'md',
  animated = true,
  active = false,
  className = '',
}: AnimatedExerciseIconProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);
  const [phase, setPhase] = useState(0.5);
  const [renderFailed, setRenderFailed] = useState(false);

  const shouldAnimate = animated && inView && Boolean(exercise) && !prefersReducedMotion() && !renderFailed;

  // Pause automatically when not visible on screen for smooth Android battery/FPS
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setInView(entry.isIntersecting);
        }
      },
      { rootMargin: '60px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Ultra-light rAF cycle animating start (0) -> finish (1) -> start (0)
  useEffect(() => {
    if (!shouldAnimate) {
      setPhase(0.55);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    // Stagger slightly using exercise ID hash so lists don't move robotically in lockstep
    const seedOffset = exercise
      ? exercise.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 1800
      : 0;
    const cycleMs = 2200;
    let lastDraw = 0;

    const tick = (now: number) => {
      // Cap mini-icon updates to ~24 fps for ultra-low CPU/battery on Android
      if (now - lastDraw >= 40) {
        lastDraw = now;
        const elapsed = (now - start + seedOffset) % cycleMs;
        const t = elapsed / cycleMs;
        // Smooth ease-in-out ping-pong 0 -> 1 -> 0
        const p = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
        setPhase(p);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [shouldAnimate, exercise]);

  const spec = useMemo(() => getExerciseIllustrationSpec(exercise), [exercise]);

  const pose = useMemo(() => {
    if (!exercise) return null;
    try {
      return buildPose(exercise.animationType, phase);
    } catch {
      setRenderFailed(true);
      return null;
    }
  }, [exercise, phase]);

  // Safe static fallback if animation fails or exercise is missing
  if (!exercise || !pose || renderFailed) {
    return (
      <ExerciseIllustration
        exercise={exercise}
        size="thumb"
        className={`${SIZE_CLASSES[size]} ${className}`}
      />
    );
  }

  const gY = pose.groundY ?? 178;
  const glowRadius = 8 + phase * 6;
  const glowOpacity = 0.35 + phase * 0.45;
  const activeColor = '#F97316';
  const secondaryColor = '#38BDF8';
  const bone = '#E2E8F0';
  const limb = '#CBD5E1';

  // Unique movement arrow direction indicator matching exercise mechanics
  const arrowDir =
    spec.movementDirection === 'pull' || spec.movementDirection === 'curl' || spec.movementDirection === 'raise'
      ? 'up'
      : spec.movementDirection === 'squat' || spec.movementDirection === 'hinge'
      ? 'down'
      : 'pulse';

  return (
    <div
      ref={containerRef}
      data-animated-exercise-id={exercise.id}
      data-animation-archetype={exercise.animationType}
      data-animation-running={shouldAnimate ? 'true' : 'false'}
      className={`relative ${SIZE_CLASSES[size]} shrink-0 overflow-hidden bg-[#0E1217] border transition-colors ${
        active
          ? 'border-orange-500 mm-anim-active-ring'
          : 'border-[#262D38]'
      } ${className}`}
      role="img"
      aria-label={`${exercise.name} animated demonstration`}
    >
      <svg viewBox="0 0 240 200" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
        <defs>
          <radialGradient id={`mm-icon-bg-${exercise.id}`} cx="50%" cy="45%" r="65%">
            <stop offset="0%" stopColor={activeColor} stopOpacity={active ? '0.24' : '0.14'} />
            <stop offset="100%" stopColor="#0E1217" stopOpacity="1" />
          </radialGradient>
        </defs>
        <rect width="240" height="200" fill={`url(#mm-icon-bg-${exercise.id})`} />

        {/* Floor plane */}
        <line x1="16" y1={gY} x2="224" y2={gY} stroke="#283242" strokeWidth="3" strokeLinecap="round" />

        {/* Equipment layers matching actual exercise */}
        {pose.floorMat && (
          <line x1={pose.floorMat.x1} y1={gY - 1} x2={pose.floorMat.x2} y2={gY - 1} stroke={secondaryColor} strokeWidth="5" strokeLinecap="round" opacity="0.7" />
        )}
        {pose.wallX !== undefined && (
          <line x1={pose.wallX} y1="20" x2={pose.wallX} y2={gY} stroke="#475569" strokeWidth="6" />
        )}
        {pose.chair && (
          <rect x={pose.chair.x} y={pose.chair.y} width={pose.chair.w} height={pose.chair.h} rx="4" fill="#334155" stroke="#64748B" strokeWidth="2" />
        )}
        {pose.bench && (
          <g>
            <line x1={pose.bench.x1 + 12} y1={pose.bench.y1 + 6} x2={pose.bench.x1 + 12} y2={gY} stroke="#475569" strokeWidth="6" />
            <line x1={pose.bench.x2 - 12} y1={pose.bench.y2 + 6} x2={pose.bench.x2 - 12} y2={gY} stroke="#475569" strokeWidth="6" />
            <line x1={pose.bench.x1} y1={pose.bench.y1} x2={pose.bench.x2} y2={pose.bench.y2} stroke="#64748B" strokeWidth="10" strokeLinecap="round" />
          </g>
        )}
        {pose.pullBar && (
          <g>
            <line x1={pose.pullBar.x1} y1={pose.pullBar.y1} x2={pose.pullBar.x2} y2={pose.pullBar.y2} stroke="#94A3B8" strokeWidth="6" strokeLinecap="round" />
            <line x1={pose.pullBar.x1 + 6} y1={pose.pullBar.y1} x2={pose.pullBar.x1 + 6} y2={gY} stroke="#334155" strokeWidth="3.5" opacity="0.55" />
            <line x1={pose.pullBar.x2 - 6} y1={pose.pullBar.y2} x2={pose.pullBar.x2 - 6} y2={gY} stroke="#334155" strokeWidth="3.5" opacity="0.55" />
          </g>
        )}
        {pose.band && (
          <line x1={pose.band[0].x} y1={pose.band[0].y} x2={pose.band[1].x} y2={pose.band[1].y} stroke="#10B981" strokeWidth="4.5" strokeLinecap="round" />
        )}

        {/* Primary Muscle Contraction Glow Nodes */}
        {pose.activeGlow?.map((pt, i) => (
          <circle
            key={i}
            cx={pt.x}
            cy={pt.y}
            r={glowRadius + 3}
            fill={activeColor}
            opacity={glowOpacity}
          />
        ))}

        {/* Stickman Skeletal Figure (thick, legible at 40px–96px) */}
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Legs */}
          <line x1={pose.pelvis.x} y1={pose.pelvis.y} x2={pose.lKnee.x} y2={pose.lKnee.y} stroke={limb} strokeWidth="9" opacity="0.65" />
          <line x1={pose.lKnee.x} y1={pose.lKnee.y} x2={pose.lFoot.x} y2={pose.lFoot.y} stroke={limb} strokeWidth="8.5" opacity="0.65" />
          <line x1={pose.pelvis.x} y1={pose.pelvis.y} x2={pose.rKnee.x} y2={pose.rKnee.y} stroke={bone} strokeWidth="9.5" />
          <line x1={pose.rKnee.x} y1={pose.rKnee.y} x2={pose.rFoot.x} y2={pose.rFoot.y} stroke={bone} strokeWidth="9" />

          {/* Spine / Torso */}
          <line x1={pose.pelvis.x} y1={pose.pelvis.y} x2={pose.neck.x} y2={pose.neck.y} stroke={bone} strokeWidth="12" />

          {/* Arms */}
          <line x1={pose.lShoulder.x} y1={pose.lShoulder.y} x2={pose.lElbow.x} y2={pose.lElbow.y} stroke={secondaryColor} strokeWidth="7.5" opacity="0.65" />
          <line x1={pose.lElbow.x} y1={pose.lElbow.y} x2={pose.lHand.x} y2={pose.lHand.y} stroke={limb} strokeWidth="7" opacity="0.65" />
          <line x1={pose.rShoulder.x} y1={pose.rShoulder.y} x2={pose.rElbow.x} y2={pose.rElbow.y} stroke={secondaryColor} strokeWidth="8" />
          <line x1={pose.rElbow.x} y1={pose.rElbow.y} x2={pose.rHand.x} y2={pose.rHand.y} stroke={bone} strokeWidth="7.5" />
        </g>

        {/* Head */}
        <circle cx={pose.head.x} cy={pose.head.y} r="12" fill="#1E2530" stroke={bone} strokeWidth="3.5" />

        {/* Active Barbell / Dumbbells */}
        {pose.bar && (
          <g>
            <line x1={pose.bar[0].x} y1={pose.bar[0].y} x2={pose.bar[1].x} y2={pose.bar[1].y} stroke="#94A3B8" strokeWidth="5" strokeLinecap="round" />
            <circle cx={pose.bar[0].x} cy={pose.bar[0].y} r="10" fill={activeColor} stroke="#7C2D12" strokeWidth="2" />
            <circle cx={pose.bar[1].x} cy={pose.bar[1].y} r="10" fill={activeColor} stroke="#7C2D12" strokeWidth="2" />
          </g>
        )}
        {pose.dumbbells?.map((d, i) => (
          <g key={i}>
            <circle cx={d.x} cy={d.y} r="7.5" fill={activeColor} stroke="#7C2D12" strokeWidth="1.5" />
            <circle cx={d.x} cy={d.y} r="2.5" fill="#FED7AA" />
          </g>
        ))}

        {/* Compact movement direction cue */}
        {arrowDir === 'up' && (
          <path
            d={`M210 ${66 - phase * 10} L210 ${38 - phase * 10} M203 ${46 - phase * 10} L210 ${38 - phase * 10} L217 ${46 - phase * 10}`}
            stroke="#FDBA74"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            opacity="0.85"
          />
        )}
        {arrowDir === 'down' && (
          <path
            d={`M210 ${38 + phase * 10} L210 ${66 + phase * 10} M203 ${58 + phase * 10} L210 ${66 + phase * 10} L217 ${58 + phase * 10}`}
            stroke="#FDBA74"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            opacity="0.85"
          />
        )}
      </svg>

      {/* Active exercise live dot */}
      {active && (
        <span
          className="absolute top-1 right-1 w-2 h-2 rounded-full bg-orange-500 border border-[#0E1217]"
          aria-hidden="true"
        />
      )}
    </div>
  );
});
