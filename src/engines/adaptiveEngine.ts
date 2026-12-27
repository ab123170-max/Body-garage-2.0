import {
  AdaptiveAssessment,
  AdaptiveDailyWorkout,
  AdaptiveExercisePrescription,
  AdaptiveLimitation,
  AdaptiveProgramId,
  DatabaseState,
  EquipmentType,
  Exercise,
  ExerciseFeedbackRecord,
  ExperienceLevel,
  MuscleGroup,
  MuscleRecoverySnapshot,
  UserProfile,
  WorkoutSession,
} from '../types/fitness';
import { EXERCISES, getExerciseById } from '../data/exercises';
import { estimate1RM, todayISO } from './science';
import { roundToPlate } from './progression';
import {
  collectExerciseExposures,
  computeSubMuscleRecoveryMap,
  evaluateMultiSessionDoubleProgression,
  getSmartSubstitutions,
  getSubMusclesForExercise,
} from './muscleIntelligence';
import { SubMuscleId, SubMuscleRecoverySnapshot } from '../types/fitness';
import { getTempoForExerciseWithDb } from './tempoEngine';

export interface AdaptiveProgramSpec {
  id: AdaptiveProgramId;
  name: string;
  tagline: string;
  goalSummary: string;
  compoundReps: [number, number];
  secondaryReps: [number, number];
  isolationReps: [number, number];
  compoundRestSec: number;
  secondaryRestSec: number;
  isolationRestSec: number;
  targetRir: number;
  baseSetsCompound: number;
  baseSetsAccessory: number;
  maxExercisesPerSession: number;
  includesConditioning: boolean;
  bodyweightPriority: boolean;
  officialStandardDisclaimer?: string;
  splitTemplate: {
    title: string;
    focusLabel: string;
    muscles: MuscleGroup[];
    preferredIds: string[];
    isRecoveryDay?: boolean;
  }[];
}

export const ADAPTIVE_PROGRAMS: Record<AdaptiveProgramId, AdaptiveProgramSpec> = {
  muscle_building: {
    id: 'muscle_building',
    name: 'Muscle Building',
    tagline: 'Double-progression hypertrophy optimized for mechanical tension & sustainable weekly volume.',
    goalSummary: '8–12 rep compounds, controlled eccentrics, 1–2 RIR, 10–18 sets/muscle/week.',
    compoundReps: [8, 10],
    secondaryReps: [10, 12],
    isolationReps: [12, 15],
    compoundRestSec: 120,
    secondaryRestSec: 90,
    isolationRestSec: 60,
    targetRir: 2,
    baseSetsCompound: 3,
    baseSetsAccessory: 3,
    maxExercisesPerSession: 6,
    includesConditioning: false,
    bodyweightPriority: false,
    splitTemplate: [
      {
        title: 'Upper Body Strength & Chest',
        focusLabel: 'Chest · Back · Delts',
        muscles: ['Chest', 'Back', 'Shoulders', 'Triceps'],
        preferredIds: ['bb_bench_press', 'bb_bent_row', 'db_incline_press', 'lat_pulldown', 'db_lateral_raise', 'cable_tricep_pushdown'],
      },
      {
        title: 'Lower Body Quad & Glute Focus',
        focusLabel: 'Quads · Glutes · Calves',
        muscles: ['Quadriceps', 'Glutes', 'Hamstrings', 'Calves'],
        preferredIds: ['bb_back_squat', 'bb_romanian_deadlift', 'leg_press_45', 'seated_leg_curl', 'standing_calf_raise', 'cable_crunch'],
      },
      {
        title: 'Upper Hypertrophy & Arms',
        focusLabel: 'Back · Chest · Arms',
        muscles: ['Back', 'Chest', 'Biceps', 'Triceps', 'Shoulders'],
        preferredIds: ['pullup_wide', 'db_incline_press', 'seated_cable_row', 'cable_chest_fly', 'db_incline_curl', 'overhead_tricep_ext'],
      },
      {
        title: 'Lower Posterior & Core',
        focusLabel: 'Hamstrings · Glutes · Abs',
        muscles: ['Hamstrings', 'Glutes', 'Quadriceps', 'Abs'],
        preferredIds: ['bb_romanian_deadlift', 'bulgarian_split_squat', 'bb_hip_thrust', 'leg_extension_machine', 'hanging_leg_raise', 'standing_calf_raise'],
      },
      {
        title: 'Shoulders, Arms & Weak Points',
        focusLabel: 'Delts · Arms · Forearms',
        muscles: ['Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Abs'],
        preferredIds: ['db_shoulder_press', 'cable_lateral_raise', 'band_face_pull', 'bb_bicep_curl', 'skull_crusher', 'farmers_walk'],
      },
    ],
  },
  aesthetic: {
    id: 'aesthetic',
    name: 'Aesthetic Body (V-Taper)',
    tagline: 'Upper chest, lateral deltoids, lat width, and waist-tight core balance.',
    goalSummary: 'Emphasizes clavicular chest, wide back, capped delts, and sculpted midsection.',
    compoundReps: [8, 12],
    secondaryReps: [10, 14],
    isolationReps: [12, 16],
    compoundRestSec: 105,
    secondaryRestSec: 75,
    isolationRestSec: 60,
    targetRir: 1,
    baseSetsCompound: 3,
    baseSetsAccessory: 3,
    maxExercisesPerSession: 6,
    includesConditioning: true,
    bodyweightPriority: false,
    splitTemplate: [
      {
        title: 'Upper Shelf & Lat Width',
        focusLabel: 'Upper Chest · Lats · Side Delts',
        muscles: ['Chest', 'Back', 'Shoulders'],
        preferredIds: ['db_incline_press', 'pullup_wide', 'cable_chest_fly', 'lat_pulldown', 'cable_lateral_raise', 'band_face_pull'],
      },
      {
        title: 'Athletic Legs & Glutes',
        focusLabel: 'Quads · Hamstrings · Calves',
        muscles: ['Quadriceps', 'Hamstrings', 'Glutes', 'Calves'],
        preferredIds: ['bb_back_squat', 'bb_romanian_deadlift', 'bulgarian_split_squat', 'seated_leg_curl', 'standing_calf_raise', 'plank_weighted'],
      },
      {
        title: 'Delts, Arms & Core Detail',
        focusLabel: 'Shoulders · Arms · Abs',
        muscles: ['Shoulders', 'Biceps', 'Triceps', 'Abs'],
        preferredIds: ['db_shoulder_press', 'db_lateral_raise', 'db_incline_curl', 'overhead_tricep_ext', 'cable_hammer_curl', 'hanging_leg_raise'],
      },
      {
        title: 'Posterior Symmetry & Conditioning',
        focusLabel: 'Back · Glutes · Conditioning',
        muscles: ['Back', 'Glutes', 'Hamstrings', 'Abs'],
        preferredIds: ['seated_cable_row', 'bb_hip_thrust', 'db_single_row', 'cable_crunch', 'incline_treadmill_walk'],
      },
    ],
  },
  fat_loss: {
    id: 'fat_loss',
    name: 'Fat Loss & Muscle Retention',
    tagline: 'Preserve lean mass with compound resistance work plus short-rest metabolic density.',
    goalSummary: 'Moderate-heavy compounds (keep strength!), tighter rest (45–90s), structured conditioning.',
    compoundReps: [8, 12],
    secondaryReps: [12, 15],
    isolationReps: [12, 15],
    compoundRestSec: 90,
    secondaryRestSec: 60,
    isolationRestSec: 45,
    targetRir: 2,
    baseSetsCompound: 3,
    baseSetsAccessory: 2,
    maxExercisesPerSession: 6,
    includesConditioning: true,
    bodyweightPriority: false,
    splitTemplate: [
      {
        title: 'Full-Body Metabolic Strength A',
        focusLabel: 'Quads · Chest · Back · Cardio',
        muscles: ['Quadriceps', 'Chest', 'Back', 'Abs', 'Full Body'],
        preferredIds: ['bb_back_squat', 'db_incline_press', 'seated_cable_row', 'walking_lunge', 'plank_weighted', 'incline_treadmill_walk'],
      },
      {
        title: 'Full-Body Posterior & Core B',
        focusLabel: 'Hamstrings · Shoulders · Arms',
        muscles: ['Hamstrings', 'Shoulders', 'Back', 'Full Body'],
        preferredIds: ['bb_romanian_deadlift', 'pushup_weighted', 'lat_pulldown', 'db_shoulder_press', 'kb_burpee_conditioning', 'cable_crunch'],
      },
      {
        title: 'Conditioning & Lower Density C',
        focusLabel: 'Glutes · Upper Pull · Conditioning',
        muscles: ['Glutes', 'Quadriceps', 'Back', 'Full Body'],
        preferredIds: ['leg_press_45', 'db_single_row', 'machine_chest_press', 'band_face_pull', 'farmers_walk', 'incline_treadmill_walk'],
      },
    ],
  },
  strength: {
    id: 'strength',
    name: 'Strength Training',
    tagline: 'Progressive barbell force production with lower reps, longer rest, and crisp bar speed.',
    goalSummary: '4–6 rep main lifts, 150–210s rest, 2–3 RIR, strict fatigue management.',
    compoundReps: [4, 6],
    secondaryReps: [6, 8],
    isolationReps: [10, 12],
    compoundRestSec: 180,
    secondaryRestSec: 120,
    isolationRestSec: 75,
    targetRir: 2,
    baseSetsCompound: 4,
    baseSetsAccessory: 3,
    maxExercisesPerSession: 5,
    includesConditioning: false,
    bodyweightPriority: false,
    splitTemplate: [
      {
        title: 'Squat & Lower Power',
        focusLabel: 'Quads · Hamstrings · Core',
        muscles: ['Quadriceps', 'Hamstrings', 'Abs'],
        preferredIds: ['bb_back_squat', 'bb_romanian_deadlift', 'leg_press_45', 'plank_weighted', 'standing_calf_raise'],
      },
      {
        title: 'Bench Press & Upper Strength',
        focusLabel: 'Chest · Back · Triceps',
        muscles: ['Chest', 'Back', 'Triceps'],
        preferredIds: ['bb_bench_press', 'bb_bent_row', 'db_incline_press', 'band_face_pull', 'skull_crusher'],
      },
      {
        title: 'Deadlift & Posterior Chain',
        focusLabel: 'Posterior · Back · Grip',
        muscles: ['Hamstrings', 'Back', 'Glutes', 'Forearms'],
        preferredIds: ['conventional_deadlift', 'pullup_wide', 'bulgarian_split_squat', 'farmers_walk', 'hanging_leg_raise'],
      },
      {
        title: 'Overhead Press & Accessories',
        focusLabel: 'Shoulders · Arms · Stability',
        muscles: ['Shoulders', 'Chest', 'Back', 'Biceps'],
        preferredIds: ['bb_overhead_press', 'db_single_row', 'dip_chest', 'bb_bicep_curl', 'cable_crunch'],
      },
    ],
  },
  calisthenics: {
    id: 'calisthenics',
    name: 'Calisthenics Mastery',
    tagline: 'Relative bodyweight strength, pulling control, pressing stability, and core bracing.',
    goalSummary: 'Prioritizes bodyweight reps & tempo progressions before external loading.',
    compoundReps: [6, 12],
    secondaryReps: [10, 15],
    isolationReps: [12, 20],
    compoundRestSec: 120,
    secondaryRestSec: 90,
    isolationRestSec: 60,
    targetRir: 2,
    baseSetsCompound: 4,
    baseSetsAccessory: 3,
    maxExercisesPerSession: 6,
    includesConditioning: false,
    bodyweightPriority: true,
    splitTemplate: [
      {
        title: 'Push, Dips & Anterior Core',
        focusLabel: 'Chest · Triceps · Abs',
        muscles: ['Chest', 'Shoulders', 'Triceps', 'Abs'],
        preferredIds: ['dip_chest', 'pushup_weighted', 'band_chest_fly', 'plank_weighted', 'hanging_leg_raise'],
      },
      {
        title: 'Pulling Strength & Grip',
        focusLabel: 'Back · Biceps · Forearms',
        muscles: ['Back', 'Biceps', 'Forearms', 'Abs'],
        preferredIds: ['pullup_wide', 'seated_cable_row', 'band_face_pull', 'farmers_walk', 'hanging_leg_raise'],
      },
      {
        title: 'Single-Leg Control & Mobility',
        focusLabel: 'Legs · Glutes · Mobility',
        muscles: ['Quadriceps', 'Glutes', 'Hamstrings', 'Full Body'],
        preferredIds: ['bulgarian_split_squat', 'walking_lunge', 'standing_calf_raise', 'hip_flexor_stretch', 'thoracic_mobility_flow'],
      },
    ],
  },
  nepal_army: {
    id: 'nepal_army',
    name: 'Nepal Army Preparation',
    tagline: 'All-around combat-readiness conditioning: bodyweight endurance, grip, core, and stamina.',
    goalSummary: 'Builds push-up, pull-up, sit-up, plank, carry durability, and aerobic base.',
    compoundReps: [10, 15],
    secondaryReps: [12, 20],
    isolationReps: [15, 25],
    compoundRestSec: 75,
    secondaryRestSec: 60,
    isolationRestSec: 45,
    targetRir: 2,
    baseSetsCompound: 3,
    baseSetsAccessory: 3,
    maxExercisesPerSession: 6,
    includesConditioning: true,
    bodyweightPriority: true,
    officialStandardDisclaimer: 'Training template builds general fitness capacity only. Verify official Nepal Army recruitment standards via official notices.',
    splitTemplate: [
      {
        title: 'Upper Endurance & Pull Power',
        focusLabel: 'Push-Ups · Pull-Ups · Core',
        muscles: ['Chest', 'Back', 'Abs', 'Forearms'],
        preferredIds: ['pushup_weighted', 'pullup_wide', 'dip_chest', 'farmers_walk', 'plank_weighted', 'band_face_pull'],
      },
      {
        title: 'Stamina Run & Lower Durability',
        focusLabel: 'Legs · Conditioning · Mobility',
        muscles: ['Quadriceps', 'Glutes', 'Full Body'],
        preferredIds: ['walking_lunge', 'bb_back_squat', 'kb_burpee_conditioning', 'incline_treadmill_walk', 'standing_calf_raise', 'hip_flexor_stretch'],
      },
      {
        title: 'Core Resilience & Full-Body Circuit',
        focusLabel: 'Abs · Back · Conditioning',
        muscles: ['Abs', 'Back', 'Shoulders', 'Full Body'],
        preferredIds: ['hanging_leg_raise', 'pullup_wide', 'pushup_weighted', 'kb_burpee_conditioning', 'farmers_walk', 'plank_weighted'],
      },
    ],
  },
  nepal_police: {
    id: 'nepal_police',
    name: 'Nepal Police Preparation',
    tagline: 'Balanced agility, sprint recovery, bodyweight reps, and sustained core stamina.',
    goalSummary: 'Focuses on calisthenics volume, leg resilience, agility conditioning, and posture.',
    compoundReps: [10, 15],
    secondaryReps: [12, 20],
    isolationReps: [15, 20],
    compoundRestSec: 75,
    secondaryRestSec: 60,
    isolationRestSec: 45,
    targetRir: 2,
    baseSetsCompound: 3,
    baseSetsAccessory: 3,
    maxExercisesPerSession: 6,
    includesConditioning: true,
    bodyweightPriority: true,
    officialStandardDisclaimer: 'Training template builds general selection readiness only. Confirm official Nepal Police requirements from official recruitment notices.',
    splitTemplate: [
      {
        title: 'Push-Up, Pull-Up & Posture Day',
        focusLabel: 'Upper Endurance · Core',
        muscles: ['Chest', 'Back', 'Shoulders', 'Abs'],
        preferredIds: ['pushup_weighted', 'pullup_wide', 'seated_cable_row', 'band_face_pull', 'plank_weighted', 'hanging_leg_raise'],
      },
      {
        title: 'Agility, Legs & Sprint Capacity',
        focusLabel: 'Quads · Glutes · Cardio',
        muscles: ['Quadriceps', 'Glutes', 'Hamstrings', 'Full Body'],
        preferredIds: ['walking_lunge', 'bulgarian_split_squat', 'kb_burpee_conditioning', 'incline_treadmill_walk', 'standing_calf_raise', 'hip_flexor_stretch'],
      },
      {
        title: 'Work Capacity & Grip Endurance',
        focusLabel: 'Full Body · Core · Grip',
        muscles: ['Full Body', 'Back', 'Forearms', 'Abs'],
        preferredIds: ['pushup_weighted', 'dip_chest', 'farmers_walk', 'kb_burpee_conditioning', 'plank_weighted', 'thoracic_mobility_flow'],
      },
    ],
  },
  general_fitness: {
    id: 'general_fitness',
    name: 'General Fitness & Health',
    tagline: 'Joint-friendly strength, cardiovascular fitness, posture, and everyday energy.',
    goalSummary: 'Beginner-friendly progression, 10–15 reps, balanced full-body sessions.',
    compoundReps: [10, 12],
    secondaryReps: [12, 15],
    isolationReps: [12, 15],
    compoundRestSec: 90,
    secondaryRestSec: 75,
    isolationRestSec: 60,
    targetRir: 3,
    baseSetsCompound: 3,
    baseSetsAccessory: 2,
    maxExercisesPerSession: 5,
    includesConditioning: true,
    bodyweightPriority: false,
    splitTemplate: [
      {
        title: 'Full-Body Health A',
        focusLabel: 'Lower · Push · Pull · Mobility',
        muscles: ['Quadriceps', 'Chest', 'Back', 'Abs', 'Full Body'],
        preferredIds: ['leg_press_45', 'db_incline_press', 'seated_cable_row', 'plank_weighted', 'incline_treadmill_walk'],
      },
      {
        title: 'Full-Body Health B',
        focusLabel: 'Posterior · Shoulders · Core',
        muscles: ['Hamstrings', 'Shoulders', 'Back', 'Full Body'],
        preferredIds: ['bb_romanian_deadlift', 'pushup_weighted', 'lat_pulldown', 'band_face_pull', 'hip_flexor_stretch'],
      },
    ],
  },
  beginner_transformation: {
    id: 'beginner_transformation',
    name: 'Beginner Transformation',
    tagline: 'Confidence-building full-body foundation teaching strict technique, balanced strength, and sustainable habits.',
    goalSummary: 'Joint-friendly movements, 10–15 reps, 2–3 RIR, zero junk volume, gradual habit consistency.',
    compoundReps: [10, 12],
    secondaryReps: [10, 14],
    isolationReps: [12, 15],
    compoundRestSec: 90,
    secondaryRestSec: 75,
    isolationRestSec: 60,
    targetRir: 3,
    baseSetsCompound: 2,
    baseSetsAccessory: 2,
    maxExercisesPerSession: 5,
    includesConditioning: true,
    bodyweightPriority: false,
    splitTemplate: [
      {
        title: 'Full-Body Foundation A',
        focusLabel: 'Push · Legs · Pull · Core',
        muscles: ['Chest', 'Quadriceps', 'Back', 'Abs'],
        preferredIds: ['goblet_squat', 'db_flat_bench_press', 'assisted_pullup', 'db_shoulder_press', 'plank_weighted'],
      },
      {
        title: 'Full-Body Foundation B',
        focusLabel: 'Hinge · Press · Arms · Walk',
        muscles: ['Hamstrings', 'Chest', 'Back', 'Biceps', 'Full Body'],
        preferredIds: ['bb_romanian_deadlift', 'pushup_weighted', 'seated_cable_row', 'db_hammer_curl', 'incline_treadmill_walk'],
      },
      {
        title: 'Full-Body Confidence C',
        focusLabel: 'Glutes · Chest · Posture · Core',
        muscles: ['Glutes', 'Chest', 'Shoulders', 'Abs'],
        preferredIds: ['leg_press_45', 'db_incline_press', 'lat_pulldown', 'band_face_pull', 'cable_crunch'],
      },
    ],
  },
  athletic: {
    id: 'athletic',
    name: 'Advanced Athletic Training',
    tagline: 'Unilateral power, posterior-chain drive, core stability, and aerobic conditioning.',
    goalSummary: 'Explosive intent, 6–10 reps, longer rest on power lifts, injury prevention focus.',
    compoundReps: [6, 8],
    secondaryReps: [8, 12],
    isolationReps: [12, 15],
    compoundRestSec: 150,
    secondaryRestSec: 90,
    isolationRestSec: 60,
    targetRir: 2,
    baseSetsCompound: 3,
    baseSetsAccessory: 3,
    maxExercisesPerSession: 6,
    includesConditioning: true,
    bodyweightPriority: false,
    splitTemplate: [
      {
        title: 'Lower Force & Unilateral Power',
        focusLabel: 'Quads · Glutes · Posterior',
        muscles: ['Quadriceps', 'Glutes', 'Hamstrings', 'Calves'],
        preferredIds: ['bb_back_squat', 'bulgarian_split_squat', 'bb_hip_thrust', 'standing_calf_raise', 'plank_weighted'],
      },
      {
        title: 'Upper Drive & Core Stiffness',
        focusLabel: 'Chest · Back · Shoulders',
        muscles: ['Chest', 'Back', 'Shoulders', 'Forearms'],
        preferredIds: ['bb_bench_press', 'pullup_wide', 'bb_overhead_press', 'farmers_walk', 'hanging_leg_raise'],
      },
      {
        title: 'Posterior Speed & Conditioning',
        focusLabel: 'Hamstrings · Full Body · Mobility',
        muscles: ['Hamstrings', 'Back', 'Full Body'],
        preferredIds: ['conventional_deadlift', 'walking_lunge', 'db_single_row', 'kb_burpee_conditioning', 'thoracic_mobility_flow'],
      },
    ],
  },
};

export const LIMITATION_AVOID_MAP: Record<AdaptiveLimitation, { avoidIds: string[]; label: string; swapReason: string }> = {
  shoulder: {
    label: 'Shoulder sensitivity',
    avoidIds: ['bb_overhead_press', 'dip_chest', 'bb_bench_press'],
    swapReason: 'Avoided deep overhead/horizontal shoulder loading due to reported shoulder limitation.',
  },
  lower_back: {
    label: 'Lower back sensitivity',
    avoidIds: ['conventional_deadlift', 'bb_bent_row', 'bb_back_squat'],
    swapReason: 'Swapped to chest/back-supported movement to minimize lumbar shear stress.',
  },
  knee: {
    label: 'Knee discomfort',
    avoidIds: ['bb_back_squat', 'bulgarian_split_squat', 'walking_lunge', 'leg_extension_machine'],
    swapReason: 'Selected joint-friendlier posterior/bilateral alternative for knee comfort.',
  },
  wrist: {
    label: 'Wrist discomfort',
    avoidIds: ['bb_bicep_curl', 'skull_crusher', 'pushup_weighted'],
    swapReason: 'Replaced heavy wrist-extension movement with neutral-grip/machine option.',
  },
  elbow: {
    label: 'Elbow irritation',
    avoidIds: ['skull_crusher', 'dip_chest', 'bb_bicep_curl'],
    swapReason: 'Avoided high elbow-shear movement due to reported elbow irritation.',
  },
  ankle: {
    label: 'Ankle stiffness',
    avoidIds: ['walking_lunge', 'kb_burpee_conditioning', 'bb_back_squat'],
    swapReason: 'Chose stable stance option requiring less extreme ankle dorsiflexion.',
  },
};

const ALL_MUSCLES: MuscleGroup[] = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Forearms',
  'Abs',
  'Quadriceps',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Full Body',
];

/**
 * Computes real muscle-group recovery snapshots strictly from recorded sessions,
 * exercise feedback, and Core Trainer logs. Never fabricates fatigue when no logs exist.
 */
export function computeMuscleRecoveryMap(
  sessions: WorkoutSession[],
  feedback: ExerciseFeedbackRecord[],
  coreLogs: DatabaseState['coreTrainerLogs']
): Record<MuscleGroup, MuscleRecoverySnapshot> {
  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  const map = {} as Record<MuscleGroup, MuscleRecoverySnapshot>;

  for (const m of ALL_MUSCLES) {
    map[m] = {
      muscleGroup: m,
      hoursSinceTrained: null,
      setsLast7Days: 0,
      recoveryPct: 100,
      status: 'recovered',
      note: 'No recent logged sessions — ready for full training.',
    };
  }

  const painMuscles = new Set<MuscleGroup>();
  const poorRecoveryMuscles = new Set<MuscleGroup>();

  // Scan recorded WorkoutSessions
  for (const s of sessions) {
    const finishedMs = new Date(s.finishedAt).getTime();
    if (!Number.isFinite(finishedMs)) continue;
    const ageMs = Math.max(0, now - finishedMs);
    const hours = ageMs / (1000 * 60 * 60);

    for (const logged of s.exercises) {
      const ex = getExerciseById(logged.exerciseId);
      if (!ex) continue;
      const doneSets = logged.sets.filter((st) => st.completed && !st.isWarmup).length;
      if (doneSets === 0) continue;

      const targets: { mg: MuscleGroup; factor: number }[] = [
        { mg: ex.primaryMuscle, factor: 1 },
        ...ex.secondaryMuscles.map((sm) => ({ mg: sm, factor: 0.5 })),
      ];

      for (const t of targets) {
        const snap = map[t.mg];
        if (!snap) continue;
        if (ageMs <= sevenDaysMs) {
          snap.setsLast7Days += Math.round(doneSets * t.factor * 10) / 10;
        }
        if (snap.hoursSinceTrained === null || hours < snap.hoursSinceTrained) {
          snap.hoursSinceTrained = hours;
          snap.lastTrainedAt = s.finishedAt;
        }
        if (logged.painReported && ageMs <= 7 * 24 * 60 * 60 * 1000 && t.factor === 1) {
          painMuscles.add(t.mg);
        }
        if ((logged.recoveryRating === 'poor' || s.overallRecovery === 'poor') && ageMs <= 72 * 60 * 60 * 1000 && t.factor === 1) {
          poorRecoveryMuscles.add(t.mg);
        }
      }
    }
  }

  // Scan recorded post-exercise feedback (even if logged individually from Body Garage)
  for (const fb of feedback) {
    const ex = getExerciseById(fb.exerciseId);
    if (!ex) continue;
    const ts = new Date(fb.timestamp).getTime();
    if (!Number.isFinite(ts)) continue;
    const ageMs = Math.max(0, now - ts);
    const hours = ageMs / (1000 * 60 * 60);
    const snap = map[ex.primaryMuscle];
    if (!snap) continue;
    if (snap.hoursSinceTrained === null || hours < snap.hoursSinceTrained) {
      snap.hoursSinceTrained = hours;
      snap.lastTrainedAt = fb.timestamp;
    }
    if (fb.painReported && ageMs <= 7 * 24 * 60 * 60 * 1000) {
      painMuscles.add(ex.primaryMuscle);
    }
    if (fb.recoveryRating === 'poor' && ageMs <= 72 * 60 * 60 * 1000) {
      poorRecoveryMuscles.add(ex.primaryMuscle);
    }
  }

  // Incorporate 5 Core Trainer logs lightly
  const trainerToMuscle: Record<string, MuscleGroup> = {
    plank: 'Abs',
    situp: 'Abs',
    pushup: 'Chest',
    chinup: 'Back',
    squat: 'Quadriceps',
  };
  for (const cl of coreLogs) {
    const mg = trainerToMuscle[cl.trainerId];
    if (!mg) continue;
    const ts = new Date(cl.timestamp).getTime();
    if (!Number.isFinite(ts)) continue;
    const ageMs = Math.max(0, now - ts);
    if (ageMs <= sevenDaysMs) {
      map[mg].setsLast7Days += Math.max(1, cl.setsCompleted * 0.5);
    }
    const hours = ageMs / (1000 * 60 * 60);
    if (map[mg].hoursSinceTrained === null || hours < map[mg].hoursSinceTrained!) {
      map[mg].hoursSinceTrained = hours;
      map[mg].lastTrainedAt = cl.timestamp;
    }
  }

  // Final recovery score per muscle
  for (const m of ALL_MUSCLES) {
    const snap = map[m];
    snap.setsLast7Days = Math.round(snap.setsLast7Days * 10) / 10;

    if (snap.hoursSinceTrained === null) {
      snap.recoveryPct = 100;
      snap.status = 'recovered';
      snap.note = 'Fresh — ready for normal progression.';
      continue;
    }

    // Large muscle groups need ~72h for full rebound; smaller ~48h
    const fullRecoveryHours =
      m === 'Quadriceps' || m === 'Hamstrings' || m === 'Glutes' || m === 'Back' || m === 'Chest'
        ? 72
        : 48;

    let pct = Math.min(100, Math.round((snap.hoursSinceTrained / fullRecoveryHours) * 100));
    // High weekly volume fatigue penalty
    if (snap.setsLast7Days >= 18) pct = Math.max(20, pct - 18);
    else if (snap.setsLast7Days >= 14) pct = Math.max(30, pct - 10);

    if (poorRecoveryMuscles.has(m)) pct = Math.max(15, pct - 20);

    if (painMuscles.has(m)) {
      snap.recoveryPct = Math.min(pct, 35);
      snap.status = 'sore_pain';
      snap.note = 'Recent pain flagged — progression paused; favor lighter/safer alternatives.';
    } else if (pct >= 80) {
      snap.recoveryPct = pct;
      snap.status = 'recovered';
      snap.note = `${Math.round(snap.hoursSinceTrained)}h since trained (${snap.setsLast7Days} sets/7d). Ready.`;
    } else if (pct >= 55) {
      snap.recoveryPct = pct;
      snap.status = 'recovering';
      snap.note = `${Math.round(snap.hoursSinceTrained)}h since trained — keep effort moderate (RIR 2–3).`;
    } else {
      snap.recoveryPct = pct;
      snap.status = 'fatigued';
      snap.note = `Recently heavily trained (${Math.round(snap.hoursSinceTrained)}h ago). Rest or reduce sets.`;
    }
  }

  return map;
}

/**
 * Estimates a safe, transparent starting weight ONLY from user-provided baseline strength
 * or conservative bodyweight percentage. Never fabricates learned history.
 */
function calculateInitialWeight(
  ex: Exercise,
  profile: UserProfile,
  assessment: AdaptiveAssessment,
  targetRepsMin: number
): { weightKg: number; basis: string } {
  if (ex.equipment === 'Bodyweight' || ex.equipment === 'Resistance Band' || ex.equipment === 'Cardio' || ex.equipment === 'Mobility' || ex.equipment === 'Stretching') {
    return {
      weightKg: 0,
      basis: `Bodyweight / ${ex.equipment.toLowerCase()} movement — progress via reps, tempo, and clean form.`,
    };
  }

  const s = assessment.strength;
  const bw = Math.max(40, profile.currentWeightKg || 70);
  const expFactor = profile.experience === 'advanced' ? 1.0 : profile.experience === 'intermediate' ? 0.85 : 0.65;
  // Scale load down conservatively for higher rep ranges
  const repScale = targetRepsMin <= 5 ? 0.78 : targetRepsMin <= 8 ? 0.70 : targetRepsMin <= 10 ? 0.65 : 0.58;

  // Map specific exercises directly to trainee's reported 1RM/working strength when entered
  const directMap: Record<string, { ref: number; ratio: number; label: string }> = {
    bb_bench_press: { ref: s.benchPressKg, ratio: 1.0, label: 'reported bench press' },
    db_flat_bench_press: { ref: s.benchPressKg, ratio: 0.35, label: 'per dumbbell from reported bench press' },
    db_incline_press: { ref: s.benchPressKg, ratio: 0.32, label: 'per dumbbell from reported bench press' },
    db_chest_fly: { ref: s.benchPressKg, ratio: 0.16, label: 'per dumbbell from reported bench press' },
    machine_chest_press: { ref: s.benchPressKg, ratio: 0.85, label: 'reported bench press' },
    cable_chest_fly: { ref: s.benchPressKg, ratio: 0.22, label: 'reported bench press' },
    bb_back_squat: { ref: s.squatKg, ratio: 1.0, label: 'reported squat' },
    goblet_squat: { ref: s.squatKg, ratio: 0.3, label: 'single dumbbell from reported squat' },
    leg_press_45: { ref: s.squatKg, ratio: 1.45, label: 'reported squat' },
    bulgarian_split_squat: { ref: s.squatKg, ratio: 0.2, label: 'per hand from reported squat' },
    walking_lunge: { ref: s.squatKg, ratio: 0.16, label: 'per hand from reported squat' },
    leg_extension_machine: { ref: s.squatKg, ratio: 0.45, label: 'reported squat' },
    conventional_deadlift: { ref: s.deadliftKg, ratio: 1.0, label: 'reported deadlift' },
    bb_romanian_deadlift: { ref: s.deadliftKg, ratio: 0.65, label: 'reported deadlift' },
    bb_hip_thrust: { ref: s.squatKg, ratio: 0.9, label: 'reported squat' },
    seated_leg_curl: { ref: s.deadliftKg, ratio: 0.35, label: 'reported deadlift' },
    bb_overhead_press: { ref: s.overheadPressKg, ratio: 1.0, label: 'reported overhead press' },
    db_shoulder_press: { ref: s.overheadPressKg, ratio: 0.34, label: 'per hand from reported overhead press' },
    bb_bent_row: { ref: s.benchPressKg, ratio: 0.78, label: 'reported bench press ratio' },
    db_single_row: { ref: s.benchPressKg, ratio: 0.32, label: 'per hand from reported bench ratio' },
  };

  const mapped = directMap[ex.id];
  if (mapped && mapped.ref > 0) {
    const est = roundToPlate(mapped.ref * mapped.ratio * repScale, 2.5);
    return {
      weightKg: Math.max(ex.equipment === 'Barbell' ? 20 : 5, est),
      basis: `Calculated from ${mapped.label} (${mapped.ref} kg) scaled for ${targetRepsMin}+ reps (conservative baseline).`,
    };
  }

  // Fallback: conservative bodyweight fraction clearly labeled as calibration baseline
  const bwRatios: Partial<Record<MuscleGroup, number>> = {
    Chest: ex.equipment === 'Barbell' ? 0.5 : 0.18,
    Back: ex.equipment === 'Barbell' ? 0.55 : ex.equipment === 'Cable' ? 0.5 : 0.22,
    Shoulders: ex.equipment === 'Barbell' ? 0.35 : 0.12,
    Biceps: 0.14,
    Triceps: 0.2,
    Forearms: 0.16,
    Abs: 0.15,
    Quadriceps: ex.equipment === 'Barbell' ? 0.75 : 0.2,
    Hamstrings: ex.equipment === 'Barbell' ? 0.7 : 0.4,
    Glutes: 0.65,
    Calves: 0.5,
  };
  const ratio = bwRatios[ex.primaryMuscle] ?? 0.2;
  const rawKg = bw * ratio * expFactor;
  const rounded = roundToPlate(rawKg, 2.5);
  const floor = ex.equipment === 'Barbell' ? 20 : ex.equipment === 'Dumbbell' ? 4 : 10;

  return {
    weightKg: Math.max(floor, rounded),
    basis: `Initial calibration estimate (${profile.experience}, ${bw} kg bodyweight) — no prior history recorded yet.`,
  };
}

/**
 * Evaluates progression specifically for one exercise using BOTH WorkoutSession sets
 * and detailed ExerciseFeedbackRecords (pain, technique, difficulty 1–5, recovery).
 */
export function computeAdaptivePrescription(
  exercise: Exercise,
  role: AdaptiveExercisePrescription['role'],
  program: AdaptiveProgramSpec,
  profile: UserProfile,
  assessment: AdaptiveAssessment,
  sessions: WorkoutSession[],
  feedbackRecords: ExerciseFeedbackRecord[],
  recoveryMap: Record<MuscleGroup, MuscleRecoverySnapshot>,
  replacedFromName?: string,
  subMuscleMap?: Record<SubMuscleId, SubMuscleRecoverySnapshot>
): AdaptiveExercisePrescription {
  const [minReps, maxReps] =
    role === 'compound'
      ? program.compoundReps
      : role === 'secondary'
      ? program.secondaryReps
      : program.isolationReps;
  const restSec =
    role === 'compound'
      ? program.compoundRestSec
      : role === 'secondary'
      ? program.secondaryRestSec
      : program.isolationRestSec;

  const subTargets = getSubMusclesForExercise(exercise);
  const muscleSnap = recoveryMap[exercise.primaryMuscle];
  const primarySubSnaps = subTargets.primary
    .map((sm) => subMuscleMap?.[sm])
    .filter((s): s is SubMuscleRecoverySnapshot => Boolean(s));
  const subPainFlag = primarySubSnaps.some((s) => s.painFlagged);
  const subNeedsRecovery = primarySubSnaps.some((s) => s.status === 'NEEDS RECOVERY');

  let sets = role === 'compound' ? program.baseSetsCompound : program.baseSetsAccessory;
  if ((muscleSnap?.status === 'fatigued' || subNeedsRecovery) && sets > 2) sets -= 1;

  const preStartCues = [
    exercise.startingPosition,
    exercise.execution[0] || '',
    `Breathing: ${exercise.breathing}`,
    exercise.commonMistakes[0] ? `Avoid: ${exercise.commonMistakes[0]}` : '',
  ].filter(Boolean);

  const exposures = collectExerciseExposures(
    exercise.id,
    minReps,
    maxReps,
    sets,
    sessions,
    feedbackRecords
  );

  if (exposures.length === 0) {
    const start = calculateInitialWeight(exercise, profile, assessment, minReps);
    return {
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      primaryMuscle: exercise.primaryMuscle,
      secondaryMuscles: exercise.secondaryMuscles,
      targetSubMuscles: subTargets.primary,
      equipment: exercise.equipment,
      role,
      sets,
      repRange: `${minReps}-${maxReps}`,
      targetRepsMin: minReps,
      targetRepsMax: maxReps,
      recommendedWeightKg: start.weightKg,
      restSec,
      targetRir: program.targetRir,
      tempo: exercise.tempo,
      startingWeightBasis: start.basis,
      progressionAction: replacedFromName ? 'swapped_safety' : 'baseline',
      progressionReason: replacedFromName
        ? `Selected instead of ${replacedFromName} to match your equipment, preferences, or safety settings.`
        : start.basis,
      previousSessionSummary: 'No previous session recorded for this exercise yet.',
      nextTargetLabel:
        start.weightKg > 0
          ? `Calibration: ${start.weightKg} kg × ${sets}×${minReps}-${maxReps}`
          : `Calibration: BW × ${sets}×${minReps}-${maxReps}`,
      qualifyingCleanStreak: 0,
      requiredCleanStreak: 2,
      preStartCues,
      replacedFromName,
    };
  }

  const decision = evaluateMultiSessionDoubleProgression(
    exercise,
    minReps,
    maxReps,
    sets,
    exposures,
    muscleSnap?.status === 'sore_pain' || subPainFlag
  );

  return {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    primaryMuscle: exercise.primaryMuscle,
    secondaryMuscles: exercise.secondaryMuscles,
    targetSubMuscles: subTargets.primary,
    equipment: exercise.equipment,
    role,
    sets: Math.max(2, sets + decision.setsDelta),
    repRange: decision.repRange,
    targetRepsMin: decision.targetRepsMin,
    targetRepsMax: decision.targetRepsMax,
    recommendedWeightKg: decision.recommendedWeightKg,
    restSec: restSec + decision.restDeltaSec,
    targetRir: decision.targetRirOverride ?? program.targetRir,
    tempo: exercise.tempo,
    startingWeightBasis: decision.basis,
    progressionAction: decision.action,
    progressionReason: decision.reason,
    previousSessionSummary: decision.previousSessionSummary,
    nextTargetLabel: decision.nextTargetLabel,
    qualifyingCleanStreak: decision.qualifyingCleanStreak,
    requiredCleanStreak: decision.requiredCleanStreak,
    preStartCues,
    replacedFromName,
  };
}

function isExerciseAllowed(
  ex: Exercise,
  equipSet: Set<EquipmentType>,
  avoidIds: Set<string>,
  experience: ExperienceLevel
): boolean {
  if (avoidIds.has(ex.id)) return false;
  if (!equipSet.has(ex.equipment) && ex.equipment !== 'Bodyweight' && ex.equipment !== 'Mobility' && ex.equipment !== 'Stretching') {
    return false;
  }
  if (experience === 'beginner' && ex.difficulty === 'advanced') return false;
  return true;
}

function pickSafeExercise(
  preferredId: string,
  equipSet: Set<EquipmentType>,
  avoidIds: Set<string>,
  usedIds: Set<string>,
  experience: ExperienceLevel,
  preferences: DatabaseState['exercisePreferences']
): { exercise: Exercise; replacedFromName?: string } | null {
  const userPref = preferences?.[preferredId];
  // Check user's remembered preferred substitute first
  if (userPref?.preferredSubstituteId) {
    const sub = getExerciseById(userPref.preferredSubstituteId);
    if (sub && isExerciseAllowed(sub, equipSet, avoidIds, experience) && !usedIds.has(sub.id)) {
      const orig = getExerciseById(preferredId);
      return { exercise: sub, replacedFromName: orig?.name };
    }
  }

  const pref = getExerciseById(preferredId);
  if (
    pref &&
    !userPref?.avoided &&
    isExerciseAllowed(pref, equipSet, avoidIds, experience) &&
    !usedIds.has(pref.id)
  ) {
    return { exercise: pref };
  }

  // Use smart ranked substitutions engine
  if (pref) {
    const subs = getSmartSubstitutions(
      pref,
      Array.from(equipSet),
      avoidIds,
      experience,
      { maxResults: 8 }
    );
    const chosenSub = subs.find((s) => !usedIds.has(s.exercise.id) && !preferences?.[s.exercise.id]?.avoided);
    if (chosenSub) {
      return { exercise: chosenSub.exercise, replacedFromName: pref.name };
    }
  }

  // Fallback match same primary muscle group
  const targetMuscle = pref?.primaryMuscle;
  const fallback = EXERCISES.find(
    (ex) =>
      (!targetMuscle || ex.primaryMuscle === targetMuscle) &&
      !preferences?.[ex.id]?.avoided &&
      isExerciseAllowed(ex, equipSet, avoidIds, experience) &&
      !usedIds.has(ex.id)
  );
  if (fallback) return { exercise: fallback, replacedFromName: pref?.name };

  return null;
}

function addDaysISO(baseDateISO: string, offset: number): string {
  const d = new Date(`${baseDateISO}T12:00:00`);
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

/**
 * Generates an automatic 7-day rolling schedule tailored to the trainee's
 * assessment, available equipment, limitations, recovery status, preferences, and recorded feedback.
 */
export function generateAdaptiveSchedule(db: DatabaseState): AdaptiveDailyWorkout[] {
  const {
    profile,
    adaptiveAssessment: assessment,
    workoutSessions,
    exerciseFeedback,
    coreTrainerLogs,
    muscleSoreness,
    exercisePreferences,
  } = db;
  const program = ADAPTIVE_PROGRAMS[assessment.programId] || ADAPTIVE_PROGRAMS.muscle_building;
  const recoveryMap = computeMuscleRecoveryMap(workoutSessions, exerciseFeedback, coreTrainerLogs);
  const subMuscleMap = computeSubMuscleRecoveryMap(
    workoutSessions,
    exerciseFeedback,
    coreTrainerLogs,
    muscleSoreness
  );

  const equipSet = new Set<EquipmentType>(
    assessment.availableEquipment.length > 0 ? assessment.availableEquipment : ['Bodyweight']
  );
  const avoidIds = new Set<string>();
  for (const lim of assessment.limitations) {
    LIMITATION_AVOID_MAP[lim]?.avoidIds.forEach((id) => avoidIds.add(id));
  }

  const daysPerWeek = Math.min(6, Math.max(2, assessment.daysPerWeek || profile.trainingDaysPerWeek || 4));
  const maxExByTime = assessment.minutesPerSession <= 35 ? 4 : assessment.minutesPerSession <= 50 ? 5 : program.maxExercisesPerSession;

  // Determine which day indices (0..6) are training days evenly distributed
  const trainDayIndicesMap: Record<number, number[]> = {
    2: [0, 3],
    3: [0, 2, 4],
    4: [0, 1, 3, 4],
    5: [0, 1, 2, 4, 5],
    6: [0, 1, 2, 3, 4, 5],
  };
  const trainIndices = new Set(trainDayIndicesMap[daysPerWeek] || [0, 1, 3, 4]);

  const startISO = todayISO();
  const schedule: AdaptiveDailyWorkout[] = [];
  let templateCursor = 0;

  for (let i = 0; i < 7; i++) {
    const dateISO = addDaysISO(startISO, i);
    const shouldTrain = trainIndices.has(i);

    if (!shouldTrain) {
      schedule.push({
        id: `ad_${dateISO}_rest`,
        date: dateISO,
        dayIndex: i,
        programId: program.id,
        title: 'Active Recovery & Mobility',
        focusLabel: 'Recovery · Walking · Sleep',
        isRecoveryDay: true,
        estimatedMinutes: 20,
        muscleGroups: ['Full Body'],
        exercises: [],
        coachBriefing: 'Scheduled recovery day to replenish muscle glycogen, lower systemic fatigue, and consolidate strength gains. Aim for a light 20-minute walk and mobility.',
        recoveryWarnings: [],
        status: 'scheduled',
        generatedAt: new Date().toISOString(),
      });
      continue;
    }

    const template = program.splitTemplate[templateCursor % program.splitTemplate.length];
    templateCursor++;

    const warnings: string[] = [];
    for (const mg of template.muscles) {
      const snap = recoveryMap[mg];
      if (snap?.status === 'sore_pain') {
        warnings.push(`${mg} has a recent pain flag — load reduced and progression paused.`);
      } else if (snap?.status === 'fatigued' && i === 0) {
        warnings.push(`${mg} is still recovering (${snap.recoveryPct}%) — set volume trimmed slightly today.`);
      }
    }

    // Order & select exercises: compounds -> secondary -> isolation/core/conditioning
    const usedIds = new Set<string>();
    const chosen: AdaptiveExercisePrescription[] = [];

    for (let slotIdx = 0; slotIdx < template.preferredIds.length && chosen.length < maxExByTime; slotIdx++) {
      const picked = pickSafeExercise(
        template.preferredIds[slotIdx],
        equipSet,
        avoidIds,
        usedIds,
        profile.experience,
        exercisePreferences
      );
      if (!picked) continue;
      usedIds.add(picked.exercise.id);

      const ex = picked.exercise;
      const role: AdaptiveExercisePrescription['role'] =
        ex.equipment === 'Cardio'
          ? 'conditioning'
          : ex.primaryMuscle === 'Abs'
          ? 'core'
          : slotIdx === 0 || (slotIdx === 1 && ex.equipment === 'Barbell')
          ? 'compound'
          : slotIdx <= 2
          ? 'secondary'
          : 'isolation';

      chosen.push(
        computeAdaptivePrescription(
          ex,
          role,
          program,
          profile,
          assessment,
          workoutSessions,
          exerciseFeedback,
          recoveryMap,
          picked.replacedFromName,
          subMuscleMap
        )
      );
    }

    // Mark whether today's slot was already completed in recorded sessions
    const matchingSession = workoutSessions.find((s) => s.finishedAt.slice(0, 10) === dateISO);

    const estMin = Math.max(
      25,
      Math.round(chosen.reduce((sum, ex) => sum + ex.sets * (ex.restSec / 60 + 0.75), 5))
    );

    const progressedCount = chosen.filter((c) => c.progressionAction === 'increase_weight' || c.progressionAction === 'increase_reps').length;
    const deloadCount = chosen.filter((c) => c.progressionAction === 'deload').length;
    const baselineCount = chosen.filter((c) => c.progressionAction === 'baseline' || c.progressionAction === 'swapped_safety').length;

    let coachBriefing = `Session tailored for ${program.name} targeting ${template.muscles.slice(0, 3).join(', ')}. `;
    if (deloadCount > 0) {
      coachBriefing += `${deloadCount} movement${deloadCount > 1 ? 's' : ''} scaled back automatically for joint safety or recovery. `;
    }
    if (progressedCount > 0) {
      coachBriefing += `${progressedCount} exercise${progressedCount > 1 ? 's' : ''} ready for progressive overload based on your recorded history.`;
    } else if (baselineCount === chosen.length && chosen.length > 0) {
      coachBriefing += `Calibration session — log your actual weights, reps, effort, and pain feedback so I can personalize your next jumps.`;
    }

    schedule.push({
      id: `ad_${dateISO}_${templateCursor}`,
      date: dateISO,
      dayIndex: i,
      programId: program.id,
      title: template.title,
      focusLabel: template.focusLabel,
      isRecoveryDay: false,
      estimatedMinutes: estMin,
      muscleGroups: template.muscles,
      exercises: chosen,
      coachBriefing,
      recoveryWarnings: warnings,
      status: matchingSession ? 'completed' : warnings.length > 0 ? 'adjusted' : 'scheduled',
      generatedAt: new Date().toISOString(),
      completedSessionId: matchingSession?.id,
    });
  }

  return schedule;
}

/**
 * Computes what the next workout recommendation will be immediately after saving exercise feedback.
 */
export function computeImmediateFeedbackOutcome(
  feedback: Omit<ExerciseFeedbackRecord, 'id' | 'timestamp' | 'nextActionSummary' | 'nextWeightKg' | 'nextReps'>,
  exercise: Exercise,
  programId: AdaptiveProgramId
): { nextActionSummary: string; nextWeightKg: number; nextReps: string } {
  const program = ADAPTIVE_PROGRAMS[programId] || ADAPTIVE_PROGRAMS.muscle_building;
  const nums = (feedback.prescribedReps || '').match(/\d+/g)?.map(Number) || program.compoundReps;
  const minReps = nums[0] || 8;
  const maxReps = nums[1] || minReps;
  const isLower = exercise.primaryMuscle === 'Quadriceps' || exercise.primaryMuscle === 'Hamstrings' || exercise.equipment === 'Barbell';
  const step = exercise.equipment === 'Bodyweight' ? 0 : isLower ? 2.5 : 1.25;

  if (feedback.painReported) {
    const safe = exercise.equipment === 'Bodyweight' ? 0 : roundToPlate(feedback.actualWeightKg * 0.85, 2.5);
    return {
      nextWeightKg: safe,
      nextReps: `${minReps}-${maxReps}`,
      nextActionSummary: `Progression stopped (pain reported). Next session reduced to ${safe > 0 ? `${safe} kg` : 'lighter variation'} with controlled form.`,
    };
  }

  if (!feedback.techniqueClean) {
    return {
      nextWeightKg: feedback.actualWeightKg,
      nextReps: `${minReps}-${maxReps}`,
      nextActionSummary: `Hold ${feedback.actualWeightKg > 0 ? `${feedback.actualWeightKg} kg` : 'current variation'} — clean up technique before adding load.`,
    };
  }

  if (feedback.recoveryRating === 'poor') {
    const safe = exercise.equipment === 'Bodyweight' ? 0 : roundToPlate(feedback.actualWeightKg * 0.925, 2.5);
    return {
      nextWeightKg: safe,
      nextReps: `${minReps}-${maxReps}`,
      nextActionSummary: `Poor recovery noted — next session trimmed to ${safe > 0 ? `${safe} kg` : 'fewer sets'} for safe adaptation.`,
    };
  }

  if (feedback.completedReps >= maxReps && feedback.difficultyRating <= 4) {
    if (step === 0) {
      return {
        nextWeightKg: 0,
        nextReps: `${minReps}-${maxReps}`,
        nextActionSummary: `Top reps reached cleanly! Confirm this across 2 consecutive clean sessions to unlock higher rep targets.`,
      };
    }
    return {
      nextWeightKg: feedback.actualWeightKg,
      nextReps: `${minReps}-${maxReps}`,
      nextActionSummary: `Clean ceiling logged (${feedback.actualWeightKg} kg × ${feedback.completedReps}). Load only increases after 2 consecutive clean top-rep sessions.`,
    };
  }

  if (feedback.completedReps < minReps || feedback.difficultyRating === 5) {
    const hold =
      step > 0 && feedback.completedReps < minReps - 2
        ? roundToPlate(feedback.actualWeightKg * 0.95, 2.5)
        : feedback.actualWeightKg;
    return {
      nextWeightKg: hold,
      nextReps: `${minReps}-${maxReps}`,
      nextActionSummary:
        hold < feedback.actualWeightKg
          ? `Performance dipped below target — resetting slightly to ${hold} kg to restore clean reps.`
          : `Consolidate ${hold > 0 ? `${hold} kg` : 'current difficulty'} until all sets hit ${minReps}+ reps cleanly.`,
    };
  }

  const nextRep = Math.min(maxReps, feedback.completedReps + 1);
  return {
    nextWeightKg: feedback.actualWeightKg,
    nextReps: `${nextRep}-${maxReps}`,
    nextActionSummary: `Keep ${feedback.actualWeightKg > 0 ? `${feedback.actualWeightKg} kg` : 'variation'} and push for ${nextRep} clean reps next session.`,
  };
}

export interface AdaptivePlateauItem {
  exerciseId: string;
  exerciseName: string;
  exposures: number;
  best1RM: number;
  suggestion: string;
}

export interface AdaptiveProgressReport {
  periodLabel: string;
  sessionsCompleted: number;
  sessionsTarget: number;
  adherencePct: number;
  totalVolumeKg: number;
  previousPeriodVolumeKg: number;
  volumeDeltaPct: number | null;
  totalFeedbackLogged: number;
  painIncidents: number;
  prsCount: number;
  plateaus: AdaptivePlateauItem[];
  hasSufficientData: boolean;
  summary: string;
  nextAction: string;
}

/**
 * Generates an honest weekly or monthly report purely from recorded database rows.
 * Explicitly flags when data is insufficient instead of pretending to learn.
 */
export function buildAdaptiveReport(
  db: DatabaseState,
  period: 'weekly' | 'monthly'
): AdaptiveProgressReport {
  const days = period === 'weekly' ? 7 : 30;
  const now = Date.now();
  const windowMs = days * 24 * 60 * 60 * 1000;
  const targetSessions = Math.max(1, Math.round((db.adaptiveAssessment.daysPerWeek * days) / 7));

  const currentSessions = db.workoutSessions.filter((s) => now - new Date(s.finishedAt).getTime() <= windowMs);
  const prevSessions = db.workoutSessions.filter((s) => {
    const age = now - new Date(s.finishedAt).getTime();
    return age > windowMs && age <= windowMs * 2;
  });

  const currentFeedback = db.exerciseFeedback.filter((f) => now - new Date(f.timestamp).getTime() <= windowMs);

  const totalVolumeKg = Math.round(currentSessions.reduce((sum, s) => sum + s.totalVolumeKg, 0));
  const previousPeriodVolumeKg = Math.round(prevSessions.reduce((sum, s) => sum + s.totalVolumeKg, 0));
  const volumeDeltaPct =
    previousPeriodVolumeKg > 0
      ? Math.round(((totalVolumeKg - previousPeriodVolumeKg) / previousPeriodVolumeKg) * 100)
      : null;

  const prsCount = currentSessions.reduce((sum, s) => sum + s.prsAchieved.length, 0);
  const painIncidents =
    currentFeedback.filter((f) => f.painReported).length +
    currentSessions.reduce((sum, s) => sum + s.exercises.filter((e) => e.painReported).length, 0);

  // Plateau detection: >= 3 recorded exposures with zero e1RM improvement across latest 3
  const exposuresByEx = new Map<string, { name: string; vals: number[] }>();
  const chronological = db.workoutSessions
    .slice()
    .sort((a, b) => new Date(a.finishedAt).getTime() - new Date(b.finishedAt).getTime());

  for (const s of chronological) {
    for (const ex of s.exercises) {
      const valid = ex.sets.filter((st) => st.completed && !st.isWarmup && st.reps > 0 && st.weightKg > 0);
      if (valid.length === 0) continue;
      const top1RM = Math.max(...valid.map((st) => estimate1RM(st.weightKg, st.reps)));
      const meta = getExerciseById(ex.exerciseId);
      const bucket = exposuresByEx.get(ex.exerciseId) || { name: meta?.name || ex.exerciseId, vals: [] };
      bucket.vals.push(top1RM);
      exposuresByEx.set(ex.exerciseId, bucket);
    }
  }

  const plateaus: AdaptivePlateauItem[] = [];
  for (const [exerciseId, data] of exposuresByEx.entries()) {
    if (data.vals.length < 3) continue;
    const recent3 = data.vals.slice(-3);
    const maxRecent = Math.max(...recent3);
    if (recent3[2] <= recent3[0] + 0.5 && recent3[1] <= recent3[0] + 0.5) {
      plateaus.push({
        exerciseId,
        exerciseName: data.name,
        exposures: data.vals.length,
        best1RM: Math.round(maxRecent * 10) / 10,
        suggestion: 'Try a 1-week micro-deload (-10%), add 1 extra set per week, or switch to a close mechanical variation.',
      });
    }
  }

  const adherencePct = Math.min(100, Math.round((currentSessions.length / targetSessions) * 100));
  const hasSufficientData = currentSessions.length >= 2 || currentFeedback.length >= 3;

  let summary = '';
  let nextAction = '';

  if (!hasSufficientData) {
    summary = `Only ${currentSessions.length} workout session${currentSessions.length === 1 ? '' : 's'} and ${currentFeedback.length} exercise feedback entries recorded in the last ${days} days. Record at least 2–3 sessions for reliable progression and plateau insights.`;
    nextAction = 'Complete today’s assigned workout and submit feedback after each exercise to calibrate real progression.';
  } else {
    summary = `Completed ${currentSessions.length} of ${targetSessions} target sessions (${adherencePct}% adherence) totaling ${totalVolumeKg.toLocaleString()} kg with ${prsCount} PR${prsCount === 1 ? '' : 's'}.`;
    if (painIncidents > 0) {
      nextAction = `${painIncidents} pain flag${painIncidents > 1 ? 's' : ''} logged — prioritize form adjustments, lighter loads, or safety swaps on flagged movements.`;
    } else if (plateaus.length > 0) {
      nextAction = `${plateaus.length} potential plateau${plateaus.length > 1 ? 's' : ''} detected (${plateaus[0].exerciseName}). Consider adjusting rep range or adding a recovery session.`;
    } else {
      nextAction = 'Trend is healthy — continue following double-progression targets while staying within 1–2 RIR.';
    }
  }

  return {
    periodLabel: period === 'weekly' ? 'Last 7 Days' : 'Last 30 Days',
    sessionsCompleted: currentSessions.length,
    sessionsTarget: targetSessions,
    adherencePct,
    totalVolumeKg,
    previousPeriodVolumeKg,
    volumeDeltaPct,
    totalFeedbackLogged: currentFeedback.length,
    painIncidents,
    prsCount,
    plateaus,
    hasSufficientData,
    summary,
    nextAction,
  };
}

/**
 * Deterministic, explainable fallback AI Trainer responder used offline or whenever
 * the Gemini backend is unavailable. Strictly references real recorded database state.
 */
export function answerTrainerDeterministically(question: string, db: DatabaseState): string {
  const q = question.toLowerCase();
  const program = ADAPTIVE_PROGRAMS[db.adaptiveAssessment.programId] || ADAPTIVE_PROGRAMS.muscle_building;
  const recovery = computeMuscleRecoveryMap(db.workoutSessions, db.exerciseFeedback, db.coreTrainerLogs);
  const weekly = buildAdaptiveReport(db, 'weekly');
  const todayPlan = db.adaptiveSchedule[0];

  if (q.includes('tempo') || q.includes('speed') || q.includes('slow') || q.includes('fast') || q.includes('how quickly')) {
    const matched = EXERCISES.find((ex) => q.includes(ex.name.toLowerCase()) || (q.includes('hammer') && ex.id === 'db_hammer_curl') || (q.includes('curl') && ex.id === 'db_bicep_curl') || (q.includes('squat') && ex.id === 'bb_back_squat') || (q.includes('pulldown') && ex.id === 'lat_pulldown') || (q.includes('shoulder press') && ex.id === 'db_shoulder_press') || (q.includes('chest press') && ex.id === 'machine_chest_press'));
    if (matched) {
      const { spec, recoveryZone } = getTempoForExerciseWithDb(matched, db);
      return `**${matched.name} — Movement Speed Guidance**\n• Tempo: **${spec.notation}** (${spec.concentricSec}s lift · ${spec.topPauseSec}s hold · ${spec.eccentricSec}s lower · ${spec.bottomPauseSec}s reset)\n• Recovery Zone: **${recoveryZone}**\n• Goal Mode: ${spec.goalMode}\n\n${spec.rationale}\n\nSafety rule: ${spec.safetyCue} Open the **Rep Tempo** tab to practice every rep with synchronized voice and visual pacing.`;
    }
    const defaults = [
      'Hammer Curl / Biceps Curl: **2-1-3-0** (2s lift, 1s hold, 3s lower)',
      'Chest Press: **2-0-3-0**',
      'Shoulder Press / Squat: **2-0-2-0**',
      'Lat Pulldown: **2-1-2-0**',
    ];
    return `Here are starting tempos tailored by exercise (adjusted automatically in the **Rep Tempo** tab for your goal & recovery):\n• ${defaults.join('\n• ')}\n\nI do not recommend ultra-slow reps for everything — strength and athletic power benefit from crisp controlled lifts, while hypertrophy uses steady lowering without swinging.`;
  }

  if (q.includes('plateau') || q.includes('stuck')) {
    if (weekly.plateaus.length === 0) {
      return db.workoutSessions.length < 3
        ? 'I cannot detect plateaus yet because fewer than 3 sessions with the same exercises are recorded. Keep logging your actual weights and reps honestly.'
        : 'No strength plateaus detected across your logged exercises right now. Keep chasing +1 clean rep per set before increasing weight.';
    }
    const list = weekly.plateaus
      .map((p) => `• ${p.exerciseName} (est. 1RM ~${p.best1RM} kg across ${p.exposures} sessions): ${p.suggestion}`)
      .join('\n');
    return `Here are the plateaus detected from your logged history:\n${list}`;
  }

  if (q.includes('recovery') || q.includes('sore') || q.includes('pain') || q.includes('tired')) {
    const fatigued = Object.values(recovery).filter((r) => r.status !== 'recovered');
    if (fatigued.length === 0) {
      return 'Based on your recorded workout history, all muscle groups currently read as recovered and ready to train.';
    }
    const lines = fatigued
      .map((r) => `• ${r.muscleGroup}: ${r.recoveryPct}% (${r.status.replace('_', ' ')}) — ${r.note}`)
      .join('\n');
    return `Current muscle recovery snapshot from your logged sessions:\n${lines}\n\nSafety rule: I never increase weights for fatigued or pain-flagged muscle groups.`;
  }

  if (q.includes('report') || q.includes('weekly') || q.includes('progress')) {
    return `Weekly Progress Report (${weekly.periodLabel}):\n• Sessions: ${weekly.sessionsCompleted}/${weekly.sessionsTarget} (${weekly.adherencePct}% adherence)\n• Total Volume: ${weekly.totalVolumeKg.toLocaleString()} kg${weekly.volumeDeltaPct !== null ? ` (${weekly.volumeDeltaPct >= 0 ? '+' : ''}${weekly.volumeDeltaPct}% vs prior week)` : ''}\n• PRs: ${weekly.prsCount} · Pain flags: ${weekly.painIncidents}\n\nNext Step: ${weekly.nextAction}`;
  }

  if (q.includes('why') && (q.includes('weight') || q.includes('load') || q.includes('change'))) {
    if (!todayPlan || todayPlan.exercises.length === 0) {
      return 'Today is an active recovery day or no schedule has been generated yet. Complete your Assessment to generate today’s weight prescriptions.';
    }
    const lines = todayPlan.exercises
      .map((ex) => `• ${ex.exerciseName}: ${ex.recommendedWeightKg > 0 ? `${ex.recommendedWeightKg} kg` : 'Bodyweight'} (${ex.sets}×${ex.repRange}) — ${ex.progressionReason}`)
      .join('\n');
    return `Here is the exact evidence behind today’s recommended weights:\n${lines}`;
  }

  if (todayPlan && !todayPlan.isRecoveryDay) {
    return `You are on **${program.name}**. Today’s session is **${todayPlan.title}** (~${todayPlan.estimatedMinutes} min, ${todayPlan.exercises.length} exercises).\n\n${todayPlan.coachBriefing}\n\nRecord your actual weight, reps, effort (1–5), technique quality, and any pain after each exercise so my next prescription adapts accurately.`;
  }

  return `Muscle Mania is running in **Deterministic Coach Mode** on ${program.name}. Recorded data: ${db.workoutSessions.length} workouts, ${db.exerciseFeedback.length} exercise feedback entries. Complete today’s assigned workout or ask about recovery, plateaus, weight rationale, or your weekly report.`;
}
