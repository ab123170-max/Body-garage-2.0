import { Exercise } from '../types/fitness';

/**
 * Authoritative anatomical muscle identifiers used ONLY by the Isolated Exercise
 * Muscle Visualizer. Keeps distinct boundaries for muscles commonly lumped
 * together (e.g., brachialis vs biceps brachii vs brachioradialis;
 * gastrocnemius vs soleus; rhomboids/teres major vs latissimus dorsi).
 */
export type IsolatedMuscleId =
  // Chest
  | 'pectoralis_major_clavicular'
  | 'pectoralis_major_sternal'
  | 'pectoralis_major_costal'
  // Shoulders
  | 'anterior_deltoid'
  | 'lateral_deltoid'
  | 'posterior_deltoid'
  // Upper Arms
  | 'biceps_brachii'
  | 'brachialis'
  | 'triceps_brachii'
  // Forearms
  | 'brachioradialis'
  | 'wrist_flexors'
  | 'wrist_extensors'
  // Back
  | 'trapezius_upper'
  | 'trapezius_mid_lower'
  | 'rhomboids'
  | 'teres_major'
  | 'latissimus_dorsi'
  | 'erector_spinae'
  // Core
  | 'rectus_abdominis'
  | 'obliques'
  // Lower Body
  | 'quadriceps'
  | 'adductors'
  | 'gluteus_maximus'
  | 'gluteus_medius'
  | 'hamstrings'
  | 'gastrocnemius'
  | 'soleus'
  | 'tibialis_anterior';

export type MuscleRole = 'primary' | 'secondary' | 'stabilizing';

export type VisualizerView = 'front' | 'back' | 'side' | 'front_back';

export interface IsolatedMuscleSpec {
  id: IsolatedMuscleId;
  name: string;
  scientificName: string;
  region: 'Chest' | 'Shoulders' | 'Arms' | 'Forearms' | 'Back' | 'Core' | 'Hips & Thighs' | 'Lower Leg';
  views: ('front' | 'back' | 'side')[];
  bilateral: boolean;
  functionText: string;
  jointAction: string;
}

export const ISOLATED_MUSCLE_CATALOG: Record<IsolatedMuscleId, IsolatedMuscleSpec> = {
  // CHEST
  pectoralis_major_clavicular: {
    id: 'pectoralis_major_clavicular',
    name: 'Pectoralis Major (Upper)',
    scientificName: 'Pectoralis major — clavicular head',
    region: 'Chest',
    views: ['front', 'side'],
    bilateral: true,
    functionText: 'Flexes and adducts the upper arm upward and across the chest, driving incline presses and upper-chest flyes.',
    jointAction: 'Shoulder flexion & horizontal adduction',
  },
  pectoralis_major_sternal: {
    id: 'pectoralis_major_sternal',
    name: 'Pectoralis Major (Mid)',
    scientificName: 'Pectoralis major — sternocostal head',
    region: 'Chest',
    views: ['front', 'side'],
    bilateral: true,
    functionText: 'Primary horizontal pushing muscle. Pulls the upper arms inward across the sternum during flat bench pressing and push-ups.',
    jointAction: 'Horizontal shoulder adduction',
  },
  pectoralis_major_costal: {
    id: 'pectoralis_major_costal',
    name: 'Pectoralis Major (Lower)',
    scientificName: 'Pectoralis major — abdominal/costal fibers',
    region: 'Chest',
    views: ['front'],
    bilateral: true,
    functionText: 'Draws the raised arm downward and inward toward the midline, especially during dips and lower-angle pressing.',
    jointAction: 'Shoulder extension & adduction',
  },

  // SHOULDERS
  anterior_deltoid: {
    id: 'anterior_deltoid',
    name: 'Anterior Deltoid',
    scientificName: 'Deltoideus — anterior part',
    region: 'Shoulders',
    views: ['front', 'side'],
    bilateral: true,
    functionText: 'Lifts the arm forward and assists every horizontal and overhead pressing movement.',
    jointAction: 'Shoulder flexion',
  },
  lateral_deltoid: {
    id: 'lateral_deltoid',
    name: 'Lateral Deltoid',
    scientificName: 'Deltoideus — acromial (middle) part',
    region: 'Shoulders',
    views: ['front', 'back', 'side'],
    bilateral: true,
    functionText: 'Raises the arm directly out to the side and contributes strongly to overhead press power and shoulder width.',
    jointAction: 'Shoulder abduction',
  },
  posterior_deltoid: {
    id: 'posterior_deltoid',
    name: 'Posterior Deltoid',
    scientificName: 'Deltoideus — spinal (rear) part',
    region: 'Shoulders',
    views: ['back', 'side'],
    bilateral: true,
    functionText: 'Draws the upper arm backward, externally rotates the shoulder, and stabilizes the joint during pulling and rowing.',
    jointAction: 'Horizontal abduction & extension',
  },

  // UPPER ARMS
  biceps_brachii: {
    id: 'biceps_brachii',
    name: 'Biceps Brachii',
    scientificName: 'Biceps brachii (long & short heads)',
    region: 'Arms',
    views: ['front', 'side'],
    bilateral: true,
    functionText: 'Flexes the elbow and supinates the forearm (turns palm upward). Primary mover on supinated curls and key helper in pulldowns/rows.',
    jointAction: 'Elbow flexion & forearm supination',
  },
  brachialis: {
    id: 'brachialis',
    name: 'Brachialis',
    scientificName: 'Brachialis',
    region: 'Arms',
    views: ['front', 'side'],
    bilateral: true,
    functionText: 'Deep elbow flexor sitting beneath the biceps brachii on the outer-lower upper arm. Generates strong pure elbow flexion regardless of palm angle — heavily targeted in hammer curls.',
    jointAction: 'Pure elbow flexion',
  },
  triceps_brachii: {
    id: 'triceps_brachii',
    name: 'Triceps Brachii',
    scientificName: 'Triceps brachii (long, lateral & medial heads)',
    region: 'Arms',
    views: ['back', 'side'],
    bilateral: true,
    functionText: 'Straightens (extends) the elbow joint and powers lockout strength in bench presses, shoulder presses, dips, and extensions.',
    jointAction: 'Elbow extension',
  },

  // FOREARMS
  brachioradialis: {
    id: 'brachioradialis',
    name: 'Brachioradialis',
    scientificName: 'Brachioradialis',
    region: 'Forearms',
    views: ['front', 'back', 'side'],
    bilateral: true,
    functionText: 'Prominent muscle on the thumb side of the upper forearm. Flexes the elbow most powerfully in a neutral (thumbs-up) grip such as hammer curls.',
    jointAction: 'Neutral-grip elbow flexion',
  },
  wrist_flexors: {
    id: 'wrist_flexors',
    name: 'Wrist Flexors',
    scientificName: 'Anterior forearm flexor group',
    region: 'Forearms',
    views: ['front'],
    bilateral: true,
    functionText: 'Flexes the wrist and maintains a strong gripping hold on bars, dumbbells, ropes, and pull-up handles.',
    jointAction: 'Wrist flexion & grip',
  },
  wrist_extensors: {
    id: 'wrist_extensors',
    name: 'Wrist Extensors',
    scientificName: 'Posterior forearm extensor group',
    region: 'Forearms',
    views: ['back', 'side'],
    bilateral: true,
    functionText: 'Stabilizes the back of the wrist to keep the forearm aligned under dumbbells and barbells.',
    jointAction: 'Wrist extension & stabilization',
  },

  // BACK
  trapezius_upper: {
    id: 'trapezius_upper',
    name: 'Upper Trapezius',
    scientificName: 'Trapezius — descending part',
    region: 'Back',
    views: ['front', 'back', 'side'],
    bilateral: true,
    functionText: 'Elevates and upwardly rotates the shoulder girdle to support loaded carries, deadlifts, and overhead pressing.',
    jointAction: 'Scapular elevation & upward rotation',
  },
  trapezius_mid_lower: {
    id: 'trapezius_mid_lower',
    name: 'Mid & Lower Trapezius',
    scientificName: 'Trapezius — transverse & ascending parts',
    region: 'Back',
    views: ['back'],
    bilateral: true,
    functionText: 'Retracts and depresses the shoulder blades to lock the upper back solidly during pulldowns, pull-ups, and rows.',
    jointAction: 'Scapular retraction & depression',
  },
  rhomboids: {
    id: 'rhomboids',
    name: 'Rhomboids',
    scientificName: 'Rhomboideus major & minor',
    region: 'Back',
    views: ['back'],
    bilateral: true,
    functionText: 'Pulls the inner edges of the shoulder blades together toward the spine, supporting healthy posture and back pulling strength.',
    jointAction: 'Scapular retraction',
  },
  teres_major: {
    id: 'teres_major',
    name: 'Teres Major',
    scientificName: 'Teres major',
    region: 'Back',
    views: ['back', 'side'],
    bilateral: true,
    functionText: 'Works directly alongside the latissimus dorsi as the "little lat" to pull the upper arm down and inward during pulldowns and pull-ups.',
    jointAction: 'Shoulder adduction & extension',
  },
  latissimus_dorsi: {
    id: 'latissimus_dorsi',
    name: 'Latissimus Dorsi',
    scientificName: 'Latissimus dorsi',
    region: 'Back',
    views: ['back', 'side'],
    bilateral: true,
    functionText: 'Broadest muscle of the back. Pulls the upper arms down and back toward the hips in pulldowns, pull-ups, and rows.',
    jointAction: 'Shoulder adduction & extension',
  },
  erector_spinae: {
    id: 'erector_spinae',
    name: 'Erector Spinae',
    scientificName: 'Iliocostalis, longissimus & spinalis',
    region: 'Back',
    views: ['back'],
    bilateral: true,
    functionText: 'Runs vertically along the spine to resist rounding and extend the torso upright during squats, deadlifts, and bent-over rows.',
    jointAction: 'Spinal extension & bracing',
  },

  // CORE
  rectus_abdominis: {
    id: 'rectus_abdominis',
    name: 'Rectus Abdominis',
    scientificName: 'Rectus abdominis',
    region: 'Core',
    views: ['front', 'side'],
    bilateral: true,
    functionText: 'Flexes the trunk and creates anterior core stiffness to stabilize the spine during heavy squats, presses, and planks.',
    jointAction: 'Spinal flexion & anterior bracing',
  },
  obliques: {
    id: 'obliques',
    name: 'Obliques',
    scientificName: 'Obliquus externus & internus abdominis',
    region: 'Core',
    views: ['front', 'side'],
    bilateral: true,
    functionText: 'Stabilizes the ribcage against rotation and side-bending, especially in single-arm rows, carries, and lunges.',
    jointAction: 'Anti-rotation & lateral flexion',
  },

  // LOWER BODY
  quadriceps: {
    id: 'quadriceps',
    name: 'Quadriceps',
    scientificName: 'Quadriceps femoris (rectus femoris & vasti)',
    region: 'Hips & Thighs',
    views: ['front', 'side'],
    bilateral: true,
    functionText: 'Powerful four-headed front thigh muscle that extends the knee to stand up from squats, lunges, and leg presses.',
    jointAction: 'Knee extension',
  },
  adductors: {
    id: 'adductors',
    name: 'Hip Adductors',
    scientificName: 'Adductor magnus, longus & brevis',
    region: 'Hips & Thighs',
    views: ['front', 'back'],
    bilateral: true,
    functionText: 'Stabilizes the inner thigh and assists hip extension out of the bottom of a deep squat.',
    jointAction: 'Hip adduction & deep-squat assist',
  },
  gluteus_maximus: {
    id: 'gluteus_maximus',
    name: 'Gluteus Maximus',
    scientificName: 'Gluteus maximus',
    region: 'Hips & Thighs',
    views: ['back', 'side'],
    bilateral: true,
    functionText: 'Largest muscle in the hip. Drives powerful hip extension when rising from squats, deadlifts, lunges, and hip thrusts.',
    jointAction: 'Hip extension',
  },
  gluteus_medius: {
    id: 'gluteus_medius',
    name: 'Gluteus Medius',
    scientificName: 'Gluteus medius',
    region: 'Hips & Thighs',
    views: ['back', 'side'],
    bilateral: true,
    functionText: 'Keeps the pelvis level and prevents the knee from caving inward during single-leg movements and squats.',
    jointAction: 'Hip abduction & pelvic stability',
  },
  hamstrings: {
    id: 'hamstrings',
    name: 'Hamstrings',
    scientificName: 'Biceps femoris, semitendinosus & semimembranosus',
    region: 'Hips & Thighs',
    views: ['back', 'side'],
    bilateral: true,
    functionText: 'Bends the knee and helps extend the hip during deadlifts, squats, lunges, and hamstring curls.',
    jointAction: 'Knee flexion & hip extension',
  },
  gastrocnemius: {
    id: 'gastrocnemius',
    name: 'Gastrocnemius',
    scientificName: 'Gastrocnemius (medial & lateral heads)',
    region: 'Lower Leg',
    views: ['back', 'side', 'front'],
    bilateral: true,
    functionText: 'Superficial two-headed upper calf muscle spanning the knee and ankle. Strongly activated in standing straight-leg calf raises.',
    jointAction: 'Ankle plantarflexion (knee straight)',
  },
  soleus: {
    id: 'soleus',
    name: 'Soleus',
    scientificName: 'Soleus',
    region: 'Lower Leg',
    views: ['back', 'side'],
    bilateral: true,
    functionText: 'Broad deeper calf muscle sitting beneath and flanking the lower gastrocnemius. Drives continuous ankle plantarflexion and posture stability.',
    jointAction: 'Ankle plantarflexion & balance',
  },
  tibialis_anterior: {
    id: 'tibialis_anterior',
    name: 'Tibialis Anterior',
    scientificName: 'Tibialis anterior',
    region: 'Lower Leg',
    views: ['front', 'side'],
    bilateral: true,
    functionText: 'Front shin muscle that controls ankle balance, dorsiflexion, and stability during squats, lunges, and walking.',
    jointAction: 'Ankle dorsiflexion & control',
  },
};

export interface ExerciseIsolatedProfile {
  primary: IsolatedMuscleId[];
  secondary: IsolatedMuscleId[];
  stabilizing: IsolatedMuscleId[];
  defaultView: VisualizerView;
  roleNotes?: Partial<Record<IsolatedMuscleId, string>>;
}

/**
 * Hand-verified, anatomically accurate muscle isolation profiles for every
 * exercise in the Body Garage catalog.
 *
 * Strictly zero unrelated muscles are included.
 */
const EXACT_PROFILES: Record<string, ExerciseIsolatedProfile> = {
  // ---- CHEST ----
  bb_bench_press: {
    primary: ['pectoralis_major_sternal'],
    secondary: ['anterior_deltoid', 'triceps_brachii', 'pectoralis_major_clavicular'],
    stabilizing: ['pectoralis_major_costal', 'rectus_abdominis'],
    defaultView: 'front_back',
    roleNotes: {
      pectoralis_major_sternal: 'Main prime mover pushing the barbell horizontally off the chest.',
      anterior_deltoid: 'Assists shoulder flexion off the bottom chest position.',
      triceps_brachii: 'Extends the elbows strongly to lock out the top half of the press.',
    },
  },
  db_flat_bench_press: {
    primary: ['pectoralis_major_sternal'],
    secondary: ['anterior_deltoid', 'triceps_brachii', 'pectoralis_major_clavicular'],
    stabilizing: ['pectoralis_major_costal', 'rectus_abdominis'],
    defaultView: 'front_back',
  },
  db_incline_press: {
    primary: ['pectoralis_major_clavicular'],
    secondary: ['pectoralis_major_sternal', 'anterior_deltoid', 'triceps_brachii'],
    stabilizing: ['rectus_abdominis'],
    defaultView: 'front_back',
  },
  cable_chest_fly: {
    primary: ['pectoralis_major_sternal'],
    secondary: ['pectoralis_major_clavicular', 'anterior_deltoid'],
    stabilizing: ['biceps_brachii', 'rectus_abdominis'],
    defaultView: 'front',
  },
  db_chest_fly: {
    primary: ['pectoralis_major_sternal'],
    secondary: ['pectoralis_major_clavicular', 'anterior_deltoid'],
    stabilizing: ['biceps_brachii'],
    defaultView: 'front',
  },
  machine_chest_press: {
    primary: ['pectoralis_major_sternal'],
    secondary: ['anterior_deltoid', 'triceps_brachii'],
    stabilizing: ['pectoralis_major_clavicular'],
    defaultView: 'front_back',
  },
  pushup_weighted: {
    primary: ['pectoralis_major_sternal'],
    secondary: ['anterior_deltoid', 'triceps_brachii'],
    stabilizing: ['rectus_abdominis', 'obliques'],
    defaultView: 'front_back',
  },
  dip_chest: {
    primary: ['pectoralis_major_costal', 'pectoralis_major_sternal'],
    secondary: ['triceps_brachii', 'anterior_deltoid'],
    stabilizing: ['rectus_abdominis'],
    defaultView: 'front_back',
  },
  band_chest_fly: {
    primary: ['pectoralis_major_sternal'],
    secondary: ['anterior_deltoid'],
    stabilizing: ['rectus_abdominis'],
    defaultView: 'front',
  },

  // ---- BACK ----
  lat_pulldown: {
    primary: ['latissimus_dorsi'],
    secondary: ['biceps_brachii', 'teres_major', 'rhomboids', 'trapezius_mid_lower'],
    stabilizing: ['posterior_deltoid', 'brachioradialis', 'wrist_flexors'],
    defaultView: 'front_back',
    roleNotes: {
      latissimus_dorsi: 'Primary vertical pulling muscle bringing elbows down toward the ribs.',
      biceps_brachii: 'Flexes the elbow to pull the bar down smoothly.',
      teres_major: 'Supporting back muscle assisting the lats in arm adduction.',
      rhomboids: 'Supporting back muscle retracting shoulder blades together.',
      trapezius_mid_lower: 'Depresses and anchors the scapulae down during the pull.',
    },
  },
  pullup_wide: {
    primary: ['latissimus_dorsi'],
    secondary: ['teres_major', 'biceps_brachii', 'rhomboids', 'trapezius_mid_lower'],
    stabilizing: ['posterior_deltoid', 'wrist_flexors', 'rectus_abdominis'],
    defaultView: 'front_back',
  },
  assisted_pullup: {
    primary: ['latissimus_dorsi'],
    secondary: ['teres_major', 'biceps_brachii', 'rhomboids', 'trapezius_mid_lower'],
    stabilizing: ['posterior_deltoid', 'wrist_flexors'],
    defaultView: 'front_back',
  },
  bb_bent_row: {
    primary: ['latissimus_dorsi', 'rhomboids', 'trapezius_mid_lower'],
    secondary: ['teres_major', 'posterior_deltoid', 'biceps_brachii', 'brachioradialis'],
    stabilizing: ['erector_spinae', 'hamstrings', 'gluteus_maximus', 'wrist_flexors'],
    defaultView: 'back',
  },
  seated_cable_row: {
    primary: ['latissimus_dorsi', 'rhomboids', 'trapezius_mid_lower'],
    secondary: ['teres_major', 'posterior_deltoid', 'biceps_brachii', 'brachioradialis'],
    stabilizing: ['erector_spinae', 'wrist_flexors'],
    defaultView: 'back',
  },
  db_single_row: {
    primary: ['latissimus_dorsi'],
    secondary: ['teres_major', 'rhomboids', 'trapezius_mid_lower', 'posterior_deltoid', 'biceps_brachii'],
    stabilizing: ['obliques', 'wrist_flexors'],
    defaultView: 'back',
  },
  machine_tbar_row: {
    primary: ['rhomboids', 'trapezius_mid_lower', 'latissimus_dorsi'],
    secondary: ['posterior_deltoid', 'teres_major', 'biceps_brachii'],
    stabilizing: ['wrist_flexors'],
    defaultView: 'back',
  },

  // ---- SHOULDERS ----
  bb_overhead_press: {
    primary: ['anterior_deltoid', 'lateral_deltoid'],
    secondary: ['triceps_brachii', 'trapezius_upper'],
    stabilizing: ['rectus_abdominis', 'obliques', 'erector_spinae'],
    defaultView: 'front_back',
    roleNotes: {
      anterior_deltoid: 'Drives the barbell upward overhead in shoulder flexion.',
      lateral_deltoid: 'Assists overhead abduction and stabilizes the shoulder cap.',
      triceps_brachii: 'Extends the elbows to finish the overhead lockout.',
    },
  },
  db_shoulder_press: {
    primary: ['anterior_deltoid', 'lateral_deltoid'],
    secondary: ['triceps_brachii', 'trapezius_upper'],
    stabilizing: ['rectus_abdominis'],
    defaultView: 'front_back',
    roleNotes: {
      anterior_deltoid: 'Primary pressing head driving the dumbbells overhead.',
      lateral_deltoid: 'Assists shoulder abduction and stabilizes the humeral head.',
      triceps_brachii: 'Straightens the elbow to complete each rep smoothly.',
    },
  },
  db_lateral_raise: {
    primary: ['lateral_deltoid'],
    secondary: ['anterior_deltoid', 'trapezius_upper'],
    stabilizing: ['wrist_extensors'],
    defaultView: 'front',
  },
  cable_lateral_raise: {
    primary: ['lateral_deltoid'],
    secondary: ['anterior_deltoid', 'trapezius_upper'],
    stabilizing: ['obliques'],
    defaultView: 'front',
  },
  band_face_pull: {
    primary: ['posterior_deltoid', 'rhomboids'],
    secondary: ['trapezius_mid_lower', 'lateral_deltoid'],
    stabilizing: ['teres_major'],
    defaultView: 'back',
  },

  // ---- BICEPS & BRACHIALIS / FOREARMS ----
  db_hammer_curl: {
    primary: ['brachialis', 'brachioradialis'],
    secondary: ['biceps_brachii'],
    stabilizing: ['wrist_extensors'],
    defaultView: 'front',
    roleNotes: {
      brachialis: 'Deep elbow flexor — primary engine in a neutral thumbs-up hammer grip.',
      brachioradialis: 'Outer forearm ridge strongly recruited when forearms stay neutral.',
      biceps_brachii: 'Assists elbow flexion alongside brachialis and brachioradialis.',
    },
  },
  cable_hammer_curl: {
    primary: ['brachialis', 'brachioradialis'],
    secondary: ['biceps_brachii'],
    stabilizing: ['wrist_extensors'],
    defaultView: 'front',
    roleNotes: {
      brachialis: 'Primary elbow flexor under constant cable tension.',
      brachioradialis: 'Heavily loaded outer-forearm muscle in neutral rope grip.',
      biceps_brachii: 'Supporting flexor throughout the curl arc.',
    },
  },
  db_bicep_curl: {
    primary: ['biceps_brachii'],
    secondary: ['brachialis', 'brachioradialis'],
    stabilizing: ['wrist_flexors'],
    defaultView: 'front',
    roleNotes: {
      biceps_brachii: 'Primary elbow flexor and forearm supinator (palm-up grip).',
      brachialis: 'Works underneath the biceps brachii to add elbow flexion power.',
      brachioradialis: 'Assists forearm flexion and elbow control on the outer side.',
    },
  },
  bb_bicep_curl: {
    primary: ['biceps_brachii'],
    secondary: ['brachialis', 'brachioradialis'],
    stabilizing: ['wrist_flexors'],
    defaultView: 'front',
    roleNotes: {
      biceps_brachii: 'Primary mover curling the bar with palms facing upward.',
      brachialis: 'Assists flexion beneath the biceps belly.',
      brachioradialis: 'Secondary upper-forearm elbow flexor.',
    },
  },
  db_incline_curl: {
    primary: ['biceps_brachii'],
    secondary: ['brachialis', 'brachioradialis'],
    stabilizing: ['wrist_flexors'],
    defaultView: 'front',
  },
  wrist_curl_forearm: {
    primary: ['wrist_flexors'],
    secondary: ['brachioradialis'],
    stabilizing: [],
    defaultView: 'front',
  },
  farmers_walk: {
    primary: ['wrist_flexors', 'trapezius_upper'],
    secondary: ['brachioradialis', 'wrist_extensors'],
    stabilizing: ['obliques', 'rectus_abdominis', 'erector_spinae', 'gluteus_medius'],
    defaultView: 'front_back',
  },

  // ---- TRICEPS ----
  cable_tricep_pushdown: {
    primary: ['triceps_brachii'],
    secondary: [],
    stabilizing: ['wrist_extensors', 'rectus_abdominis'],
    defaultView: 'back',
  },
  overhead_tricep_ext: {
    primary: ['triceps_brachii'],
    secondary: [],
    stabilizing: ['rectus_abdominis'],
    defaultView: 'back',
  },
  skull_crusher: {
    primary: ['triceps_brachii'],
    secondary: [],
    stabilizing: ['wrist_extensors'],
    defaultView: 'back',
  },

  // ---- CORE ----
  cable_crunch: {
    primary: ['rectus_abdominis'],
    secondary: ['obliques'],
    stabilizing: [],
    defaultView: 'front',
  },
  hanging_leg_raise: {
    primary: ['rectus_abdominis'],
    secondary: ['obliques'],
    stabilizing: ['wrist_flexors', 'latissimus_dorsi'],
    defaultView: 'front',
  },
  plank_weighted: {
    primary: ['rectus_abdominis', 'obliques'],
    secondary: ['gluteus_maximus'],
    stabilizing: ['anterior_deltoid', 'quadriceps', 'erector_spinae'],
    defaultView: 'side',
  },

  // ---- LEGS & CALVES ----
  bb_back_squat: {
    primary: ['quadriceps', 'gluteus_maximus'],
    secondary: ['hamstrings', 'adductors'],
    stabilizing: ['erector_spinae', 'rectus_abdominis', 'gluteus_medius'],
    defaultView: 'front_back',
    roleNotes: {
      quadriceps: 'Extends the knees to stand out of the bottom of the squat.',
      gluteus_maximus: 'Drives strong hip extension to complete the ascent.',
      hamstrings: 'Balances knee forces and assists hip extension from parallel.',
      adductors: 'Inner-thigh muscles assisting hip drive out of the hole.',
      erector_spinae: 'Keeps the torso rigid and neutral under barbell load.',
    },
  },
  goblet_squat: {
    primary: ['quadriceps', 'gluteus_maximus'],
    secondary: ['hamstrings', 'adductors'],
    stabilizing: ['rectus_abdominis', 'erector_spinae'],
    defaultView: 'front_back',
  },
  leg_press_45: {
    primary: ['quadriceps', 'gluteus_maximus'],
    secondary: ['hamstrings', 'adductors'],
    stabilizing: [],
    defaultView: 'front_back',
  },
  bulgarian_split_squat: {
    primary: ['quadriceps', 'gluteus_maximus'],
    secondary: ['hamstrings', 'adductors'],
    stabilizing: ['gluteus_medius', 'obliques', 'gastrocnemius'],
    defaultView: 'front_back',
  },
  leg_extension_machine: {
    primary: ['quadriceps'],
    secondary: [],
    stabilizing: [],
    defaultView: 'front',
  },
  walking_lunge: {
    primary: ['quadriceps', 'gluteus_maximus'],
    secondary: ['hamstrings', 'adductors'],
    stabilizing: ['gluteus_medius', 'obliques', 'gastrocnemius', 'tibialis_anterior'],
    defaultView: 'front_back',
  },
  bb_romanian_deadlift: {
    primary: ['hamstrings', 'gluteus_maximus'],
    secondary: ['erector_spinae', 'adductors'],
    stabilizing: ['latissimus_dorsi', 'trapezius_upper', 'wrist_flexors'],
    defaultView: 'back',
  },
  seated_leg_curl: {
    primary: ['hamstrings'],
    secondary: ['gastrocnemius'],
    stabilizing: [],
    defaultView: 'back',
  },
  conventional_deadlift: {
    primary: ['gluteus_maximus', 'hamstrings', 'erector_spinae'],
    secondary: ['quadriceps', 'adductors', 'trapezius_upper'],
    stabilizing: ['latissimus_dorsi', 'rhomboids', 'wrist_flexors', 'rectus_abdominis'],
    defaultView: 'back',
  },
  bb_hip_thrust: {
    primary: ['gluteus_maximus'],
    secondary: ['hamstrings', 'gluteus_medius'],
    stabilizing: ['rectus_abdominis', 'quadriceps'],
    defaultView: 'back',
  },
  standing_calf_raise: {
    primary: ['gastrocnemius', 'soleus'],
    secondary: [],
    stabilizing: ['tibialis_anterior'],
    defaultView: 'back',
    roleNotes: {
      gastrocnemius: 'Primary two-headed upper calf muscle generating ankle plantarflexion with knees straight.',
      soleus: 'Broad lower calf muscle flanking the gastrocnemius supporting push-off and pause control.',
      tibialis_anterior: 'Controls ankle alignment during the controlled lowering stretch.',
    },
  },

  // ---- CONDITIONING & MOBILITY ----
  kb_burpee_conditioning: {
    primary: ['quadriceps', 'pectoralis_major_sternal', 'gluteus_maximus'],
    secondary: ['anterior_deltoid', 'triceps_brachii', 'gastrocnemius'],
    stabilizing: ['rectus_abdominis', 'obliques'],
    defaultView: 'front_back',
  },
  incline_treadmill_walk: {
    primary: ['gluteus_maximus', 'gastrocnemius', 'soleus'],
    secondary: ['hamstrings', 'quadriceps'],
    stabilizing: ['tibialis_anterior', 'gluteus_medius'],
    defaultView: 'side',
  },
  thoracic_mobility_flow: {
    primary: ['rhomboids', 'trapezius_mid_lower', 'posterior_deltoid'],
    secondary: ['pectoralis_major_sternal', 'obliques'],
    stabilizing: ['erector_spinae'],
    defaultView: 'back',
  },
  hip_flexor_stretch: {
    primary: ['quadriceps'],
    secondary: ['gluteus_maximus'],
    stabilizing: ['rectus_abdominis', 'gluteus_medius'],
    defaultView: 'side',
  },
  // ---- ADDITIONAL COMPLETE-LIBRARY COVERAGE (14 exercises -> 63/63) ----
  bb_decline_bench_press: {
    primary: ['pectoralis_major_costal', 'pectoralis_major_sternal'],
    secondary: ['anterior_deltoid', 'triceps_brachii'],
    stabilizing: ['rectus_abdominis'],
    defaultView: 'front_back',
  },
  chin_up: {
    primary: ['latissimus_dorsi', 'biceps_brachii'],
    secondary: ['brachialis', 'teres_major', 'rhomboids', 'trapezius_mid_lower'],
    stabilizing: ['brachioradialis', 'wrist_flexors', 'rectus_abdominis'],
    defaultView: 'front_back',
  },
  db_front_raise: {
    primary: ['anterior_deltoid'],
    secondary: ['pectoralis_major_clavicular', 'lateral_deltoid'],
    stabilizing: ['rectus_abdominis', 'wrist_extensors'],
    defaultView: 'front',
  },
  rear_delt_fly: {
    primary: ['posterior_deltoid'],
    secondary: ['rhomboids', 'trapezius_mid_lower'],
    stabilizing: ['teres_major', 'erector_spinae'],
    defaultView: 'back',
  },
  preacher_curl: {
    primary: ['biceps_brachii'],
    secondary: ['brachialis', 'brachioradialis'],
    stabilizing: ['wrist_flexors'],
    defaultView: 'front',
  },
  concentration_curl: {
    primary: ['biceps_brachii'],
    secondary: ['brachialis', 'brachioradialis'],
    stabilizing: ['wrist_flexors'],
    defaultView: 'front',
  },
  close_grip_bench_press: {
    primary: ['triceps_brachii'],
    secondary: ['pectoralis_major_sternal', 'anterior_deltoid'],
    stabilizing: ['rectus_abdominis'],
    defaultView: 'front_back',
  },
  db_tricep_kickback: {
    primary: ['triceps_brachii'],
    secondary: ['posterior_deltoid'],
    stabilizing: ['erector_spinae', 'wrist_extensors'],
    defaultView: 'side',
  },
  sit_ups: {
    primary: ['rectus_abdominis'],
    secondary: ['obliques'],
    stabilizing: ['quadriceps'],
    defaultView: 'front',
  },
  floor_crunches: {
    primary: ['rectus_abdominis'],
    secondary: ['obliques'],
    stabilizing: [],
    defaultView: 'front',
  },
  mountain_climbers: {
    primary: ['rectus_abdominis', 'obliques'],
    secondary: ['anterior_deltoid', 'quadriceps'],
    stabilizing: ['triceps_brachii', 'gluteus_medius'],
    defaultView: 'side',
  },
  band_bicep_curl: {
    primary: ['biceps_brachii'],
    secondary: ['brachialis', 'brachioradialis'],
    stabilizing: ['wrist_flexors'],
    defaultView: 'front',
  },
  band_overhead_press: {
    primary: ['anterior_deltoid', 'lateral_deltoid'],
    secondary: ['triceps_brachii', 'trapezius_upper'],
    stabilizing: ['rectus_abdominis', 'obliques'],
    defaultView: 'front_back',
  },
  band_row: {
    primary: ['latissimus_dorsi', 'rhomboids', 'trapezius_mid_lower'],
    secondary: ['posterior_deltoid', 'teres_major', 'biceps_brachii', 'brachioradialis'],
    stabilizing: ['erector_spinae', 'wrist_flexors'],
    defaultView: 'back',
  },
};

function mapMuscleGroupToIds(group: string): IsolatedMuscleId[] {
  switch (group) {
    case 'Chest': return ['pectoralis_major_sternal'];
    case 'Back': return ['latissimus_dorsi', 'rhomboids'];
    case 'Shoulders': return ['anterior_deltoid', 'lateral_deltoid'];
    case 'Biceps': return ['biceps_brachii', 'brachialis'];
    case 'Triceps': return ['triceps_brachii'];
    case 'Forearms': return ['brachioradialis', 'wrist_flexors'];
    case 'Abs': return ['rectus_abdominis'];
    case 'Quadriceps': return ['quadriceps'];
    case 'Hamstrings': return ['hamstrings'];
    case 'Glutes': return ['gluteus_maximus'];
    case 'Calves': return ['gastrocnemius', 'soleus'];
    default: return [];
  }
}

export function autoPickBodyView(profile: Pick<ExerciseIsolatedProfile, 'primary' | 'secondary'>): VisualizerView {
  const active = [...profile.primary, ...profile.secondary];
  if (active.length === 0) return 'front';

  let frontScore = 0;
  let backScore = 0;
  let sideScore = 0;

  for (const id of profile.primary) {
    const views = ISOLATED_MUSCLE_CATALOG[id].views;
    if (views.includes('front')) frontScore += 2;
    if (views.includes('back')) backScore += 2;
    if (views.includes('side')) sideScore += 1.5;
  }
  for (const id of profile.secondary) {
    const views = ISOLATED_MUSCLE_CATALOG[id].views;
    if (views.includes('front')) frontScore += 1;
    if (views.includes('back')) backScore += 1;
    if (views.includes('side')) sideScore += 0.7;
  }

  // If major muscles exist strictly on opposite sides (front-only AND back-only), show both views.
  const hasFrontOnly = active.some((id) => {
    const v = ISOLATED_MUSCLE_CATALOG[id].views;
    return v.includes('front') && !v.includes('back');
  });
  const hasBackOnly = active.some((id) => {
    const v = ISOLATED_MUSCLE_CATALOG[id].views;
    return v.includes('back') && !v.includes('front');
  });
  if (hasFrontOnly && hasBackOnly) return 'front_back';
  if (backScore > frontScore) return 'back';
  if (sideScore > frontScore && sideScore > backScore) return 'side';
  return 'front';
}

export interface ResolvedIsolatedMuscles {
  primary: IsolatedMuscleId[];
  secondary: IsolatedMuscleId[];
  stabilizing: IsolatedMuscleId[];
  roleById: Partial<Record<IsolatedMuscleId, MuscleRole>>;
  defaultView: VisualizerView;
  roleNotes: Partial<Record<IsolatedMuscleId, string>>;
}

export function getIsolatedExerciseMuscles(exercise: Exercise): ResolvedIsolatedMuscles {
  const exact = EXACT_PROFILES[exercise.id];
  const base: ExerciseIsolatedProfile = exact
    ? exact
    : (() => {
        const p = Array.from(new Set(mapMuscleGroupToIds(exercise.primaryMuscle)));
        const s = Array.from(
          new Set(
            exercise.secondaryMuscles
              .flatMap((m) => mapMuscleGroupToIds(m))
              .filter((id) => !p.includes(id))
          )
        );
        return {
          primary: p,
          secondary: s,
          stabilizing: [],
          defaultView: autoPickBodyView({ primary: p, secondary: s }),
        };
      })();

  // Ensure zero overlap between categories (precedence: primary > secondary > stabilizing)
  const roleById: Partial<Record<IsolatedMuscleId, MuscleRole>> = {};
  const primary: IsolatedMuscleId[] = [];
  const secondary: IsolatedMuscleId[] = [];
  const stabilizing: IsolatedMuscleId[] = [];

  for (const id of base.primary) {
    if (!roleById[id]) {
      roleById[id] = 'primary';
      primary.push(id);
    }
  }
  for (const id of base.secondary) {
    if (!roleById[id]) {
      roleById[id] = 'secondary';
      secondary.push(id);
    }
  }
  for (const id of base.stabilizing) {
    if (!roleById[id]) {
      roleById[id] = 'stabilizing';
      stabilizing.push(id);
    }
  }

  return {
    primary,
    secondary,
    stabilizing,
    roleById,
    defaultView: base.defaultView,
    roleNotes: base.roleNotes || {},
  };
}

export const BENCHMARK_EXERCISE_IDS = [
  'db_hammer_curl',
  'db_bicep_curl',
  'bb_bench_press',
  'db_shoulder_press',
  'lat_pulldown',
  'bb_back_squat',
  'standing_calf_raise',
] as const;
