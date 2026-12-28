export type ThemeMode = 'dark' | 'light';
export type UnitSystem = 'metric' | 'imperial';
export type LanguageCode = 'en' | 'es' | 'hi';
export type Gender = 'male' | 'female' | 'other';
export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete';
export type GoalType =
  | 'hypertrophy'
  | 'fat_loss'
  | 'muscle_building'
  | 'aesthetic'
  | 'strength'
  | 'calisthenics'
  | 'army_prep'
  | 'police_prep'
  | 'endurance'
  | 'general_fitness'
  | 'athletic'
  | 'maintenance'
  | 'mobility';

export type DietPreference = 'standard' | 'high_protein' | 'vegetarian' | 'vegan' | 'budget';

export type EquipmentType =
  | 'Barbell'
  | 'Dumbbell'
  | 'Machine'
  | 'Cable'
  | 'Resistance Band'
  | 'Bodyweight'
  | 'Cardio'
  | 'Mobility'
  | 'Stretching';

export type MuscleGroup =
  | 'Chest'
  | 'Back'
  | 'Shoulders'
  | 'Biceps'
  | 'Triceps'
  | 'Forearms'
  | 'Abs'
  | 'Quadriceps'
  | 'Hamstrings'
  | 'Glutes'
  | 'Calves'
  | 'Full Body';

export type AnimationArchetype =
  | 'press_bench'
  | 'press_incline'
  | 'press_overhead'
  | 'fly_chest'
  | 'row_bent'
  | 'pulldown'
  | 'pullup'
  | 'deadlift'
  | 'squat'
  | 'lunge'
  | 'leg_press'
  | 'leg_extension'
  | 'leg_curl'
  | 'hip_thrust'
  | 'calf_raise'
  | 'lateral_raise'
  | 'curl_bicep'
  | 'extension_tricep'
  | 'dip'
  | 'plank'
  | 'plank_standard'
  | 'plank_forearm'
  | 'plank_side'
  | 'plank_knee'
  | 'chinup_standard'
  | 'chinup_assisted'
  | 'chinup_negative'
  | 'chinup_hold'
  | 'scapular_pull'
  | 'situp_standard'
  | 'situp_crunch'
  | 'reverse_crunch'
  | 'bicycle_crunch'
  | 'dead_bug'
  | 'pushup_wall'
  | 'pushup_incline'
  | 'pushup_knee'
  | 'pushup_standard'
  | 'pushup_wide'
  | 'pushup_diamond'
  | 'pushup_decline'
  | 'squat_bodyweight'
  | 'squat_chair'
  | 'squat_goblet'
  | 'squat_dumbbell'
  | 'squat_sumo'
  | 'squat_bulgarian'
  | 'crunch'
  | 'cardio_run'
  | 'mobility_stretch';

export type TransformationStage =
  | 'Foundation'
  | 'Fat Loss'
  | 'Strength Development'
  | 'Muscle Development'
  | 'Aesthetic Development'
  | 'Maintenance';

export type NavTab = 'home' | 'workout' | 'trainer' | 'nutrition' | 'progress';

export interface UserProfile {
  name: string;
  age: number;
  gender: Gender;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  experience: ExperienceLevel;
  trainingYears: number;
  equipment: EquipmentType[];
  trainingDaysPerWeek: number;
  activityLevel: ActivityLevel;
  primaryGoal: GoalType;
  secondaryGoals?: GoalType[];
  trainingLocation?: 'home' | 'gym';
  injuries?: AdaptiveLimitation[];
  injuryNotes?: string;
  hypertrophyMode: boolean; // Intense Bodybuilding & Hypertrophy Mode
  dietPreference: DietPreference;
  weeklyBudgetTier: 'low' | 'moderate' | 'flexible';
  onboardingCompleted: boolean;
  updatedAt: string;
}

export interface Exercise {
  id: string;
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: EquipmentType;
  difficulty: ExperienceLevel;
  startingPosition: string;
  execution: string[];
  breathing: string;
  defaultSets: number;
  defaultReps: string;
  defaultRestSec: number;
  tempo: string; // e.g., "3-1-1-0" (eccentric-pause-concentric-top)
  commonMistakes: string[];
  safetyInstructions: string[];
  alternatives: string[]; // Exercise IDs
  animationType: AnimationArchetype;
  hypertrophyFocusNote: string;
  videoUrl?: string;
}

export interface ProgramExerciseSlot {
  exerciseId: string;
  sets: number;
  reps: string;
  restSec: number;
  intensityRir: number; // Reps in Reserve (0 = failure, 2 = solid hypertrophy)
  notes?: string;
}

export interface ProgramDay {
  id: string;
  dayNumber: number;
  title: string;
  focusMuscles: MuscleGroup[];
  isRecovery?: boolean;
  estimatedMinutes: number;
  slots: ProgramExerciseSlot[];
}

export interface WorkoutProgram {
  id: string;
  code: string; // A–J or MM
  name: string;
  category: GoalType;
  tagline: string;
  description: string;
  durationWeeks: number;
  daysPerWeek: number;
  recommendedLevel: ExperienceLevel;
  isBodybuildingSpecial?: boolean;
  coverImageKey: 'heroGym' | 'hypertrophy' | 'strength' | 'calisthenics' | 'cardio';
  progressionRule: string;
  days: ProgramDay[];
}

export interface CompletedSet {
  id: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  rir: number; // 0-5
  completed: boolean;
  isWarmup?: boolean;
  isDropSet?: boolean;
  isFailure?: boolean;
  timestamp: string;
}

export interface LoggedExercise {
  exerciseId: string;
  sets: CompletedSet[];
  painReported?: boolean;
  recoveryRating?: 'poor' | 'fair' | 'good' | 'great';
  notes?: string;
}

export interface WorkoutSession {
  id: string;
  programId?: string;
  programDayId?: string;
  title: string;
  startedAt: string;
  finishedAt: string;
  durationSec: number;
  totalVolumeKg: number;
  totalSets: number;
  exercises: LoggedExercise[];
  prsAchieved: { exerciseId: string; exerciseName: string; metric: string; value: number }[];
  overallRecovery: 'poor' | 'fair' | 'good' | 'great';
  hypertrophyModeUsed: boolean;
  monitoring?: WorkoutMonitoringRecord;
  skippedExerciseIds?: string[];
  substitutedExercises?: {
    plannedExerciseId: string;
    actualExerciseId: string;
    reason?: string;
  }[];
  planCompletionPct?: number;
}

export type MealSlot = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';

export interface FoodItem {
  id: string;
  name: string;
  servingLabel: string;
  gramsPerServing: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  tags: ('vegetarian' | 'vegan' | 'budget' | 'high_protein' | 'whole_food' | 'supplement')[];
  isCustom?: boolean;
}

export interface FoodLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  meal: MealSlot;
  foodId: string;
  foodName: string;
  servings: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  timestamp: string;
}

export interface WaterLog {
  date: string; // YYYY-MM-DD
  liters: number;
}

export interface WeightRecord {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg: number;
  bodyFatEstimatePct?: number;
  note?: string;
}

export interface BodyMeasurement {
  id: string;
  date: string; // YYYY-MM-DD
  waistCm?: number;
  chestCm?: number;
  armsCm?: number;
  forearmsCm?: number;
  thighsCm?: number;
  calvesCm?: number;
  glutesCm?: number;
  hipsCm?: number;
  neckCm?: number;
  shouldersCm?: number;
}

export interface ProgressPhoto {
  id: string;
  date: string; // YYYY-MM-DD
  pose: 'Front' | 'Back' | 'Side';
  dataUrl: string;
  note?: string;
}

export type CardioModality = 'Walking' | 'Running' | 'Treadmill' | 'Cycling' | 'Steps';

export interface ActivityRecord {
  id: string;
  date: string; // YYYY-MM-DD
  modality: CardioModality;
  durationSec: number;
  distanceKm: number;
  steps?: number;
  estimatedCalories: number;
  avgPaceMinPerKm?: number;
  avgSpeedKmh?: number;
  source: 'timer' | 'manual';
  note?: string;
  timestamp: string;
}

export interface ApplicationSettings {
  theme: ThemeMode;
  units: UnitSystem;
  language: LanguageCode;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  voiceEnabled: boolean;
  defaultRestSec: number;
  waterTargetLiters: number;
  stepTargetDaily: number;
  activeProgramId: string;
  activeProgramDayIndex: number;
  selectedLevel: ExperienceLevel;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  category: 'Consistency' | 'Strength' | 'Volume' | 'Nutrition' | 'Cardio' | 'Transformation';
  unlocked: boolean;
  progress: number;
  target: number;
  unlockedAt?: string;
}

export type CoreTrainerId = 'plank' | 'chinup' | 'situp' | 'pushup' | 'squat';
export type TrackingMode = 'time' | 'reps';

export interface CoreTrainerLog {
  id: string;
  trainerId: CoreTrainerId;
  variationId: string;
  variationName: string;
  date: string; // YYYY-MM-DD
  mode: TrackingMode;
  setsCompleted: number;
  repsCompleted: number; // total reps in session (for rep mode)
  durationSec: number; // best or total hold seconds (for time mode)
  difficulty: ExperienceLevel;
  note?: string;
  timestamp: string;
}

export interface CoreTrainerPR {
  trainerId: CoreTrainerId;
  variationId: string;
  variationName: string;
  metric: 'seconds' | 'reps';
  bestValue: number;
  achievedAt: string;
}

export interface DailyScheduleSlot {
  id: string;
  label: string;
  trainerId?: CoreTrainerId;
  variationId?: string;
  sets: number;
  target: number; // reps or seconds
  mode: TrackingMode;
}

export interface DailyScheduleDay {
  dayNumber: number; // 1–7
  title: string;
  isRecovery: boolean;
  notes: string;
  slots: DailyScheduleSlot[];
}

export type CareerCategory =
  | 'military'
  | 'police'
  | 'security'
  | 'emergency'
  | 'athletic'
  | 'general';

export type PrepDurationWeeks = 4 | 8 | 12 | 16 | 24;
export type StandardDistanceM = 100 | 200 | 400 | 800 | 1500 | 1600 | 2400 | 3000 | 5000;

export interface CareerSelectionProfile {
  careerId: string | null;
  country: string;
  organization: string;
  prepWeeks: PrepDurationWeeks;
  currentWeek: number;
  completedDayKeys: string[];
  runningAbility: 'beginner' | 'developing' | 'solid' | 'competitive';
  pushupCapacity: number;
  situpCapacity: number;
  pullupCapacity: number;
  plankDurationSec: number;
  injuryLimitations: string;
  upcomingTestDate?: string;
  updatedAt: string;
}

export interface SelectionStandardRecord {
  id: string;
  organization: string;
  country: string;
  recruitmentCategory: string;
  testName: string;
  requiredDistanceM?: number;
  requiredTimeSec?: number;
  minReps?: number;
  requiredScore?: string;
  source: string;
  officialUrl?: string;
  lastVerifiedDate: string;
  verifiedOfficial: boolean;
}

export interface RunningRecord {
  id: string;
  date: string; // YYYY-MM-DD
  distanceM: StandardDistanceM;
  durationSec: number;
  avgSpeedKmh: number;
  paceMinPerKm: number;
  workoutType: 'time_trial' | 'interval' | 'endurance' | 'sprint';
  note?: string;
  timestamp: string;
}

export interface MockTestEventResult {
  id: string;
  eventType: 'run' | 'sprint' | 'pushup' | 'situp' | 'pullup' | 'plank' | 'jump' | 'agility';
  label: string;
  unit: 'sec' | 'reps' | 'cm';
  userValue: number;
  targetValue: number;
  passedPractice: boolean;
  lowerIsBetter: boolean;
}

export interface MockTestResult {
  id: string;
  careerId: string;
  careerName: string;
  date: string; // YYYY-MM-DD
  events: MockTestEventResult[];
  passedCount: number;
  totalCount: number;
  readinessPct: number;
  weakAreas: string[];
  nextRecommendation: string;
  note?: string;
  timestamp: string;
}

export type AdaptiveProgramId =
  | 'aesthetic'
  | 'fat_loss'
  | 'muscle_building'
  | 'strength'
  | 'nepal_army'
  | 'nepal_police'
  | 'calisthenics'
  | 'general_fitness'
  | 'beginner_transformation'
  | 'athletic';

export type SubMuscleId =
  | 'Chest'
  | 'Upper Chest'
  | 'Middle Chest'
  | 'Lower Chest'
  | 'Back'
  | 'Lats'
  | 'Traps'
  | 'Shoulders'
  | 'Front Deltoids'
  | 'Side Deltoids'
  | 'Rear Deltoids'
  | 'Biceps'
  | 'Triceps'
  | 'Forearms'
  | 'Quadriceps'
  | 'Hamstrings'
  | 'Glutes'
  | 'Calves'
  | 'Abs'
  | 'Obliques'
  | 'Lower Back';

export type RecoveryStatusLabel = 'READY' | 'MODERATE FATIGUE' | 'NEEDS RECOVERY';

export interface SubMuscleRecoverySnapshot {
  subMuscle: SubMuscleId;
  parentGroup: MuscleGroup;
  lastTrainedAt?: string;
  hoursSinceTrained: number | null;
  setsLast7Days: number;
  sorenessLevel: 0 | 1 | 2 | 3; // 0 none, 1 mild, 2 moderate, 3 high
  recoveryScore: number; // 0–100 estimate (not a medical measurement)
  status: RecoveryStatusLabel;
  painFlagged: boolean;
  note: string;
}

export interface MuscleSorenessEntry {
  level: 0 | 1 | 2 | 3;
  reportedAt: string;
}

export interface ExercisePreferenceEntry {
  avoided?: boolean;
  preferred?: boolean;
  preferredSubstituteId?: string;
  lastReplacedAt?: string;
}

export interface ExerciseSwapLogEntry {
  id: string;
  date: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  reason: string;
}

export interface NotificationSettings {
  enabled: boolean;
  workoutReminders: boolean;
  recoveryReminders: boolean;
  prReminders: boolean;
  missedWorkoutReminders: boolean;
  dismissedIds: string[];
}

export type AdaptiveLimitation =
  | 'shoulder'
  | 'lower_back'
  | 'knee'
  | 'wrist'
  | 'elbow'
  | 'ankle';

export interface AdaptiveStrengthBaseline {
  benchPressKg: number;
  squatKg: number;
  deadliftKg: number;
  overheadPressKg: number;
  pushupMax: number;
  pullupMax: number;
  situpMax: number;
  plankSec: number;
  run1600Sec: number;
}

export interface AdaptiveAssessment {
  programId: AdaptiveProgramId;
  availableEquipment: EquipmentType[];
  daysPerWeek: number; // 2–6
  minutesPerSession: number; // 30–90
  limitations: AdaptiveLimitation[];
  limitationNotes: string;
  strength: AdaptiveStrengthBaseline;
  completed: boolean;
  updatedAt: string;
}

export type WorkoutSequenceStage =
  | 'warmup'
  | 'primary_compound'
  | 'secondary_compound'
  | 'isolation'
  | 'bodyweight_finisher'
  | 'cooldown';

export type ExerciseCompletionStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED';

export type MonitoringMethod = 'manual' | 'motion_sensor' | 'camera_pose';

export type MonitoringVerificationStatus =
  | 'completed'
  | 'in_progress'
  | 'needs_confirmation'
  | 'skipped'
  | 'missed'
  | 'not_started';

export type MonitoringSource = 'manual' | 'motion_sensor' | 'camera_pose' | 'mixed' | 'none';

export interface ExerciseMonitoringRecord {
  exerciseId: string;
  exerciseName: string;
  plannedSets: number;
  completedSets: number;
  plannedReps: number;
  manualReps: number;
  autoDetectedReps: number;
  confirmedAutoReps: number;
  startedAt?: string;
  durationSec: number;
  plannedRestSec: number;
  actualRestSec: number;
  restOverrunCount: number;
  inactivityPrompts: number;
  followedSequence: boolean;
  status: MonitoringVerificationStatus;
  source: MonitoringSource;
  skipReason?: string;
  postureNotes?: string[];
}

export interface WorkoutMonitoringAlert {
  id: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  kind:
    | 'missed_workout'
    | 'wrong_sequence'
    | 'incomplete_set'
    | 'rest_overrun'
    | 'inactivity_check'
    | 'forgot_set_log'
    | 'workout_completed';
  title: string;
  message: string;
  timestamp: string;
}

export interface SupervisorInsight {
  id: string;
  category: 'compliance' | 'sequence' | 'progression' | 'recovery' | 'consistency';
  severity: 'positive' | 'caution' | 'action';
  title: string;
  detail: string;
}

export interface WorkoutMonitoringRecord {
  complianceScore: number; // 0..100
  breakdown: {
    exercisesScore: number; // max 35
    setsScore: number; // max 25
    repsScore: number; // max 20
    adherenceScore: number; // max 10 (duration/rest)
    sequenceScore: number; // max 10
  };
  exercises: ExerciseMonitoringRecord[];
  activeMethodsUsed: MonitoringMethod[];
  alertsTriggered: WorkoutMonitoringAlert[];
  supervisorInsights: SupervisorInsight[];
  estimatedCalories: number;
  totalRestSec: number;
  sequenceFollowedPct: number;
}

export interface AdaptiveExercisePrescription {
  exerciseId: string;
  exerciseName: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  targetSubMuscles?: SubMuscleId[];
  equipment: EquipmentType;
  role: 'compound' | 'secondary' | 'isolation' | 'core' | 'conditioning';
  sequenceStage?: WorkoutSequenceStage;
  sequenceOrder?: number;
  sequenceReason?: string;
  restRecommendationReason?: string;
  sets: number;
  repRange: string;
  targetRepsMin: number;
  targetRepsMax: number;
  recommendedWeightKg: number;
  manualWeightOverrideKg?: number;
  restSec: number;
  targetRir: number;
  tempo: string;
  startingWeightBasis: string;
  progressionAction: 'increase_weight' | 'increase_reps' | 'hold' | 'deload' | 'baseline' | 'swapped_safety';
  progressionReason: string;
  previousSessionSummary?: string;
  nextTargetLabel?: string;
  qualifyingCleanStreak?: number;
  requiredCleanStreak?: number;
  preStartCues: string[];
  replacedFromName?: string;
  completed?: boolean;
  skipped?: boolean;
}

export interface AdaptiveDailyWorkout {
  id: string;
  date: string; // YYYY-MM-DD
  dayIndex: number; // 0..6
  programId: AdaptiveProgramId;
  title: string;
  focusLabel: string;
  isRecoveryDay: boolean;
  estimatedMinutes: number;
  muscleGroups: MuscleGroup[];
  exercises: AdaptiveExercisePrescription[];
  coachBriefing: string;
  recoveryWarnings: string[];
  status: 'scheduled' | 'completed' | 'adjusted';
  generatedAt: string;
  completedSessionId?: string;
}

export interface ExerciseFeedbackRecord {
  id: string;
  date: string; // YYYY-MM-DD
  sessionId?: string;
  exerciseId: string;
  exerciseName: string;
  prescribedWeightKg: number;
  actualWeightKg: number;
  prescribedReps: string;
  completedReps: number;
  completedSets: number;
  difficultyRating: 1 | 2 | 3 | 4 | 5;
  techniqueClean: boolean;
  painReported: boolean;
  painLocation?: string;
  recoveryRating: 'poor' | 'fair' | 'good' | 'great';
  notes?: string;
  nextActionSummary: string;
  nextWeightKg: number;
  nextReps: string;
  timestamp: string;
}

export interface MuscleRecoverySnapshot {
  muscleGroup: MuscleGroup;
  lastTrainedAt?: string;
  hoursSinceTrained: number | null;
  setsLast7Days: number;
  recoveryPct: number; // 0–100
  status: 'recovered' | 'recovering' | 'fatigued' | 'sore_pain';
  note: string;
}

export interface AdaptiveCoachMessage {
  id: string;
  role: 'user' | 'trainer';
  text: string;
  source: 'gemini' | 'deterministic' | 'user';
  timestamp: string;
}

export interface GeminiExerciseRecommendation {
  exerciseId: string;
  sets: number;
  repRange: string;
  recommendedWeightKg: number;
  restSec: number;
  progressionStatus: 'increase_weight' | 'increase_reps' | 'hold' | 'deload' | 'baseline';
  reason: string;
  alternativeId?: string;
}

export interface GeminiPlanProposal {
  id: string;
  generatedAt: string;
  model: string;
  title: string;
  focusLabel: string;
  estimatedMinutes: number;
  coachRationale: string;
  isSignificantChange: boolean;
  rescheduleAdvice?: string;
  warmup: string[];
  cooldown: string[];
  safetyNotice?: string;
  exercises: GeminiExerciseRecommendation[];
  status: 'pending' | 'approved' | 'dismissed';
  appliedDate?: string;
}

export interface GeminiFitnessReportRecord {
  generatedAt: string;
  model: string;
  dailySummary: string;
  weeklySummary: string;
  monthlySummary: string;
  strengthDevelopment: string;
  bodyWeightTrend: string;
  consistencyAssessment: string;
  recommendedImprovements: string[];
  safetyAndRecoveryNotes: string;
}

export type AthleteCategory =
  | 'fat_loss'
  | 'aesthetic_bodybuilding'
  | 'muscle_building'
  | 'endurance_training'
  | 'army_preparation'
  | 'police_preparation'
  | 'general_fitness'
  | 'professional_athletic';

export type AthletePerformanceLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Professional';

export type CalorieCategory = 'strength' | 'cardio' | 'walking' | 'core' | 'functional';

export type CalorieConfidenceLabel = 'Estimate (High)' | 'Estimate (Moderate)' | 'Estimate (Low)';

export interface CalorieRecord {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string;
  sourceType: 'workout_session' | 'running_session' | 'activity_record' | 'core_log' | 'manual_exercise';
  sourceId: string;
  label: string;
  category: CalorieCategory;
  durationSec: number;
  activeDurationSec?: number;
  restDurationSec?: number;
  metUsed: number;
  bodyWeightKgUsed: number;
  caloriesBurned: number;
  confidence: CalorieConfidenceLabel;
  formulaNote: string;
  dedupKey?: string; // Prevents double-counting overlapping GPS/manual or synced sessions
}

export interface RunningSession {
  id: string;
  date: string; // YYYY-MM-DD
  startedAt: string;
  finishedAt: string;
  durationSec: number;
  distanceKm: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  paceMinPerKm: number;
  caloriesBurned: number;
  confidence: CalorieConfidenceLabel;
  source: 'gps' | 'manual';
  gpsPointsCount?: number;
  isPR?: boolean;
  dedupKey: string;
  note?: string;
}

export interface PerformanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string;
  level: AthletePerformanceLevel;
  overallScore: number; // 0-100 (NEVER based on calories alone)
  strengthScore: number;
  enduranceScore: number;
  runningScore: number;
  consistencyScore: number;
  techniqueScore: number;
  recoveryScore: number;
  strengthBasis: string;
  runningBasis: string;
}

export interface RecoveryRecord {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string;
  consecutiveWorkoutDays: number;
  sessionsLast7Days: number;
  avgSessionDurationMin: number;
  highIntensitySessions7d: number;
  painFlags7d: number;
  recoveryScore: number; // 0-100 estimate
  status: 'Optimal' | 'Monitor Load' | 'Rest Recommended';
  warnings: string[];
  recommendation: string;
}

export interface WeeklyAnalyticsRecord {
  weekStartISO: string; // YYYY-MM-DD
  totalActiveCalories: number;
  totalDurationMin: number;
  totalRunningKm: number;
  avgRunningSpeedKmh: number;
  workoutsCompleted: number;
  strengthVolumeKg: number;
  prsAchieved: number;
  avgRecoveryScore: number;
  latestWeightKg: number;
  updatedAt: string;
}

export interface ActiveWorkoutDraftSet {
  weightKg: number;
  reps: number;
  rpe: number;
  techniqueClean: boolean;
  painReported: boolean;
  completed: boolean;
  loggedAt?: string;
}

export interface ActiveWorkoutDraft {
  workoutDate: string;
  workoutTitle: string;
  programId: AdaptiveProgramId;
  startedAt: string;
  lastSavedAt: string;
  elapsedSec: number;
  paused: boolean;
  activeIdx: number;
  totalRestSecAccumulated: number;
  skippedIds: Record<string, boolean>;
  completionStatuses?: Record<string, ExerciseCompletionStatus>;
  customWorkoutDayId?: string;
  customWorkout?: AdaptiveDailyWorkout;
  setsByEx: Record<string, ActiveWorkoutDraftSet[]>;
  liveEstimatedCalories: number;
}

export interface AthleteProfileMeta {
  athleteCategory: AthleteCategory;
  fitnessLevel: AthletePerformanceLevel;
  updatedAt: string;
}

export interface MuscleFatigueLog {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string;
  muscleId: string; // One of the 18 anatomy muscle keys
  exerciseId?: string;
  fatigueRating: number; // 1–10
  sorenessRating: number; // 1–10
  difficultyRating: number; // 1–10
  painReported: boolean;
  performanceTrend: 'better' | 'same' | 'lower';
  sleepQuality?: 'poor' | 'fair' | 'good';
  hydrationGood?: boolean;
  nutritionGood?: boolean;
  notes?: string;
}

export interface CalibrationRecord {
  id: string;
  exerciseId: string;
  date: string; // YYYY-MM-DD
  timestamp: string;
  recommendedWeightKg: number;
  overrideWeightKg?: number;
  sets: number;
  repRange: string;
  restSec: number;
  targetEffort: string;
  outcome: 'too_easy' | 'manageable' | 'very_difficult';
  completedAllReps: boolean;
  painReported: boolean;
  progressionPlan: string[];
}

export type TempoGoalMode = 'hypertrophy' | 'strength' | 'endurance' | 'power' | 'rehab';

export type TempoPhaseKey = 'concentric' | 'top_pause' | 'eccentric' | 'bottom_pause';

export interface TempoPreferences {
  voiceEnabled: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  muted: boolean;
  speedMultiplier: number; // e.g., 0.75, 1, 1.25, 1.5
}

export interface TempoSessionLog {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string;
  exerciseId: string;
  exerciseName: string;
  goalMode: TempoGoalMode;
  targetTempoNotation: string; // e.g., "2-1-3-0"
  targetRepSec: number;
  completedReps: number;
  confirmedManualReps: number;
  avgActualRepSec?: number;
  consistencyPct: number; // 0-100 pacing consistency estimate
  difficultyRating: number; // 1-10
  speedMultiplier: number;
  formHeldClean: boolean;
  controlLostReported: boolean;
  notes?: string;
}

export type SopStageId =
  | 'welcome'
  | 'profile'
  | 'assessment'
  | 'goals'
  | 'program'
  | 'equipment'
  | 'schedule'
  | 'diet_recovery'
  | 'first_workout'
  | 'daily_execution'
  | 'weekly_evaluation';

export type SopStageStatus = 'pending' | 'completed' | 'skipped';

export interface SopProgressState {
  currentStageId: SopStageId;
  stageStatuses: Record<SopStageId, SopStageStatus>;
  dailyChecklistByDate: Record<string, Record<number, boolean>>; // YYYY-MM-DD -> step 1..14
  beginnerMode: boolean;
  audioEnabled: boolean;
  lastUpdatedAt: string;
}

export type RoutineCategory =
  | 'fitness'
  | 'workout'
  | 'meal'
  | 'hydration'
  | 'walking'
  | 'recovery'
  | 'sleep'
  | 'evaluation'
  | 'personal';

export type AlarmSoundId =
  | 'wake_siren'
  | 'workout_pulse'
  | 'meal_chime'
  | 'water_drop'
  | 'sleep_bell'
  | 'gentle_ping';

export type RoutineActionTarget =
  | 'today_workout'
  | 'nutrition_log'
  | 'water_tracker'
  | 'muscle_recovery'
  | 'rep_tempo'
  | 'daily_sop'
  | 'reports'
  | 'none';

export interface RoutineItem {
  id: string;
  title: string;
  description: string;
  timeHHMM: string; // e.g., "06:30" (local wall-clock time — safe across timezone/DST)
  durationMin: number;
  category: RoutineCategory;
  enabled: boolean;
  alarmEnabled: boolean;
  repeatDays: number[]; // 0=Sun..6=Sat
  soundId: AlarmSoundId;
  actionTarget: RoutineActionTarget;
  // Optional food / hydration metadata
  plannedFood?: string;
  servingLabel?: string;
  estimatedCalories?: number;
  mealSlot?: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
  waterMlSuggestion?: number;
  isSummaryAlert?: boolean;
  isUserEdited?: boolean;
}

export interface RoutineCompletionRecord {
  date: string; // YYYY-MM-DD
  itemId: string;
  status: 'completed' | 'skipped' | 'missed';
  timestamp: string;
  note?: string;
}

export interface RoutineSnoozeRecord {
  date: string;
  itemId: string;
  snoozedUntilISO: string;
  snoozeCount: number;
}

export interface RoutineFollowUpRecord {
  date: string;
  itemId: string;
  triggerAtISO: string;
  sent: boolean;
}

export interface RoutinePreferences {
  alarmsMasterEnabled: boolean;
  wakeTimeHHMM: string;
  bedTimeHHMM: string;
  workStartHHMM: string;
  workEndHHMM: string;
  workoutTimeHHMM: string;
  includeMorningCardio: boolean;
  includeEveningWalk: boolean;
  includeSnacks: boolean;
  alarmVolume: number; // 0.0 - 1.0
  voiceEnabled: boolean;
  vibrationEnabled: boolean;
  snoozeMinutes: number; // e.g., 5, 10, 15
  followUpIntervalMin: number; // e.g., 15, 20, 30
  quietHoursEnabled: boolean;
  quietStartHHMM: string;
  quietEndHHMM: string;
  categoryEnabled: Record<RoutineCategory, boolean>;
  generatedFromProfileAt?: string;
}

export interface RoutineAutomationState {
  preferences: RoutinePreferences;
  items: RoutineItem[];
  completions: RoutineCompletionRecord[];
  snoozes: RoutineSnoozeRecord[];
  followUps: RoutineFollowUpRecord[];
  firedKeys: string[]; // Dedup keys: YYYY-MM-DD|HH:MM|itemId
  lastGeneratedWeekISO?: string;
  weeklyNote?: string;
}

export interface DatabaseState {
  schemaVersion: number;
  profile: UserProfile;
  settings: ApplicationSettings;
  workoutSessions: WorkoutSession[];
  customFoods: FoodItem[];
  foodLogs: FoodLogEntry[];
  waterLogs: WaterLog[];
  weightRecords: WeightRecord[];
  bodyMeasurements: BodyMeasurement[];
  progressPhotos: ProgressPhoto[];
  activityRecords: ActivityRecord[];
  coreTrainerLogs: CoreTrainerLog[];
  coreTrainerPRs: CoreTrainerPR[];
  coreDailyTargets: Record<CoreTrainerId, number>;
  coreWeeklySchedule: DailyScheduleDay[];
  academyProfile: CareerSelectionProfile;
  selectionStandards: SelectionStandardRecord[];
  runningRecords: RunningRecord[];
  mockTests: MockTestResult[];
  adaptiveAssessment: AdaptiveAssessment;
  adaptiveSchedule: AdaptiveDailyWorkout[];
  exerciseFeedback: ExerciseFeedbackRecord[];
  adaptiveCoachMessages: AdaptiveCoachMessage[];
  muscleSoreness: Record<string, MuscleSorenessEntry>;
  exercisePreferences: Record<string, ExercisePreferenceEntry>;
  exerciseSwapsLog: ExerciseSwapLogEntry[];
  notificationSettings: NotificationSettings;
  aiPlanProposals: GeminiPlanProposal[];
  latestAiReport?: GeminiFitnessReportRecord;
  lastAiSyncAt?: string;
  athleteProfileMeta: AthleteProfileMeta;
  calorieRecords: CalorieRecord[];
  runningSessions: RunningSession[];
  performanceRecords: PerformanceRecord[];
  recoveryRecords: RecoveryRecord[];
  weeklyAnalytics: WeeklyAnalyticsRecord[];
  muscleFatigueLogs: MuscleFatigueLog[];
  calibrationRecords: CalibrationRecord[];
  tempoLogs: TempoSessionLog[];
  tempoPreferences: TempoPreferences;
  sopProgress: SopProgressState;
  routineState: RoutineAutomationState;
  activeWorkoutDraft?: ActiveWorkoutDraft;
  customProgramDays?: Record<string, ProgramDay>;
  videoOverrides?: Record<string, VideoMappingOverride>;
  lastBackupAt?: string;
}

export interface VideoMappingOverride {
  exerciseKey: string; // exerciseId or normalized exercise name
  exerciseName: string;
  youtubeId: string;
  title: string;
  channelTitle?: string;
  variation?: 'all' | 'beginner' | 'advanced' | 'warmup' | 'cooldown';
  updatedAt: string;
}
