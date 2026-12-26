import {
  BodyMeasurement,
  DatabaseState,
  Exercise,
  ProgressPhoto,
  SubMuscleId,
  WorkoutSession,
} from '../types/fitness';
import { EXERCISES, getExerciseById } from '../data/exercises';
import {
  ISOLATED_MUSCLE_CATALOG,
  IsolatedMuscleId,
  getIsolatedExerciseMuscles,
} from './isolatedMuscleData';
import { computeSubMuscleRecoveryMap } from './muscleIntelligence';
import { estimate1RM, todayISO } from './science';

/**
 * Unified Progressive Muscle Visualization & Exercise-Wise Development Engine
 *
 * Scientific Safeguards:
 * 1. Zero fabricated muscle activation percentages.
 * 2. Strength progression and muscle size measurements are tracked independently.
 *    Never infer muscle growth from increased lifting weight.
 * 3. Hypertrophy occurs across a wide range of rep ranges; never claim curls
 *    exclusively create shape or presses exclusively create size.
 * 4. Clearly distinguishes ACTUAL MEASURED RESULTS from AI / formula estimates
 *    and ILLUSTRATIVE PROJECTIONS.
 * 5. Never auto-increases weight when technique or recovery is inadequate.
 */

export type ProgressionStageId = 'start' | 'w1' | 'w2' | 'w4' | 'w8' | 'w12' | 'w24';

export interface ProgressionStageMeta {
  id: ProgressionStageId;
  shortLabel: string;
  label: string;
  weekNumber: number;
  dayStart: number;
  dayEnd: number;
  /** Illustrative SVG morphology scalars ONLY — NEVER presented as actual predicted size! */
  illustrativeThicknessScale: number;
  illustrativeStrokeWidth: number;
  illustrativeFiberOpacity: number;
  illustrativeLoadRatio: number;
  phaseSummary: string;
}

export const PROGRESSION_STAGES: ProgressionStageMeta[] = [
  {
    id: 'start',
    shortLabel: 'Start',
    label: 'Starting Baseline',
    weekNumber: 0,
    dayStart: 0,
    dayEnd: 1,
    illustrativeThicknessScale: 1.0,
    illustrativeStrokeWidth: 0.9,
    illustrativeFiberOpacity: 0.14,
    illustrativeLoadRatio: 0.35,
    phaseSummary: 'Baseline posture, movement learning, and initial recorded measurements.',
  },
  {
    id: 'w1',
    shortLabel: 'Wk 1',
    label: 'Week 1',
    weekNumber: 1,
    dayStart: 1,
    dayEnd: 7,
    illustrativeThicknessScale: 1.015,
    illustrativeStrokeWidth: 1.0,
    illustrativeFiberOpacity: 0.18,
    illustrativeLoadRatio: 0.42,
    phaseSummary: 'Early neural coordination and establishing clean rep execution.',
  },
  {
    id: 'w2',
    shortLabel: 'Wk 2',
    label: 'Week 2',
    weekNumber: 2,
    dayStart: 8,
    dayEnd: 17,
    illustrativeThicknessScale: 1.03,
    illustrativeStrokeWidth: 1.15,
    illustrativeFiberOpacity: 0.24,
    illustrativeLoadRatio: 0.5,
    phaseSummary: 'Movement efficiency improves; early fatigue tolerance stabilizes.',
  },
  {
    id: 'w4',
    shortLabel: 'Wk 4',
    label: 'Week 4',
    weekNumber: 4,
    dayStart: 18,
    dayEnd: 35,
    illustrativeThicknessScale: 1.055,
    illustrativeStrokeWidth: 1.35,
    illustrativeFiberOpacity: 0.34,
    illustrativeLoadRatio: 0.62,
    phaseSummary: 'Consistent mechanical tension accumulates; check tape & photo baselines.',
  },
  {
    id: 'w8',
    shortLabel: 'Wk 8',
    label: 'Week 8',
    weekNumber: 8,
    dayStart: 36,
    dayEnd: 63,
    illustrativeThicknessScale: 1.09,
    illustrativeStrokeWidth: 1.55,
    illustrativeFiberOpacity: 0.46,
    illustrativeLoadRatio: 0.74,
    phaseSummary: 'Structural adaptation period; measurable changes vary by nutrition, sleep & genetics.',
  },
  {
    id: 'w12',
    shortLabel: 'Wk 12',
    label: 'Week 12',
    weekNumber: 12,
    dayStart: 64,
    dayEnd: 112,
    illustrativeThicknessScale: 1.13,
    illustrativeStrokeWidth: 1.8,
    illustrativeFiberOpacity: 0.58,
    illustrativeLoadRatio: 0.86,
    phaseSummary: 'Full training block checkpoint: compare real photos, tape & strength logs side by side.',
  },
  {
    id: 'w24',
    shortLabel: 'Wk 24',
    label: 'Week 24',
    weekNumber: 24,
    dayStart: 113,
    dayEnd: 9999,
    illustrativeThicknessScale: 1.175,
    illustrativeStrokeWidth: 2.05,
    illustrativeFiberOpacity: 0.72,
    illustrativeLoadRatio: 1.0,
    phaseSummary: 'Long-term consistency checkpoint: evaluate balanced proportions across all muscle groups.',
  },
];

export const ILLUSTRATIVE_PROJECTION_DISCLOSURE =
  'Illustrative projection — not an actual prediction or measured result.';

export const SCIENTIFIC_SHAPE_DISCLOSURE =
  'Visible muscle shape and definition depend on genetics, tendon/muscle insertions, training consistency, nutrition, and body-fat levels — not solely on exercise selection.';

export const HYPERTROPHY_SCIENCE_NOTE =
  'Muscle hypertrophy occurs across many rep ranges when sets are taken close to fatigue with clean technique. Strength increases and muscle size must be tracked independently.';

export type MeasurementFieldKey =
  | 'armsCm'
  | 'forearmsCm'
  | 'chestCm'
  | 'shouldersCm'
  | 'waistCm'
  | 'hipsCm'
  | 'glutesCm'
  | 'thighsCm'
  | 'calvesCm'
  | 'neckCm';

export interface MuscleExtendedMeta {
  location: string;
  measurementField: MeasurementFieldKey;
  measurementLabel: string;
  subMuscleKey: SubMuscleId;
  weeklyTargetSets: number;
  balancedNote: string;
}

export const MUSCLE_EXTENDED_META: Record<IsolatedMuscleId, MuscleExtendedMeta> = {
  pectoralis_major_clavicular: {
    location: 'Upper front chest below the collarbone (clavicle)',
    measurementField: 'chestCm',
    measurementLabel: 'Chest Circumference',
    subMuscleKey: 'Upper Chest',
    weeklyTargetSets: 8,
    balancedNote: 'Balance flat and 30° incline pressing to load upper and mid chest fibers evenly.',
  },
  pectoralis_major_sternal: {
    location: 'Central front chest across the sternum',
    measurementField: 'chestCm',
    measurementLabel: 'Chest Circumference',
    subMuscleKey: 'Middle Chest',
    weeklyTargetSets: 10,
    balancedNote: 'Pair chest pressing with horizontal rowing to keep shoulder blades balanced.',
  },
  pectoralis_major_costal: {
    location: 'Lower outer margin of the chest wall',
    measurementField: 'chestCm',
    measurementLabel: 'Chest Circumference',
    subMuscleKey: 'Lower Chest',
    weeklyTargetSets: 6,
    balancedNote: 'Controlled dips and flat presses both contribute tension across lower chest fibers.',
  },
  anterior_deltoid: {
    location: 'Front cap of the shoulder joint',
    measurementField: 'shouldersCm',
    measurementLabel: 'Shoulder Circumference',
    subMuscleKey: 'Front Deltoids',
    weeklyTargetSets: 8,
    balancedNote: 'Already heavily loaded in bench and incline presses; pair with rear delt work.',
  },
  lateral_deltoid: {
    location: 'Outer side cap of the shoulder',
    measurementField: 'shouldersCm',
    measurementLabel: 'Shoulder Circumference',
    subMuscleKey: 'Side Deltoids',
    weeklyTargetSets: 10,
    balancedNote: 'Direct lateral raises complement overhead pressing for balanced shoulder width.',
  },
  posterior_deltoid: {
    location: 'Back side of the shoulder blade edge',
    measurementField: 'shouldersCm',
    measurementLabel: 'Shoulder Circumference',
    subMuscleKey: 'Rear Deltoids',
    weeklyTargetSets: 8,
    balancedNote: 'Supports shoulder posture and offsets heavy chest and front-delt pressing.',
  },
  biceps_brachii: {
    location: 'Front of the upper arm between shoulder and elbow',
    measurementField: 'armsCm',
    measurementLabel: 'Upper Arm Circumference',
    subMuscleKey: 'Biceps',
    weeklyTargetSets: 10,
    balancedNote: 'Both vertical/horizontal pulling and direct curls train elbow flexion across rep ranges.',
  },
  brachialis: {
    location: 'Deep front-outer upper arm directly beneath the biceps',
    measurementField: 'armsCm',
    measurementLabel: 'Upper Arm Circumference',
    subMuscleKey: 'Biceps',
    weeklyTargetSets: 6,
    balancedNote: 'Loaded strongly with neutral-grip hammer curls and pulling variations.',
  },
  triceps_brachii: {
    location: 'Back of the upper arm from shoulder to elbow',
    measurementField: 'armsCm',
    measurementLabel: 'Upper Arm Circumference',
    subMuscleKey: 'Triceps',
    weeklyTargetSets: 10,
    balancedNote: 'Pair overhead extensions with pushdowns and pressing for full three-head coverage.',
  },
  brachioradialis: {
    location: 'Thumb-side outer ridge of the upper forearm',
    measurementField: 'forearmsCm',
    measurementLabel: 'Forearm Circumference',
    subMuscleKey: 'Forearms',
    weeklyTargetSets: 6,
    balancedNote: 'Develops alongside neutral-grip curls, rows, and loaded carries.',
  },
  wrist_flexors: {
    location: 'Inner palm-side compartment of the forearm',
    measurementField: 'forearmsCm',
    measurementLabel: 'Forearm Circumference',
    subMuscleKey: 'Forearms',
    weeklyTargetSets: 6,
    balancedNote: 'Grip-demanding rows, deadlifts, and carries steadily build flexor endurance.',
  },
  wrist_extensors: {
    location: 'Back outer surface of the forearm',
    measurementField: 'forearmsCm',
    measurementLabel: 'Forearm Circumference',
    subMuscleKey: 'Forearms',
    weeklyTargetSets: 4,
    balancedNote: 'Stabilizes the wrist during curls, raises, and overhead pressing.',
  },
  trapezius_upper: {
    location: 'Upper neck-to-shoulder ridge across top of torso',
    measurementField: 'neckCm',
    measurementLabel: 'Neck / Collar Reference',
    subMuscleKey: 'Traps',
    weeklyTargetSets: 6,
    balancedNote: 'Heavy carries and deadlifts strongly load the upper trapezius.',
  },
  trapezius_mid_lower: {
    location: 'Central diamond area of the upper-mid back',
    measurementField: 'chestCm',
    measurementLabel: 'Torso Circumference',
    subMuscleKey: 'Traps',
    weeklyTargetSets: 8,
    balancedNote: 'Rowing with full scapular retraction supports upright posture and pulling strength.',
  },
  rhomboids: {
    location: 'Deep mid-upper back between the shoulder blades',
    measurementField: 'chestCm',
    measurementLabel: 'Torso Circumference',
    subMuscleKey: 'Back',
    weeklyTargetSets: 8,
    balancedNote: 'Chest-supported rows and face pulls directly challenge scapular retraction.',
  },
  teres_major: {
    location: 'Upper outer back bordering the armpit and shoulder blade',
    measurementField: 'chestCm',
    measurementLabel: 'Torso Circumference',
    subMuscleKey: 'Lats',
    weeklyTargetSets: 6,
    balancedNote: 'Trains alongside the lats in pull-ups, pulldowns, and single-arm rows.',
  },
  latissimus_dorsi: {
    location: 'Broad wing-shaped muscle spanning mid-to-lower back sides',
    measurementField: 'chestCm',
    measurementLabel: 'Torso Circumference',
    subMuscleKey: 'Lats',
    weeklyTargetSets: 12,
    balancedNote: 'Combine vertical pulls (pulldowns/pull-ups) with horizontal rows for balanced back development.',
  },
  erector_spinae: {
    location: 'Two vertical muscular columns flanking the spine',
    measurementField: 'waistCm',
    measurementLabel: 'Waist / Trunk Reference',
    subMuscleKey: 'Lower Back',
    weeklyTargetSets: 6,
    balancedNote: 'Respect fatigue from deadlifts and squats; allow sufficient spinal recovery days.',
  },
  rectus_abdominis: {
    location: 'Front central abdominal wall from ribs to pelvis',
    measurementField: 'waistCm',
    measurementLabel: 'Waist Circumference',
    subMuscleKey: 'Abs',
    weeklyTargetSets: 8,
    balancedNote: 'Combine anti-extension bracing (planks) with controlled flexion (crunches/leg raises).',
  },
  obliques: {
    location: 'Side abdominal walls bordering the waist',
    measurementField: 'waistCm',
    measurementLabel: 'Waist Circumference',
    subMuscleKey: 'Obliques',
    weeklyTargetSets: 6,
    balancedNote: 'Trained effectively by carries, planks, and unilateral exercises.',
  },
  quadriceps: {
    location: 'Front four-headed thigh compartment above the knee',
    measurementField: 'thighsCm',
    measurementLabel: 'Thigh Circumference',
    subMuscleKey: 'Quadriceps',
    weeklyTargetSets: 12,
    balancedNote: 'Pair knee-dominant squats/presses with hip-hinge work to keep knee joints balanced.',
  },
  adductors: {
    location: 'Inner compartment of the upper thigh',
    measurementField: 'thighsCm',
    measurementLabel: 'Thigh Circumference',
    subMuscleKey: 'Quadriceps',
    weeklyTargetSets: 6,
    balancedNote: 'Deep full-range squats and lunges naturally recruit the inner thighs.',
  },
  gluteus_maximus: {
    location: 'Main posterior hip muscle forming the buttocks',
    measurementField: 'glutesCm',
    measurementLabel: 'Glute / Hip Circumference',
    subMuscleKey: 'Glutes',
    weeklyTargetSets: 10,
    balancedNote: 'Combine squats/lunges with hip hinges (RDL) and hip thrusts for complete coverage.',
  },
  gluteus_medius: {
    location: 'Upper outer side of the hip stabilizing the pelvis',
    measurementField: 'hipsCm',
    measurementLabel: 'Hip Circumference',
    subMuscleKey: 'Glutes',
    weeklyTargetSets: 6,
    balancedNote: 'Single-leg movements like split squats and walking lunges strongly train hip stability.',
  },
  hamstrings: {
    location: 'Back compartment of the thigh from pelvis to knee',
    measurementField: 'thighsCm',
    measurementLabel: 'Thigh Circumference',
    subMuscleKey: 'Hamstrings',
    weeklyTargetSets: 10,
    balancedNote: 'Include both a hip hinge (RDL) and a knee flexion movement (leg curl) across the week.',
  },
  gastrocnemius: {
    location: 'Upper superficial two-headed back of the lower leg',
    measurementField: 'calvesCm',
    measurementLabel: 'Calf Circumference',
    subMuscleKey: 'Calves',
    weeklyTargetSets: 8,
    balancedNote: 'Use controlled bottom stretch pauses rather than bouncing off the Achilles tendon.',
  },
  soleus: {
    location: 'Deeper lower-leg muscle sitting beneath and beside gastrocnemius',
    measurementField: 'calvesCm',
    measurementLabel: 'Calf Circumference',
    subMuscleKey: 'Calves',
    weeklyTargetSets: 6,
    balancedNote: 'Responds steadily to controlled, higher-rep plantarflexion and incline walking.',
  },
  tibialis_anterior: {
    location: 'Front outer surface along the shinbone',
    measurementField: 'calvesCm',
    measurementLabel: 'Calf / Lower Leg Reference',
    subMuscleKey: 'Calves',
    weeklyTargetSets: 4,
    balancedNote: 'Supports ankle stability during walking, running, squats, and lunges.',
  },
};

export interface ExerciseDevelopmentNarrative {
  exercise: Exercise;
  primaryMuscles: { id: IsolatedMuscleId; name: string; scientificName: string; location: string; functionText: string; roleNote: string }[];
  secondaryMuscles: { id: IsolatedMuscleId; name: string; scientificName: string; location: string; functionText: string; roleNote: string }[];
  stabilizingMuscles: { id: IsolatedMuscleId; name: string; scientificName: string; location: string; functionText: string; roleNote: string }[];
  primaryMeasurementField: MeasurementFieldKey;
  primaryMeasurementLabel: string;
  howItDevelops: string;
}

export function getExerciseMuscleNarrative(exercise: Exercise): ExerciseDevelopmentNarrative {
  const iso = getIsolatedExerciseMuscles(exercise);
  const toDetail = (id: IsolatedMuscleId, fallbackRole: string) => {
    const spec = ISOLATED_MUSCLE_CATALOG[id];
    const ext = MUSCLE_EXTENDED_META[id];
    return {
      id,
      name: spec.name,
      scientificName: spec.scientificName,
      location: ext.location,
      functionText: spec.functionText,
      roleNote: iso.roleNotes[id] || fallbackRole,
    };
  };

  const primaryMuscles = iso.primary.map((id) => toDetail(id, 'Primary mover performing the main joint action.'));
  const secondaryMuscles = iso.secondary.map((id) => toDetail(id, 'Assisting muscle sharing load during the movement.'));
  const stabilizingMuscles = iso.stabilizing.map((id) => toDetail(id, 'Stabilizer maintaining joint alignment and posture.'));

  const primaryLead = primaryMuscles[0];
  const extLead = primaryLead ? MUSCLE_EXTENDED_META[primaryLead.id] : MUSCLE_EXTENDED_META.pectoralis_major_sternal;

  const primaryNames = primaryMuscles.map((m) => m.name).join(', ');
  const secondaryNames = secondaryMuscles.map((m) => m.name).join(', ');
  const howItDevelops = primaryNames
    ? `${exercise.name} primarily loads ${primaryNames}${secondaryNames ? `, with assisting demand on ${secondaryNames}` : ''}. Consistent progressive overload with controlled tempo (${exercise.tempo}) builds mechanical tension across the target fibers. Hypertrophy occurs across different rep ranges when effort stays high and recovery is respected.`
    : `${exercise.name} trains general movement capacity and conditioning.`;

  return {
    exercise,
    primaryMuscles,
    secondaryMuscles,
    stabilizingMuscles,
    primaryMeasurementField: extLead.measurementField,
    primaryMeasurementLabel: extLead.measurementLabel,
    howItDevelops,
  };
}

// ---------------------------------------------------------------------------
// 1. STRENGTH PROGRESSION (Independent from muscle size!)
// ---------------------------------------------------------------------------

export interface StrengthPoint {
  date: string;
  maxWeightKg: number;
  est1RMKg: number;
  volumeKg: number;
  totalSets: number;
  totalReps: number;
  bestRepsAtTopWeight: number;
}

export interface ExerciseStrengthProgression {
  exerciseId: string;
  points: StrengthPoint[];
  totalSessions: number;
  firstLoggedDate: string | null;
  latestLoggedDate: string | null;
  currentMaxWeightKg: number;
  previousMaxWeightKg: number;
  currentEst1RMKg: number;
  previousEst1RMKg: number;
  currentVolumeKg: number;
  previousVolumeKg: number;
  prWeightKg: number;
  prEst1RMKg: number;
  prDate: string | null;
  weeklyWeightDeltaKg: number;
  weeklyVolumeDeltaPct: number | null;
  monthlyEst1RMDeltaKg: number;
  est1RMLabel: 'Estimate (Epley formula)';
}

export function computeExerciseStrengthProgression(
  sessions: WorkoutSession[],
  exerciseId: string
): ExerciseStrengthProgression {
  const points: StrengthPoint[] = [];

  const sorted = sessions
    .slice()
    .sort((a, b) => new Date(a.finishedAt).getTime() - new Date(b.finishedAt).getTime());

  for (const s of sorted) {
    const entry = s.exercises.find((e) => e.exerciseId === exerciseId);
    if (!entry) continue;
    const valid = entry.sets.filter((st) => st.completed && !st.isWarmup && st.reps > 0);
    if (valid.length === 0) continue;

    const maxWeightKg = Math.max(...valid.map((st) => st.weightKg || 0));
    const est1RMKg = Math.max(...valid.map((st) => estimate1RM(st.weightKg || 0, st.reps)));
    const volumeKg = Math.round(valid.reduce((sum, st) => sum + (st.weightKg || 0) * st.reps, 0));
    const totalReps = valid.reduce((sum, st) => sum + st.reps, 0);
    const bestRepsAtTopWeight = Math.max(
      ...valid.filter((st) => (st.weightKg || 0) === maxWeightKg).map((st) => st.reps)
    );

    points.push({
      date: s.finishedAt.slice(0, 10),
      maxWeightKg,
      est1RMKg: Math.round(est1RMKg * 10) / 10,
      volumeKg,
      totalSets: valid.length,
      totalReps,
      bestRepsAtTopWeight,
    });
  }

  const latest = points[points.length - 1] || null;
  const previous = points.length >= 2 ? points[points.length - 2] : null;

  let prWeightKg = 0;
  let prEst1RMKg = 0;
  let prDate: string | null = null;
  for (const p of points) {
    if (p.maxWeightKg > prWeightKg) prWeightKg = p.maxWeightKg;
    if (p.est1RMKg >= prEst1RMKg) {
      prEst1RMKg = p.est1RMKg;
      prDate = p.date;
    }
  }

  const nowMs = Date.now();
  const last7 = points.filter((p) => nowMs - new Date(p.date).getTime() <= 7 * 86400_000);
  const prev7 = points.filter((p) => {
    const age = nowMs - new Date(p.date).getTime();
    return age > 7 * 86400_000 && age <= 14 * 86400_000;
  });

  const last7Vol = last7.reduce((sum, p) => sum + p.volumeKg, 0);
  const prev7Vol = prev7.reduce((sum, p) => sum + p.volumeKg, 0);
  const last7Max = last7.length ? Math.max(...last7.map((p) => p.maxWeightKg)) : 0;
  const prev7Max = prev7.length ? Math.max(...prev7.map((p) => p.maxWeightKg)) : 0;

  const last30 = points.filter((p) => nowMs - new Date(p.date).getTime() <= 30 * 86400_000);
  const monthlyEst1RMDeltaKg =
    last30.length >= 2 ? Math.round((last30[last30.length - 1].est1RMKg - last30[0].est1RMKg) * 10) / 10 : 0;

  return {
    exerciseId,
    points,
    totalSessions: points.length,
    firstLoggedDate: points[0]?.date || null,
    latestLoggedDate: latest?.date || null,
    currentMaxWeightKg: latest?.maxWeightKg || 0,
    previousMaxWeightKg: previous?.maxWeightKg || 0,
    currentEst1RMKg: latest?.est1RMKg || 0,
    previousEst1RMKg: previous?.est1RMKg || 0,
    currentVolumeKg: latest?.volumeKg || 0,
    previousVolumeKg: previous?.volumeKg || 0,
    prWeightKg,
    prEst1RMKg,
    prDate,
    weeklyWeightDeltaKg: prev7Max > 0 && last7Max > 0 ? Math.round((last7Max - prev7Max) * 10) / 10 : 0,
    weeklyVolumeDeltaPct: prev7Vol > 0 ? Math.round(((last7Vol - prev7Vol) / prev7Vol) * 100) : null,
    monthlyEst1RMDeltaKg,
    est1RMLabel: 'Estimate (Epley formula)',
  };
}

// ---------------------------------------------------------------------------
// 2. MUSCLE SIZE PROGRESSION (Circumference ONLY — never inferred from weight!)
// ---------------------------------------------------------------------------

export interface MeasurementPoint {
  date: string;
  valueCm: number;
}

export interface MuscleSizeProgression {
  field: MeasurementFieldKey;
  label: string;
  points: MeasurementPoint[];
  firstCm: number | null;
  firstDate: string | null;
  previousCm: number | null;
  currentCm: number | null;
  currentDate: string | null;
  totalDeltaCm: number | null;
  weeklyDeltaCm: number | null;
  monthlyDeltaCm: number | null;
  sourceLabel: 'Measured tape input';
  note: string;
}

export function computeMuscleSizeProgression(
  measurements: BodyMeasurement[],
  field: MeasurementFieldKey,
  label: string
): MuscleSizeProgression {
  const points: MeasurementPoint[] = measurements
    .filter((m) => typeof m[field] === 'number' && Number.isFinite(m[field]) && (m[field] as number) > 0)
    .map((m) => ({ date: m.date, valueCm: Number((m[field] as number).toFixed(1)) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const first = points[0] || null;
  const latest = points[points.length - 1] || null;
  const previous = points.length >= 2 ? points[points.length - 2] : null;

  const nowMs = Date.now();
  const last7 = points.filter((p) => nowMs - new Date(p.date).getTime() <= 7 * 86400_000);
  const last30 = points.filter((p) => nowMs - new Date(p.date).getTime() <= 30 * 86400_000);

  return {
    field,
    label,
    points,
    firstCm: first?.valueCm ?? null,
    firstDate: first?.date ?? null,
    previousCm: previous?.valueCm ?? null,
    currentCm: latest?.valueCm ?? null,
    currentDate: latest?.date ?? null,
    totalDeltaCm: first && latest && points.length >= 2 ? Number((latest.valueCm - first.valueCm).toFixed(1)) : null,
    weeklyDeltaCm:
      last7.length >= 2 ? Number((last7[last7.length - 1].valueCm - last7[0].valueCm).toFixed(1)) : null,
    monthlyDeltaCm:
      last30.length >= 2 ? Number((last30[last30.length - 1].valueCm - last30[0].valueCm).toFixed(1)) : null,
    sourceLabel: 'Measured tape input',
    note:
      points.length === 0
        ? `No ${label.toLowerCase()} measurements recorded yet. Strength increases are never treated as proof of muscle size growth.`
        : points.length === 1
        ? `Baseline ${label.toLowerCase()} saved. Record future checks under consistent morning conditions to track true size trends.`
        : `Tracked directly from ${points.length} tape measurements — completely independent of lifting weight.`,
  };
}

// ---------------------------------------------------------------------------
// 3. MUSCLE BALANCE & DEVELOPMENT / SHAPE ANALYSIS
// ---------------------------------------------------------------------------

export interface MuscleBalanceItem {
  muscleId: IsolatedMuscleId;
  name: string;
  scientificName: string;
  weeklyEffectiveSets: number;
  weeklyTargetSets: number;
  status: 'balanced' | 'undertrained' | 'untrained' | 'high_volume';
  recommendedExerciseIds: string[];
}

export function computeMuscleBalanceAnalysis(db: DatabaseState): {
  items: MuscleBalanceItem[];
  underdeveloped: MuscleBalanceItem[];
  balancedCount: number;
  shapeDisclosure: string;
} {
  const cutoffMs = Date.now() - 7 * 86400_000;
  const setCounts: Partial<Record<IsolatedMuscleId, number>> = {};

  for (const s of db.workoutSessions) {
    if (new Date(s.finishedAt).getTime() < cutoffMs) continue;
    for (const logged of s.exercises) {
      const ex = getExerciseById(logged.exerciseId);
      if (!ex) continue;
      const workingSets = logged.sets.filter((st) => st.completed && !st.isWarmup).length;
      if (workingSets === 0) continue;
      const iso = getIsolatedExerciseMuscles(ex);
      for (const id of iso.primary) setCounts[id] = (setCounts[id] || 0) + workingSets;
      for (const id of iso.secondary) setCounts[id] = (setCounts[id] || 0) + workingSets * 0.5;
    }
  }

  const allIds = Object.keys(ISOLATED_MUSCLE_CATALOG) as IsolatedMuscleId[];
  const items: MuscleBalanceItem[] = allIds.map((muscleId) => {
    const spec = ISOLATED_MUSCLE_CATALOG[muscleId];
    const ext = MUSCLE_EXTENDED_META[muscleId];
    const effSets = Math.round((setCounts[muscleId] || 0) * 10) / 10;
    const status: MuscleBalanceItem['status'] =
      effSets === 0
        ? 'untrained'
        : effSets < ext.weeklyTargetSets * 0.6
        ? 'undertrained'
        : effSets > ext.weeklyTargetSets * 1.6
        ? 'high_volume'
        : 'balanced';

    const recommendedExerciseIds = EXERCISES.filter((ex) =>
      getIsolatedExerciseMuscles(ex).primary.includes(muscleId)
    )
      .slice(0, 3)
      .map((ex) => ex.id);

    return {
      muscleId,
      name: spec.name,
      scientificName: spec.scientificName,
      weeklyEffectiveSets: effSets,
      weeklyTargetSets: ext.weeklyTargetSets,
      status,
      recommendedExerciseIds,
    };
  });

  const underdeveloped = items
    .filter((i) => i.status === 'untrained' || i.status === 'undertrained')
    .sort((a, b) => a.weeklyEffectiveSets / a.weeklyTargetSets - b.weeklyEffectiveSets / b.weeklyTargetSets);

  return {
    items,
    underdeveloped,
    balancedCount: items.filter((i) => i.status === 'balanced').length,
    shapeDisclosure: SCIENTIFIC_SHAPE_DISCLOSURE,
  };
}

// ---------------------------------------------------------------------------
// 4. PROGRESSIVE TIMELINE SNAPSHOTS (Start -> W1 -> W2 -> W4 -> W8 -> W12 -> W24)
// ---------------------------------------------------------------------------

export interface TimelineStageSnapshot {
  stage: ProgressionStageMeta;
  hasActualData: boolean;
  dataKind: 'actual' | 'illustrative_only';
  windowLabel: string;
  actualStrengthPoint: StrengthPoint | null;
  actualMeasurementCm: number | null;
  actualPhoto: ProgressPhoto | null;
}

export function buildExerciseTimelineSnapshots(
  db: DatabaseState,
  exerciseId: string
): {
  snapshots: TimelineStageSnapshot[];
  originDate: string | null;
  currentStageId: ProgressionStageId;
  measurementLabel: string;
} {
  const ex = getExerciseById(exerciseId) || EXERCISES[0];
  const narrative = getExerciseMuscleNarrative(ex);
  const strength = computeExerciseStrengthProgression(db.workoutSessions, ex.id);
  const size = computeMuscleSizeProgression(
    db.bodyMeasurements,
    narrative.primaryMeasurementField,
    narrative.primaryMeasurementLabel
  );

  // Use earliest date from exercise logs, measurements, or photos
  const candidateDates: string[] = [];
  if (strength.firstLoggedDate) candidateDates.push(strength.firstLoggedDate);
  if (size.firstDate) candidateDates.push(size.firstDate);
  const photosSorted = db.progressPhotos.slice().sort((a, b) => a.date.localeCompare(b.date));
  if (photosSorted[0]?.date) candidateDates.push(photosSorted[0].date);
  candidateDates.sort();

  const originDate = candidateDates[0] || null;
  const originMs = originDate ? new Date(originDate).getTime() : null;

  const daysSinceOrigin = (isoDate: string): number => {
    if (originMs === null) return 0;
    return Math.max(0, Math.round((new Date(isoDate).getTime() - originMs) / 86400_000));
  };

  const todayDays = originMs !== null ? daysSinceOrigin(todayISO()) : 0;

  let currentStageId: ProgressionStageId = 'start';
  for (const st of PROGRESSION_STAGES) {
    if (todayDays >= st.dayStart && todayDays <= st.dayEnd) {
      currentStageId = st.id;
      break;
    }
  }

  const snapshots: TimelineStageSnapshot[] = PROGRESSION_STAGES.map((stage) => {
    const matchedStrength = strength.points.filter((p) => {
      const d = daysSinceOrigin(p.date);
      return stage.id === 'start' ? d <= 1 : d >= stage.dayStart && d <= stage.dayEnd;
    });
    const matchedSize = size.points.filter((p) => {
      const d = daysSinceOrigin(p.date);
      return stage.id === 'start' ? d <= 1 : d >= stage.dayStart && d <= stage.dayEnd;
    });
    const matchedPhotos = photosSorted.filter((p) => {
      const d = daysSinceOrigin(p.date);
      return stage.id === 'start' ? d <= 1 : d >= stage.dayStart && d <= stage.dayEnd;
    });

    const actualStrengthPoint = matchedStrength[matchedStrength.length - 1] || null;
    const actualMeasurementCm = matchedSize[matchedSize.length - 1]?.valueCm ?? null;
    const actualPhoto = matchedPhotos[matchedPhotos.length - 1] || null;
    const hasActualData = Boolean(actualStrengthPoint || actualMeasurementCm !== null || actualPhoto);

    return {
      stage,
      hasActualData,
      dataKind: hasActualData ? 'actual' : 'illustrative_only',
      windowLabel:
        stage.id === 'start'
          ? 'Day 0–1'
          : stage.id === 'w24'
          ? 'Day 113+'
          : `Day ${stage.dayStart}–${stage.dayEnd}`,
      actualStrengthPoint,
      actualMeasurementCm,
      actualPhoto,
    };
  });

  return {
    snapshots,
    originDate,
    currentStageId,
    measurementLabel: narrative.primaryMeasurementLabel,
  };
}

// ---------------------------------------------------------------------------
// 5. WEEKLY EXERCISE DEVELOPMENT REPORT
// ---------------------------------------------------------------------------

export interface WeeklyExerciseReport {
  exerciseId: string;
  exerciseName: string;
  currentWeekSessions: number;
  prevWeekSessions: number;
  currentWeekVolumeKg: number;
  prevWeekVolumeKg: number;
  volumeDeltaPct: number | null;
  currentWeekTopWeightKg: number;
  prevWeekTopWeightKg: number;
  weightDeltaKg: number;
  currentWeekEst1RMKg: number;
  prevWeekEst1RMKg: number;
  measurementLabel: string;
  currentMeasurementCm: number | null;
  previousMeasurementCm: number | null;
  measurementDeltaCm: number | null;
  recentPhotosCount: number;
  painReportedRecently: boolean;
  techniqueUncleanRecently: boolean;
  recoveryStatus: string;
  nextWeekTargetSummary: string;
  safetyHoldActive: boolean;
}

export function buildWeeklyExerciseReport(db: DatabaseState, exerciseId: string): WeeklyExerciseReport {
  const ex = getExerciseById(exerciseId) || EXERCISES[0];
  const narrative = getExerciseMuscleNarrative(ex);
  const strength = computeExerciseStrengthProgression(db.workoutSessions, ex.id);
  const size = computeMuscleSizeProgression(
    db.bodyMeasurements,
    narrative.primaryMeasurementField,
    narrative.primaryMeasurementLabel
  );

  const nowMs = Date.now();
  const currPts = strength.points.filter((p) => nowMs - new Date(p.date).getTime() <= 7 * 86400_000);
  const prevPts = strength.points.filter((p) => {
    const age = nowMs - new Date(p.date).getTime();
    return age > 7 * 86400_000 && age <= 14 * 86400_000;
  });

  const currentWeekVolumeKg = currPts.reduce((s, p) => s + p.volumeKg, 0);
  const prevWeekVolumeKg = prevPts.reduce((s, p) => s + p.volumeKg, 0);
  const currentWeekTopWeightKg = currPts.length ? Math.max(...currPts.map((p) => p.maxWeightKg)) : 0;
  const prevWeekTopWeightKg = prevPts.length ? Math.max(...prevPts.map((p) => p.maxWeightKg)) : 0;
  const currentWeekEst1RMKg = currPts.length ? Math.max(...currPts.map((p) => p.est1RMKg)) : 0;
  const prevWeekEst1RMKg = prevPts.length ? Math.max(...prevPts.map((p) => p.est1RMKg)) : 0;

  const recentFeedback = db.exerciseFeedback
    .filter((f) => f.exerciseId === ex.id && nowMs - new Date(f.timestamp).getTime() <= 14 * 86400_000)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const painReportedRecently = recentFeedback.some((f) => f.painReported);
  const techniqueUncleanRecently = recentFeedback.some((f) => !f.techniqueClean);

  const subMap = computeSubMuscleRecoveryMap(
    db.workoutSessions,
    db.exerciseFeedback,
    db.coreTrainerLogs,
    db.muscleSoreness
  );
  const primarySub = narrative.primaryMuscles[0]
    ? MUSCLE_EXTENDED_META[narrative.primaryMuscles[0].id].subMuscleKey
    : 'Biceps';
  const recoveryStatus = subMap[primarySub]?.status || 'READY';

  const safetyHoldActive =
    painReportedRecently || techniqueUncleanRecently || recoveryStatus === 'NEEDS RECOVERY';

  const nextWeekTargetSummary = safetyHoldActive
    ? 'Hold current load or reduce 10% until pain-free, clean technique and adequate recovery are restored.'
    : currentWeekTopWeightKg > 0
    ? `Repeat ${currentWeekTopWeightKg} kg cleanly and aim for +1 rep per set before increasing load.`
    : `Log your first baseline session of ${ex.defaultSets}×${ex.defaultReps} with controlled tempo (${ex.tempo}).`;

  return {
    exerciseId: ex.id,
    exerciseName: ex.name,
    currentWeekSessions: currPts.length,
    prevWeekSessions: prevPts.length,
    currentWeekVolumeKg,
    prevWeekVolumeKg,
    volumeDeltaPct:
      prevWeekVolumeKg > 0 ? Math.round(((currentWeekVolumeKg - prevWeekVolumeKg) / prevWeekVolumeKg) * 100) : null,
    currentWeekTopWeightKg,
    prevWeekTopWeightKg,
    weightDeltaKg:
      prevWeekTopWeightKg > 0 && currentWeekTopWeightKg > 0
        ? Math.round((currentWeekTopWeightKg - prevWeekTopWeightKg) * 10) / 10
        : 0,
    currentWeekEst1RMKg,
    prevWeekEst1RMKg,
    measurementLabel: narrative.primaryMeasurementLabel,
    currentMeasurementCm: size.currentCm,
    previousMeasurementCm: size.previousCm,
    measurementDeltaCm:
      size.currentCm !== null && size.previousCm !== null
        ? Number((size.currentCm - size.previousCm).toFixed(1))
        : null,
    recentPhotosCount: db.progressPhotos.filter((p) => nowMs - new Date(p.date).getTime() <= 30 * 86400_000).length,
    painReportedRecently,
    techniqueUncleanRecently,
    recoveryStatus,
    nextWeekTargetSummary,
    safetyHoldActive,
  };
}

// ---------------------------------------------------------------------------
// 6. INDIVIDUAL MUSCLE DASHBOARD DATA
// ---------------------------------------------------------------------------

export interface IndividualMuscleDashboardData {
  muscleId: IsolatedMuscleId;
  name: string;
  scientificName: string;
  region: string;
  location: string;
  functionText: string;
  jointAction: string;
  balancedNote: string;
  primaryExercises: Exercise[];
  secondaryExercises: Exercise[];
  recoveryStatus: string;
  recoveryScore: number;
  setsLast7Days: number;
  weeklyTargetSets: number;
  trainingFrequencySessions7d: number;
  sizeProgression: MuscleSizeProgression;
  strengthHistory: { date: string; exerciseName: string; maxWeightKg: number; est1RMKg: number; volumeKg: number }[];
  recentPhotos: ProgressPhoto[];
  recommendedExercises: Exercise[];
}

export function buildIndividualMuscleDashboard(
  db: DatabaseState,
  muscleId: IsolatedMuscleId
): IndividualMuscleDashboardData {
  const spec = ISOLATED_MUSCLE_CATALOG[muscleId];
  const ext = MUSCLE_EXTENDED_META[muscleId];

  const primaryExercises = EXERCISES.filter((ex) =>
    getIsolatedExerciseMuscles(ex).primary.includes(muscleId)
  );
  const secondaryExercises = EXERCISES.filter((ex) => {
    const iso = getIsolatedExerciseMuscles(ex);
    return !iso.primary.includes(muscleId) && iso.secondary.includes(muscleId);
  });

  const subMap = computeSubMuscleRecoveryMap(
    db.workoutSessions,
    db.exerciseFeedback,
    db.coreTrainerLogs,
    db.muscleSoreness
  );
  const rec = subMap[ext.subMuscleKey];

  const assocIds = new Set([...primaryExercises, ...secondaryExercises].map((e) => e.id));
  const cutoff7 = Date.now() - 7 * 86400_000;
  let trainingFrequencySessions7d = 0;
  const strengthHistory: IndividualMuscleDashboardData['strengthHistory'] = [];

  for (const s of db.workoutSessions.slice().sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))) {
    let trainedInSession = false;
    for (const logged of s.exercises) {
      if (!assocIds.has(logged.exerciseId)) continue;
      const ex = getExerciseById(logged.exerciseId);
      if (!ex) continue;
      const valid = logged.sets.filter((st) => st.completed && !st.isWarmup && st.reps > 0);
      if (valid.length === 0) continue;
      trainedInSession = true;
      strengthHistory.push({
        date: s.finishedAt.slice(0, 10),
        exerciseName: ex.name,
        maxWeightKg: Math.max(...valid.map((st) => st.weightKg || 0)),
        est1RMKg: Math.round(Math.max(...valid.map((st) => estimate1RM(st.weightKg || 0, st.reps))) * 10) / 10,
        volumeKg: Math.round(valid.reduce((sum, st) => sum + (st.weightKg || 0) * st.reps, 0)),
      });
    }
    if (trainedInSession && new Date(s.finishedAt).getTime() >= cutoff7) {
      trainingFrequencySessions7d += 1;
    }
  }

  return {
    muscleId,
    name: spec.name,
    scientificName: spec.scientificName,
    region: spec.region,
    location: ext.location,
    functionText: spec.functionText,
    jointAction: spec.jointAction,
    balancedNote: ext.balancedNote,
    primaryExercises,
    secondaryExercises,
    recoveryStatus: rec?.status || 'READY',
    recoveryScore: rec?.recoveryScore ?? 95,
    setsLast7Days: rec?.setsLast7Days ?? 0,
    weeklyTargetSets: ext.weeklyTargetSets,
    trainingFrequencySessions7d,
    sizeProgression: computeMuscleSizeProgression(db.bodyMeasurements, ext.measurementField, ext.measurementLabel),
    strengthHistory: strengthHistory.slice(-14),
    recentPhotos: db.progressPhotos.slice(-6).reverse(),
    recommendedExercises: primaryExercises.slice(0, 4),
  };
}

// ---------------------------------------------------------------------------
// 7. EXERCISE-WISE AI COACH RESULT & OFFLINE FALLBACK
// ---------------------------------------------------------------------------

export interface ExerciseCoachRecommendation {
  source: 'gemini' | 'offline_deterministic';
  model?: string;
  generatedAt: string;
  summary: string;
  actualChangesObserved: string;
  developingMusclesNote: string;
  nextWeightKg: number;
  nextReps: string;
  nextSets: number;
  progressionAction: 'increase_weight' | 'increase_reps' | 'hold' | 'deload' | 'technique_focus';
  recoveryAdjustment: string;
  techniqueReminders: string[];
  distinctionNote: string;
}

export function buildOfflineExerciseCoachFallback(
  db: DatabaseState,
  exerciseId: string
): ExerciseCoachRecommendation {
  const ex = getExerciseById(exerciseId) || EXERCISES[0];
  const report = buildWeeklyExerciseReport(db, ex.id);
  const strength = computeExerciseStrengthProgression(db.workoutSessions, ex.id);
  const narrative = getExerciseMuscleNarrative(ex);

  const primaryNames = narrative.primaryMuscles.map((m) => m.name).join(', ');
  const hold = report.safetyHoldActive;

  let progressionAction: ExerciseCoachRecommendation['progressionAction'] = 'hold';
  let nextWeightKg = strength.currentMaxWeightKg;
  let nextReps = ex.defaultReps;
  const nextSets = ex.defaultSets;

  if (strength.totalSessions === 0) {
    progressionAction = 'technique_focus';
    nextWeightKg = 0;
  } else if (hold) {
    progressionAction = report.painReportedRecently ? 'deload' : 'technique_focus';
    nextWeightKg = report.painReportedRecently
      ? Math.max(0, Math.round(strength.currentMaxWeightKg * 0.85 * 2) / 2)
      : strength.currentMaxWeightKg;
  } else if (report.weightDeltaKg === 0 && report.currentWeekSessions >= 1) {
    progressionAction = 'increase_reps';
  }

  return {
    source: 'offline_deterministic',
    generatedAt: new Date().toISOString(),
    summary: hold
      ? `Safety hold active for ${ex.name}. Do not add weight until technique, comfort, and recovery are fully restored.`
      : strength.totalSessions === 0
      ? `No sessions logged yet for ${ex.name}. Establish a clean baseline before progressing load.`
      : `Steady consistency recorded for ${ex.name}. Build controlled reps before increasing weight.`,
    actualChangesObserved:
      strength.totalSessions >= 2
        ? `Measured top weight moved from ${strength.previousMaxWeightKg} kg to ${strength.currentMaxWeightKg} kg across logged sessions. Tape size: ${
            report.currentMeasurementCm !== null ? `${report.currentMeasurementCm} cm` : 'not measured yet'
          }.`
        : 'Insufficient historical logs to report measured week-over-week change yet.',
    developingMusclesNote: `Primary anatomical emphasis: ${primaryNames}. Remember: strength changes alone do not confirm muscle size growth — track tape measurements and consistent photos separately.`,
    nextWeightKg,
    nextReps,
    nextSets,
    progressionAction,
    recoveryAdjustment:
      report.recoveryStatus === 'NEEDS RECOVERY'
        ? 'Allow 48–72 hours of recovery for this muscle group before the next heavy session.'
        : 'Standard recovery window looks acceptable based on logged workout spacing.',
    techniqueReminders: ex.commonMistakes.slice(0, 2).map((m) => `Avoid: ${m}`),
    distinctionNote:
      'Generated locally from your real logged data (offline rule engine). e1RM values and next-target suggestions are formula estimates — not measured biological muscle growth.',
  };
}
