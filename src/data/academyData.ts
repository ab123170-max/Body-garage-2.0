import {
  CareerCategory,
  CoreTrainerId,
  StandardDistanceM,
} from '../types/fitness';

export interface CareerCategoryMeta {
  id: CareerCategory;
  label: string;
  description: string;
}

export interface CareerPath {
  id: string;
  category: CareerCategory;
  name: string;
  defaultCountry: string;
  defaultOrg: string;
  programId: string;
  summary: string;
  keyFocus: string[];
  disclaimer?: string;
}

export interface PracticeTarget {
  eventType: 'run' | 'sprint' | 'pushup' | 'situp' | 'pullup' | 'plank' | 'jump' | 'agility';
  label: string;
  unit: 'sec' | 'reps' | 'cm';
  recommendedValue: number;
  lowerIsBetter: boolean;
  distanceM?: StandardDistanceM;
}

export interface AcademyDayTemplate {
  dayNumber: number; // 1–7
  title: string;
  focus: 'Running' | 'Strength & Bodyweight' | 'Functional & Agility' | 'Endurance' | 'Mobility & Recovery' | 'Assessment';
  isRecovery: boolean;
  warmup: string;
  cooldown: string;
  hydrationTip: string;
  drills: {
    category: 'Running' | 'Upper Body' | 'Lower Body' | 'Core' | 'Functional';
    name: string;
    prescription: string;
    linkedTrainerId?: CoreTrainerId;
    distanceM?: StandardDistanceM;
  }[];
}

export interface AcademyProgramSpec {
  id: string;
  name: string;
  shortName: string;
  description: string;
  disclaimer?: string;
  pillars: string[];
  practiceTargets: PracticeTarget[];
  weekTemplate: AcademyDayTemplate[];
}

export const CAREER_CATEGORIES: CareerCategoryMeta[] = [
  { id: 'military', label: 'Military', description: 'Army, Gurkha, international military, and optional conditioning pathways.' },
  { id: 'police', label: 'Police', description: 'National and general law-enforcement physical readiness preparation.' },
  { id: 'security', label: 'Security', description: 'Armed Police Force and professional security physical conditioning.' },
  { id: 'emergency', label: 'Emergency Services', description: 'Firefighter, search and rescue, and emergency response durability.' },
  { id: 'athletic', label: 'Athletic', description: 'Running speed, aerobic endurance, strength, and obstacle course readiness.' },
  { id: 'general', label: 'General', description: 'Structured physical fitness test preparation for all experience levels.' },
];

export const CAREER_PATHS: CareerPath[] = [
  // MILITARY
  {
    id: 'nepal_army',
    category: 'military',
    name: 'Nepal Army',
    defaultCountry: 'Nepal',
    defaultOrg: 'Nepal Army Recruitment',
    programId: 'prog_nepal_army',
    summary: 'Balanced endurance running, sprinting, push-ups, sit-ups, pull-ups, agility, and core strength.',
    keyFocus: ['Running Endurance', 'Sprints', 'Pull-Ups', 'Push-Ups', 'Sit-Ups', 'Agility'],
  },
  {
    id: 'general_army',
    category: 'military',
    name: 'General Army Fitness',
    defaultCountry: 'International',
    defaultOrg: 'National Army',
    programId: 'prog_general_military',
    summary: 'All-around military physical readiness emphasizing cardio, calisthenics, and recovery.',
    keyFocus: ['Cardiovascular Endurance', 'Strength', 'Sprints', 'Mobility'],
  },
  {
    id: 'british_gurkha',
    category: 'military',
    name: 'British Gurkha Selection Preparation',
    defaultCountry: 'Nepal / United Kingdom',
    defaultOrg: 'Brigade of Gurkhas',
    programId: 'prog_british_gurkha',
    summary: 'High-standard endurance, pull-up progression, push-ups, sprint conditioning, and progressive loaded walking.',
    keyFocus: ['Endurance Running', 'Pull-Up Progression', 'Loaded Walking', 'Core Stability'],
  },
  {
    id: 'intl_military',
    category: 'military',
    name: 'International Military Fitness',
    defaultCountry: 'International',
    defaultOrg: 'Defense Forces',
    programId: 'prog_general_military',
    summary: 'Foundational aerobic base, relative upper-body strength, and agility testing preparation.',
    keyFocus: ['Running', 'Bodyweight Strength', 'Work Capacity', 'Recovery'],
  },
  {
    id: 'special_forces',
    category: 'military',
    name: 'Special Forces Physical Preparation',
    defaultCountry: 'International',
    defaultOrg: 'General Conditioning Track',
    programId: 'prog_special_forces',
    summary: 'Advanced optional conditioning pathway prioritizing aerobic capacity, durability, strength, and recovery.',
    keyFocus: ['Aerobic Base', 'Strength Development', 'Work Capacity', 'Injury Prevention'],
    disclaimer: 'This is a general high-level conditioning program and is NOT an official special forces selection syllabus.',
  },
  // POLICE
  {
    id: 'nepal_police',
    category: 'police',
    name: 'Nepal Police',
    defaultCountry: 'Nepal',
    defaultOrg: 'Nepal Police Recruitment',
    programId: 'prog_nepal_police',
    summary: 'Speed, endurance running, jumping power, pull-ups, push-ups, sit-ups, and agility preparation.',
    keyFocus: ['Running & Sprints', 'Jump Training', 'Pull-Ups', 'Push-Ups', 'Agility'],
  },
  {
    id: 'general_police',
    category: 'police',
    name: 'General Police Fitness',
    defaultCountry: 'International',
    defaultOrg: 'Police Department',
    programId: 'prog_nepal_police',
    summary: 'Law-enforcement agility, burst speed, upper-body pushing/pulling, and core endurance.',
    keyFocus: ['Agility', 'Sprints', 'Bodyweight Strength', 'Core Endurance'],
  },
  {
    id: 'intl_police',
    category: 'police',
    name: 'International Police Fitness',
    defaultCountry: 'International',
    defaultOrg: 'Law Enforcement Academy',
    programId: 'prog_nepal_police',
    summary: 'Well-rounded shuttle runs, aerobic endurance, muscular endurance, and mobility prep.',
    keyFocus: ['Shuttle Runs', 'Endurance', 'Push-Ups', 'Sit-Ups'],
  },
  // SECURITY
  {
    id: 'apf_nepal',
    category: 'security',
    name: 'Armed Police Force (APF)',
    defaultCountry: 'Nepal',
    defaultOrg: 'Armed Police Force Nepal',
    programId: 'prog_apf',
    summary: 'Endurance running, functional strength, bodyweight conditioning, agility, and core stability.',
    keyFocus: ['Endurance Running', 'Functional Fitness', 'Strength', 'Core Stability'],
  },
  {
    id: 'security_personnel',
    category: 'security',
    name: 'Security Personnel Fitness',
    defaultCountry: 'International',
    defaultOrg: 'Security Services',
    programId: 'prog_apf',
    summary: 'Practical stamina, posture, quick acceleration, and full-body work capacity.',
    keyFocus: ['Stamina', 'Agility', 'Bodyweight Strength', 'Posture'],
  },
  // EMERGENCY SERVICES
  {
    id: 'firefighter',
    category: 'emergency',
    name: 'Firefighter Fitness',
    defaultCountry: 'International',
    defaultOrg: 'Fire & Rescue Service',
    programId: 'prog_special_forces',
    summary: 'Loaded walking durability, lower-body power, grip/pulling strength, and aerobic recovery.',
    keyFocus: ['Loaded Walking', 'Leg Strength', 'Work Capacity', 'Grip & Pull'],
  },
  {
    id: 'search_rescue',
    category: 'emergency',
    name: 'Search and Rescue Fitness',
    defaultCountry: 'International',
    defaultOrg: 'Search & Rescue Unit',
    programId: 'prog_british_gurkha',
    summary: 'Sustained aerobic endurance, hill/loaded march progression, core stability, and joint resilience.',
    keyFocus: ['Endurance', 'Loaded Marching', 'Core Stability', 'Mobility'],
  },
  {
    id: 'emergency_response',
    category: 'emergency',
    name: 'Emergency Response Fitness',
    defaultCountry: 'International',
    defaultOrg: 'Emergency Response Team',
    programId: 'prog_apf',
    summary: 'Fast sprint transitions, functional conditioning, core control, and steady cardio base.',
    keyFocus: ['Agility', 'Conditioning', 'Core Control', 'Endurance'],
  },
  // ATHLETIC
  {
    id: 'running_performance',
    category: 'athletic',
    name: 'Running Performance',
    defaultCountry: 'International',
    defaultOrg: 'Track & Road Prep',
    programId: 'prog_general_military',
    summary: 'Structured speed, interval, and aerobic pacing blocks across 100m to 5km distances.',
    keyFocus: ['Intervals', 'Sprint Mechanics', 'Pace Control', 'Recovery'],
  },
  {
    id: 'endurance_training',
    category: 'athletic',
    name: 'Endurance Training',
    defaultCountry: 'International',
    defaultOrg: 'Aerobic Development',
    programId: 'prog_british_gurkha',
    summary: 'Progressive mileage, Zone-2 aerobic conditioning, and sustainable bodyweight stamina.',
    keyFocus: ['Aerobic Base', 'Pacing', 'Durability', 'Recovery'],
  },
  {
    id: 'strength_conditioning',
    category: 'athletic',
    name: 'Strength and Conditioning',
    defaultCountry: 'International',
    defaultOrg: 'Performance Track',
    programId: 'prog_general_military',
    summary: 'Upper/lower strength foundations paired with sprint power and mobility work.',
    keyFocus: ['Strength', 'Power', 'Bodyweight Control', 'Mobility'],
  },
  {
    id: 'obstacle_course',
    category: 'athletic',
    name: 'Obstacle Course Preparation',
    defaultCountry: 'International',
    defaultOrg: 'Obstacle Conditioning',
    programId: 'prog_apf',
    summary: 'Grip endurance, pull-up mastery, broad jumps, agility transitions, and mixed conditioning.',
    keyFocus: ['Pulling Grip', 'Jumping Power', 'Agility', 'Functional Conditioning'],
  },
  // GENERAL
  {
    id: 'general_pft',
    category: 'general',
    name: 'Physical Fitness Test',
    defaultCountry: 'International',
    defaultOrg: 'General Fitness Standard',
    programId: 'prog_general_military',
    summary: 'Classic timed run, push-up, sit-up, pull-up, and plank test readiness.',
    keyFocus: ['Timed Run', 'Push-Ups', 'Sit-Ups', 'Plank'],
  },
  {
    id: 'beginner_prep',
    category: 'general',
    name: 'Beginner Physical Preparation',
    defaultCountry: 'International',
    defaultOrg: 'Foundation Track',
    programId: 'prog_nepal_police',
    summary: 'Gentle, injury-safe ramp into running, basic calisthenics, mobility, and recovery.',
    keyFocus: ['Safe Progression', 'Walk-Jog Base', 'Basic Strength', 'Consistency'],
  },
  {
    id: 'advanced_conditioning',
    category: 'general',
    name: 'Advanced Physical Conditioning',
    defaultCountry: 'International',
    defaultOrg: 'Peak Readiness Track',
    programId: 'prog_special_forces',
    summary: 'High-capacity aerobic endurance, loaded movement, relative strength, and structured recovery.',
    keyFocus: ['Peak Endurance', 'Work Capacity', 'Strength', 'Recovery'],
  },
];

export const TRAINING_MODULE_CATALOG = {
  Running: [
    '100-meter sprint',
    '200-meter sprint',
    '400-meter running',
    '800-meter running',
    '1,500-meter running',
    '1,600-meter running',
    '2,400-meter running',
    '3-kilometer running',
    '5-kilometer running',
    'Endurance running',
    'Interval running',
    'Sprint training',
  ],
  'Upper Body': [
    'Push-ups',
    'Pull-ups',
    'Chin-ups',
    'Wide push-ups',
    'Diamond push-ups',
    'Incline push-ups',
    'Dips',
    'Plank',
  ],
  'Lower Body': [
    'Squats',
    'Lunges',
    'Jump squats',
    'Calf raises',
    'Broad jumps',
    'Step-ups',
  ],
  Core: [
    'Sit-ups',
    'Crunches',
    'Leg raises',
    'Plank',
    'Side plank',
    'Mountain climbers',
  ],
  'Functional Fitness': [
    'Shuttle runs',
    'Burpees',
    'Agility drills',
    'Jumping exercises',
    'Obstacle course conditioning',
    'Loaded walking / marching (where appropriate)',
  ],
};

export const SAFETY_GUIDELINES = [
  'Always complete 8–10 minutes of dynamic warm-up before sprinting, jumping, or loaded marching.',
  'Increase weekly running volume gradually (generally no more than ~10% per week) to protect shins and knees.',
  'Never perform maximum-effort testing every day — pair hard sessions with easy aerobic or mobility recovery days.',
  'Beginners should build basic jogging and knee/incline push-up volume before attempting loaded marches or high-volume sprints.',
  'Hydrate consistently before, during, and after outdoor conditioning, especially in warm or humid weather.',
  'Stop training immediately and seek qualified medical assessment for chest pain, dizziness, sharp joint pain, numbness, or unusual shortness of breath.',
];

const SHARED_WARMUP = '8 min: brisk walk/jog, leg swings, hip circles, arm circles, scapular shrugs, 2 easy strides.';
const SHARED_COOLDOWN = '8 min: slow walk, calf/quad/hamstring/hip-flexor static stretches, steady nasal breathing.';

export const ACADEMY_PROGRAMS: AcademyProgramSpec[] = [
  {
    id: 'prog_nepal_army',
    name: 'Nepal Army Preparation',
    shortName: 'Nepal Army',
    description: 'Running endurance, sprint speed, push-ups, sit-ups, pull-ups, leg strength, core stability, and agility drills.',
    pillars: ['Running Endurance', 'Sprint Training', 'Push-Ups & Pull-Ups', 'Core & Leg Strength', 'Agility'],
    practiceTargets: [
      { eventType: 'run', label: '3 km Endurance Run (practice)', unit: 'sec', recommendedValue: 900, lowerIsBetter: true, distanceM: 3000 },
      { eventType: 'sprint', label: '100m Sprint (practice)', unit: 'sec', recommendedValue: 15, lowerIsBetter: true, distanceM: 100 },
      { eventType: 'pushup', label: 'Push-Ups (practice)', unit: 'reps', recommendedValue: 35, lowerIsBetter: false },
      { eventType: 'situp', label: 'Sit-Ups (practice)', unit: 'reps', recommendedValue: 40, lowerIsBetter: false },
      { eventType: 'pullup', label: 'Pull-Ups / Chin-Ups (practice)', unit: 'reps', recommendedValue: 8, lowerIsBetter: false },
      { eventType: 'plank', label: 'Forearm Plank (practice)', unit: 'sec', recommendedValue: 90, lowerIsBetter: false },
    ],
    weekTemplate: [
      {
        dayNumber: 1,
        title: 'Endurance Run & Upper-Body Foundation',
        focus: 'Running',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Drink 500 ml water 60 min pre-run and sip evenly afterward.',
        drills: [
          { category: 'Running', name: '1,600m – 3km Aerobic Pace Run', prescription: 'Steady conversational effort', distanceM: 3000 },
          { category: 'Upper Body', name: 'Push-Ups', prescription: '4 sets × controlled reps', linkedTrainerId: 'pushup' },
          { category: 'Core', name: 'Forearm Plank', prescription: '3 sets × timed hold', linkedTrainerId: 'plank' },
        ],
      },
      {
        dayNumber: 2,
        title: 'Pulling Strength, Core & Lower Body',
        focus: 'Strength & Bodyweight',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Include electrolytes if training longer than 45 minutes.',
        drills: [
          { category: 'Upper Body', name: 'Pull-Up / Chin-Up Progression', prescription: '4 sets (scapular/negative/full)', linkedTrainerId: 'chinup' },
          { category: 'Lower Body', name: 'Squats & Lunges', prescription: '4 sets × 12–15 reps', linkedTrainerId: 'squat' },
          { category: 'Core', name: 'Sit-Ups & Leg Raises', prescription: '3 sets × steady tempo', linkedTrainerId: 'situp' },
        ],
      },
      {
        dayNumber: 3,
        title: 'Active Recovery & Mobility',
        focus: 'Mobility & Recovery',
        isRecovery: true,
        warmup: '5 min light walk.',
        cooldown: '15 min ankle, hip, thoracic, and shoulder mobility.',
        hydrationTip: 'Maintain baseline daily hydration (2.5–3.5L).',
        drills: [
          { category: 'Core', name: 'Dead Bug & Light Side Plank', prescription: '2 gentle sets for stability', linkedTrainerId: 'plank' },
        ],
      },
      {
        dayNumber: 4,
        title: 'Sprint Speed & Agility Day',
        focus: 'Functional & Agility',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Sip small amounts between sprint sets in warm weather.',
        drills: [
          { category: 'Running', name: '100m & 200m Sprint Repeats', prescription: '4–6 crisp reps, full rest', distanceM: 200 },
          { category: 'Functional', name: 'Shuttle Runs', prescription: '4 rounds × crisp turn mechanics' },
          { category: 'Lower Body', name: 'Jump Squats & Broad Jumps', prescription: '3 sets × 6 explosive reps' },
        ],
      },
      {
        dayNumber: 5,
        title: 'Push-Up, Pull-Up & Core Endurance',
        focus: 'Strength & Bodyweight',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Rehydrate with water + pinch of salt after heavy sweating.',
        drills: [
          { category: 'Upper Body', name: 'Wide, Standard & Diamond Push-Ups', prescription: '3–4 quality sets', linkedTrainerId: 'pushup' },
          { category: 'Upper Body', name: 'Chin-Up Hold / Negatives / Dips', prescription: '3 sets controlled lowering', linkedTrainerId: 'chinup' },
          { category: 'Core', name: 'Sit-Ups & Mountain Climbers', prescription: '3 sets', linkedTrainerId: 'situp' },
        ],
      },
      {
        dayNumber: 6,
        title: 'Interval Conditioning & Calf/Leg Resilience',
        focus: 'Endurance',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Drink 300–500 ml within 30 min after finishing.',
        drills: [
          { category: 'Running', name: '400m or 800m Interval Runs', prescription: '4–5 reps, jog recovery', distanceM: 400 },
          { category: 'Functional', name: 'Burpees & Step-Ups', prescription: '3 moderate rounds' },
          { category: 'Lower Body', name: 'Calf Raises & Bodyweight Squats', prescription: '3 × 20 reps', linkedTrainerId: 'squat' },
        ],
      },
      {
        dayNumber: 7,
        title: 'Rest & Full Recovery',
        focus: 'Mobility & Recovery',
        isRecovery: true,
        warmup: 'Optional 20-minute easy walk.',
        cooldown: 'Full sleep focus (7–9 hrs) and balanced protein meal.',
        hydrationTip: 'Keep urine pale yellow throughout rest day.',
        drills: [],
      },
    ],
  },
  {
    id: 'prog_nepal_police',
    name: 'Nepal Police Preparation',
    shortName: 'Nepal Police',
    description: 'Running, sprinting, jump training, agility drills, push-ups, sit-ups, pull-ups, and endurance stamina.',
    pillars: ['Running & Sprinting', 'Jump Training', 'Agility Drills', 'Push-Ups, Sit-Ups & Pull-Ups', 'Endurance'],
    practiceTargets: [
      { eventType: 'run', label: '1,600m Run (practice)', unit: 'sec', recommendedValue: 420, lowerIsBetter: true, distanceM: 1600 },
      { eventType: 'sprint', label: '200m Sprint (practice)', unit: 'sec', recommendedValue: 32, lowerIsBetter: true, distanceM: 200 },
      { eventType: 'pushup', label: 'Push-Ups (practice)', unit: 'reps', recommendedValue: 30, lowerIsBetter: false },
      { eventType: 'situp', label: 'Sit-Ups (practice)', unit: 'reps', recommendedValue: 35, lowerIsBetter: false },
      { eventType: 'pullup', label: 'Pull-Ups (practice)', unit: 'reps', recommendedValue: 6, lowerIsBetter: false },
      { eventType: 'jump', label: 'Broad Jump (practice)', unit: 'cm', recommendedValue: 210, lowerIsBetter: false },
    ],
    weekTemplate: [
      {
        dayNumber: 1,
        title: 'Speed & Jump Power',
        focus: 'Running',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Drink 400–500 ml water before explosive drills.',
        drills: [
          { category: 'Running', name: '100m & 200m Sprint Intervals', prescription: '5 reps with 2 min walk rest', distanceM: 100 },
          { category: 'Lower Body', name: 'Broad Jumps & Jump Squats', prescription: '4 sets × 5 clean reps' },
          { category: 'Core', name: 'Forearm Plank', prescription: '3 sets', linkedTrainerId: 'plank' },
        ],
      },
      {
        dayNumber: 2,
        title: 'Upper Body & Sit-Up Endurance',
        focus: 'Strength & Bodyweight',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Steady water intake between upper-body sets.',
        drills: [
          { category: 'Upper Body', name: 'Push-Ups (Progression)', prescription: '4 sets × controlled tempo', linkedTrainerId: 'pushup' },
          { category: 'Upper Body', name: 'Pull-Up / Chin-Up Ladder', prescription: '3–4 sets', linkedTrainerId: 'chinup' },
          { category: 'Core', name: 'Sit-Ups & Reverse Crunches', prescription: '4 sets', linkedTrainerId: 'situp' },
        ],
      },
      {
        dayNumber: 3,
        title: 'Mobility & Recovery',
        focus: 'Mobility & Recovery',
        isRecovery: true,
        warmup: 'Easy walk and ankle circles.',
        cooldown: '15 min hamstring, quad, and thoracic mobility.',
        hydrationTip: 'Drink evenly across the day.',
        drills: [],
      },
      {
        dayNumber: 4,
        title: '1,500m / 1,600m Pace Conditioning',
        focus: 'Endurance',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Hydrate early before mid-distance running.',
        drills: [
          { category: 'Running', name: '400m & 800m Pacing Repeats', prescription: '4 × 400m steady target pace', distanceM: 400 },
          { category: 'Lower Body', name: 'Lunges & Step-Ups', prescription: '3 sets × 12 / leg' },
          { category: 'Core', name: 'Side Plank', prescription: '2 sets / side', linkedTrainerId: 'plank' },
        ],
      },
      {
        dayNumber: 5,
        title: 'Agility & Functional Circuit',
        focus: 'Functional & Agility',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Bring water bottle to field/agility court.',
        drills: [
          { category: 'Functional', name: 'Shuttle Runs & Agility Cones', prescription: '5 rounds crisp footwork' },
          { category: 'Functional', name: 'Burpees & Mountain Climbers', prescription: '3 moderate rounds' },
          { category: 'Upper Body', name: 'Incline / Standard Push-Ups', prescription: '3 sets', linkedTrainerId: 'pushup' },
        ],
      },
      {
        dayNumber: 6,
        title: 'Steady Endurance Run & Squats',
        focus: 'Running',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Electrolytes recommended after 3km+ efforts.',
        drills: [
          { category: 'Running', name: '2,400m – 3km Easy Run', prescription: 'Relaxed aerobic cadence', distanceM: 2400 },
          { category: 'Lower Body', name: 'Bodyweight Squats & Calf Raises', prescription: '3 × 18 reps', linkedTrainerId: 'squat' },
        ],
      },
      {
        dayNumber: 7,
        title: 'Rest & Recovery',
        focus: 'Mobility & Recovery',
        isRecovery: true,
        warmup: 'Optional light walk.',
        cooldown: 'Full recovery, stretching, and sleep.',
        hydrationTip: 'Steady hydration all day.',
        drills: [],
      },
    ],
  },
  {
    id: 'prog_apf',
    name: 'Armed Police Force (APF) Preparation',
    shortName: 'APF Prep',
    description: 'Endurance running, functional fitness, strength training, bodyweight conditioning, agility, and core stability.',
    pillars: ['Endurance Running', 'Functional Fitness', 'Bodyweight Conditioning', 'Agility', 'Core Stability'],
    practiceTargets: [
      { eventType: 'run', label: '2,400m Run (practice)', unit: 'sec', recommendedValue: 690, lowerIsBetter: true, distanceM: 2400 },
      { eventType: 'pushup', label: 'Push-Ups (practice)', unit: 'reps', recommendedValue: 35, lowerIsBetter: false },
      { eventType: 'situp', label: 'Sit-Ups (practice)', unit: 'reps', recommendedValue: 40, lowerIsBetter: false },
      { eventType: 'pullup', label: 'Pull-Ups (practice)', unit: 'reps', recommendedValue: 7, lowerIsBetter: false },
      { eventType: 'plank', label: 'Plank Hold (practice)', unit: 'sec', recommendedValue: 90, lowerIsBetter: false },
      { eventType: 'agility', label: 'Shuttle Drill (practice)', unit: 'sec', recommendedValue: 18, lowerIsBetter: true },
    ],
    weekTemplate: [
      {
        dayNumber: 1,
        title: 'Endurance Run & Core Stability',
        focus: 'Endurance',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Pre-hydrate 1 hr before running.',
        drills: [
          { category: 'Running', name: '2,400m – 3km Aerobic Run', prescription: 'Controlled pace', distanceM: 2400 },
          { category: 'Core', name: 'Plank & Side Plank', prescription: '3 sets', linkedTrainerId: 'plank' },
          { category: 'Core', name: 'Leg Raises & Crunches', prescription: '3 sets', linkedTrainerId: 'situp' },
        ],
      },
      {
        dayNumber: 2,
        title: 'Full-Body Functional Strength',
        focus: 'Strength & Bodyweight',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Sip water between circuit rounds.',
        drills: [
          { category: 'Upper Body', name: 'Push-Ups & Dips', prescription: '4 sets', linkedTrainerId: 'pushup' },
          { category: 'Upper Body', name: 'Chin-Ups / Scapular Pulls', prescription: '4 sets', linkedTrainerId: 'chinup' },
          { category: 'Lower Body', name: 'Squats, Lunges & Step-Ups', prescription: '3 rounds', linkedTrainerId: 'squat' },
        ],
      },
      {
        dayNumber: 3,
        title: 'Recovery & Mobility',
        focus: 'Mobility & Recovery',
        isRecovery: true,
        warmup: 'Gentle walk.',
        cooldown: 'Full lower-body & shoulder mobility flow.',
        hydrationTip: 'Consistent hydration.',
        drills: [],
      },
      {
        dayNumber: 4,
        title: 'Agility & Obstacle Conditioning',
        focus: 'Functional & Agility',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Electrolytes advised for field work.',
        drills: [
          { category: 'Functional', name: 'Shuttle Runs & Agility Drills', prescription: '5 sharp efforts' },
          { category: 'Functional', name: 'Burpees & Jumping Exercises', prescription: '4 rounds moderate pace' },
          { category: 'Running', name: '400m Recovery Strides', prescription: '3 smooth reps', distanceM: 400 },
        ],
      },
      {
        dayNumber: 5,
        title: 'Upper-Body & Grip Conditioning',
        focus: 'Strength & Bodyweight',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Rehydrate post-session.',
        drills: [
          { category: 'Upper Body', name: 'Wide & Diamond Push-Ups', prescription: '3–4 sets', linkedTrainerId: 'pushup' },
          { category: 'Upper Body', name: 'Assisted / Negative Chin-Ups', prescription: '4 sets', linkedTrainerId: 'chinup' },
          { category: 'Core', name: 'Sit-Ups & Mountain Climbers', prescription: '3 sets', linkedTrainerId: 'situp' },
        ],
      },
      {
        dayNumber: 6,
        title: 'Interval Run & Lower-Body Stamina',
        focus: 'Running',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Carry water if running outdoors over 30 min.',
        drills: [
          { category: 'Running', name: '800m Repeats / 5km Easy Option', prescription: '3–4 × 800m', distanceM: 800 },
          { category: 'Lower Body', name: 'Squats & Calf Raises', prescription: '3 × 20 reps', linkedTrainerId: 'squat' },
        ],
      },
      {
        dayNumber: 7,
        title: 'Rest & Recovery',
        focus: 'Mobility & Recovery',
        isRecovery: true,
        warmup: 'Light optional walk.',
        cooldown: 'Deep stretching and rest.',
        hydrationTip: 'Steady water intake.',
        drills: [],
      },
    ],
  },
  {
    id: 'prog_british_gurkha',
    name: 'British Gurkha Selection Preparation',
    shortName: 'British Gurkha',
    description: 'Endurance running, sprint conditioning, pull-up progression, push-ups, core stability, and progressive loaded walking.',
    pillars: ['Endurance Running', 'Pull-Up Progression', 'Loaded Walking', 'Push-Ups & Core', 'Sprint Conditioning'],
    practiceTargets: [
      { eventType: 'run', label: '2,400m Endurance Run (practice)', unit: 'sec', recommendedValue: 600, lowerIsBetter: true, distanceM: 2400 },
      { eventType: 'run', label: '5 km Run (practice)', unit: 'sec', recommendedValue: 1440, lowerIsBetter: true, distanceM: 5000 },
      { eventType: 'pullup', label: 'Strict Overhand/Underhand Pull-Ups (practice)', unit: 'reps', recommendedValue: 12, lowerIsBetter: false },
      { eventType: 'pushup', label: 'Strict Push-Ups (practice)', unit: 'reps', recommendedValue: 45, lowerIsBetter: false },
      { eventType: 'situp', label: 'Sit-Ups (practice)', unit: 'reps', recommendedValue: 50, lowerIsBetter: false },
      { eventType: 'plank', label: 'Plank Hold (practice)', unit: 'sec', recommendedValue: 120, lowerIsBetter: false },
    ],
    weekTemplate: [
      {
        dayNumber: 1,
        title: 'Aerobic Endurance Run & Core',
        focus: 'Endurance',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Hydrate 500 ml pre-run and replace sweat afterward.',
        drills: [
          { category: 'Running', name: '3km – 5km Endurance Run', prescription: 'Strong even cadence', distanceM: 5000 },
          { category: 'Core', name: 'Plank & Side Plank', prescription: '4 sets', linkedTrainerId: 'plank' },
        ],
      },
      {
        dayNumber: 2,
        title: 'Pull-Up Progression & Push-Up Strength',
        focus: 'Strength & Bodyweight',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Sip water across long rest periods.',
        drills: [
          { category: 'Upper Body', name: 'Pull-Up / Chin-Up Progression', prescription: '5 crisp sets', linkedTrainerId: 'chinup' },
          { category: 'Upper Body', name: 'Standard & Decline Push-Ups', prescription: '4 sets', linkedTrainerId: 'pushup' },
          { category: 'Core', name: 'Sit-Ups & Leg Raises', prescription: '4 sets', linkedTrainerId: 'situp' },
        ],
      },
      {
        dayNumber: 3,
        title: 'Active Recovery & Ankle/Hip Mobility',
        focus: 'Mobility & Recovery',
        isRecovery: true,
        warmup: '10 min easy flat walk.',
        cooldown: 'Dedicated ankle dorsiflexion, calf, and hip mobility.',
        hydrationTip: 'Consistent baseline hydration.',
        drills: [],
      },
      {
        dayNumber: 4,
        title: 'Sprint Conditioning & Leg Power',
        focus: 'Running',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Small sips between interval efforts.',
        drills: [
          { category: 'Running', name: '400m & 800m Interval Blocks', prescription: '5 × 400m crisp pacing', distanceM: 400 },
          { category: 'Lower Body', name: 'Squats, Lunges & Step-Ups', prescription: '4 sets', linkedTrainerId: 'squat' },
          { category: 'Lower Body', name: 'Calf Raises', prescription: '3 × 20 slow reps' },
        ],
      },
      {
        dayNumber: 5,
        title: 'Upper-Body Stamina & Core Circuit',
        focus: 'Strength & Bodyweight',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Drink electrolytes after heavy sweat.',
        drills: [
          { category: 'Upper Body', name: 'Scapular Pull-Ups & Dead Hangs', prescription: '4 sets', linkedTrainerId: 'chinup' },
          { category: 'Upper Body', name: 'Push-Ups & Dips', prescription: '4 sets', linkedTrainerId: 'pushup' },
          { category: 'Core', name: 'Plank & Bicycle Crunches', prescription: '3 rounds', linkedTrainerId: 'situp' },
        ],
      },
      {
        dayNumber: 6,
        title: 'Progressive Loaded Walk (When Ready)',
        focus: 'Functional & Agility',
        isRecovery: false,
        warmup: '8 min unloaded walk + ankle/hip swings.',
        cooldown: 'Slow walk + foot, calf, and back decompression stretches.',
        hydrationTip: 'Carry water on all marches longer than 30 min.',
        drills: [
          { category: 'Functional', name: 'Loaded Walking / Marching', prescription: 'Start light (only if injury-free), brisk steady pace' },
          { category: 'Lower Body', name: 'Step-Ups (Unloaded Cool Finish)', prescription: '2 × 12 / leg' },
        ],
      },
      {
        dayNumber: 7,
        title: 'Full Rest & Tissue Recovery',
        focus: 'Mobility & Recovery',
        isRecovery: true,
        warmup: 'Optional gentle stroll.',
        cooldown: 'Sleep focus, nutrition, and foot care.',
        hydrationTip: 'Maintain steady daily fluids.',
        drills: [],
      },
    ],
  },
  {
    id: 'prog_general_military',
    name: 'General Military Preparation',
    shortName: 'General Military',
    description: 'Cardiovascular endurance, bodyweight & general strength, sprint training, agility, mobility, and recovery.',
    pillars: ['Cardio Endurance', 'Strength', 'Sprint Training', 'Agility', 'Mobility & Recovery'],
    practiceTargets: [
      { eventType: 'run', label: '2,400m Run (practice)', unit: 'sec', recommendedValue: 660, lowerIsBetter: true, distanceM: 2400 },
      { eventType: 'sprint', label: '400m Sprint (practice)', unit: 'sec', recommendedValue: 80, lowerIsBetter: true, distanceM: 400 },
      { eventType: 'pushup', label: 'Push-Ups (practice)', unit: 'reps', recommendedValue: 35, lowerIsBetter: false },
      { eventType: 'situp', label: 'Sit-Ups (practice)', unit: 'reps', recommendedValue: 40, lowerIsBetter: false },
      { eventType: 'pullup', label: 'Pull-Ups (practice)', unit: 'reps', recommendedValue: 8, lowerIsBetter: false },
      { eventType: 'plank', label: 'Plank Hold (practice)', unit: 'sec', recommendedValue: 90, lowerIsBetter: false },
    ],
    weekTemplate: [
      {
        dayNumber: 1,
        title: 'Aerobic Run & Push/Core',
        focus: 'Running',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Hydrate well prior to outdoor runs.',
        drills: [
          { category: 'Running', name: '1,600m – 3km Steady Run', prescription: 'Consistent aerobic effort', distanceM: 3000 },
          { category: 'Upper Body', name: 'Push-Ups', prescription: '4 sets', linkedTrainerId: 'pushup' },
          { category: 'Core', name: 'Plank', prescription: '3 sets', linkedTrainerId: 'plank' },
        ],
      },
      {
        dayNumber: 2,
        title: 'Strength & Lower-Body Power',
        focus: 'Strength & Bodyweight',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Drink water evenly throughout strength work.',
        drills: [
          { category: 'Upper Body', name: 'Chin-Ups / Pull-Up Progression', prescription: '4 sets', linkedTrainerId: 'chinup' },
          { category: 'Lower Body', name: 'Squats & Lunges', prescription: '4 sets', linkedTrainerId: 'squat' },
          { category: 'Core', name: 'Sit-Ups & Leg Raises', prescription: '3 sets', linkedTrainerId: 'situp' },
        ],
      },
      {
        dayNumber: 3,
        title: 'Mobility & Recovery',
        focus: 'Mobility & Recovery',
        isRecovery: true,
        warmup: 'Light walk.',
        cooldown: 'Full-body stretching and breathing.',
        hydrationTip: 'Baseline hydration all day.',
        drills: [],
      },
      {
        dayNumber: 4,
        title: 'Intervals & Agility',
        focus: 'Functional & Agility',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Sip water between sprint rounds.',
        drills: [
          { category: 'Running', name: '200m & 400m Intervals', prescription: '4–5 controlled reps', distanceM: 400 },
          { category: 'Functional', name: 'Shuttle Runs & Burpees', prescription: '3–4 rounds' },
        ],
      },
      {
        dayNumber: 5,
        title: 'Calisthenics Endurance',
        focus: 'Strength & Bodyweight',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Rehydrate post-session.',
        drills: [
          { category: 'Upper Body', name: 'Push-Up Ladder', prescription: '4 sets', linkedTrainerId: 'pushup' },
          { category: 'Upper Body', name: 'Pull-Ups / Negatives', prescription: '3–4 sets', linkedTrainerId: 'chinup' },
          { category: 'Core', name: 'Sit-Ups & Mountain Climbers', prescription: '3 sets', linkedTrainerId: 'situp' },
        ],
      },
      {
        dayNumber: 6,
        title: 'Endurance Builder & Mobility',
        focus: 'Endurance',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Electrolytes if sweating heavily.',
        drills: [
          { category: 'Running', name: '3km – 5km Easy Run', prescription: 'Build aerobic engine safely', distanceM: 5000 },
          { category: 'Lower Body', name: 'Calf Raises & Squats', prescription: '3 × 15 reps', linkedTrainerId: 'squat' },
        ],
      },
      {
        dayNumber: 7,
        title: 'Rest & Recovery',
        focus: 'Mobility & Recovery',
        isRecovery: true,
        warmup: 'Optional light walk.',
        cooldown: 'Full sleep & recovery nutrition.',
        hydrationTip: 'Maintain steady fluids.',
        drills: [],
      },
    ],
  },
  {
    id: 'prog_special_forces',
    name: 'Special Forces Physical Conditioning',
    shortName: 'Special Forces Cond.',
    description: 'Optional advanced general conditioning focusing on aerobic endurance, running efficiency, strength, work capacity, mobility, and recovery.',
    disclaimer: 'Generic physical conditioning pathway only — NOT an official special forces selection syllabus.',
    pillars: ['Aerobic Endurance', 'Running Efficiency', 'Strength & Work Capacity', 'Bodyweight Mastery', 'Mobility & Recovery'],
    practiceTargets: [
      { eventType: 'run', label: '5 km Run (practice)', unit: 'sec', recommendedValue: 1380, lowerIsBetter: true, distanceM: 5000 },
      { eventType: 'run', label: '2,400m Run (practice)', unit: 'sec', recommendedValue: 570, lowerIsBetter: true, distanceM: 2400 },
      { eventType: 'pullup', label: 'Pull-Ups (practice)', unit: 'reps', recommendedValue: 15, lowerIsBetter: false },
      { eventType: 'pushup', label: 'Push-Ups (practice)', unit: 'reps', recommendedValue: 55, lowerIsBetter: false },
      { eventType: 'situp', label: 'Sit-Ups (practice)', unit: 'reps', recommendedValue: 55, lowerIsBetter: false },
      { eventType: 'plank', label: 'Plank Hold (practice)', unit: 'sec', recommendedValue: 150, lowerIsBetter: false },
    ],
    weekTemplate: [
      {
        dayNumber: 1,
        title: 'Zone-2 Aerobic Base & Core Stability',
        focus: 'Endurance',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Hydrate with electrolytes for 45+ min aerobic efforts.',
        drills: [
          { category: 'Running', name: '5km Steady Efficiency Run', prescription: 'Controlled nasal/conversational effort', distanceM: 5000 },
          { category: 'Core', name: 'Plank & Side Plank Series', prescription: '4 sets', linkedTrainerId: 'plank' },
        ],
      },
      {
        dayNumber: 2,
        title: 'Upper-Body & Lower-Body Strength',
        focus: 'Strength & Bodyweight',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Sip water across heavy compound rest intervals.',
        drills: [
          { category: 'Upper Body', name: 'Strict Pull-Ups & Chin-Up Hold', prescription: '5 quality sets', linkedTrainerId: 'chinup' },
          { category: 'Upper Body', name: 'Diamond / Decline Push-Ups', prescription: '4 sets', linkedTrainerId: 'pushup' },
          { category: 'Lower Body', name: 'Bulgarian Split / Goblet Squats', prescription: '4 sets', linkedTrainerId: 'squat' },
        ],
      },
      {
        dayNumber: 3,
        title: 'Active Recovery, Mobility & Swim/Walk',
        focus: 'Mobility & Recovery',
        isRecovery: true,
        warmup: 'Easy walk or low-impact spin.',
        cooldown: '20 min hip, thoracic, ankle, and shoulder decompression.',
        hydrationTip: 'Steady baseline hydration.',
        drills: [],
      },
      {
        dayNumber: 4,
        title: 'Running Efficiency & Interval Work Capacity',
        focus: 'Running',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Keep water accessible between intervals.',
        drills: [
          { category: 'Running', name: '800m Aerobic Power Intervals', prescription: '4–5 reps, controlled rest', distanceM: 800 },
          { category: 'Functional', name: 'Burpees & Shuttle Transitions', prescription: '3 disciplined rounds' },
        ],
      },
      {
        dayNumber: 5,
        title: 'Work Capacity & Bodyweight Endurance',
        focus: 'Functional & Agility',
        isRecovery: false,
        warmup: SHARED_WARMUP,
        cooldown: SHARED_COOLDOWN,
        hydrationTip: 'Electrolytes + post-workout protein & carbs.',
        drills: [
          { category: 'Upper Body', name: 'Push-Ups, Pull-Ups & Dips', prescription: '4 controlled rounds', linkedTrainerId: 'pushup' },
          { category: 'Core', name: 'Sit-Ups, Leg Raises & Mountain Climbers', prescription: '4 rounds', linkedTrainerId: 'situp' },
          { category: 'Lower Body', name: 'Step-Ups & Broad Jumps', prescription: '3 quality sets' },
        ],
      },
      {
        dayNumber: 6,
        title: 'Progressive Loaded Walk (Durability)',
        focus: 'Endurance',
        isRecovery: false,
        warmup: '10 min light walk + joint prep.',
        cooldown: '10 min unloaded cooldown + calf/back stretch.',
        hydrationTip: 'Hydrate continuously on loaded walks.',
        drills: [
          { category: 'Functional', name: 'Loaded Walking / Marching', prescription: 'Gradual progression only when fully recovered' },
          { category: 'Lower Body', name: 'Calf Raises & Ankle Stability', prescription: '3 × 20 reps' },
        ],
      },
      {
        dayNumber: 7,
        title: 'Full Rest & Nervous System Recovery',
        focus: 'Mobility & Recovery',
        isRecovery: true,
        warmup: 'Complete rest or gentle walk.',
        cooldown: 'Prioritize 8 hrs sleep and anti-inflammatory whole foods.',
        hydrationTip: 'Maintain balanced hydration.',
        drills: [],
      },
    ],
  },
];

export function getCareerById(id: string | null): CareerPath | null {
  if (!id) return null;
  return CAREER_PATHS.find((c) => c.id === id) || null;
}

export function getAcademyProgramById(id: string): AcademyProgramSpec {
  return ACADEMY_PROGRAMS.find((p) => p.id === id) || ACADEMY_PROGRAMS[0];
}
