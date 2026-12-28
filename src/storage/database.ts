import {
  AdaptiveAssessment,
  AdaptiveLimitation,
  ApplicationSettings,
  CareerSelectionProfile,
  DatabaseState,
  GoalType,
  UserProfile,
} from '../types/fitness';
import { todayISO } from '../engines/science';
import { DEFAULT_CORE_DAILY_TARGETS, DEFAULT_WEEKLY_SCHEDULE } from '../data/coreTrainers';

const STORAGE_KEY = 'musclemania_db_v1';
const CURRENT_SCHEMA_VERSION = 12;

function getTodayWeekdayMonIndex(): number {
  const jsDay = new Date().getDay(); // 0=Sun..6=Sat
  return jsDay === 0 ? 6 : jsDay - 1;
}

export const DEFAULT_ROUTINE_PREFERENCES: DatabaseState['routineState']['preferences'] = {
  alarmsMasterEnabled: true,
  wakeTimeHHMM: '06:30',
  bedTimeHHMM: '22:30',
  workStartHHMM: '09:00',
  workEndHHMM: '17:00',
  workoutTimeHHMM: '17:30',
  includeMorningCardio: false,
  includeEveningWalk: true,
  includeSnacks: true,
  alarmVolume: 0.85,
  voiceEnabled: true,
  vibrationEnabled: true,
  snoozeMinutes: 10,
  followUpIntervalMin: 20,
  quietHoursEnabled: true,
  quietStartHHMM: '23:00',
  quietEndHHMM: '06:00',
  categoryEnabled: {
    fitness: true,
    workout: true,
    meal: true,
    hydration: true,
    walking: true,
    recovery: true,
    sleep: true,
    evaluation: true,
    personal: true,
  },
};

export const DEFAULT_ROUTINE_STATE: DatabaseState['routineState'] = {
  preferences: DEFAULT_ROUTINE_PREFERENCES,
  items: [],
  completions: [],
  snoozes: [],
  followUps: [],
  firedKeys: [],
};

export const DEFAULT_SOP_PROGRESS: DatabaseState['sopProgress'] = {
  currentStageId: 'welcome',
  stageStatuses: {
    welcome: 'pending',
    profile: 'pending',
    assessment: 'pending',
    goals: 'pending',
    program: 'pending',
    equipment: 'pending',
    schedule: 'pending',
    diet_recovery: 'pending',
    first_workout: 'pending',
    daily_execution: 'pending',
    weekly_evaluation: 'pending',
  },
  dailyChecklistByDate: {},
  beginnerMode: false,
  audioEnabled: false,
  lastUpdatedAt: new Date().toISOString(),
};

export const DEFAULT_TEMPO_PREFERENCES: DatabaseState['tempoPreferences'] = {
  voiceEnabled: true,
  soundEnabled: true,
  vibrationEnabled: true,
  muted: false,
  speedMultiplier: 1,
};

export const DEFAULT_ATHLETE_PROFILE_META: DatabaseState['athleteProfileMeta'] = {
  athleteCategory: 'muscle_building',
  fitnessLevel: 'Intermediate',
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_NOTIFICATION_SETTINGS: DatabaseState['notificationSettings'] = {
  enabled: true,
  workoutReminders: true,
  recoveryReminders: true,
  prReminders: true,
  missedWorkoutReminders: true,
  dismissedIds: [],
};

export const DEFAULT_ADAPTIVE_ASSESSMENT: AdaptiveAssessment = {
  programId: 'muscle_building',
  availableEquipment: ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Cardio'],
  daysPerWeek: 4,
  minutesPerSession: 60,
  limitations: [],
  limitationNotes: '',
  strength: {
    benchPressKg: 0,
    squatKg: 0,
    deadliftKg: 0,
    overheadPressKg: 0,
    pushupMax: 15,
    pullupMax: 2,
    situpMax: 20,
    plankSec: 40,
    run1600Sec: 0,
  },
  completed: false,
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_ACADEMY_PROFILE: CareerSelectionProfile = {
  careerId: null,
  country: 'Nepal',
  organization: '',
  prepWeeks: 12,
  currentWeek: 1,
  completedDayKeys: [],
  runningAbility: 'developing',
  pushupCapacity: 15,
  situpCapacity: 20,
  pullupCapacity: 2,
  plankDurationSec: 40,
  injuryLimitations: '',
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Athlete',
  age: 26,
  gender: 'male',
  heightCm: 178,
  currentWeightKg: 103,
  targetWeightKg: 70,
  experience: 'intermediate',
  trainingYears: 2,
  equipment: ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Cardio'],
  trainingDaysPerWeek: 6,
  activityLevel: 'moderate',
  primaryGoal: 'fat_loss',
  secondaryGoals: ['aesthetic', 'muscle_building'],
  trainingLocation: 'gym',
  injuries: [],
  injuryNotes: '',
  hypertrophyMode: true,
  dietPreference: 'high_protein',
  weeklyBudgetTier: 'moderate',
  onboardingCompleted: false,
  updatedAt: new Date().toISOString(),
};

function sanitizeNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    return fallback;
  }
  return value;
}

const VALID_GOALS: ReadonlySet<GoalType> = new Set<GoalType>([
  'hypertrophy',
  'fat_loss',
  'muscle_building',
  'aesthetic',
  'strength',
  'calisthenics',
  'army_prep',
  'police_prep',
  'endurance',
  'general_fitness',
  'athletic',
  'maintenance',
  'mobility',
]);

const VALID_LIMITATIONS: ReadonlySet<AdaptiveLimitation> = new Set<AdaptiveLimitation>([
  'shoulder',
  'lower_back',
  'knee',
  'wrist',
  'elbow',
  'ankle',
]);

function sanitizeProfile(raw: Partial<UserProfile> | undefined, fallback: UserProfile): UserProfile {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const name =
    typeof raw.name === 'string' && raw.name.trim().length > 0 ? raw.name.trim() : fallback.name;
  const gender = raw.gender === 'male' || raw.gender === 'female' || raw.gender === 'other'
    ? raw.gender
    : fallback.gender;
  const experience =
    raw.experience === 'beginner' || raw.experience === 'intermediate' || raw.experience === 'advanced'
      ? raw.experience
      : fallback.experience;
  const activityLevel =
    raw.activityLevel === 'sedentary' ||
    raw.activityLevel === 'light' ||
    raw.activityLevel === 'moderate' ||
    raw.activityLevel === 'active' ||
    raw.activityLevel === 'athlete'
      ? raw.activityLevel
      : fallback.activityLevel;
  const primaryGoal: GoalType =
    typeof raw.primaryGoal === 'string' && VALID_GOALS.has(raw.primaryGoal as GoalType)
      ? (raw.primaryGoal as GoalType)
      : fallback.primaryGoal;
  const secondaryGoals: GoalType[] = Array.isArray(raw.secondaryGoals)
    ? raw.secondaryGoals.filter((g): g is GoalType => typeof g === 'string' && VALID_GOALS.has(g as GoalType))
    : [];
  const injuries: AdaptiveLimitation[] = Array.isArray(raw.injuries)
    ? raw.injuries.filter(
        (l): l is AdaptiveLimitation => typeof l === 'string' && VALID_LIMITATIONS.has(l as AdaptiveLimitation)
      )
    : [];
  const equipment = Array.isArray(raw.equipment) && raw.equipment.length > 0
    ? raw.equipment
    : [...fallback.equipment];

  return {
    ...fallback,
    ...raw,
    name,
    age: sanitizeNumber(raw.age, 13, 100, fallback.age),
    gender,
    heightCm: sanitizeNumber(raw.heightCm, 100, 250, fallback.heightCm),
    currentWeightKg: sanitizeNumber(raw.currentWeightKg, 30, 300, fallback.currentWeightKg),
    targetWeightKg: sanitizeNumber(raw.targetWeightKg, 30, 300, fallback.targetWeightKg),
    experience,
    trainingYears: sanitizeNumber(raw.trainingYears, 0, 60, fallback.trainingYears),
    trainingDaysPerWeek: Math.round(sanitizeNumber(raw.trainingDaysPerWeek, 2, 7, fallback.trainingDaysPerWeek)),
    activityLevel,
    primaryGoal,
    equipment,
    secondaryGoals,
    trainingLocation: raw.trainingLocation === 'home' || raw.trainingLocation === 'gym'
      ? raw.trainingLocation
      : 'gym',
    injuries,
    injuryNotes: typeof raw.injuryNotes === 'string' ? raw.injuryNotes : '',
    hypertrophyMode: typeof raw.hypertrophyMode === 'boolean' ? raw.hypertrophyMode : fallback.hypertrophyMode,
    onboardingCompleted: Boolean(raw.onboardingCompleted),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : fallback.updatedAt,
  };
}

export const DEFAULT_SETTINGS: ApplicationSettings = {
  theme: 'dark',
  units: 'metric',
  language: 'en',
  soundEnabled: true,
  vibrationEnabled: true,
  voiceEnabled: false,
  defaultRestSec: 90,
  waterTargetLiters: 3.9,
  stepTargetDaily: 10000,
  activeProgramId: 'prog_mm_transform_abc',
  activeProgramDayIndex: getTodayWeekdayMonIndex(),
  selectedLevel: 'intermediate',
};

export function createInitialDatabase(): DatabaseState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile: { ...DEFAULT_PROFILE },
    settings: { ...DEFAULT_SETTINGS },
    workoutSessions: [],
    customFoods: [],
    foodLogs: [],
    waterLogs: [],
    weightRecords: [],
    bodyMeasurements: [],
    progressPhotos: [],
    activityRecords: [],
    coreTrainerLogs: [],
    coreTrainerPRs: [],
    coreDailyTargets: { ...DEFAULT_CORE_DAILY_TARGETS },
    coreWeeklySchedule: DEFAULT_WEEKLY_SCHEDULE.map((d) => ({ ...d, slots: d.slots.map((s) => ({ ...s })) })),
    academyProfile: { ...DEFAULT_ACADEMY_PROFILE, completedDayKeys: [] },
    selectionStandards: [],
    runningRecords: [],
    mockTests: [],
    adaptiveAssessment: {
      ...DEFAULT_ADAPTIVE_ASSESSMENT,
      availableEquipment: [...DEFAULT_ADAPTIVE_ASSESSMENT.availableEquipment],
      limitations: [],
      strength: { ...DEFAULT_ADAPTIVE_ASSESSMENT.strength },
    },
    adaptiveSchedule: [],
    exerciseFeedback: [],
    adaptiveCoachMessages: [],
    muscleSoreness: {},
    exercisePreferences: {},
    exerciseSwapsLog: [],
    notificationSettings: { ...DEFAULT_NOTIFICATION_SETTINGS, dismissedIds: [] },
    aiPlanProposals: [],
    athleteProfileMeta: { ...DEFAULT_ATHLETE_PROFILE_META },
    calorieRecords: [],
    runningSessions: [],
    performanceRecords: [],
    recoveryRecords: [],
    weeklyAnalytics: [],
    muscleFatigueLogs: [],
    calibrationRecords: [],
    tempoLogs: [],
    tempoPreferences: { ...DEFAULT_TEMPO_PREFERENCES },
    sopProgress: {
      ...DEFAULT_SOP_PROGRESS,
      stageStatuses: { ...DEFAULT_SOP_PROGRESS.stageStatuses },
      dailyChecklistByDate: {},
    },
    routineState: {
      preferences: {
        ...DEFAULT_ROUTINE_PREFERENCES,
        categoryEnabled: { ...DEFAULT_ROUTINE_PREFERENCES.categoryEnabled },
      },
      items: [],
      completions: [],
      snoozes: [],
      followUps: [],
      firedKeys: [],
    },
  };
}

function migrateDatabase(raw: Partial<DatabaseState>): DatabaseState {
  const base = createInitialDatabase();
  const rawAssessment = raw.adaptiveAssessment;
  const fallbackEquip = Array.isArray(raw.profile?.equipment) && raw.profile.equipment.length > 0
    ? raw.profile.equipment
    : base.adaptiveAssessment.availableEquipment;

  const isPreV12 = (raw.schemaVersion || 0) < 12;
  const hasLoggedWeights = Array.isArray(raw.weightRecords) && raw.weightRecords.length > 0;
  const sanitizedProfile = sanitizeProfile(raw.profile, base.profile);

  // Non-destructive upgrade to the 6-day A/B/C fat-loss transformation foundation.
  // Never overwrites logged workout history, nutrition logs, or recorded weigh-ins.
  const migratedProfile: UserProfile = isPreV12
    ? {
        ...sanitizedProfile,
        primaryGoal: 'fat_loss',
        secondaryGoals: Array.from(new Set([...(sanitizedProfile.secondaryGoals || []), 'aesthetic', 'muscle_building'])),
        trainingDaysPerWeek: 6,
        hypertrophyMode: true,
        currentWeightKg: hasLoggedWeights ? sanitizedProfile.currentWeightKg : 103,
        targetWeightKg: hasLoggedWeights ? sanitizedProfile.targetWeightKg : 70,
      }
    : sanitizedProfile;

  const mergedSettings: ApplicationSettings = {
    ...base.settings,
    ...(raw.settings || {}),
    ...(isPreV12
      ? {
          activeProgramId: 'prog_mm_transform_abc',
          activeProgramDayIndex: getTodayWeekdayMonIndex(),
          stepTargetDaily: Math.max(10000, raw.settings?.stepTargetDaily || 10000),
          waterTargetLiters: Number(Math.min(4.0, Math.max(2.0, migratedProfile.currentWeightKg * 0.038)).toFixed(1)),
        }
      : {}),
  };

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile: migratedProfile,
    settings: mergedSettings,
    workoutSessions: Array.isArray(raw.workoutSessions) ? raw.workoutSessions : [],
    customFoods: Array.isArray(raw.customFoods) ? raw.customFoods : [],
    foodLogs: Array.isArray(raw.foodLogs) ? raw.foodLogs : [],
    waterLogs: Array.isArray(raw.waterLogs) ? raw.waterLogs : [],
    weightRecords: Array.isArray(raw.weightRecords) ? raw.weightRecords : [],
    bodyMeasurements: Array.isArray(raw.bodyMeasurements) ? raw.bodyMeasurements : [],
    progressPhotos: Array.isArray(raw.progressPhotos) ? raw.progressPhotos : [],
    activityRecords: Array.isArray(raw.activityRecords) ? raw.activityRecords : [],
    coreTrainerLogs: Array.isArray(raw.coreTrainerLogs) ? raw.coreTrainerLogs : [],
    coreTrainerPRs: Array.isArray(raw.coreTrainerPRs) ? raw.coreTrainerPRs : [],
    coreDailyTargets: { ...DEFAULT_CORE_DAILY_TARGETS, ...(raw.coreDailyTargets || {}) },
    coreWeeklySchedule:
      Array.isArray(raw.coreWeeklySchedule) && raw.coreWeeklySchedule.length === 7
        ? raw.coreWeeklySchedule
        : base.coreWeeklySchedule,
    academyProfile: {
      ...base.academyProfile,
      ...(raw.academyProfile || {}),
      completedDayKeys: Array.isArray(raw.academyProfile?.completedDayKeys)
        ? raw.academyProfile.completedDayKeys
        : [],
    },
    selectionStandards: Array.isArray(raw.selectionStandards) ? raw.selectionStandards : [],
    runningRecords: Array.isArray(raw.runningRecords) ? raw.runningRecords : [],
    mockTests: Array.isArray(raw.mockTests) ? raw.mockTests : [],
    adaptiveAssessment: {
      ...base.adaptiveAssessment,
      availableEquipment: fallbackEquip,
      daysPerWeek: raw.profile?.trainingDaysPerWeek || base.adaptiveAssessment.daysPerWeek,
      ...(rawAssessment || {}),
      limitations: Array.isArray(rawAssessment?.limitations) ? rawAssessment.limitations : [],
      strength: {
        ...base.adaptiveAssessment.strength,
        ...(rawAssessment?.strength || {}),
        pushupMax: rawAssessment?.strength?.pushupMax ?? raw.academyProfile?.pushupCapacity ?? 15,
        pullupMax: rawAssessment?.strength?.pullupMax ?? raw.academyProfile?.pullupCapacity ?? 2,
        situpMax: rawAssessment?.strength?.situpMax ?? raw.academyProfile?.situpCapacity ?? 20,
        plankSec: rawAssessment?.strength?.plankSec ?? raw.academyProfile?.plankDurationSec ?? 40,
      },
    },
    adaptiveSchedule: Array.isArray(raw.adaptiveSchedule) ? raw.adaptiveSchedule : [],
    exerciseFeedback: Array.isArray(raw.exerciseFeedback) ? raw.exerciseFeedback : [],
    adaptiveCoachMessages: Array.isArray(raw.adaptiveCoachMessages) ? raw.adaptiveCoachMessages : [],
    muscleSoreness:
      raw.muscleSoreness && typeof raw.muscleSoreness === 'object' ? raw.muscleSoreness : {},
    exercisePreferences:
      raw.exercisePreferences && typeof raw.exercisePreferences === 'object' ? raw.exercisePreferences : {},
    exerciseSwapsLog: Array.isArray(raw.exerciseSwapsLog) ? raw.exerciseSwapsLog : [],
    notificationSettings: {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      ...(raw.notificationSettings || {}),
      dismissedIds: Array.isArray(raw.notificationSettings?.dismissedIds)
        ? raw.notificationSettings.dismissedIds
        : [],
    },
    aiPlanProposals: Array.isArray(raw.aiPlanProposals) ? raw.aiPlanProposals : [],
    latestAiReport:
      raw.latestAiReport && typeof raw.latestAiReport === 'object' ? raw.latestAiReport : undefined,
    lastAiSyncAt: typeof raw.lastAiSyncAt === 'string' ? raw.lastAiSyncAt : undefined,
    athleteProfileMeta:
      raw.athleteProfileMeta && typeof raw.athleteProfileMeta === 'object'
        ? { ...DEFAULT_ATHLETE_PROFILE_META, ...raw.athleteProfileMeta }
        : { ...DEFAULT_ATHLETE_PROFILE_META },
    calorieRecords: Array.isArray(raw.calorieRecords) ? raw.calorieRecords : [],
    runningSessions: Array.isArray(raw.runningSessions) ? raw.runningSessions : [],
    performanceRecords: Array.isArray(raw.performanceRecords) ? raw.performanceRecords : [],
    recoveryRecords: Array.isArray(raw.recoveryRecords) ? raw.recoveryRecords : [],
    weeklyAnalytics: Array.isArray(raw.weeklyAnalytics) ? raw.weeklyAnalytics : [],
    muscleFatigueLogs: Array.isArray(raw.muscleFatigueLogs) ? raw.muscleFatigueLogs : [],
    calibrationRecords: Array.isArray(raw.calibrationRecords) ? raw.calibrationRecords : [],
    tempoLogs: Array.isArray(raw.tempoLogs) ? raw.tempoLogs : [],
    tempoPreferences:
      raw.tempoPreferences && typeof raw.tempoPreferences === 'object'
        ? { ...DEFAULT_TEMPO_PREFERENCES, ...raw.tempoPreferences }
        : { ...DEFAULT_TEMPO_PREFERENCES },
    sopProgress:
      raw.sopProgress && typeof raw.sopProgress === 'object'
        ? {
            ...DEFAULT_SOP_PROGRESS,
            ...raw.sopProgress,
            stageStatuses: {
              ...DEFAULT_SOP_PROGRESS.stageStatuses,
              ...(raw.sopProgress.stageStatuses || {}),
            },
            dailyChecklistByDate:
              raw.sopProgress.dailyChecklistByDate && typeof raw.sopProgress.dailyChecklistByDate === 'object'
                ? raw.sopProgress.dailyChecklistByDate
                : {},
          }
        : {
            ...DEFAULT_SOP_PROGRESS,
            beginnerMode: raw.profile?.experience === 'beginner',
            stageStatuses: { ...DEFAULT_SOP_PROGRESS.stageStatuses },
            dailyChecklistByDate: {},
          },
    routineState:
      raw.routineState && typeof raw.routineState === 'object'
        ? {
            preferences: {
              ...DEFAULT_ROUTINE_PREFERENCES,
              ...(raw.routineState.preferences || {}),
              categoryEnabled: {
                ...DEFAULT_ROUTINE_PREFERENCES.categoryEnabled,
                ...(raw.routineState.preferences?.categoryEnabled || {}),
              },
            },
            items: Array.isArray(raw.routineState.items) ? raw.routineState.items : [],
            completions: Array.isArray(raw.routineState.completions) ? raw.routineState.completions : [],
            snoozes: Array.isArray(raw.routineState.snoozes) ? raw.routineState.snoozes : [],
            followUps: Array.isArray(raw.routineState.followUps) ? raw.routineState.followUps : [],
            firedKeys: Array.isArray(raw.routineState.firedKeys) ? raw.routineState.firedKeys.slice(-300) : [],
            lastGeneratedWeekISO: raw.routineState.lastGeneratedWeekISO,
            weeklyNote: raw.routineState.weeklyNote,
          }
        : {
            preferences: {
              ...DEFAULT_ROUTINE_PREFERENCES,
              categoryEnabled: { ...DEFAULT_ROUTINE_PREFERENCES.categoryEnabled },
            },
            items: [],
            completions: [],
            snoozes: [],
            followUps: [],
            firedKeys: [],
          },
    activeWorkoutDraft:
      raw.activeWorkoutDraft && typeof raw.activeWorkoutDraft === 'object'
        ? raw.activeWorkoutDraft
        : undefined,
    customProgramDays:
      raw.customProgramDays && typeof raw.customProgramDays === 'object'
        ? raw.customProgramDays
        : {},
    lastBackupAt: raw.lastBackupAt,
  };
}

export function loadDatabase(): DatabaseState {
  try {
    const serialized = localStorage.getItem(STORAGE_KEY);
    if (!serialized) return createInitialDatabase();
    const parsed = JSON.parse(serialized) as Partial<DatabaseState>;
    return migrateDatabase(parsed);
  } catch {
    return createInitialDatabase();
  }
}

export function saveDatabase(db: DatabaseState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    return true;
  } catch {
    // Handle storage quota (e.g. if many large photos were uploaded)
    return false;
  }
}

export function saveDatabaseWithQuotaFallback(db: DatabaseState): {
  ok: boolean;
  photosOffloaded: boolean;
} {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    return { ok: true, photosOffloaded: false };
  } catch {
    // Retry without embedded base64 photo payloads; IndexedDB retains full photos.
    try {
      const leanDb: DatabaseState = {
        ...db,
        progressPhotos: db.progressPhotos.map((p) => ({
          ...p,
          dataUrl: '',
        })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(leanDb));
      return { ok: true, photosOffloaded: db.progressPhotos.length > 0 };
    } catch {
      return { ok: false, photosOffloaded: false };
    }
  }
}

export function verifyProfileSaved(expectedUpdatedAt: string): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    return Boolean(parsed?.profile && parsed.profile.updatedAt === expectedUpdatedAt);
  } catch {
    return false;
  }
}

export function hasExistingUserRecords(db: DatabaseState): boolean {
  return (
    db.profile.onboardingCompleted ||
    db.workoutSessions.length > 0 ||
    db.foodLogs.length > 0 ||
    db.weightRecords.length > 0 ||
    db.runningSessions.length > 0 ||
    db.coreTrainerLogs.length > 0
  );
}

export function exportDatabaseJSON(db: DatabaseState): string {
  return JSON.stringify(
    {
      app: 'MuscleMania',
      exportedAt: new Date().toISOString(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      data: db,
    },
    null,
    2
  );
}

export function downloadBackupFile(db: DatabaseState) {
  const json = exportDatabaseJSON(db);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `musclemania-backup-${todayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseImportJSON(jsonText: string): DatabaseState | null {
  try {
    const parsed = JSON.parse(jsonText);
    const candidate = parsed?.data ? parsed.data : parsed;
    if (!candidate || typeof candidate !== 'object') return null;
    if (!candidate.profile && !candidate.workoutSessions) return null;
    return migrateDatabase(candidate);
  } catch {
    return null;
  }
}

export function clearDatabaseStorage(): DatabaseState {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return createInitialDatabase();
}

export function estimateStorageBytes(db: DatabaseState): number {
  try {
    return new Blob([JSON.stringify(db)]).size;
  } catch {
    return 0;
  }
}
