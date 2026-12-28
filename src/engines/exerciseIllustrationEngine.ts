import { DatabaseState, Exercise } from '../types/fitness';
import { formatWeight } from './science';

/**
 * Unique visual scene identifier — 1-to-1 with every exercise in EXERCISES (63/63)
 * plus a safe fallback for any future or unknown exercise ID.
 */
export type ExerciseSceneId =
  | 'scene_bb_bench_press'
  | 'scene_db_incline_press'
  | 'scene_cable_chest_fly'
  | 'scene_machine_chest_press'
  | 'scene_pushup_weighted'
  | 'scene_dip_chest'
  | 'scene_band_chest_fly'
  | 'scene_pullup_wide'
  | 'scene_lat_pulldown'
  | 'scene_bb_bent_row'
  | 'scene_seated_cable_row'
  | 'scene_db_single_row'
  | 'scene_machine_tbar_row'
  | 'scene_bb_overhead_press'
  | 'scene_db_shoulder_press'
  | 'scene_db_lateral_raise'
  | 'scene_cable_lateral_raise'
  | 'scene_band_face_pull'
  | 'scene_db_incline_curl'
  | 'scene_bb_bicep_curl'
  | 'scene_cable_hammer_curl'
  | 'scene_cable_tricep_pushdown'
  | 'scene_overhead_tricep_ext'
  | 'scene_skull_crusher'
  | 'scene_wrist_curl_forearm'
  | 'scene_farmers_walk'
  | 'scene_cable_crunch'
  | 'scene_hanging_leg_raise'
  | 'scene_plank_weighted'
  | 'scene_bb_back_squat'
  | 'scene_leg_press_45'
  | 'scene_bulgarian_split_squat'
  | 'scene_leg_extension_machine'
  | 'scene_walking_lunge'
  | 'scene_bb_romanian_deadlift'
  | 'scene_seated_leg_curl'
  | 'scene_conventional_deadlift'
  | 'scene_bb_hip_thrust'
  | 'scene_standing_calf_raise'
  | 'scene_kb_burpee_conditioning'
  | 'scene_incline_treadmill_walk'
  | 'scene_thoracic_mobility_flow'
  | 'scene_hip_flexor_stretch'
  | 'scene_db_flat_bench_press'
  | 'scene_db_chest_fly'
  | 'scene_assisted_pullup'
  | 'scene_goblet_squat'
  | 'scene_db_bicep_curl'
  | 'scene_db_hammer_curl'
  | 'scene_bb_decline_bench_press'
  | 'scene_chin_up'
  | 'scene_db_front_raise'
  | 'scene_rear_delt_fly'
  | 'scene_preacher_curl'
  | 'scene_concentration_curl'
  | 'scene_close_grip_bench_press'
  | 'scene_db_tricep_kickback'
  | 'scene_sit_ups'
  | 'scene_floor_crunches'
  | 'scene_mountain_climbers'
  | 'scene_band_bicep_curl'
  | 'scene_band_overhead_press'
  | 'scene_band_row'
  | 'scene_generic_fallback';

export type MovementDirection =
  | 'push'
  | 'pull'
  | 'hinge'
  | 'squat'
  | 'raise'
  | 'curl'
  | 'extend'
  | 'hold'
  | 'move'
  | 'stretch';

export interface ExerciseIllustrationSpec {
  scene: ExerciseSceneId;
  equipmentLabel: string;
  angleTag: 'FRONT' | 'SIDE' | 'BACK' | '3/4';
  primaryLabel: string;
  secondaryLabel: string;
  recommendedWeightHint: string;
  isBodyweight: boolean;
  movementDirection: MovementDirection;
}

export const EXERCISE_ILLUSTRATION_MAP: Record<string, ExerciseIllustrationSpec> = {
  // === CHEST (10) ===
  bb_bench_press: {
    scene: 'scene_bb_bench_press',
    equipmentLabel: 'Flat Bench & Barbell',
    angleTag: 'SIDE',
    primaryLabel: 'Mid Pectoralis Major',
    secondaryLabel: 'Anterior Delts · Triceps',
    recommendedWeightHint: '20–40 kg total (start empty bar)',
    isBodyweight: false,
    movementDirection: 'push',
  },
  db_incline_press: {
    scene: 'scene_db_incline_press',
    equipmentLabel: '30° Incline Bench & Dumbbells',
    angleTag: 'SIDE',
    primaryLabel: 'Upper Chest (Clavicular)',
    secondaryLabel: 'Anterior Delts · Triceps',
    recommendedWeightHint: '6–12 kg per dumbbell',
    isBodyweight: false,
    movementDirection: 'push',
  },
  cable_chest_fly: {
    scene: 'scene_cable_chest_fly',
    equipmentLabel: 'Dual Cable Crossover',
    angleTag: 'FRONT',
    primaryLabel: 'Inner & Mid Chest',
    secondaryLabel: 'Anterior Delts',
    recommendedWeightHint: '5–10 kg per stack',
    isBodyweight: false,
    movementDirection: 'push',
  },
  machine_chest_press: {
    scene: 'scene_machine_chest_press',
    equipmentLabel: 'Chest Press Machine',
    angleTag: 'SIDE',
    primaryLabel: 'Pectoralis Major',
    secondaryLabel: 'Triceps · Front Delts',
    recommendedWeightHint: '20–35 kg stack',
    isBodyweight: false,
    movementDirection: 'push',
  },
  pushup_weighted: {
    scene: 'scene_pushup_weighted',
    equipmentLabel: 'Bodyweight / Mat',
    angleTag: 'SIDE',
    primaryLabel: 'Chest (Full Pec)',
    secondaryLabel: 'Triceps · Shoulders · Core',
    recommendedWeightHint: 'Bodyweight (or knee/incline)',
    isBodyweight: true,
    movementDirection: 'push',
  },
  dip_chest: {
    scene: 'scene_dip_chest',
    equipmentLabel: 'Parallel Dip Bars',
    angleTag: 'SIDE',
    primaryLabel: 'Lower & Outer Chest',
    secondaryLabel: 'Triceps · Anterior Delts',
    recommendedWeightHint: 'Bodyweight (or band assisted)',
    isBodyweight: true,
    movementDirection: 'push',
  },
  band_chest_fly: {
    scene: 'scene_band_chest_fly',
    equipmentLabel: 'Anchor & Resistance Band',
    angleTag: 'FRONT',
    primaryLabel: 'Pectoralis Major',
    secondaryLabel: 'Front Delts',
    recommendedWeightHint: 'Light–Medium tension band',
    isBodyweight: false,
    movementDirection: 'push',
  },
  db_flat_bench_press: {
    scene: 'scene_db_flat_bench_press',
    equipmentLabel: 'Flat Bench & Dumbbells',
    angleTag: '3/4',
    primaryLabel: 'Pectoralis Major',
    secondaryLabel: 'Triceps · Anterior Delts',
    recommendedWeightHint: '8–14 kg per dumbbell',
    isBodyweight: false,
    movementDirection: 'push',
  },
  db_chest_fly: {
    scene: 'scene_db_chest_fly',
    equipmentLabel: 'Flat Bench & Dumbbells',
    angleTag: 'FRONT',
    primaryLabel: 'Sternal Chest Fibers',
    secondaryLabel: 'Anterior Delts',
    recommendedWeightHint: '4–8 kg per dumbbell',
    isBodyweight: false,
    movementDirection: 'push',
  },
  bb_decline_bench_press: {
    scene: 'scene_bb_decline_bench_press',
    equipmentLabel: 'Decline Bench & Barbell',
    angleTag: 'SIDE',
    primaryLabel: 'Lower Chest (Costal)',
    secondaryLabel: 'Triceps · Anterior Delts',
    recommendedWeightHint: '20–40 kg total',
    isBodyweight: false,
    movementDirection: 'push',
  },

  // === BACK (9) ===
  pullup_wide: {
    scene: 'scene_pullup_wide',
    equipmentLabel: 'Overhead Pull-Up Bar',
    angleTag: 'BACK',
    primaryLabel: 'Latissimus Dorsi (Width)',
    secondaryLabel: 'Biceps · Forearms · Traps',
    recommendedWeightHint: 'Bodyweight (overhand wide)',
    isBodyweight: true,
    movementDirection: 'pull',
  },
  lat_pulldown: {
    scene: 'scene_lat_pulldown',
    equipmentLabel: 'Lat Pulldown Station',
    angleTag: 'FRONT',
    primaryLabel: 'Latissimus Dorsi',
    secondaryLabel: 'Biceps · Forearms',
    recommendedWeightHint: '25–40 kg cable stack',
    isBodyweight: false,
    movementDirection: 'pull',
  },
  bb_bent_row: {
    scene: 'scene_bb_bent_row',
    equipmentLabel: 'Olympic Barbell',
    angleTag: 'SIDE',
    primaryLabel: 'Mid-Back & Rhomboids',
    secondaryLabel: 'Lats · Biceps · Hamstrings',
    recommendedWeightHint: '20–40 kg total',
    isBodyweight: false,
    movementDirection: 'pull',
  },
  seated_cable_row: {
    scene: 'scene_seated_cable_row',
    equipmentLabel: 'Low Cable Row & V-Grip',
    angleTag: 'SIDE',
    primaryLabel: 'Mid-Back & Lower Lats',
    secondaryLabel: 'Biceps · Forearms',
    recommendedWeightHint: '25–40 kg cable stack',
    isBodyweight: false,
    movementDirection: 'pull',
  },
  db_single_row: {
    scene: 'scene_db_single_row',
    equipmentLabel: 'Flat Bench & Dumbbell',
    angleTag: 'SIDE',
    primaryLabel: 'Unilateral Lat & Rhomboid',
    secondaryLabel: 'Biceps · Grip Forearms',
    recommendedWeightHint: '8–14 kg dumbbell',
    isBodyweight: false,
    movementDirection: 'pull',
  },
  machine_tbar_row: {
    scene: 'scene_machine_tbar_row',
    equipmentLabel: 'Chest-Supported Row Machine',
    angleTag: 'SIDE',
    primaryLabel: 'Upper & Mid Back',
    secondaryLabel: 'Rear Delts · Biceps',
    recommendedWeightHint: '20–35 kg stack/plates',
    isBodyweight: false,
    movementDirection: 'pull',
  },
  assisted_pullup: {
    scene: 'scene_assisted_pullup',
    equipmentLabel: 'Pull-Up Bar & Assist Band',
    angleTag: 'BACK',
    primaryLabel: 'Latissimus Dorsi',
    secondaryLabel: 'Biceps · Forearms',
    recommendedWeightHint: 'Medium–Heavy assist band',
    isBodyweight: true,
    movementDirection: 'pull',
  },
  chin_up: {
    scene: 'scene_chin_up',
    equipmentLabel: 'Pull-Up Bar (Underhand)',
    angleTag: 'FRONT',
    primaryLabel: 'Lower Lats & Mid-Back',
    secondaryLabel: 'Biceps · Core · Forearms',
    recommendedWeightHint: 'Bodyweight (supinated grip)',
    isBodyweight: true,
    movementDirection: 'pull',
  },
  band_row: {
    scene: 'scene_band_row',
    equipmentLabel: 'Resistance Band (Seated)',
    angleTag: 'SIDE',
    primaryLabel: 'Mid-Back & Lats',
    secondaryLabel: 'Rear Delts · Biceps',
    recommendedWeightHint: 'Medium tension loop band',
    isBodyweight: false,
    movementDirection: 'pull',
  },

  // === SHOULDERS (8) ===
  bb_overhead_press: {
    scene: 'scene_bb_overhead_press',
    equipmentLabel: 'Standing Barbell',
    angleTag: 'FRONT',
    primaryLabel: 'Anterior & Lateral Delts',
    secondaryLabel: 'Triceps · Upper Core',
    recommendedWeightHint: '20–30 kg total barbell',
    isBodyweight: false,
    movementDirection: 'push',
  },
  db_shoulder_press: {
    scene: 'scene_db_shoulder_press',
    equipmentLabel: 'Upright Bench & Dumbbells',
    angleTag: 'FRONT',
    primaryLabel: 'Anterior & Medial Delts',
    secondaryLabel: 'Triceps',
    recommendedWeightHint: '6–12 kg per dumbbell',
    isBodyweight: false,
    movementDirection: 'push',
  },
  db_lateral_raise: {
    scene: 'scene_db_lateral_raise',
    equipmentLabel: 'Standing Dumbbells',
    angleTag: 'FRONT',
    primaryLabel: 'Lateral (Side) Deltoid',
    secondaryLabel: 'Upper Traps · Forearms',
    recommendedWeightHint: '3–6 kg per dumbbell',
    isBodyweight: false,
    movementDirection: 'raise',
  },
  cable_lateral_raise: {
    scene: 'scene_cable_lateral_raise',
    equipmentLabel: 'Low Cable Pulley',
    angleTag: 'FRONT',
    primaryLabel: 'Lateral Deltoid (Constant)',
    secondaryLabel: 'Stabilizer Cuff',
    recommendedWeightHint: '2.5–5 kg cable stack',
    isBodyweight: false,
    movementDirection: 'raise',
  },
  band_face_pull: {
    scene: 'scene_band_face_pull',
    equipmentLabel: 'High Anchor & Band/Rope',
    angleTag: 'SIDE',
    primaryLabel: 'Rear Delts & Rotator Cuff',
    secondaryLabel: 'Upper Traps · Rhomboids',
    recommendedWeightHint: 'Light tension band / 7–12 kg',
    isBodyweight: false,
    movementDirection: 'pull',
  },
  db_front_raise: {
    scene: 'scene_db_front_raise',
    equipmentLabel: 'Standing Dumbbells',
    angleTag: 'SIDE',
    primaryLabel: 'Anterior (Front) Deltoid',
    secondaryLabel: 'Upper Chest · Core',
    recommendedWeightHint: '3–6 kg per dumbbell',
    isBodyweight: false,
    movementDirection: 'raise',
  },
  rear_delt_fly: {
    scene: 'scene_rear_delt_fly',
    equipmentLabel: 'Hinged Stance & Dumbbells',
    angleTag: 'SIDE',
    primaryLabel: 'Posterior (Rear) Deltoid',
    secondaryLabel: 'Rhomboids · Mid Traps',
    recommendedWeightHint: '3–6 kg per dumbbell',
    isBodyweight: false,
    movementDirection: 'raise',
  },
  band_overhead_press: {
    scene: 'scene_band_overhead_press',
    equipmentLabel: 'Standing Resistance Band',
    angleTag: 'FRONT',
    primaryLabel: 'Anterior & Lateral Delts',
    secondaryLabel: 'Triceps · Core',
    recommendedWeightHint: 'Light–Medium tension band',
    isBodyweight: false,
    movementDirection: 'push',
  },

  // === BICEPS (8) ===
  db_incline_curl: {
    scene: 'scene_db_incline_curl',
    equipmentLabel: '45° Incline Bench & DBs',
    angleTag: 'SIDE',
    primaryLabel: 'Biceps Long Head (Peak)',
    secondaryLabel: 'Brachialis · Forearms',
    recommendedWeightHint: '4–8 kg per dumbbell',
    isBodyweight: false,
    movementDirection: 'curl',
  },
  bb_bicep_curl: {
    scene: 'scene_bb_bicep_curl',
    equipmentLabel: 'EZ-Bar / Straight Barbell',
    angleTag: 'FRONT',
    primaryLabel: 'Biceps Brachii',
    secondaryLabel: 'Forearms',
    recommendedWeightHint: '15–25 kg total bar',
    isBodyweight: false,
    movementDirection: 'curl',
  },
  cable_hammer_curl: {
    scene: 'scene_cable_hammer_curl',
    equipmentLabel: 'Low Cable & Rope Attachment',
    angleTag: 'SIDE',
    primaryLabel: 'Brachialis & Brachioradialis',
    secondaryLabel: 'Biceps Brachii',
    recommendedWeightHint: '10–18 kg cable stack',
    isBodyweight: false,
    movementDirection: 'curl',
  },
  db_bicep_curl: {
    scene: 'scene_db_bicep_curl',
    equipmentLabel: 'Standing Dumbbells',
    angleTag: 'FRONT',
    primaryLabel: 'Biceps Brachii',
    secondaryLabel: 'Forearms',
    recommendedWeightHint: '5–10 kg per dumbbell',
    isBodyweight: false,
    movementDirection: 'curl',
  },
  db_hammer_curl: {
    scene: 'scene_db_hammer_curl',
    equipmentLabel: 'Neutral-Grip Dumbbells',
    angleTag: '3/4',
    primaryLabel: 'Brachialis & Brachioradialis',
    secondaryLabel: 'Biceps Brachii',
    recommendedWeightHint: '6–10 kg per dumbbell',
    isBodyweight: false,
    movementDirection: 'curl',
  },
  preacher_curl: {
    scene: 'scene_preacher_curl',
    equipmentLabel: 'Preacher Pad & Dumbbell',
    angleTag: 'SIDE',
    primaryLabel: 'Short Head Biceps',
    secondaryLabel: 'Brachialis · Forearms',
    recommendedWeightHint: '5–8 kg (or light EZ bar)',
    isBodyweight: false,
    movementDirection: 'curl',
  },
  concentration_curl: {
    scene: 'scene_concentration_curl',
    equipmentLabel: 'Seated Bench & Dumbbell',
    angleTag: '3/4',
    primaryLabel: 'Biceps Brachii Peak',
    secondaryLabel: 'Forearms',
    recommendedWeightHint: '4–8 kg dumbbell',
    isBodyweight: false,
    movementDirection: 'curl',
  },
  band_bicep_curl: {
    scene: 'scene_band_bicep_curl',
    equipmentLabel: 'Underfoot Resistance Band',
    angleTag: 'FRONT',
    primaryLabel: 'Biceps Brachii',
    secondaryLabel: 'Forearms',
    recommendedWeightHint: 'Light–Medium tension band',
    isBodyweight: false,
    movementDirection: 'curl',
  },

  // === TRICEPS (5) ===
  cable_tricep_pushdown: {
    scene: 'scene_cable_tricep_pushdown',
    equipmentLabel: 'High Cable & Rope',
    angleTag: 'SIDE',
    primaryLabel: 'Lateral & Medial Triceps',
    secondaryLabel: 'Forearms',
    recommendedWeightHint: '10–20 kg cable stack',
    isBodyweight: false,
    movementDirection: 'extend',
  },
  overhead_tricep_ext: {
    scene: 'scene_overhead_tricep_ext',
    equipmentLabel: 'Cable Rope (Overhead)',
    angleTag: 'SIDE',
    primaryLabel: 'Triceps Long Head',
    secondaryLabel: 'Core Stabilizers',
    recommendedWeightHint: '10–18 kg cable stack',
    isBodyweight: false,
    movementDirection: 'extend',
  },
  skull_crusher: {
    scene: 'scene_skull_crusher',
    equipmentLabel: 'Flat Bench & EZ-Bar',
    angleTag: 'SIDE',
    primaryLabel: 'All 3 Triceps Heads',
    secondaryLabel: 'Forearms',
    recommendedWeightHint: '12–20 kg total bar',
    isBodyweight: false,
    movementDirection: 'extend',
  },
  close_grip_bench_press: {
    scene: 'scene_close_grip_bench_press',
    equipmentLabel: 'Flat Bench & Barbell',
    angleTag: 'SIDE',
    primaryLabel: 'Triceps Brachii (Compound)',
    secondaryLabel: 'Inner Chest · Front Delts',
    recommendedWeightHint: '20–35 kg total barbell',
    isBodyweight: false,
    movementDirection: 'push',
  },
  db_tricep_kickback: {
    scene: 'scene_db_tricep_kickback',
    equipmentLabel: 'Bench Support & Dumbbell',
    angleTag: 'SIDE',
    primaryLabel: 'Lateral Triceps Head',
    secondaryLabel: 'Rear Delts',
    recommendedWeightHint: '3–6 kg dumbbell',
    isBodyweight: false,
    movementDirection: 'extend',
  },

  // === FOREARMS (2) ===
  wrist_curl_forearm: {
    scene: 'scene_wrist_curl_forearm',
    equipmentLabel: 'Bench & Wrist Dumbbell',
    angleTag: 'SIDE',
    primaryLabel: 'Forearm Wrist Flexors',
    secondaryLabel: 'Grip Muscles',
    recommendedWeightHint: '4–8 kg dumbbell',
    isBodyweight: false,
    movementDirection: 'curl',
  },
  farmers_walk: {
    scene: 'scene_farmers_walk',
    equipmentLabel: 'Heavy Pair of Dumbbells',
    angleTag: 'FRONT',
    primaryLabel: 'Forearms & Grip Crush',
    secondaryLabel: 'Traps · Core · Glutes',
    recommendedWeightHint: '10–20 kg per hand (20–40m)',
    isBodyweight: false,
    movementDirection: 'move',
  },

  // === ABS & CORE (6) ===
  cable_crunch: {
    scene: 'scene_cable_crunch',
    equipmentLabel: 'High Cable & Rope',
    angleTag: 'SIDE',
    primaryLabel: 'Rectus Abdominis (Upper)',
    secondaryLabel: 'Obliques',
    recommendedWeightHint: '15–25 kg cable stack',
    isBodyweight: false,
    movementDirection: 'curl',
  },
  hanging_leg_raise: {
    scene: 'scene_hanging_leg_raise',
    equipmentLabel: 'Overhead Pull-Up Bar',
    angleTag: 'SIDE',
    primaryLabel: 'Lower Rectus Abdominis',
    secondaryLabel: 'Hip Flexors · Grip',
    recommendedWeightHint: 'Bodyweight (start knees bent)',
    isBodyweight: true,
    movementDirection: 'raise',
  },
  plank_weighted: {
    scene: 'scene_plank_weighted',
    equipmentLabel: 'Exercise Mat (Forearm)',
    angleTag: 'SIDE',
    primaryLabel: 'Transverse Core & Abs',
    secondaryLabel: 'Shoulders · Glutes',
    recommendedWeightHint: 'Bodyweight · 30–60s hold',
    isBodyweight: true,
    movementDirection: 'hold',
  },
  sit_ups: {
    scene: 'scene_sit_ups',
    equipmentLabel: 'Exercise Mat (Bodyweight)',
    angleTag: 'SIDE',
    primaryLabel: 'Rectus Abdominis',
    secondaryLabel: 'Hip Flexors',
    recommendedWeightHint: 'Bodyweight · full torso roll',
    isBodyweight: true,
    movementDirection: 'curl',
  },
  floor_crunches: {
    scene: 'scene_floor_crunches',
    equipmentLabel: 'Exercise Mat (Bodyweight)',
    angleTag: 'SIDE',
    primaryLabel: 'Upper Rectus Abdominis',
    secondaryLabel: 'Deep Core',
    recommendedWeightHint: 'Bodyweight · slow squeeze',
    isBodyweight: true,
    movementDirection: 'curl',
  },
  mountain_climbers: {
    scene: 'scene_mountain_climbers',
    equipmentLabel: 'Exercise Mat (High Plank)',
    angleTag: 'SIDE',
    primaryLabel: 'Dynamic Core & Abs',
    secondaryLabel: 'Shoulders · Quads · Cardio',
    recommendedWeightHint: 'Bodyweight · steady tempo',
    isBodyweight: true,
    movementDirection: 'move',
  },

  // === LEGS: QUADS & HAMSTRINGS (9) ===
  bb_back_squat: {
    scene: 'scene_bb_back_squat',
    equipmentLabel: 'Squat Rack & Barbell',
    angleTag: 'SIDE',
    primaryLabel: 'Quadriceps & Glutes',
    secondaryLabel: 'Hamstrings · Core',
    recommendedWeightHint: '20–40 kg total barbell',
    isBodyweight: false,
    movementDirection: 'squat',
  },
  leg_press_45: {
    scene: 'scene_leg_press_45',
    equipmentLabel: '45° Leg Press Sled',
    angleTag: 'SIDE',
    primaryLabel: 'Quadriceps',
    secondaryLabel: 'Glutes · Hamstrings',
    recommendedWeightHint: '40–80 kg plates added',
    isBodyweight: false,
    movementDirection: 'push',
  },
  bulgarian_split_squat: {
    scene: 'scene_bulgarian_split_squat',
    equipmentLabel: 'Rear Bench & Dumbbells',
    angleTag: 'SIDE',
    primaryLabel: 'Quadriceps & Glutes',
    secondaryLabel: 'Hamstrings · Stabilizers',
    recommendedWeightHint: 'Bodyweight or 4–8 kg/hand',
    isBodyweight: false,
    movementDirection: 'squat',
  },
  leg_extension_machine: {
    scene: 'scene_leg_extension_machine',
    equipmentLabel: 'Leg Extension Machine',
    angleTag: 'SIDE',
    primaryLabel: 'Quadriceps (Isolated)',
    secondaryLabel: 'Rectus Femoris',
    recommendedWeightHint: '15–30 kg stack',
    isBodyweight: false,
    movementDirection: 'extend',
  },
  walking_lunge: {
    scene: 'scene_walking_lunge',
    equipmentLabel: 'Open Lane & Dumbbells',
    angleTag: 'SIDE',
    primaryLabel: 'Quadriceps & Glutes',
    secondaryLabel: 'Hamstrings · Calves',
    recommendedWeightHint: 'Bodyweight or 5–10 kg/hand',
    isBodyweight: false,
    movementDirection: 'squat',
  },
  goblet_squat: {
    scene: 'scene_goblet_squat',
    equipmentLabel: 'Single Dumbbell (Goblet)',
    angleTag: '3/4',
    primaryLabel: 'Quadriceps & Glutes',
    secondaryLabel: 'Hamstrings · Upper Back',
    recommendedWeightHint: '8–16 kg dumbbell',
    isBodyweight: false,
    movementDirection: 'squat',
  },
  bb_romanian_deadlift: {
    scene: 'scene_bb_romanian_deadlift',
    equipmentLabel: 'Olympic Barbell',
    angleTag: 'SIDE',
    primaryLabel: 'Hamstrings & Glutes',
    secondaryLabel: 'Lower Back · Forearms',
    recommendedWeightHint: '20–40 kg total barbell',
    isBodyweight: false,
    movementDirection: 'hinge',
  },
  seated_leg_curl: {
    scene: 'scene_seated_leg_curl',
    equipmentLabel: 'Seated Leg Curl Machine',
    angleTag: 'SIDE',
    primaryLabel: 'Hamstrings (Isolated)',
    secondaryLabel: 'Calves',
    recommendedWeightHint: '15–30 kg stack',
    isBodyweight: false,
    movementDirection: 'curl',
  },
  conventional_deadlift: {
    scene: 'scene_conventional_deadlift',
    equipmentLabel: 'Barbell & Bumper Plates',
    angleTag: 'SIDE',
    primaryLabel: 'Posterior Chain (Hams/Back)',
    secondaryLabel: 'Glutes · Quads · Forearms',
    recommendedWeightHint: '40–60 kg total (learn hinge)',
    isBodyweight: false,
    movementDirection: 'hinge',
  },

  // === GLUTES (2) ===
  bb_hip_thrust: {
    scene: 'scene_bb_hip_thrust',
    equipmentLabel: 'Bench, Pad & Barbell',
    angleTag: 'SIDE',
    primaryLabel: 'Gluteus Maximus',
    secondaryLabel: 'Hamstrings · Core',
    recommendedWeightHint: '20–40 kg barbell w/ pad',
    isBodyweight: false,
    movementDirection: 'hinge',
  },
  hip_flexor_stretch: {
    scene: 'scene_hip_flexor_stretch',
    equipmentLabel: 'Mat (Half-Kneeling)',
    angleTag: 'SIDE',
    primaryLabel: 'Hip Flexor & Glute Balance',
    secondaryLabel: 'Quadriceps · Core',
    recommendedWeightHint: 'Bodyweight · 45s per side',
    isBodyweight: true,
    movementDirection: 'stretch',
  },

  // === CALVES (1) ===
  standing_calf_raise: {
    scene: 'scene_standing_calf_raise',
    equipmentLabel: 'Standing Calf Raise Machine',
    angleTag: 'SIDE',
    primaryLabel: 'Gastrocnemius & Soleus',
    secondaryLabel: 'Ankle Stabilizers',
    recommendedWeightHint: '20–40 kg stack/pads',
    isBodyweight: false,
    movementDirection: 'raise',
  },

  // === FULL BODY, CARDIO & MOBILITY (3) ===
  kb_burpee_conditioning: {
    scene: 'scene_kb_burpee_conditioning',
    equipmentLabel: 'Open Floor Space',
    angleTag: 'SIDE',
    primaryLabel: 'Full Body Conditioning',
    secondaryLabel: 'Chest · Quads · Abs · Heart',
    recommendedWeightHint: 'Bodyweight · paced intervals',
    isBodyweight: true,
    movementDirection: 'move',
  },
  incline_treadmill_walk: {
    scene: 'scene_incline_treadmill_walk',
    equipmentLabel: 'Incline Treadmill',
    angleTag: 'SIDE',
    primaryLabel: 'Cardio & Lower Body',
    secondaryLabel: 'Glutes · Hamstrings · Calves',
    recommendedWeightHint: '8–12% incline · 4.5–5.5 km/h',
    isBodyweight: true,
    movementDirection: 'move',
  },
  thoracic_mobility_flow: {
    scene: 'scene_thoracic_mobility_flow',
    equipmentLabel: 'Exercise Mat (Floor)',
    angleTag: '3/4',
    primaryLabel: 'Thoracic Spine Mobility',
    secondaryLabel: 'Chest · Back · Shoulders',
    recommendedWeightHint: 'Bodyweight · controlled breath',
    isBodyweight: true,
    movementDirection: 'stretch',
  },
};

export function getExerciseIllustrationSpec(exercise?: Exercise | null): ExerciseIllustrationSpec {
  if (!exercise) {
    return {
      scene: 'scene_generic_fallback',
      equipmentLabel: 'Standard Gym Equipment',
      angleTag: 'FRONT',
      primaryLabel: 'Target Muscle Group',
      secondaryLabel: 'Stabilizers',
      recommendedWeightHint: 'Start light with strict form',
      isBodyweight: false,
      movementDirection: 'push',
    };
  }

  const found = EXERCISE_ILLUSTRATION_MAP[exercise.id];
  if (found) return found;

  return {
    scene: 'scene_generic_fallback',
    equipmentLabel: exercise.equipment,
    angleTag: 'FRONT',
    primaryLabel: exercise.primaryMuscle,
    secondaryLabel: exercise.secondaryMuscles.length
      ? exercise.secondaryMuscles.join(' · ')
      : 'Core Stabilizers',
    recommendedWeightHint:
      exercise.equipment === 'Bodyweight' ||
      exercise.equipment === 'Mobility' ||
      exercise.equipment === 'Stretching'
        ? 'Bodyweight · controlled tempo'
        : 'Start light for 12–15 clean reps',
    isBodyweight: exercise.equipment === 'Bodyweight',
    movementDirection: 'push',
  };
}

/**
 * Returns the user's personalized working weight based on their logged history,
 * or falls back cleanly to a conservative beginner calibration hint.
 */
export function computeRecommendedWeight(
  exercise: Exercise,
  db: Pick<DatabaseState, 'workoutSessions' | 'settings'>
): { display: string; source: 'logged' | 'guide' } {
  const sessions = db.workoutSessions || [];
  let bestWeight = 0;
  for (let i = sessions.length - 1; i >= 0; i--) {
    const entry = sessions[i].exercises.find((e) => e.exerciseId === exercise.id);
    if (!entry) continue;
    for (const s of entry.sets) {
      if (s.completed && s.weightKg > bestWeight) {
        bestWeight = s.weightKg;
      }
    }
    if (bestWeight > 0) break;
  }

  if (bestWeight > 0) {
    return {
      display: `${formatWeight(bestWeight, db.settings.units)} (last top set)`,
      source: 'logged',
    };
  }

  const spec = getExerciseIllustrationSpec(exercise);
  return {
    display: spec.recommendedWeightHint,
    source: 'guide',
  };
}
