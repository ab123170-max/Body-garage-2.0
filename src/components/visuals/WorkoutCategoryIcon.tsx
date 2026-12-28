import { memo, useEffect, useRef, useState } from 'react';
import { Exercise, MuscleGroup } from '../../types/fitness';

export type WorkoutCategoryId =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'legs'
  | 'glutes'
  | 'calves'
  | 'full_body'
  | 'cardio'
  | 'calisthenics'
  | 'fat_loss'
  | 'muscle_building'
  | 'stretching_mobility';

export interface WorkoutCategoryMeta {
  id: WorkoutCategoryId;
  label: string;
  shortLabel: string;
  accentHex: string;
  description: string;
  muscleGroups: MuscleGroup[];
}

export const WORKOUT_CATEGORY_LIST: WorkoutCategoryMeta[] = [
  {
    id: 'chest',
    label: 'Chest',
    shortLabel: 'Chest',
    accentHex: '#F97316',
    description: 'Pectoralis major & upper/lower press work',
    muscleGroups: ['Chest'],
  },
  {
    id: 'back',
    label: 'Back',
    shortLabel: 'Back',
    accentHex: '#F97316',
    description: 'Lats, rhomboids, traps & spinal erectors',
    muscleGroups: ['Back'],
  },
  {
    id: 'shoulders',
    label: 'Shoulders',
    shortLabel: 'Shoulders',
    accentHex: '#F97316',
    description: 'Anterior, lateral & posterior deltoids',
    muscleGroups: ['Shoulders'],
  },
  {
    id: 'biceps',
    label: 'Biceps',
    shortLabel: 'Biceps',
    accentHex: '#F97316',
    description: 'Biceps brachii & brachialis elbow flexors',
    muscleGroups: ['Biceps'],
  },
  {
    id: 'triceps',
    label: 'Triceps',
    shortLabel: 'Triceps',
    accentHex: '#F97316',
    description: 'Long, lateral & medial triceps heads',
    muscleGroups: ['Triceps'],
  },
  {
    id: 'forearms',
    label: 'Forearms',
    shortLabel: 'Forearms',
    accentHex: '#F97316',
    description: 'Grip strength, flexors & brachioradialis',
    muscleGroups: ['Forearms'],
  },
  {
    id: 'abs',
    label: 'Abs',
    shortLabel: 'Abs',
    accentHex: '#F97316',
    description: 'Rectus abdominis, obliques & deep core',
    muscleGroups: ['Abs'],
  },
  {
    id: 'legs',
    label: 'Legs',
    shortLabel: 'Legs',
    accentHex: '#F97316',
    description: 'Quadriceps, hamstrings & lower-body power',
    muscleGroups: ['Quadriceps', 'Hamstrings'],
  },
  {
    id: 'glutes',
    label: 'Glutes',
    shortLabel: 'Glutes',
    accentHex: '#F97316',
    description: 'Gluteus maximus & hip extension drive',
    muscleGroups: ['Glutes'],
  },
  {
    id: 'calves',
    label: 'Calves',
    shortLabel: 'Calves',
    accentHex: '#F97316',
    description: 'Gastrocnemius & soleus ankle power',
    muscleGroups: ['Calves'],
  },
  {
    id: 'full_body',
    label: 'Full Body',
    shortLabel: 'Full Body',
    accentHex: '#38BDF8',
    description: 'Multi-joint total-body compound lifts',
    muscleGroups: ['Full Body'],
  },
  {
    id: 'cardio',
    label: 'Cardio',
    shortLabel: 'Cardio',
    accentHex: '#38BDF8',
    description: 'Aerobic conditioning, tempo & stamina',
    muscleGroups: ['Full Body'],
  },
  {
    id: 'calisthenics',
    label: 'Calisthenics',
    shortLabel: 'Calisthenics',
    accentHex: '#F59E0B',
    description: 'Bodyweight strength, pulls, dips & control',
    muscleGroups: ['Chest', 'Back', 'Abs'],
  },
  {
    id: 'fat_loss',
    label: 'Fat Loss',
    shortLabel: 'Fat Loss',
    accentHex: '#EF4444',
    description: 'High-output metabolic & conditioning work',
    muscleGroups: ['Full Body', 'Quadriceps', 'Abs'],
  },
  {
    id: 'muscle_building',
    label: 'Muscle Building',
    shortLabel: 'Hypertrophy',
    accentHex: '#F97316',
    description: 'Progressive overload & hypertrophy sets',
    muscleGroups: ['Chest', 'Back', 'Shoulders', 'Quadriceps', 'Biceps', 'Triceps'],
  },
  {
    id: 'stretching_mobility',
    label: 'Stretching & Mobility',
    shortLabel: 'Mobility',
    accentHex: '#10B981',
    description: 'Joint range, thoracic flow & recovery',
    muscleGroups: ['Full Body', 'Glutes'],
  },
];

export function resolveCategoryIdFromMuscle(muscle: MuscleGroup): WorkoutCategoryId {
  switch (muscle) {
    case 'Chest':
      return 'chest';
    case 'Back':
      return 'back';
    case 'Shoulders':
      return 'shoulders';
    case 'Biceps':
      return 'biceps';
    case 'Triceps':
      return 'triceps';
    case 'Forearms':
      return 'forearms';
    case 'Abs':
      return 'abs';
    case 'Quadriceps':
    case 'Hamstrings':
      return 'legs';
    case 'Glutes':
      return 'glutes';
    case 'Calves':
      return 'calves';
    case 'Full Body':
    default:
      return 'full_body';
  }
}

export function matchesWorkoutCategory(ex: Exercise, categoryId: WorkoutCategoryId): boolean {
  switch (categoryId) {
    case 'chest':
      return ex.primaryMuscle === 'Chest' || ex.secondaryMuscles.includes('Chest');
    case 'back':
      return ex.primaryMuscle === 'Back' || ex.secondaryMuscles.includes('Back');
    case 'shoulders':
      return ex.primaryMuscle === 'Shoulders' || ex.secondaryMuscles.includes('Shoulders');
    case 'biceps':
      return ex.primaryMuscle === 'Biceps' || ex.secondaryMuscles.includes('Biceps');
    case 'triceps':
      return ex.primaryMuscle === 'Triceps' || ex.secondaryMuscles.includes('Triceps');
    case 'forearms':
      return ex.primaryMuscle === 'Forearms' || ex.secondaryMuscles.includes('Forearms');
    case 'abs':
      return ex.primaryMuscle === 'Abs' || ex.secondaryMuscles.includes('Abs');
    case 'legs':
      return (
        ex.primaryMuscle === 'Quadriceps' ||
        ex.primaryMuscle === 'Hamstrings' ||
        ex.primaryMuscle === 'Glutes' ||
        ex.primaryMuscle === 'Calves' ||
        ex.secondaryMuscles.includes('Quadriceps') ||
        ex.secondaryMuscles.includes('Hamstrings')
      );
    case 'glutes':
      return ex.primaryMuscle === 'Glutes' || ex.secondaryMuscles.includes('Glutes');
    case 'calves':
      return ex.primaryMuscle === 'Calves' || ex.secondaryMuscles.includes('Calves');
    case 'full_body':
      return (
        ex.primaryMuscle === 'Full Body' ||
        ex.secondaryMuscles.includes('Full Body') ||
        ex.secondaryMuscles.length >= 3
      );
    case 'cardio':
      return ex.equipment === 'Cardio' || ex.id === 'mountain_climbers' || ex.id === 'kb_burpee_conditioning';
    case 'calisthenics':
      return ex.equipment === 'Bodyweight';
    case 'fat_loss':
      return (
        ex.equipment === 'Cardio' ||
        ex.equipment === 'Bodyweight' ||
        ex.primaryMuscle === 'Quadriceps' ||
        ex.primaryMuscle === 'Full Body' ||
        ex.id === 'conventional_deadlift' ||
        ex.id === 'farmers_walk'
      );
    case 'muscle_building':
      return (
        ex.equipment === 'Barbell' ||
        ex.equipment === 'Dumbbell' ||
        ex.equipment === 'Cable' ||
        ex.equipment === 'Machine'
      );
    case 'stretching_mobility':
      return ex.equipment === 'Mobility' || ex.equipment === 'Stretching';
  }
}

interface IconArtworkProps {
  id: WorkoutCategoryId;
  accent: string;
}

function CategoryArtwork({ id, accent }: IconArtworkProps) {
  const bone = '#CBD5E1';
  const dim = '#334155';
  const sec = '#38BDF8';

  switch (id) {
    case 'chest':
      return (
        <g>
          {/* Torso frame */}
          <path d="M16 14 L24 11 L40 11 L48 14 L51 28 L44 34 L42 52 L22 52 L20 34 L13 28 Z" fill="#1B222C" stroke={bone} strokeWidth="2" strokeLinejoin="round" />
          {/* Left & right pec plates */}
          <path d="M19 20 Q25 18 31 20 L31 29 Q24 31 18 28 Z" fill={accent} />
          <path d="M45 20 Q39 18 33 20 L33 29 Q40 31 46 28 Z" fill={accent} />
          {/* Fiber striation lines */}
          <path d="M21 23 L29 22 M21 26 L29 26 M43 23 L35 22 M43 26 L35 26" stroke="#7C2D12" strokeWidth="1" strokeLinecap="round" opacity="0.65" />
          {/* Front delts secondary */}
          <circle cx="17" cy="18" r="3" fill={sec} opacity="0.75" />
          <circle cx="47" cy="18" r="3" fill={sec} opacity="0.75" />
        </g>
      );

    case 'back':
      return (
        <g>
          <path d="M16 14 L25 10 L39 10 L48 14 L50 25 L41 44 L38 52 L26 52 L23 44 L14 25 Z" fill="#1B222C" stroke={bone} strokeWidth="2" strokeLinejoin="round" />
          {/* V-taper Lats */}
          <path d="M17 22 L28 24 L25 41 L20 33 Z" fill={accent} />
          <path d="M47 22 L36 24 L39 41 L44 33 Z" fill={accent} />
          {/* Upper traps */}
          <path d="M24 12 L32 18 L40 12 L37 21 L27 21 Z" fill={sec} opacity="0.85" />
          {/* Spine line */}
          <path d="M32 15 L32 49" stroke={bone} strokeWidth="1.5" strokeDasharray="3 2" opacity="0.65" />
        </g>
      );

    case 'shoulders':
      return (
        <g>
          <path d="M22 14 L42 14 L40 50 L24 50 Z" fill="#1B222C" stroke={bone} strokeWidth="1.8" />
          <circle cx="32" cy="10" r="4.5" fill="#1B222C" stroke={bone} strokeWidth="1.8" />
          {/* Capped deltoid arcs */}
          <path d="M22 15 Q11 16 12 27 Q16 32 22 28 Z" fill={accent} />
          <path d="M42 15 Q53 16 52 27 Q48 32 42 28 Z" fill={accent} />
          <path d="M22 20 L15 24 M42 20 L49 24" stroke="#7C2D12" strokeWidth="1.1" strokeLinecap="round" opacity="0.7" />
          <rect x="25" y="18" width="14" height="6" rx="2" fill={sec} opacity="0.4" />
        </g>
      );

    case 'biceps':
      return (
        <g>
          {/* Classic flexed arm */}
          <path d="M16 46 L16 32 Q16 23 26 24 L40 24 L44 13 L51 15 L47 32 Q45 41 34 42 L26 46 Z" fill="#1B222C" stroke={bone} strokeWidth="2" strokeLinejoin="round" />
          {/* Bicep peak */}
          <path d="M23 24 Q31 12 40 24 Q33 30 23 24 Z" fill={accent} />
          <path d="M27 21 Q32 16 37 21" stroke="#FED7AA" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.85" />
          {/* Forearm brachioradialis secondary */}
          <path d="M42 26 L47 16 L49 17 L45 28 Z" fill={sec} opacity="0.8" />
          {/* Fist */}
          <circle cx="48" cy="12" r="4" fill="#1B222C" stroke={bone} strokeWidth="1.8" />
        </g>
      );

    case 'triceps':
      return (
        <g>
          {/* Rear extended arm */}
          <path d="M21 12 L34 12 L38 28 L49 48 L41 51 L29 33 L21 30 Z" fill="#1B222C" stroke={bone} strokeWidth="2" strokeLinejoin="round" />
          {/* Horseshoe triceps highlight */}
          <path d="M22 15 Q32 14 34 26 Q28 31 23 26 Z" fill={accent} />
          <path d="M25 18 L30 21 L28 27" stroke="#7C2D12" strokeWidth="1.3" fill="none" strokeLinecap="round" />
          <path d="M35 31 L42 42" stroke={sec} strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
        </g>
      );

    case 'forearms':
      return (
        <g>
          {/* Lower arm + gripping fist + dumbbell shaft */}
          <rect x="10" y="18" width="44" height="5" rx="2" fill={dim} stroke={bone} strokeWidth="1.2" />
          <rect x="8" y="12" width="6" height="17" rx="2" fill={sec} opacity="0.9" />
          <rect x="50" y="12" width="6" height="17" rx="2" fill={sec} opacity="0.9" />
          {/* Forearm shaft */}
          <path d="M25 22 L39 22 L36 53 L28 53 Z" fill="#1B222C" stroke={bone} strokeWidth="2" strokeLinejoin="round" />
          <path d="M27 28 L37 28 L35 48 L29 48 Z" fill={accent} />
          <path d="M31 31 L33 45" stroke="#7C2D12" strokeWidth="1.2" strokeLinecap="round" opacity="0.75" />
          {/* Grip knuckles */}
          <rect x="24" y="15" width="16" height="10" rx="4" fill="#1B222C" stroke={bone} strokeWidth="2" />
        </g>
      );

    case 'abs':
      return (
        <g>
          {/* Core torso frame */}
          <path d="M18 11 L46 11 L44 51 L32 54 L20 51 Z" fill="#1B222C" stroke={bone} strokeWidth="2" strokeLinejoin="round" />
          {/* Six-pack blocks */}
          <rect x="24" y="16" width="7" height="8" rx="2" fill={accent} />
          <rect x="33" y="16" width="7" height="8" rx="2" fill={accent} />
          <rect x="24" y="26" width="7" height="8" rx="2" fill={accent} />
          <rect x="33" y="26" width="7" height="8" rx="2" fill={accent} />
          <rect x="25" y="36" width="6" height="10" rx="2.5" fill={accent} />
          <rect x="33" y="36" width="6" height="10" rx="2.5" fill={accent} />
          {/* Obliques */}
          <path d="M20 20 L22 40 M44 20 L42 40" stroke={sec} strokeWidth="2.2" strokeLinecap="round" opacity="0.75" />
        </g>
      );

    case 'legs':
      return (
        <g>
          {/* Pelvis & both thighs */}
          <path d="M18 12 L46 12 L48 24 L42 52 L35 52 L33 28 L31 28 L29 52 L22 52 L16 24 Z" fill="#1B222C" stroke={bone} strokeWidth="2" strokeLinejoin="round" />
          {/* Quads sweep */}
          <path d="M18 20 Q24 18 29 22 L28 42 Q22 44 19 38 Z" fill={accent} />
          <path d="M46 20 Q40 18 35 22 L36 42 Q42 44 45 38 Z" fill={accent} />
          <path d="M24 23 L24 38 M40 23 L40 38" stroke="#7C2D12" strokeWidth="1.1" strokeLinecap="round" opacity="0.7" />
          {/* Knees */}
          <circle cx="25" cy="46" r="2.2" fill={sec} opacity="0.75" />
          <circle cx="39" cy="46" r="2.2" fill={sec} opacity="0.75" />
        </g>
      );

    case 'glutes':
      return (
        <g>
          {/* Rear hip/glute silhouette */}
          <path d="M20 12 L44 12 L47 26 Q48 39 39 40 L37 53 L33 53 L32 39 L31 53 L27 53 L25 40 Q16 39 17 26 Z" fill="#1B222C" stroke={bone} strokeWidth="2" strokeLinejoin="round" />
          {/* Glute lobes */}
          <path d="M19 24 Q25 19 31 25 Q30 37 22 36 Q17 33 19 24 Z" fill={accent} />
          <path d="M45 24 Q39 19 33 25 Q34 37 42 36 Q47 33 45 24 Z" fill={accent} />
          {/* Hamstring tie-in */}
          <path d="M24 41 L25 50 M40 41 L39 50" stroke={sec} strokeWidth="2.4" strokeLinecap="round" opacity="0.8" />
        </g>
      );

    case 'calves':
      return (
        <g>
          {/* Lower legs rear view */}
          <path d="M18 11 L28 11 L27 50 L21 50 Z" fill="#1B222C" stroke={bone} strokeWidth="1.8" />
          <path d="M36 11 L46 11 L43 50 L37 50 Z" fill="#1B222C" stroke={bone} strokeWidth="1.8" />
          {/* Gastrocnemius diamonds */}
          <path d="M17 21 Q23 16 29 22 Q27 35 23 36 Q18 33 17 21 Z" fill={accent} />
          <path d="M35 22 Q41 16 47 21 Q46 33 41 36 Q37 35 35 22 Z" fill={accent} />
          {/* Feet heels elevated */}
          <path d="M20 50 L29 50 L29 53 L20 53 Z M35 50 L44 50 L44 53 L35 53 Z" fill={sec} />
        </g>
      );

    case 'full_body':
      return (
        <g>
          {/* Explosive star-stance athlete */}
          <circle cx="32" cy="12" r="4.5" fill={accent} stroke={bone} strokeWidth="1.6" />
          <path d="M14 21 L32 23 L50 21" stroke={bone} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M27 23 L37 23 L36 37 L28 37 Z" fill={accent} stroke={bone} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M28 37 L20 53 M36 37 L44 53" stroke={bone} strokeWidth="3.5" strokeLinecap="round" />
          {/* Barbell overhead */}
          <line x1="9" y1="15" x2="55" y2="15" stroke={sec} strokeWidth="2.4" strokeLinecap="round" />
          <rect x="10" y="10" width="4" height="10" rx="1" fill={sec} />
          <rect x="50" y="10" width="4" height="10" rx="1" fill={sec} />
          <path d="M16 21 L18 15 M48 21 L46 15" stroke={bone} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );

    case 'cardio':
      return (
        <g>
          {/* Dynamic running figure + pulse */}
          <circle cx="36" cy="12" r="4" fill={bone} />
          <path d="M35 17 L28 31 L18 46" stroke={bone} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M28 31 L39 36 L44 49" stroke={bone} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M34 19 L45 25 L49 20" stroke={bone} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M34 19 L22 23 L17 29" stroke={bone} strokeWidth="2.8" strokeLinecap="round" />
          {/* Cardio ECG wave */}
          <path d="M9 52 L19 52 L23 43 L28 56 L33 48 L37 52 L55 52" fill="none" stroke={accent} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="48" cy="12" r="2.2" fill={accent} />
        </g>
      );

    case 'calisthenics':
      return (
        <g>
          {/* Pull-up rig */}
          <line x1="12" y1="12" x2="52" y2="12" stroke={bone} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="12" y1="12" x2="12" y2="54" stroke={dim} strokeWidth="2.5" strokeLinecap="round" />
          <line x1="52" y1="12" x2="52" y2="54" stroke={dim} strokeWidth="2.5" strokeLinecap="round" />
          {/* Hanging / L-sit athlete */}
          <circle cx="32" cy="21" r="4" fill={accent} stroke={bone} strokeWidth="1.5" />
          <path d="M22 12 L25 26 L39 26 L42 12" fill="none" stroke={bone} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M28 26 L36 26 L35 39 L29 39 Z" fill={accent} />
          {/* L-sit legs */}
          <path d="M29 39 L21 48 M35 39 L43 48" stroke={bone} strokeWidth="3" strokeLinecap="round" />
        </g>
      );

    case 'fat_loss':
      return (
        <g>
          {/* Kinetic flame + shrinking arrow */}
          <path
            d="M32 9 C38 18 46 24 46 35 C46 45 39.5 52 32 52 C24.5 52 18 45 18 35 C18 28 22 23 25 20 C25 25 28 27 29 24 C30 19 30 14 32 9 Z"
            fill={accent}
          />
          <path
            d="M32 24 C35 29 39 32 39 38 C39 43 36 47 32 47 C28 47 25 43 25 38 C25 34 28 31 32 24 Z"
            fill="#FDE047"
            opacity="0.9"
          />
          {/* Downward cut trend arrow */}
          <path d="M44 12 L52 20 M52 14 L52 20 L46 20" fill="none" stroke={sec} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );

    case 'muscle_building':
      return (
        <g>
          {/* Heavy Olympic dumbbell + upward gain chevron */}
          <rect x="13" y="29" width="38" height="6" rx="2" fill={bone} />
          <rect x="11" y="19" width="7" height="26" rx="2.5" fill={accent} stroke="#7C2D12" strokeWidth="1" />
          <rect x="46" y="19" width="7" height="26" rx="2.5" fill={accent} stroke="#7C2D12" strokeWidth="1" />
          <rect x="6" y="23" width="5" height="18" rx="1.5" fill={sec} />
          <rect x="53" y="23" width="5" height="18" rx="1.5" fill={sec} />
          {/* Progressive overload arrow */}
          <path d="M26 19 L32 12 L38 19" fill="none" stroke={accent} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M26 49 L32 54 L38 49" fill="none" stroke={sec} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.65" />
        </g>
      );

    case 'stretching_mobility':
      return (
        <g>
          {/* Overhead crescent mobility stretch */}
          <circle cx="30" cy="18" r="4" fill={bone} />
          <path d="M28 23 Q22 33 25 46 L18 53" fill="none" stroke={bone} strokeWidth="3" strokeLinecap="round" />
          <path d="M25 46 L39 46 L42 53" fill="none" stroke={bone} strokeWidth="3" strokeLinecap="round" />
          <path d="M28 24 Q34 11 45 14" fill="none" stroke={accent} strokeWidth="3.2" strokeLinecap="round" />
          {/* Range-of-motion arc */}
          <path d="M16 14 A22 22 0 0 1 50 28" fill="none" stroke={sec} strokeWidth="2" strokeDasharray="3 3" strokeLinecap="round" />
        </g>
      );
  }
}

export interface WorkoutCategoryIconProps {
  categoryId: WorkoutCategoryId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  active?: boolean;
  animated?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<WorkoutCategoryIconProps['size']>, string> = {
  xs: 'w-7 h-7 rounded-lg',
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-11 h-11 rounded-xl',
  lg: 'w-14 h-14 rounded-2xl',
};

function getCategoryMotionClass(id: WorkoutCategoryId): string {
  switch (id) {
    case 'muscle_building':
      return 'mm-anim-press';
    case 'calisthenics':
      return 'mm-anim-pull';
    case 'cardio':
    case 'full_body':
      return 'mm-anim-swing';
    case 'stretching_mobility':
      return 'mm-anim-band';
    case 'fat_loss':
      return 'mm-anim-muscle';
    default:
      return 'mm-anim-muscle';
  }
}

export const WorkoutCategoryIcon = memo(function WorkoutCategoryIcon({
  categoryId,
  size = 'md',
  active = false,
  animated = true,
  className = '',
}: WorkoutCategoryIconProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || !animated || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) setInView(e.isIntersecting);
      },
      { rootMargin: '60px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [animated]);

  const meta =
    WORKOUT_CATEGORY_LIST.find((c) => c.id === categoryId) || WORKOUT_CATEGORY_LIST[0];
  const motionClass = animated ? getCategoryMotionClass(meta.id) : '';

  return (
    <div
      ref={ref}
      data-category-icon={meta.id}
      data-animated={animated && inView ? 'true' : 'false'}
      className={`${SIZE_CLASSES[size]} shrink-0 flex items-center justify-center overflow-hidden border transition-colors ${
        active
          ? 'bg-[#1C140E] border-orange-500 shadow-[0_0_0_2px_rgba(249,115,22,0.22)]'
          : 'bg-[#0E1217] border-[#262D38]'
      } ${!inView ? 'mm-paused' : ''} ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full" role="img" aria-label={meta.label}>
        <defs>
          <radialGradient id={`cat-glow-${meta.id}`} cx="50%" cy="38%" r="60%">
            <stop offset="0%" stopColor={meta.accentHex} stopOpacity={active ? '0.28' : '0.16'} />
            <stop offset="100%" stopColor="#0E1217" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="64" height="64" fill={`url(#cat-glow-${meta.id})`} />
        <g className={motionClass}>
          <CategoryArtwork id={meta.id} accent={meta.accentHex} />
        </g>
      </svg>
    </div>
  );
});
