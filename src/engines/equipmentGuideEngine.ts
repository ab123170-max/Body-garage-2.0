import { EXERCISES, getExerciseById } from '../data/exercises';
import { Exercise, MuscleGroup, ProgramDay } from '../types/fitness';

export type EquipmentCategoryId =
  | 'machines'
  | 'dumbbells'
  | 'barbells'
  | 'cables'
  | 'benches'
  | 'bodyweight'
  | 'resistance'
  | 'optional';

export interface EquipmentCategoryMeta {
  id: EquipmentCategoryId;
  code: string;
  label: string;
  shortLabel: string;
  accentHex: string;
}

export const EQUIPMENT_CATEGORIES: EquipmentCategoryMeta[] = [
  { id: 'machines', code: 'A', label: 'Machines', shortLabel: 'Machines', accentHex: '#F97316' },
  { id: 'dumbbells', code: 'B', label: 'Dumbbells & Free Weights', shortLabel: 'Dumbbells', accentHex: '#F97316' },
  { id: 'barbells', code: 'C', label: 'Barbells & Weight Plates', shortLabel: 'Barbells', accentHex: '#F59E0B' },
  { id: 'cables', code: 'D', label: 'Cable Equipment', shortLabel: 'Cables', accentHex: '#38BDF8' },
  { id: 'benches', code: 'E', label: 'Benches & Support Equipment', shortLabel: 'Benches', accentHex: '#94A3B8' },
  { id: 'bodyweight', code: 'F', label: 'Bodyweight Equipment', shortLabel: 'Bodyweight', accentHex: '#10B981' },
  { id: 'resistance', code: 'G', label: 'Resistance Equipment', shortLabel: 'Bands', accentHex: '#22C55E' },
  { id: 'optional', code: 'H', label: 'Optional Equipment', shortLabel: 'Optional', accentHex: '#A78BFA' },
];

export type EquipmentArtKey =
  | 'chest_press_machine'
  | 'tbar_row_machine'
  | 'leg_press_machine'
  | 'leg_extension_machine'
  | 'seated_leg_curl_machine'
  | 'standing_calf_machine'
  | 'incline_treadmill'
  | 'adjustable_dumbbells'
  | 'heavy_dumbbells'
  | 'olympic_barbell'
  | 'ez_curl_bar'
  | 'bumper_plates'
  | 'squat_rack'
  | 'cable_crossover'
  | 'lat_pulldown_station'
  | 'seated_cable_row'
  | 'cable_rope_attachment'
  | 'flat_bench'
  | 'incline_bench'
  | 'decline_bench'
  | 'preacher_pad'
  | 'hip_thrust_bench'
  | 'pullup_bar'
  | 'dip_bars'
  | 'exercise_mat'
  | 'resistance_bands'
  | 'assist_band'
  | 'lifting_belt'
  | 'wrist_straps'
  | 'barbell_pad'
  | 'foam_roller'
  | 'pec_deck'
  | 'smith_machine'
  | 'stationary_bike'
  | 'kettlebell'
  | 'timer_chalk';

export interface EquipmentCatalogItem {
  id: string;
  name: string;
  category: EquipmentCategoryId;
  muscleGroups: MuscleGroup[];
  artKey: EquipmentArtKey;
  defaultRequired: boolean;
  description: string;
}

export const EQUIPMENT_CATALOG: EquipmentCatalogItem[] = [
  // A. Machines
  {
    id: 'eq_chest_press_machine',
    name: 'Converging Chest Press Machine',
    category: 'machines',
    muscleGroups: ['Chest', 'Shoulders', 'Triceps'],
    artKey: 'chest_press_machine',
    defaultRequired: true,
    description: 'Guided pressing path for safe chest overload.',
  },
  {
    id: 'eq_tbar_row_machine',
    name: 'Chest-Supported Row Machine',
    category: 'machines',
    muscleGroups: ['Back', 'Biceps', 'Shoulders'],
    artKey: 'tbar_row_machine',
    defaultRequired: true,
    description: 'Eliminates lower-back fatigue during heavy rows.',
  },
  {
    id: 'eq_leg_press_machine',
    name: '45° Leg Press Machine',
    category: 'machines',
    muscleGroups: ['Quadriceps', 'Glutes', 'Hamstrings'],
    artKey: 'leg_press_machine',
    defaultRequired: true,
    description: 'High-load sled press for quad and glute mass.',
  },
  {
    id: 'eq_leg_extension_machine',
    name: 'Seated Leg Extension Machine',
    category: 'machines',
    muscleGroups: ['Quadriceps'],
    artKey: 'leg_extension_machine',
    defaultRequired: true,
    description: 'Direct quadriceps isolation at full knee extension.',
  },
  {
    id: 'eq_seated_leg_curl_machine',
    name: 'Seated Hamstring Leg Curl',
    category: 'machines',
    muscleGroups: ['Hamstrings', 'Calves'],
    artKey: 'seated_leg_curl_machine',
    defaultRequired: true,
    description: 'Stretch-mediated knee flexion for hamstrings.',
  },
  {
    id: 'eq_standing_calf_machine',
    name: 'Standing Calf Raise Machine',
    category: 'machines',
    muscleGroups: ['Calves'],
    artKey: 'standing_calf_machine',
    defaultRequired: true,
    description: 'Loaded shoulder-pad station for full calf stretch.',
  },
  {
    id: 'eq_incline_treadmill',
    name: 'Incline Motorized Treadmill',
    category: 'machines',
    muscleGroups: ['Full Body', 'Glutes', 'Calves'],
    artKey: 'incline_treadmill',
    defaultRequired: true,
    description: 'Adjustable grade cardio belt for fat-loss walking.',
  },

  // B. Dumbbells & Free Weights
  {
    id: 'eq_dumbbells_pair',
    name: 'Adjustable / Hex Dumbbells',
    category: 'dumbbells',
    muscleGroups: ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Quadriceps'],
    artKey: 'adjustable_dumbbells',
    defaultRequired: true,
    description: 'Versatile free weights for balanced unilateral work.',
  },
  {
    id: 'eq_heavy_dumbbells',
    name: 'Heavy Carry Dumbbells',
    category: 'dumbbells',
    muscleGroups: ['Forearms', 'Shoulders', 'Abs', 'Glutes'],
    artKey: 'heavy_dumbbells',
    defaultRequired: true,
    description: 'Loaded pairs for farmer carries and heavy rows.',
  },

  // C. Barbells & Weight Plates
  {
    id: 'eq_olympic_barbell',
    name: 'Olympic Barbell (20 kg)',
    category: 'barbells',
    muscleGroups: ['Chest', 'Back', 'Quadriceps', 'Hamstrings', 'Glutes', 'Shoulders'],
    artKey: 'olympic_barbell',
    defaultRequired: true,
    description: 'Standard 7-ft steel bar for foundational compound lifts.',
  },
  {
    id: 'eq_ez_curl_bar',
    name: 'EZ-Curl Barbell',
    category: 'barbells',
    muscleGroups: ['Biceps', 'Triceps', 'Forearms'],
    artKey: 'ez_curl_bar',
    defaultRequired: true,
    description: 'Angled cambered bar that protects wrists on curls and extensions.',
  },
  {
    id: 'eq_bumper_plates',
    name: 'Calibrated Bumper / Iron Plates',
    category: 'barbells',
    muscleGroups: ['Full Body'],
    artKey: 'bumper_plates',
    defaultRequired: true,
    description: '1.25 kg to 25 kg weight plates for progressive overload.',
  },
  {
    id: 'eq_squat_rack',
    name: 'Power Rack / Squat Stand',
    category: 'barbells',
    muscleGroups: ['Quadriceps', 'Shoulders', 'Chest', 'Glutes'],
    artKey: 'squat_rack',
    defaultRequired: true,
    description: 'Safety spotter arms and J-hooks for heavy barbell sets.',
  },

  // D. Cable Equipment
  {
    id: 'eq_cable_crossover',
    name: 'Dual Cable Crossover Tower',
    category: 'cables',
    muscleGroups: ['Chest', 'Shoulders', 'Biceps', 'Triceps', 'Abs'],
    artKey: 'cable_crossover',
    defaultRequired: true,
    description: 'Adjustable dual pulleys for constant-tension arcs.',
  },
  {
    id: 'eq_lat_pulldown_station',
    name: 'Lat Pulldown Cable Station',
    category: 'cables',
    muscleGroups: ['Back', 'Biceps', 'Forearms'],
    artKey: 'lat_pulldown_station',
    defaultRequired: true,
    description: 'Overhead pulley with thigh lock pads for vertical pulling.',
  },
  {
    id: 'eq_seated_cable_row',
    name: 'Low Cable Row Station',
    category: 'cables',
    muscleGroups: ['Back', 'Biceps', 'Forearms'],
    artKey: 'seated_cable_row',
    defaultRequired: true,
    description: 'Seated horizontal pulley for mid-back thickness.',
  },
  {
    id: 'eq_cable_rope',
    name: 'Tricep Rope & Handle Attachments',
    category: 'cables',
    muscleGroups: ['Triceps', 'Biceps', 'Shoulders', 'Abs'],
    artKey: 'cable_rope_attachment',
    defaultRequired: true,
    description: 'Braided rope, D-handles, and V-grip cable accessories.',
  },

  // E. Benches & Support Equipment
  {
    id: 'eq_flat_bench',
    name: 'Flat Utility Bench',
    category: 'benches',
    muscleGroups: ['Chest', 'Triceps', 'Back', 'Biceps', 'Forearms'],
    artKey: 'flat_bench',
    defaultRequired: true,
    description: 'Rigid padded flat bench for presses, rows, and skull crushers.',
  },
  {
    id: 'eq_incline_bench',
    name: 'Adjustable Incline Bench (30–85°)',
    category: 'benches',
    muscleGroups: ['Chest', 'Shoulders', 'Biceps'],
    artKey: 'incline_bench',
    defaultRequired: true,
    description: 'Multi-angle seat/backrest for upper chest, presses, and curls.',
  },
  {
    id: 'eq_decline_bench',
    name: 'Decline Bench w/ Foot Lock',
    category: 'benches',
    muscleGroups: ['Chest', 'Triceps', 'Abs'],
    artKey: 'decline_bench',
    defaultRequired: true,
    description: 'Negative-angle bench targeting lower pectorals.',
  },
  {
    id: 'eq_preacher_pad',
    name: 'Preacher Curl Pad Bench',
    category: 'benches',
    muscleGroups: ['Biceps', 'Forearms'],
    artKey: 'preacher_pad',
    defaultRequired: true,
    description: 'Angled arm pad that locks elbows to isolate biceps.',
  },
  {
    id: 'eq_hip_thrust_bench',
    name: 'Hip Thrust Box / Bench',
    category: 'benches',
    muscleGroups: ['Glutes', 'Hamstrings'],
    artKey: 'hip_thrust_bench',
    defaultRequired: true,
    description: 'Stable low-height pad for upper-back bracing on glute drives.',
  },

  // F. Bodyweight Equipment
  {
    id: 'eq_pullup_bar',
    name: 'Overhead Pull-Up Bar',
    category: 'bodyweight',
    muscleGroups: ['Back', 'Biceps', 'Abs', 'Forearms'],
    artKey: 'pullup_bar',
    defaultRequired: true,
    description: 'Knurled rig bar for pull-ups, chin-ups, and hanging leg raises.',
  },
  {
    id: 'eq_dip_bars',
    name: 'Parallel Dip Station',
    category: 'bodyweight',
    muscleGroups: ['Chest', 'Triceps', 'Shoulders'],
    artKey: 'dip_bars',
    defaultRequired: true,
    description: 'Twin sturdy bars for chest dips and triceps lockouts.',
  },
  {
    id: 'eq_exercise_mat',
    name: 'Cushioned Exercise / Mobility Mat',
    category: 'bodyweight',
    muscleGroups: ['Abs', 'Full Body', 'Glutes', 'Chest'],
    artKey: 'exercise_mat',
    defaultRequired: true,
    description: 'Non-slip floor mat for core work, push-ups, and stretching.',
  },

  // G. Resistance Equipment
  {
    id: 'eq_resistance_bands',
    name: 'Loop Resistance Bands Set',
    category: 'resistance',
    muscleGroups: ['Shoulders', 'Chest', 'Back', 'Biceps'],
    artKey: 'resistance_bands',
    defaultRequired: true,
    description: 'Light, medium, and heavy bands for flies, rows, and face pulls.',
  },
  {
    id: 'eq_assist_band',
    name: 'Pull-Up Assistance Band',
    category: 'resistance',
    muscleGroups: ['Back', 'Biceps'],
    artKey: 'assist_band',
    defaultRequired: false,
    description: 'Thick loop band supporting clean bodyweight pull-up reps.',
  },

  // H. Optional Equipment
  {
    id: 'eq_lifting_belt',
    name: 'Weightlifting Leather Belt',
    category: 'optional',
    muscleGroups: ['Abs', 'Back', 'Quadriceps', 'Hamstrings'],
    artKey: 'lifting_belt',
    defaultRequired: false,
    description: 'Intra-abdominal bracing support for heavy compounds.',
  },
  {
    id: 'eq_wrist_straps',
    name: 'Lifting Straps & Wrist Wraps',
    category: 'optional',
    muscleGroups: ['Forearms', 'Back', 'Hamstrings'],
    artKey: 'wrist_straps',
    defaultRequired: false,
    description: 'Optional grip reinforcement for heavy RDLs, deadlifts, and rows.',
  },
  {
    id: 'eq_barbell_pad',
    name: 'High-Density Barbell Foam Pad',
    category: 'optional',
    muscleGroups: ['Glutes', 'Quadriceps'],
    artKey: 'barbell_pad',
    defaultRequired: false,
    description: 'Padded collar for comfortable barbell hip thrusts and squats.',
  },
  {
    id: 'eq_foam_roller',
    name: 'Mobility Foam Roller',
    category: 'optional',
    muscleGroups: ['Full Body', 'Back', 'Quadriceps'],
    artKey: 'foam_roller',
    defaultRequired: false,
    description: 'Optional myofascial release for warm-up and cool-down.',
  },
  {
    id: 'eq_pec_deck',
    name: 'Pec Deck / Butterfly Machine',
    category: 'machines',
    muscleGroups: ['Chest', 'Shoulders'],
    artKey: 'pec_deck',
    defaultRequired: false,
    description: 'Constant-tension horizontal chest fly machine.',
  },
  {
    id: 'eq_smith_machine',
    name: 'Smith Machine (Guided Bar)',
    category: 'machines',
    muscleGroups: ['Chest', 'Shoulders', 'Quadriceps', 'Glutes'],
    artKey: 'smith_machine',
    defaultRequired: false,
    description: 'Vertical rail-guided barbell with safety locks.',
  },
  {
    id: 'eq_stationary_bike',
    name: 'Stationary Cycling Bike',
    category: 'machines',
    muscleGroups: ['Full Body', 'Quadriceps', 'Calves'],
    artKey: 'stationary_bike',
    defaultRequired: false,
    description: 'Low-impact aerobic and HIIT cardio trainer.',
  },
  {
    id: 'eq_kettlebell',
    name: 'Cast-Iron Kettlebells',
    category: 'dumbbells',
    muscleGroups: ['Full Body', 'Glutes', 'Hamstrings', 'Shoulders'],
    artKey: 'kettlebell',
    defaultRequired: false,
    description: 'Off-center bell for swings, cleans, and conditioning.',
  },
  {
    id: 'eq_timer_chalk',
    name: 'Gym Chalk & Micro Plates',
    category: 'optional',
    muscleGroups: ['Forearms', 'Full Body'],
    artKey: 'timer_chalk',
    defaultRequired: false,
    description: 'Dry grip chalk and 0.5–1.25 kg micro-loading plates.',
  },
];

export const EQUIPMENT_BY_ID: Record<string, EquipmentCatalogItem> = Object.fromEntries(
  EQUIPMENT_CATALOG.map((item) => [item.id, item])
);

/**
 * Exact mapping from every Muscle Mania exercise ID to its required & optional equipment IDs.
 */
const EXERCISE_EQUIPMENT_MAP: Record<string, { required: string[]; optional: string[] }> = {
  // Chest
  bb_bench_press: { required: ['eq_olympic_barbell', 'eq_bumper_plates', 'eq_flat_bench', 'eq_squat_rack'], optional: ['eq_wrist_straps'] },
  db_incline_press: { required: ['eq_dumbbells_pair', 'eq_incline_bench'], optional: ['eq_wrist_straps'] },
  cable_chest_fly: { required: ['eq_cable_crossover', 'eq_cable_rope'], optional: [] },
  machine_chest_press: { required: ['eq_chest_press_machine'], optional: [] },
  pushup_weighted: { required: ['eq_exercise_mat'], optional: ['eq_bumper_plates'] },
  dip_chest: { required: ['eq_dip_bars'], optional: ['eq_assist_band', 'eq_lifting_belt'] },
  band_chest_fly: { required: ['eq_resistance_bands'], optional: [] },
  db_flat_bench_press: { required: ['eq_dumbbells_pair', 'eq_flat_bench'], optional: [] },
  db_chest_fly: { required: ['eq_dumbbells_pair', 'eq_flat_bench'], optional: [] },
  bb_decline_bench_press: { required: ['eq_olympic_barbell', 'eq_bumper_plates', 'eq_decline_bench'], optional: ['eq_wrist_straps'] },

  // Back
  pullup_wide: { required: ['eq_pullup_bar'], optional: ['eq_assist_band', 'eq_timer_chalk'] },
  lat_pulldown: { required: ['eq_lat_pulldown_station', 'eq_cable_rope'], optional: ['eq_wrist_straps'] },
  bb_bent_row: { required: ['eq_olympic_barbell', 'eq_bumper_plates'], optional: ['eq_lifting_belt', 'eq_wrist_straps'] },
  seated_cable_row: { required: ['eq_seated_cable_row', 'eq_cable_rope'], optional: ['eq_wrist_straps'] },
  db_single_row: { required: ['eq_dumbbells_pair', 'eq_flat_bench'], optional: ['eq_wrist_straps'] },
  machine_tbar_row: { required: ['eq_tbar_row_machine'], optional: ['eq_wrist_straps'] },
  assisted_pullup: { required: ['eq_pullup_bar', 'eq_assist_band'], optional: ['eq_timer_chalk'] },
  chin_up: { required: ['eq_pullup_bar'], optional: ['eq_assist_band', 'eq_timer_chalk'] },
  band_row: { required: ['eq_resistance_bands', 'eq_exercise_mat'], optional: [] },

  // Shoulders
  bb_overhead_press: { required: ['eq_olympic_barbell', 'eq_bumper_plates', 'eq_squat_rack'], optional: ['eq_lifting_belt'] },
  db_shoulder_press: { required: ['eq_dumbbells_pair', 'eq_incline_bench'], optional: [] },
  db_lateral_raise: { required: ['eq_dumbbells_pair'], optional: [] },
  cable_lateral_raise: { required: ['eq_cable_crossover', 'eq_cable_rope'], optional: [] },
  band_face_pull: { required: ['eq_resistance_bands'], optional: ['eq_cable_rope'] },
  db_front_raise: { required: ['eq_dumbbells_pair'], optional: [] },
  rear_delt_fly: { required: ['eq_dumbbells_pair'], optional: ['eq_incline_bench'] },
  band_overhead_press: { required: ['eq_resistance_bands'], optional: [] },

  // Biceps
  db_incline_curl: { required: ['eq_dumbbells_pair', 'eq_incline_bench'], optional: [] },
  bb_bicep_curl: { required: ['eq_ez_curl_bar', 'eq_bumper_plates'], optional: [] },
  cable_hammer_curl: { required: ['eq_cable_crossover', 'eq_cable_rope'], optional: [] },
  db_bicep_curl: { required: ['eq_dumbbells_pair'], optional: [] },
  db_hammer_curl: { required: ['eq_dumbbells_pair'], optional: [] },
  preacher_curl: { required: ['eq_preacher_pad', 'eq_dumbbells_pair'], optional: ['eq_ez_curl_bar'] },
  concentration_curl: { required: ['eq_dumbbells_pair', 'eq_flat_bench'], optional: [] },
  band_bicep_curl: { required: ['eq_resistance_bands'], optional: [] },

  // Triceps
  cable_tricep_pushdown: { required: ['eq_cable_crossover', 'eq_cable_rope'], optional: [] },
  overhead_tricep_ext: { required: ['eq_cable_crossover', 'eq_cable_rope'], optional: [] },
  skull_crusher: { required: ['eq_ez_curl_bar', 'eq_bumper_plates', 'eq_flat_bench'], optional: ['eq_wrist_straps'] },
  close_grip_bench_press: { required: ['eq_olympic_barbell', 'eq_bumper_plates', 'eq_flat_bench', 'eq_squat_rack'], optional: ['eq_wrist_straps'] },
  db_tricep_kickback: { required: ['eq_dumbbells_pair', 'eq_flat_bench'], optional: [] },

  // Forearms
  wrist_curl_forearm: { required: ['eq_dumbbells_pair', 'eq_flat_bench'], optional: [] },
  farmers_walk: { required: ['eq_heavy_dumbbells'], optional: ['eq_timer_chalk'] },

  // Abs
  cable_crunch: { required: ['eq_cable_crossover', 'eq_cable_rope', 'eq_exercise_mat'], optional: [] },
  hanging_leg_raise: { required: ['eq_pullup_bar'], optional: ['eq_wrist_straps'] },
  plank_weighted: { required: ['eq_exercise_mat'], optional: ['eq_bumper_plates'] },
  sit_ups: { required: ['eq_exercise_mat'], optional: [] },
  floor_crunches: { required: ['eq_exercise_mat'], optional: [] },
  mountain_climbers: { required: ['eq_exercise_mat'], optional: [] },

  // Legs
  bb_back_squat: { required: ['eq_olympic_barbell', 'eq_bumper_plates', 'eq_squat_rack'], optional: ['eq_lifting_belt', 'eq_barbell_pad'] },
  leg_press_45: { required: ['eq_leg_press_machine', 'eq_bumper_plates'], optional: [] },
  bulgarian_split_squat: { required: ['eq_dumbbells_pair', 'eq_flat_bench'], optional: [] },
  leg_extension_machine: { required: ['eq_leg_extension_machine'], optional: [] },
  walking_lunge: { required: ['eq_dumbbells_pair'], optional: [] },
  goblet_squat: { required: ['eq_dumbbells_pair'], optional: [] },
  bb_romanian_deadlift: { required: ['eq_olympic_barbell', 'eq_bumper_plates'], optional: ['eq_lifting_belt', 'eq_wrist_straps'] },
  seated_leg_curl: { required: ['eq_seated_leg_curl_machine'], optional: [] },
  conventional_deadlift: { required: ['eq_olympic_barbell', 'eq_bumper_plates'], optional: ['eq_lifting_belt', 'eq_wrist_straps', 'eq_timer_chalk'] },

  // Glutes & Calves
  bb_hip_thrust: { required: ['eq_olympic_barbell', 'eq_bumper_plates', 'eq_hip_thrust_bench'], optional: ['eq_barbell_pad'] },
  hip_flexor_stretch: { required: ['eq_exercise_mat'], optional: ['eq_foam_roller'] },
  standing_calf_raise: { required: ['eq_standing_calf_machine'], optional: [] },

  // Full Body, Cardio, Mobility
  kb_burpee_conditioning: { required: ['eq_exercise_mat'], optional: [] },
  incline_treadmill_walk: { required: ['eq_incline_treadmill'], optional: [] },
  thoracic_mobility_flow: { required: ['eq_exercise_mat'], optional: ['eq_foam_roller'] },
};

export function getEquipmentForExercise(exercise: Exercise): {
  required: EquipmentCatalogItem[];
  optional: EquipmentCatalogItem[];
} {
  const mapped = EXERCISE_EQUIPMENT_MAP[exercise.id];
  if (mapped) {
    return {
      required: mapped.required.map((id) => EQUIPMENT_BY_ID[id]).filter(Boolean),
      optional: mapped.optional.map((id) => EQUIPMENT_BY_ID[id]).filter(Boolean),
    };
  }
  const fallbackId =
    exercise.equipment === 'Barbell'
      ? 'eq_olympic_barbell'
      : exercise.equipment === 'Dumbbell'
      ? 'eq_dumbbells_pair'
      : exercise.equipment === 'Cable'
      ? 'eq_cable_crossover'
      : exercise.equipment === 'Machine'
      ? 'eq_chest_press_machine'
      : exercise.equipment === 'Resistance Band'
      ? 'eq_resistance_bands'
      : 'eq_exercise_mat';
  return {
    required: [EQUIPMENT_BY_ID[fallbackId]].filter(Boolean),
    optional: [],
  };
}

export type EquipmentCheckStatus = 'available' | 'in_use' | 'unavailable' | 'completed';
export type SequenceExerciseStatus = 'pending' | 'completed' | 'skipped';

export interface GuideEquipmentEntry {
  item: EquipmentCatalogItem;
  isRequired: boolean;
  exerciseIds: string[];
  exerciseNames: string[];
  muscleGroups: MuscleGroup[];
  status: EquipmentCheckStatus;
  gymAvailable: boolean;
}

export type SequencePhaseId =
  | 'warmup'
  | 'main_compound'
  | 'secondary_compound'
  | 'isolation'
  | 'finisher'
  | 'cooldown';

export interface SequencePhaseMeta {
  id: SequencePhaseId;
  label: string;
  order: number;
  hint: string;
}

export const SEQUENCE_PHASES: SequencePhaseMeta[] = [
  { id: 'warmup', label: 'Warm-Up', order: 1, hint: 'Activate joints, raise core temperature & prime movement' },
  { id: 'main_compound', label: 'Main Compound', order: 2, hint: 'Heaviest multi-joint lift while energy is peaked' },
  { id: 'secondary_compound', label: 'Secondary Compound', order: 3, hint: 'Supporting multi-joint volume for target muscles' },
  { id: 'isolation', label: 'Isolation', order: 4, hint: 'Targeted tension, stretch & mind-muscle focus' },
  { id: 'finisher', label: 'Finishing Exercises', order: 5, hint: 'Core, calves, carries or metabolic burn-out' },
  { id: 'cooldown', label: 'Cool-Down', order: 6, hint: 'Static stretch & breathing decompression' },
];

export interface SequencedExerciseEntry {
  phase: SequencePhaseId;
  exercise: Exercise;
  originalExerciseId: string;
  isSubstituted: boolean;
  sets: number;
  reps: string;
  restSec: number;
  requiredEquipment: EquipmentCatalogItem[];
  hasUnavailableEquipment: boolean;
  status: SequenceExerciseStatus;
}

export interface SubstitutionOptions {
  machine: Exercise[];
  dumbbell: Exercise[];
  barbell: Exercise[];
  bodyweight: Exercise[];
}

export function detectWorkoutArchetype(day: ProgramDay): string {
  const title = day.title.toLowerCase();
  const muscles = new Set(day.focusMuscles);
  if (title.includes('cardio') || title.includes('conditioning') || title.includes('fat')) return 'Cardio & Conditioning Day';
  if (title.includes('full body') || (muscles.has('Chest') && muscles.has('Quadriceps') && muscles.has('Back'))) return 'Full Body Day';
  if (title.includes('leg') || muscles.has('Quadriceps') || muscles.has('Hamstrings')) return 'Leg Day';
  if (title.includes('shoulder') && !muscles.has('Chest')) return 'Shoulder Day';
  if ((muscles.has('Biceps') && muscles.has('Triceps') && !muscles.has('Chest') && !muscles.has('Back')) || title.includes('arm')) return 'Arm Day (Biceps & Triceps)';
  if (title.includes('abs') || (muscles.size === 1 && muscles.has('Abs'))) return 'Abs & Core Day';
  if (title.includes('chest') || (muscles.has('Chest') && !muscles.has('Back'))) return 'Chest / Push Day';
  if (title.includes('back') || title.includes('pull')) return 'Back / Pull Day';
  return `${day.focusMuscles.slice(0, 2).join(' & ') || 'Training'} Day`;
}

export function isExerciseAvailableInGym(
  exercise: Exercise,
  gymAvailability: Record<string, boolean>
): boolean {
  const req = getEquipmentForExercise(exercise).required;
  return req.every((item) => gymAvailability[item.id] !== false);
}

/**
 * Finds realistic substitution options organized into Machine, Dumbbell, Barbell, and Bodyweight
 * targeting the exact same primary muscle group first.
 */
export function getExerciseSubstitutions(
  exercise: Exercise,
  gymAvailability?: Record<string, boolean>
): SubstitutionOptions {
  const candidates = EXERCISES.filter((e) => e.id !== exercise.id);

  const pickByEquip = (equipTypes: Exercise['equipment'][]) => {
    const exactPrimary = candidates.filter(
      (c) => equipTypes.includes(c.equipment) && c.primaryMuscle === exercise.primaryMuscle
    );
    const secondaryMatch = candidates.filter(
      (c) =>
        equipTypes.includes(c.equipment) &&
        c.primaryMuscle !== exercise.primaryMuscle &&
        (c.secondaryMuscles.includes(exercise.primaryMuscle) ||
          exercise.secondaryMuscles.includes(c.primaryMuscle))
    );
    const combined = [...exactPrimary, ...secondaryMatch];
    // Prefer available gym options first
    if (gymAvailability) {
      combined.sort(
        (a, b) =>
          (isExerciseAvailableInGym(b, gymAvailability) ? 1 : 0) -
          (isExerciseAvailableInGym(a, gymAvailability) ? 1 : 0)
      );
    }
    return combined.slice(0, 3);
  };

  return {
    machine: pickByEquip(['Machine', 'Cable']),
    dumbbell: pickByEquip(['Dumbbell']),
    barbell: pickByEquip(['Barbell']),
    bodyweight: pickByEquip(['Bodyweight', 'Resistance Band']),
  };
}

function classifyExercisePhase(ex: Exercise, indexInList: number): SequencePhaseId {
  if (ex.equipment === 'Mobility') return 'warmup';
  if (ex.equipment === 'Stretching') return 'cooldown';
  if (
    ex.primaryMuscle === 'Abs' ||
    ex.primaryMuscle === 'Calves' ||
    ex.primaryMuscle === 'Forearms' ||
    ex.equipment === 'Cardio'
  ) {
    return 'finisher';
  }
  const isHeavyCompound =
    (ex.equipment === 'Barbell' || ex.id === 'pullup_wide' || ex.id === 'chin_up' || ex.id === 'dip_chest' || ex.id === 'leg_press_45') &&
    ex.secondaryMuscles.length >= 2;

  if (isHeavyCompound && indexInList <= 1) return 'main_compound';
  if (ex.secondaryMuscles.length >= 2) return 'secondary_compound';
  return 'isolation';
}

export function buildEquipmentGuideForDay(
  day: ProgramDay,
  gymAvailability: Record<string, boolean>,
  checklistStatus: Record<string, EquipmentCheckStatus>,
  sequenceStatus: Record<string, SequenceExerciseStatus>,
  appliedSubstitutions: Record<string, string>
) {
  // Resolve effective exercises (honoring user swaps)
  const resolvedSlots = day.slots
    .map((slot) => {
      const chosenId = appliedSubstitutions[slot.exerciseId] || slot.exerciseId;
      const ex = getExerciseById(chosenId) || getExerciseById(slot.exerciseId);
      if (!ex) return null;
      return {
        slot,
        exercise: ex,
        originalExerciseId: slot.exerciseId,
        isSubstituted: ex.id !== slot.exerciseId,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  // Aggregate equipment across workout
  const eqMap = new Map<
    string,
    {
      item: EquipmentCatalogItem;
      isRequired: boolean;
      exerciseIds: Set<string>;
      exerciseNames: Set<string>;
      muscleGroups: Set<MuscleGroup>;
    }
  >();

  for (const entry of resolvedSlots) {
    const eq = getEquipmentForExercise(entry.exercise);
    const register = (item: EquipmentCatalogItem, req: boolean) => {
      const existing = eqMap.get(item.id);
      if (existing) {
        existing.isRequired = existing.isRequired || req;
        existing.exerciseIds.add(entry.exercise.id);
        existing.exerciseNames.add(entry.exercise.name);
        existing.muscleGroups.add(entry.exercise.primaryMuscle);
      } else {
        eqMap.set(item.id, {
          item,
          isRequired: req,
          exerciseIds: new Set([entry.exercise.id]),
          exerciseNames: new Set([entry.exercise.name]),
          muscleGroups: new Set([entry.exercise.primaryMuscle]),
        });
      }
    };
    eq.required.forEach((it) => register(it, true));
    eq.optional.forEach((it) => register(it, false));
  }

  // Always include optional mobility foam roller for smart warm-up / cool-down if not present
  if (!eqMap.has('eq_foam_roller')) {
    const roller = EQUIPMENT_BY_ID.eq_foam_roller;
    eqMap.set(roller.id, {
      item: roller,
      isRequired: false,
      exerciseIds: new Set(['thoracic_mobility_flow']),
      exerciseNames: new Set(['Pre-Workout Mobility Prep']),
      muscleGroups: new Set(['Full Body']),
    });
  }

  const allEquipment: GuideEquipmentEntry[] = Array.from(eqMap.values()).map((entry) => {
    const gymAvailable = gymAvailability[entry.item.id] !== false;
    const saved = checklistStatus[entry.item.id];
    const status: EquipmentCheckStatus = saved || (gymAvailable ? 'available' : 'unavailable');
    return {
      item: entry.item,
      isRequired: entry.isRequired,
      exerciseIds: Array.from(entry.exerciseIds),
      exerciseNames: Array.from(entry.exerciseNames),
      muscleGroups: Array.from(entry.muscleGroups),
      status,
      gymAvailable,
    };
  });

  // Group into the 8 requested categories
  const categorized = EQUIPMENT_CATEGORIES.map((cat) => ({
    meta: cat,
    items: allEquipment.filter((e) => e.item.category === cat.id),
  })).filter((group) => group.items.length > 0);

  // Build Smart Exercise Sequence (inject light warm-up & cool-down if workout lacks them)
  const sequenced: SequencedExerciseEntry[] = resolvedSlots.map((entry, idx) => {
    const req = getEquipmentForExercise(entry.exercise).required;
    const hasUnavailable = req.some((item) => {
      const status = checklistStatus[item.id] || (gymAvailability[item.id] !== false ? 'available' : 'unavailable');
      return status === 'unavailable';
    });
    return {
      phase: classifyExercisePhase(entry.exercise, idx),
      exercise: entry.exercise,
      originalExerciseId: entry.originalExerciseId,
      isSubstituted: entry.isSubstituted,
      sets: entry.slot.sets,
      reps: entry.slot.reps,
      restSec: entry.slot.restSec,
      requiredEquipment: req,
      hasUnavailableEquipment: hasUnavailable,
      status: sequenceStatus[entry.originalExerciseId] || 'pending',
    };
  });

  const hasWarmup = sequenced.some((s) => s.phase === 'warmup');
  if (!hasWarmup) {
    const warmupEx = getExerciseById('thoracic_mobility_flow');
    if (warmupEx) {
      sequenced.unshift({
        phase: 'warmup',
        exercise: warmupEx,
        originalExerciseId: '__auto_warmup',
        isSubstituted: false,
        sets: 1,
        reps: '3–5 min',
        restSec: 30,
        requiredEquipment: getEquipmentForExercise(warmupEx).required,
        hasUnavailableEquipment: false,
        status: sequenceStatus['__auto_warmup'] || 'pending',
      });
    }
  }

  const hasCooldown = sequenced.some((s) => s.phase === 'cooldown');
  if (!hasCooldown) {
    const coolEx = getExerciseById('hip_flexor_stretch');
    if (coolEx) {
      sequenced.push({
        phase: 'cooldown',
        exercise: coolEx,
        originalExerciseId: '__auto_cooldown',
        isSubstituted: false,
        sets: 2,
        reps: '45s/side',
        restSec: 20,
        requiredEquipment: getEquipmentForExercise(coolEx).required,
        hasUnavailableEquipment: false,
        status: sequenceStatus['__auto_cooldown'] || 'pending',
      });
    }
  }

  // Sort strictly by scientific sequence order
  const orderMap = Object.fromEntries(SEQUENCE_PHASES.map((p) => [p.id, p.order]));
  sequenced.sort((a, b) => orderMap[a.phase] - orderMap[b.phase]);

  // Compute preparation & progress metrics
  const requiredItems = allEquipment.filter((e) => e.isRequired);
  const readyCount = requiredItems.filter((e) => e.status === 'available' || e.status === 'completed' || e.status === 'in_use').length;
  const equipmentUsedCount = allEquipment.filter((e) => e.status === 'in_use' || e.status === 'completed').length;
  const availableEqCount = allEquipment.filter((e) => e.status !== 'unavailable').length;
  const prepPct = Math.round((readyCount / Math.max(1, requiredItems.length)) * 100);
  const availabilityPct = Math.round((availableEqCount / Math.max(1, allEquipment.length)) * 100);

  const completedEx = sequenced.filter((s) => s.status === 'completed').length;
  const skippedEx = sequenced.filter((s) => s.status === 'skipped').length;
  const workoutCompletionPct = Math.round((completedEx / Math.max(1, sequenced.length)) * 100);

  return {
    archetype: detectWorkoutArchetype(day),
    allEquipment,
    categorized,
    sequenced,
    metrics: {
      totalEquipment: allEquipment.length,
      requiredEquipmentCount: requiredItems.length,
      readyCount,
      equipmentUsedCount,
      unavailableCount: allEquipment.length - availableEqCount,
      prepPct,
      availabilityPct,
      totalExercises: sequenced.length,
      completedEx,
      skippedEx,
      workoutCompletionPct,
    },
  };
}

/**
 * Generates a substitution map guaranteeing zero unavailable gym equipment
 * is prescribed for the selected daily workout.
 */
export function buildAvailableGearSubstitutionMap(
  day: ProgramDay,
  gymAvailability: Record<string, boolean>
): { substitutions: Record<string, string>; swappedCount: number } {
  const substitutions: Record<string, string> = {};
  let swappedCount = 0;

  for (const slot of day.slots) {
    const ex = getExerciseById(slot.exerciseId);
    if (!ex) continue;
    if (isExerciseAvailableInGym(ex, gymAvailability)) continue;

    const opts = getExerciseSubstitutions(ex, gymAvailability);
    const pool = [...opts.dumbbell, ...opts.barbell, ...opts.machine, ...opts.bodyweight];
    const replacement = pool.find((cand) => isExerciseAvailableInGym(cand, gymAvailability));
    if (replacement) {
      substitutions[slot.exerciseId] = replacement.id;
      swappedCount++;
    }
  }

  return { substitutions, swappedCount };
}

export type GymPresetId = 'commercial' | 'home_dumbbells' | 'calisthenics' | 'bands_only';

export function buildGymAvailabilityPreset(preset: GymPresetId): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  for (const item of EQUIPMENT_CATALOG) {
    switch (preset) {
      case 'commercial':
        result[item.id] = true;
        break;
      case 'home_dumbbells':
        result[item.id] =
          item.category === 'dumbbells' ||
          item.category === 'bodyweight' ||
          item.category === 'resistance' ||
          item.id === 'eq_flat_bench' ||
          item.id === 'eq_incline_bench' ||
          item.category === 'optional';
        break;
      case 'calisthenics':
        result[item.id] =
          item.category === 'bodyweight' ||
          item.id === 'eq_assist_band' ||
          item.id === 'eq_foam_roller' ||
          item.id === 'eq_timer_chalk';
        break;
      case 'bands_only':
        result[item.id] =
          item.category === 'resistance' ||
          item.id === 'eq_exercise_mat' ||
          item.id === 'eq_foam_roller';
        break;
    }
  }
  return result;
}

// Local offline persistence helpers (APK-safe)
const GYM_AVAIL_KEY = 'mm_gym_availability_v1';
const CHECKLIST_KEY = 'mm_equipment_guide_state_v1';

export interface EquipmentGuideDayState {
  checklist: Record<string, EquipmentCheckStatus>;
  sequence: Record<string, SequenceExerciseStatus>;
  substitutions: Record<string, string>;
}

export function loadGymAvailability(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(GYM_AVAIL_KEY);
    if (raw) return JSON.parse(raw) as Record<string, boolean>;
  } catch {
    // ignore storage errors
  }
  return buildGymAvailabilityPreset('commercial');
}

export function saveGymAvailability(avail: Record<string, boolean>): void {
  try {
    localStorage.setItem(GYM_AVAIL_KEY, JSON.stringify(avail));
  } catch {
    // ignore storage errors
  }
}

export function loadEquipmentGuideDayState(dayKey: string): EquipmentGuideDayState {
  try {
    const raw = localStorage.getItem(CHECKLIST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, EquipmentGuideDayState>;
      if (parsed[dayKey]) return parsed[dayKey];
    }
  } catch {
    // ignore
  }
  return { checklist: {}, sequence: {}, substitutions: {} };
}

export function saveEquipmentGuideDayState(dayKey: string, state: EquipmentGuideDayState): void {
  try {
    const raw = localStorage.getItem(CHECKLIST_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, EquipmentGuideDayState>) : {};
    parsed[dayKey] = state;
    localStorage.setItem(CHECKLIST_KEY, JSON.stringify(parsed));
  } catch {
    // ignore
  }
}
