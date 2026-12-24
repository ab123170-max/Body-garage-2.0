import {
  AdaptiveAssessment,
  ApplicationSettings,
  CareerSelectionProfile,
  DatabaseState,
  UserProfile,
} from '../types/fitness';
import { todayISO } from '../engines/science';
import { DEFAULT_CORE_DAILY_TARGETS, DEFAULT_WEEKLY_SCHEDULE } from '../data/coreTrainers';

const STORAGE_KEY = 'musclemania_db_v1';
const CURRENT_SCHEMA_VERSION = 7;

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
  currentWeightKg: 78,
  targetWeightKg: 82,
  experience: 'intermediate',
  trainingYears: 2,
  equipment: ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Cardio'],
  trainingDaysPerWeek: 5,
  activityLevel: 'moderate',
  primaryGoal: 'hypertrophy',
  hypertrophyMode: true,
  dietPreference: 'high_protein',
  weeklyBudgetTier: 'moderate',
  onboardingCompleted: false,
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_SETTINGS: ApplicationSettings = {
  theme: 'dark',
  units: 'metric',
  language: 'en',
  soundEnabled: true,
  vibrationEnabled: true,
  voiceEnabled: false,
  defaultRestSec: 90,
  waterTargetLiters: 3.0,
  stepTargetDaily: 10000,
  activeProgramId: 'prog_mm_hypertrophy',
  activeProgramDayIndex: 0,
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
  };
}

function migrateDatabase(raw: Partial<DatabaseState>): DatabaseState {
  const base = createInitialDatabase();
  const rawAssessment = raw.adaptiveAssessment;
  const fallbackEquip = Array.isArray(raw.profile?.equipment) && raw.profile.equipment.length > 0
    ? raw.profile.equipment
    : base.adaptiveAssessment.availableEquipment;

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile: { ...base.profile, ...(raw.profile || {}) },
    settings: { ...base.settings, ...(raw.settings || {}) },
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
    activeWorkoutDraft:
      raw.activeWorkoutDraft && typeof raw.activeWorkoutDraft === 'object'
        ? raw.activeWorkoutDraft
        : undefined,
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
