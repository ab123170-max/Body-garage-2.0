import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import {
  hydrateWorkoutMemoryFromIDB,
  recordCompletedSessionToMemory,
} from '../engines/workoutMemoryEngine';
import { makeProgramDayKey, sanitizePlanSlots } from '../engines/workoutSyncEngine';
import {
  ActiveWorkoutDraft,
  ActivityRecord,
  AdaptiveAssessment,
  AdaptiveCoachMessage,
  ApplicationSettings,
  AthleteProfileMeta,
  BodyMeasurement,
  CalibrationRecord,
  CalorieRecord,
  CareerSelectionProfile,
  CoreTrainerId,
  CoreTrainerLog,
  DailyScheduleDay,
  DatabaseState,
  EquipmentType,
  ExerciseFeedbackRecord,
  ExerciseSwapLogEntry,
  FoodItem,
  FoodLogEntry,
  GeminiFitnessReportRecord,
  GeminiPlanProposal,
  MockTestResult,
  MuscleFatigueLog,
  NavTab,
  NotificationSettings,
  ProgramDay,
  ProgressPhoto,
  RoutineItem,
  RoutinePreferences,
  RunningRecord,
  RunningSession,
  SelectionStandardRecord,
  SopStageId,
  SopStageStatus,
  TempoPreferences,
  TempoSessionLog,
  UserProfile,
  VideoMappingOverride,
  WeightRecord,
  WorkoutSession,
} from '../types/fitness';
import {
  RoutineAdaptationReason,
  adaptDailyRoutine,
  buildVoiceAnnouncement,
  currentHHMM,
  generatePersonalizedRoutine,
  isWithinQuietHours,
  minutesToTime,
  timeToMinutes,
} from '../engines/routineAlarmEngine';
import {
  WorkoutDayPresetId,
  buildSmartWorkoutSequence,
} from '../engines/workoutSequenceEngine';
import {
  sendSystemNotification,
  speakAlarmAnnouncement,
  startLoopingAlarm,
  stopLoopingAlarm,
} from '../engines/alarmAudio';
import {
  clearDatabaseStorage,
  hasExistingUserRecords,
  loadDatabase,
  saveDatabaseWithQuotaFallback,
  verifyProfileSaved,
} from '../storage/database';
import {
  clearIndexedDb,
  loadSnapshotFromIndexedDb,
  syncStateToIndexedDb,
} from '../storage/indexedDb';
import {
  clearLocalRelationalDb,
  getTodayMood,
  initializeLocalRelationalDb,
  mirrorAppStateToRelationalDb,
} from '../storage/localDb';
import {
  hasShownMorningMotivationToday,
  markMorningMotivationShownToday,
} from '../engines/motivationEngine';
import {
  dispatchAccountabilityReminderIfDue,
  markAccountabilityWorkoutCompleted,
  markAccountabilityWorkoutOpened,
  markAccountabilityWorkoutStarted,
} from '../engines/accountabilityEngine';
import { calculateNutritionTargets, NutritionTargets, todayISO } from '../engines/science';
import { FOOD_DATABASE } from '../data/foods';
import { DEFAULT_WEEKLY_SCHEDULE } from '../data/coreTrainers';
import { playSound, triggerHaptic } from '../engines/audio';
import {
  ADAPTIVE_PROGRAMS,
  computeAdaptivePrescription,
  computeImmediateFeedbackOutcome,
  computeMuscleRecoveryMap,
  generateAdaptiveSchedule,
} from '../engines/adaptiveEngine';
import { computeSubMuscleRecoveryMap, getSubMusclesForExercise } from '../engines/muscleIntelligence';
import { getExerciseById } from '../data/exercises';
import {
  buildWeeklyAnalyticsSnapshot,
  calculateWorkoutSessionCalories,
  evaluateAthletePerformance,
  evaluateSmartRecovery,
  isDuplicateRunningSession,
} from '../engines/calorieEngine';
import { isCloudBackendConfigured } from '../config/appVersion';
import {
  SyncMetadataState,
  clearSyncQueue,
  computeSyncStatus,
  enqueueSyncChange,
  loadLastSyncedAt,
  loadSyncQueue,
  pushAndPullSync,
} from '../engines/syncEngine';
import { UpdateCheckResult, checkForAppUpdate } from '../engines/updateChecker';

export interface ActiveTrainerDraft {
  programId?: string;
  programDayId?: string;
  title: string;
  exerciseIds: string[];
  targetRepsByEx?: Record<string, string>;
  targetSetsByEx?: Record<string, number>;
  restSecByEx?: Record<string, number>;
}

interface ToastMessage {
  id: string;
  text: string;
  tone?: 'neutral' | 'success' | 'warning';
}

interface AppContextValue {
  db: DatabaseState;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  showSettings: boolean;
  setShowSettings: (open: boolean) => void;
  showDownloadPage: boolean;
  setShowDownloadPage: (open: boolean) => void;
  showMorningGate: boolean;
  setShowMorningGate: (open: boolean) => void;
  showMotivationHub: boolean;
  setShowMotivationHub: (open: boolean) => void;
  showTransformationPlanner: boolean;
  setShowTransformationPlanner: (open: boolean) => void;
  showOnboarding: boolean;
  setShowOnboarding: (open: boolean) => void;
  showMentor: boolean;
  mentorInit: {
    mode?: 'coach' | 'plan_review' | 'video_finder' | 'nutrition_advice' | 'form_check';
    prompt?: string;
    extraContext?: { activeExerciseName?: string; painReported?: boolean; sessionVolumeKg?: number };
  };
  openMentor: (init?: {
    mode?: 'coach' | 'plan_review' | 'video_finder' | 'nutrition_advice' | 'form_check';
    prompt?: string;
    extraContext?: { activeExerciseName?: string; painReported?: boolean; sessionVolumeKg?: number };
  }) => void;
  closeMentor: () => void;
  trainerDraft: ActiveTrainerDraft | null;
  launchTrainerWithWorkout: (draft: ActiveTrainerDraft) => void;
  clearTrainerDraft: () => void;
  nutritionTargets: NutritionTargets;
  allFoods: FoodItem[];
  updateProfile: (patch: Partial<UserProfile>) => void;
  saveProfileWithVerification: (
    profilePatch: Partial<UserProfile>,
    settingsPatch?: Partial<ApplicationSettings>,
    assessmentPatch?: Partial<AdaptiveAssessment>
  ) => { ok: boolean; error?: string };
  updateSettings: (patch: Partial<ApplicationSettings>) => void;
  addWorkoutSession: (session: WorkoutSession) => void;
  deleteWorkoutSession: (id: string) => void;
  saveCustomProgramDay: (programId: string, day: ProgramDay) => void;
  resetCustomProgramDay: (programId: string, programDayId: string) => void;
  addFoodLog: (entry: Omit<FoodLogEntry, 'id' | 'timestamp'>) => void;
  deleteFoodLog: (id: string) => void;
  addCustomFood: (food: Omit<FoodItem, 'id' | 'isCustom'>) => void;
  applyMealTemplateEntries: (entries: Omit<FoodLogEntry, 'id' | 'timestamp'>[]) => void;
  setWaterForDate: (date: string, liters: number) => void;
  addWeightRecord: (record: Omit<WeightRecord, 'id'>) => void;
  deleteWeightRecord: (id: string) => void;
  addBodyMeasurement: (m: Omit<BodyMeasurement, 'id'>) => void;
  addProgressPhoto: (photo: Omit<ProgressPhoto, 'id'>) => void;
  deleteProgressPhoto: (id: string) => void;
  addActivityRecord: (rec: Omit<ActivityRecord, 'id' | 'timestamp'>) => void;
  deleteActivityRecord: (id: string) => void;
  addCoreTrainerLog: (entry: Omit<CoreTrainerLog, 'id' | 'timestamp'>) => { isNewPR: boolean; bestValue: number };
  deleteCoreTrainerLog: (id: string) => void;
  setCoreDailyTarget: (trainerId: CoreTrainerId, value: number) => void;
  updateCoreWeeklyScheduleDay: (dayNumber: number, updated: DailyScheduleDay) => void;
  resetCoreWeeklySchedule: () => void;
  activeCoreTrainerId: CoreTrainerId | null;
  setActiveCoreTrainerId: (id: CoreTrainerId | null) => void;
  openAcademyRequest: boolean;
  setOpenAcademyRequest: (open: boolean) => void;
  openAcademy: () => void;
  updateAcademyProfile: (patch: Partial<CareerSelectionProfile>) => void;
  toggleAcademyDayComplete: (dayKey: string) => void;
  addSelectionStandard: (rec: Omit<SelectionStandardRecord, 'id'>) => void;
  updateSelectionStandard: (id: string, patch: Partial<SelectionStandardRecord>) => void;
  deleteSelectionStandard: (id: string) => void;
  addRunningRecord: (rec: Omit<RunningRecord, 'id' | 'timestamp'>) => void;
  deleteRunningRecord: (id: string) => void;
  addMockTest: (test: Omit<MockTestResult, 'id' | 'timestamp'>) => void;
  deleteMockTest: (id: string) => void;
  saveAdaptiveAssessment: (patch: Partial<AdaptiveAssessment>, profilePatch?: Partial<UserProfile>) => void;
  regenerateAdaptiveSchedule: (silent?: boolean) => void;
  recordExerciseFeedback: (
    entry: Omit<ExerciseFeedbackRecord, 'id' | 'timestamp' | 'nextActionSummary' | 'nextWeightKg' | 'nextReps'>
  ) => ExerciseFeedbackRecord | null;
  markAdaptiveDayCompleted: (dateISO: string, sessionId?: string) => void;
  addAdaptiveCoachMessage: (msg: Omit<AdaptiveCoachMessage, 'id' | 'timestamp'>) => void;
  clearAdaptiveCoachMessages: () => void;
  openBodyGarageRequest: boolean;
  setOpenBodyGarageRequest: (open: boolean) => void;
  openBodyGarage: () => void;
  replaceAdaptiveExercise: (dateISO: string, oldExerciseId: string, newExerciseId: string, reason: string, rememberPreference?: boolean) => void;
  skipAdaptiveExercise: (dateISO: string, exerciseId: string) => void;
  adjustAdaptiveWeight: (dateISO: string, exerciseId: string, newWeightKg: number) => void;
  setMuscleSoreness: (muscleKey: string, level: 0 | 1 | 2 | 3) => void;
  toggleQuickEquipment: (equipment: EquipmentType) => void;
  updateNotificationSettings: (patch: Partial<NotificationSettings>) => void;
  dismissSmartReminder: (id: string) => void;
  saveGeminiPlanProposal: (proposal: GeminiPlanProposal) => void;
  approveGeminiPlanProposal: (proposalId: string) => void;
  dismissGeminiPlanProposal: (proposalId: string) => void;
  saveGeminiReport: (report: GeminiFitnessReportRecord) => void;
  updateAthleteProfileMeta: (patch: Partial<AthleteProfileMeta>) => void;
  saveCalorieRecord: (record: Omit<CalorieRecord, 'id' | 'timestamp'>) => void;
  deleteCalorieRecord: (id: string) => void;
  saveRunningSession: (
    run: Omit<RunningSession, 'id' | 'dedupKey' | 'isPR'>,
    allowDuplicate?: boolean
  ) => { saved: boolean; duplicateOf?: RunningSession; isPR: boolean };
  deleteRunningSession: (id: string) => void;
  saveActiveWorkoutDraft: (draft: ActiveWorkoutDraft) => void;
  clearActiveWorkoutDraft: () => void;
  addMuscleFatigueLog: (entry: Omit<MuscleFatigueLog, 'id' | 'timestamp'>) => void;
  saveCalibrationRecord: (entry: Omit<CalibrationRecord, 'id' | 'timestamp'>) => void;
  saveTempoSessionLog: (entry: Omit<TempoSessionLog, 'id' | 'timestamp'>) => void;
  updateTempoPreferences: (patch: Partial<TempoPreferences>) => void;
  setSopStage: (stageId: SopStageId) => void;
  markSopStageStatus: (stageId: SopStageId, status: SopStageStatus, advanceTo?: SopStageId | null) => void;
  toggleDailySopStep: (date: string, step: number) => void;
  resetSopDailyChecklist: (date: string) => void;
  setSopBeginnerMode: (enabled: boolean) => void;
  setSopAudioEnabled: (enabled: boolean) => void;
  activeAlarm: RoutineItem | null;
  triggerAlarmForItem: (item: RoutineItem, isTest?: boolean) => void;
  dismissActiveAlarm: (scheduleFollowUp?: boolean) => void;
  snoozeActiveAlarm: (minutes?: number) => void;
  completeRoutineItem: (itemId: string, status?: 'completed' | 'skipped', date?: string) => void;
  rescheduleRoutineItem: (itemId: string, newTimeHHMM: string) => void;
  updateRoutineItem: (itemId: string, patch: Partial<RoutineItem>) => void;
  addRoutineItem: (item: Omit<RoutineItem, 'id'>) => void;
  syncTransformationReminders: (reminders: RoutineItem[]) => void;
  deleteRoutineItem: (itemId: string) => void;
  swapRoutineItemOrder: (itemId: string, direction: 'up' | 'down') => void;
  adaptDailyRoutineForReason: (reason: RoutineAdaptationReason) => void;
  updateAdaptiveScheduleDay: (date: string, choice: Exclude<WorkoutDayPresetId, 'today'> | 'recovery') => void;
  updateRoutinePreferences: (patch: Partial<RoutinePreferences>) => void;
  regenerateDailyRoutine: (silent?: boolean, prefsOverride?: RoutinePreferences) => void;
  replaceDatabase: (next: DatabaseState) => void;
  markBackupCompleted: () => void;
  resetAllData: () => void;
  toast: (text: string, tone?: ToastMessage['tone']) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  storageError: boolean;
  syncMeta: SyncMetadataState;
  isSyncing: boolean;
  triggerManualSync: (accessToken?: string) => Promise<void>;
  updateInfo: UpdateCheckResult | null;
  isCheckingUpdate: boolean;
  checkForUpdatesNow: () => Promise<void>;
  saveVideoOverride: (override: Omit<VideoMappingOverride, 'updatedAt'>) => void;
  removeVideoOverride: (exerciseKey: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DatabaseState>(() => loadDatabase());
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [showSettings, setShowSettings] = useState(false);
  const [showDownloadPage, setShowDownloadPage] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.location.pathname === '/download' || window.location.pathname === '/download/';
  });
  const [showMorningGate, setShowMorningGate] = useState(false);
  const [showMotivationHub, setShowMotivationHub] = useState(false);
  const [showTransformationPlanner, setShowTransformationPlanner] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const autoLaunchCheckedRef = React.useRef(false);
  const [showMentor, setShowMentor] = useState(false);
  const [mentorInit, setMentorInit] = useState<AppContextValue['mentorInit']>({});
  const [trainerDraft, setTrainerDraft] = useState<ActiveTrainerDraft | null>(null);
  const [activeCoreTrainerId, setActiveCoreTrainerId] = useState<CoreTrainerId | null>(null);
  const [openAcademyRequest, setOpenAcademyRequest] = useState(false);
  const [openBodyGarageRequest, setOpenBodyGarageRequest] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [storageError, setStorageError] = useState(false);
  const [activeAlarm, setActiveAlarm] = useState<RoutineItem | null>(null);
  const cloudConfigured = useMemo(() => isCloudBackendConfigured(), []);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => loadLastSyncedAt());
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => loadSyncQueue().length);
  const [isSyncing, setIsSyncing] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const dbRef = React.useRef(db);
  dbRef.current = db;
  const firstSyncTrackRef = React.useRef(true);
  const skipNextEnqueueRef = React.useRef(false);

  // One-time recovery hydration from IndexedDB if localStorage was empty or quota-trimmed progress photos
  useEffect(() => {
    let active = true;
    const hadLocalKey = (() => {
      try {
        return Boolean(localStorage.getItem('musclemania_db_v1'));
      } catch {
        return false;
      }
    })();

    void hydrateWorkoutMemoryFromIDB();
    void loadSnapshotFromIndexedDb().then((snap) => {
      if (!active || !snap) return;
      if (!hadLocalKey) {
        const hasData =
          (snap.workoutSessions?.length || 0) > 0 ||
          (snap.foodLogs?.length || 0) > 0 ||
          (snap.progressPhotos?.length || 0) > 0 ||
          Boolean(snap.profile?.onboardingCompleted);
        if (hasData) {
          setDb(snap);
        }
        return;
      }
      // Restore full-resolution photo dataUrls if localStorage quota fallback trimmed them
      if (Array.isArray(snap.progressPhotos) && snap.progressPhotos.length > 0) {
        const photoMap = new Map(snap.progressPhotos.map((p) => [p.id, p]));
        setDb((prev) => {
          const needsRestore = prev.progressPhotos.some(
            (p) => !p.dataUrl && Boolean(photoMap.get(p.id)?.dataUrl)
          );
          if (!needsRestore) return prev;
          return {
            ...prev,
            progressPhotos: prev.progressPhotos.map((p) => {
              const idbPhoto = photoMap.get(p.id);
              return !p.dataUrl && idbPhoto?.dataUrl ? { ...p, dataUrl: idbPhoto.dataUrl } : p;
            }),
          };
        });
      }
    });

    return () => {
      active = false;
    };
  }, []);

  // Persist synchronously to localStorage (with photo-offload fallback) and mirror to IndexedDB
  useEffect(() => {
    const res = saveDatabaseWithQuotaFallback(db);
    setStorageError(!res.ok);

    if (firstSyncTrackRef.current) {
      firstSyncTrackRef.current = false;
    } else if (skipNextEnqueueRef.current) {
      skipNextEnqueueRef.current = false;
    } else if (cloudConfigured) {
      const q = enqueueSyncChange('local_state_change');
      setPendingSyncCount(q.length);
    }

    const timer = window.setTimeout(() => {
      void syncStateToIndexedDb(db);
      void mirrorAppStateToRelationalDb(db);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [db, cloudConfigured]);

  // Initialize & migrate 13-table Dexie local database once on boot
  useEffect(() => {
    void initializeLocalRelationalDb(dbRef.current);
  }, []);

  // Automatically open profile setup once for genuinely new users,
  // or open the Morning Motivation Gate once per day for returning users.
  useEffect(() => {
    if (autoLaunchCheckedRef.current) return;
    autoLaunchCheckedRef.current = true;
    const timer = window.setTimeout(() => {
      if (!hasExistingUserRecords(db)) {
        setShowOnboarding(true);
      } else if (!hasShownMorningMotivationToday() && !showDownloadPage) {
        setShowMorningGate(true);
      }
    }, 280);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (db.settings.theme === 'dark') {
      root.classList.add('dark');
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0B0D10');
    } else {
      root.classList.remove('dark');
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#F5F6F8');
    }
  }, [db.settings.theme]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((text: string, tone: ToastMessage['tone'] = 'neutral') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  // Periodic Accountability Coach delay check (stops immediately once started/completed/rest)
  useEffect(() => {
    const check = async () => {
      const moodRow = await getTodayMood();
      const res = await dispatchAccountabilityReminderIfDue({
        db: dbRef.current,
        mood: moodRow?.selected_mood || 'motivated',
      });
      if (res.dispatched && res.message) {
        toast(res.message, 'neutral');
      }
    };
    const initial = window.setTimeout(() => void check(), 15_000);
    const interval = window.setInterval(() => void check(), 5 * 60_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [toast]);

  const nutritionTargets = useMemo(() => calculateNutritionTargets(db.profile), [db.profile]);
  const allFoods = useMemo(() => [...db.customFoods, ...FOOD_DATABASE], [db.customFoods]);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setDb((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const saveProfileWithVerification = useCallback(
    (
      profilePatch: Partial<UserProfile>,
      settingsPatch?: Partial<ApplicationSettings>,
      assessmentPatch?: Partial<AdaptiveAssessment>
    ): { ok: boolean; error?: string } => {
      const updatedAt = new Date().toISOString();
      const nextProfile: UserProfile = {
        ...db.profile,
        ...profilePatch,
        updatedAt,
      };
      const nextSettings: ApplicationSettings = {
        ...db.settings,
        ...(settingsPatch || {}),
      };
      const nextAssessment: AdaptiveAssessment = {
        ...db.adaptiveAssessment,
        ...(assessmentPatch || {}),
        availableEquipment: profilePatch.equipment ?? assessmentPatch?.availableEquipment ?? db.adaptiveAssessment.availableEquipment,
        daysPerWeek: profilePatch.trainingDaysPerWeek ?? assessmentPatch?.daysPerWeek ?? db.adaptiveAssessment.daysPerWeek,
        limitations: profilePatch.injuries ?? assessmentPatch?.limitations ?? db.adaptiveAssessment.limitations,
        limitationNotes: profilePatch.injuryNotes ?? assessmentPatch?.limitationNotes ?? db.adaptiveAssessment.limitationNotes,
        updatedAt,
      };

      // Preserve ALL existing history (workoutSessions, weightRecords, foodLogs, photos, etc.)
      const nextDbBase: DatabaseState = {
        ...db,
        profile: nextProfile,
        settings: nextSettings,
        adaptiveAssessment: nextAssessment,
      };
      const freshRoutine = generatePersonalizedRoutine(nextDbBase);
      const preservedCustom = db.routineState.items.filter((i) => i.isUserEdited || i.id.startsWith('rt_custom_'));
      const mergedRoutine = [
        ...freshRoutine.map((fi) => preservedCustom.find((c) => c.id === fi.id) || fi),
        ...preservedCustom.filter((c) => !freshRoutine.some((fi) => fi.id === c.id)),
      ];
      const nextDb: DatabaseState = {
        ...nextDbBase,
        adaptiveSchedule: generateAdaptiveSchedule(nextDbBase),
        routineState: {
          ...nextDbBase.routineState,
          items: mergedRoutine,
          preferences: {
            ...nextDbBase.routineState.preferences,
            generatedFromProfileAt: updatedAt,
          },
        },
      };

      const saved = saveDatabaseWithQuotaFallback(nextDb);
      if (!saved.ok) {
        return {
          ok: false,
          error: 'Could not save your profile to device storage. Storage may be full or blocked.',
        };
      }
      const verified = verifyProfileSaved(updatedAt);
      if (!verified) {
        return {
          ok: false,
          error: 'Profile save could not be verified. Please try again.',
        };
      }

      setDb(nextDb);
      setStorageError(false);
      void syncStateToIndexedDb(nextDb);
      return { ok: true };
    },
    [db]
  );

  const updateSettings = useCallback((patch: Partial<ApplicationSettings>) => {
    setDb((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  }, []);

  const launchTrainerWithWorkout = useCallback((draft: ActiveTrainerDraft) => {
    markMorningMotivationShownToday();
    markAccountabilityWorkoutOpened();
    markAccountabilityWorkoutStarted();
    setTrainerDraft(draft);
    setActiveTab('trainer');
  }, []);

  const clearTrainerDraft = useCallback(() => {
    setTrainerDraft(null);
  }, []);

  const openMentor = useCallback((init?: AppContextValue['mentorInit']) => {
    setMentorInit(init || {});
    setShowMentor(true);
  }, []);

  const closeMentor = useCallback(() => {
    setShowMentor(false);
    setMentorInit({});
  }, []);

  const addWorkoutSession = useCallback(
    (session: WorkoutSession) => {
      setDb((prev) => {
        // Prevent duplicate session ID
        if (prev.workoutSessions.some((s) => s.id === session.id)) return prev;
        const calRec = calculateWorkoutSessionCalories(session, prev.profile.currentWeightKg);
        const withWs: DatabaseState = {
          ...prev,
          workoutSessions: [session, ...prev.workoutSessions],
          calorieRecords: [calRec, ...prev.calorieRecords.filter((c) => c.sourceId !== session.id)].slice(0, 300),
          activeWorkoutDraft: undefined,
        };
        const perf = evaluateAthletePerformance(withWs);
        const rec = evaluateSmartRecovery(withWs);
        const wk = buildWeeklyAnalyticsSnapshot(withWs);
        return {
          ...withWs,
          performanceRecords: [perf, ...prev.performanceRecords.filter((p) => p.date !== perf.date)].slice(0, 60),
          recoveryRecords: [rec, ...prev.recoveryRecords.filter((r) => r.date !== rec.date)].slice(0, 60),
          weeklyAnalytics: [wk, ...prev.weeklyAnalytics.filter((w) => w.weekStartISO !== wk.weekStartISO)].slice(0, 26),
        };
      });
      recordCompletedSessionToMemory(session);
      markAccountabilityWorkoutCompleted();
      enqueueSyncChange('local_state_change');
      playSound('workout_finish', db.settings.soundEnabled);
      triggerHaptic([80, 40, 120], db.settings.vibrationEnabled);
      toast(`Workout saved permanently — ${session.totalSets} sets logged`, 'success');
    },
    [db.settings.soundEnabled, db.settings.vibrationEnabled, toast]
  );

  const deleteWorkoutSession = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      workoutSessions: prev.workoutSessions.filter((s) => s.id !== id),
    }));
  }, []);

  const saveCustomProgramDay = useCallback(
    (programId: string, day: ProgramDay) => {
      const cleanedSlots = sanitizePlanSlots(day.slots);
      if (cleanedSlots.length === 0) {
        toast('Add at least one valid exercise to save this plan day.', 'warning');
        return;
      }
      const key = makeProgramDayKey(programId, day.id);
      const updatedDay: ProgramDay = {
        ...day,
        slots: cleanedSlots,
        estimatedMinutes: Math.max(10, Math.round(cleanedSlots.length * 7.5)),
      };
      setDb((prev) => ({
        ...prev,
        customProgramDays: {
          ...(prev.customProgramDays || {}),
          [key]: updatedDay,
        },
      }));
      enqueueSyncChange('local_state_change');
      toast(`Updated Day ${day.dayNumber}: ${day.title} (history preserved)`, 'success');
    },
    [toast]
  );

  const resetCustomProgramDay = useCallback(
    (programId: string, programDayId: string) => {
      const key = makeProgramDayKey(programId, programDayId);
      setDb((prev) => {
        if (!prev.customProgramDays || !prev.customProgramDays[key]) return prev;
        const next = { ...prev.customProgramDays };
        delete next[key];
        return { ...prev, customProgramDays: next };
      });
      enqueueSyncChange('local_state_change');
      toast('Restored default exercises for this future plan day.', 'neutral');
    },
    [toast]
  );

  const addFoodLog = useCallback((entry: Omit<FoodLogEntry, 'id' | 'timestamp'>) => {
    const record: FoodLogEntry = {
      ...entry,
      id: `fl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    setDb((prev) => ({
      ...prev,
      foodLogs: [record, ...prev.foodLogs],
    }));
    enqueueSyncChange('food_log');
  }, []);

  const applyMealTemplateEntries = useCallback(
    (entries: Omit<FoodLogEntry, 'id' | 'timestamp'>[]) => {
      const now = new Date().toISOString();
      const targetDate = entries[0]?.date || todayISO();
      const stamped: FoodLogEntry[] = entries.map((e, i) => ({
        ...e,
        id: `fl_tpl_${Date.now()}_${i}`,
        timestamp: now,
      }));
      setDb((prev) => ({
        ...prev,
        foodLogs: [...stamped, ...prev.foodLogs.filter((f) => f.date !== targetDate)],
      }));
      toast('Meal plan applied to today', 'success');
    },
    [toast]
  );

  const deleteFoodLog = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      foodLogs: prev.foodLogs.filter((f) => f.id !== id),
    }));
  }, []);

  const addCustomFood = useCallback(
    (food: Omit<FoodItem, 'id' | 'isCustom'>) => {
      const newFood: FoodItem = {
        ...food,
        id: `custom_${Date.now()}`,
        isCustom: true,
      };
      setDb((prev) => ({
        ...prev,
        customFoods: [newFood, ...prev.customFoods],
      }));
      toast(`Added "${food.name}" to food library`, 'success');
    },
    [toast]
  );

  const setWaterForDate = useCallback((date: string, liters: number) => {
    const clamped = Math.max(0, Math.min(12, Math.round(liters * 100) / 100));
    setDb((prev) => {
      const existing = prev.waterLogs.find((w) => w.date === date);
      if (existing) {
        return {
          ...prev,
          waterLogs: prev.waterLogs.map((w) => (w.date === date ? { ...w, liters: clamped } : w)),
        };
      }
      return {
        ...prev,
        waterLogs: [...prev.waterLogs, { date, liters: clamped }],
      };
    });
    enqueueSyncChange('water_log');
  }, []);

  const addWeightRecord = useCallback(
    (record: Omit<WeightRecord, 'id'>) => {
      const w = Number(record.weightKg);
      if (!Number.isFinite(w) || w < 25 || w > 350) {
        toast('Please enter a valid weight between 25 kg and 350 kg.', 'warning');
        return;
      }
      const roundedWeight = Math.round(w * 10) / 10;
      const newRec: WeightRecord = {
        ...record,
        weightKg: roundedWeight,
        id: `wt_${Date.now()}`,
      };
      setDb((prev) => {
        const filtered = prev.weightRecords.filter((x) => x.date !== record.date);
        const sorted = [...filtered, newRec].sort((a, b) => a.date.localeCompare(b.date));
        const shiftedMeaningfully = Math.abs(roundedWeight - prev.profile.currentWeightKg) >= 2;
        const nextWaterTarget = shiftedMeaningfully
          ? Number(Math.min(4.0, Math.max(2.0, roundedWeight * 0.038)).toFixed(1))
          : prev.settings.waterTargetLiters;
        return {
          ...prev,
          weightRecords: sorted,
          profile: {
            ...prev.profile,
            currentWeightKg: roundedWeight,
            updatedAt: new Date().toISOString(),
          },
          settings: shiftedMeaningfully
            ? { ...prev.settings, waterTargetLiters: nextWaterTarget }
            : prev.settings,
        };
      });
      enqueueSyncChange('weight_record');
      toast('Weight check-in saved & targets updated', 'success');
    },
    [toast]
  );

  const deleteWeightRecord = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      weightRecords: prev.weightRecords.filter((w) => w.id !== id),
    }));
  }, []);

  const addBodyMeasurement = useCallback(
    (m: Omit<BodyMeasurement, 'id'>) => {
      const rec: BodyMeasurement = { ...m, id: `bm_${Date.now()}` };
      setDb((prev) => ({
        ...prev,
        bodyMeasurements: [...prev.bodyMeasurements.filter((x) => x.date !== m.date), rec].sort((a, b) =>
          a.date.localeCompare(b.date)
        ),
      }));
      enqueueSyncChange('body_measurement');
      toast('Body measurements saved', 'success');
    },
    [toast]
  );

  const addProgressPhoto = useCallback(
    (photo: Omit<ProgressPhoto, 'id'>) => {
      const rec: ProgressPhoto = { ...photo, id: `ph_${Date.now()}` };
      setDb((prev) => ({
        ...prev,
        progressPhotos: [rec, ...prev.progressPhotos],
      }));
      toast('Progress photo saved locally', 'success');
    },
    [toast]
  );

  const deleteProgressPhoto = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      progressPhotos: prev.progressPhotos.filter((p) => p.id !== id),
    }));
  }, []);

  const addActivityRecord = useCallback(
    (rec: Omit<ActivityRecord, 'id' | 'timestamp'>) => {
      const entry: ActivityRecord = {
        ...rec,
        id: `act_${Date.now()}`,
        timestamp: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        activityRecords: [entry, ...prev.activityRecords],
      }));
      enqueueSyncChange('activity_record');
      toast(`${rec.modality} activity logged`, 'success');
    },
    [toast]
  );

  const deleteActivityRecord = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      activityRecords: prev.activityRecords.filter((a) => a.id !== id),
    }));
  }, []);

  const addCoreTrainerLog = useCallback(
    (entry: Omit<CoreTrainerLog, 'id' | 'timestamp'>): { isNewPR: boolean; bestValue: number } => {
      const now = new Date().toISOString();
      const record: CoreTrainerLog = {
        ...entry,
        id: `ctl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: now,
      };
      const metric: 'seconds' | 'reps' = entry.mode === 'time' ? 'seconds' : 'reps';
      const score = entry.mode === 'time' ? entry.durationSec : entry.repsCompleted;

      const existingPR = db.coreTrainerPRs.find(
        (p) => p.trainerId === entry.trainerId && p.variationId === entry.variationId
      );
      const isNewPR = score > 0 && (!existingPR || score > existingPR.bestValue);
      const bestValue = isNewPR ? score : existingPR ? existingPR.bestValue : score;

      setDb((prev) => {
        const prevPR = prev.coreTrainerPRs.find(
          (p) => p.trainerId === entry.trainerId && p.variationId === entry.variationId
        );
        let nextPRs = prev.coreTrainerPRs;
        if (!prevPR && score > 0) {
          nextPRs = [
            ...prev.coreTrainerPRs,
            {
              trainerId: entry.trainerId,
              variationId: entry.variationId,
              variationName: entry.variationName,
              metric,
              bestValue: score,
              achievedAt: now,
            },
          ];
        } else if (prevPR && score > prevPR.bestValue) {
          nextPRs = prev.coreTrainerPRs.map((p) =>
            p.trainerId === entry.trainerId && p.variationId === entry.variationId
              ? { ...p, bestValue: score, achievedAt: now }
              : p
          );
        }
        return {
          ...prev,
          coreTrainerLogs: [record, ...prev.coreTrainerLogs],
          coreTrainerPRs: nextPRs,
        };
      });

      if (isNewPR) {
        playSound('achievement', db.settings.soundEnabled);
        triggerHaptic([70, 40, 110], db.settings.vibrationEnabled);
        toast(`New personal best: ${score} ${metric === 'seconds' ? 'sec' : 'reps'} (${entry.variationName})`, 'success');
      } else {
        playSound('set_complete', db.settings.soundEnabled);
        triggerHaptic(50, db.settings.vibrationEnabled);
        toast(`Saved ${entry.variationName}`, 'success');
      }

      return { isNewPR, bestValue };
    },
    [db.coreTrainerPRs, db.settings.soundEnabled, db.settings.vibrationEnabled, toast]
  );

  const deleteCoreTrainerLog = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      coreTrainerLogs: prev.coreTrainerLogs.filter((l) => l.id !== id),
    }));
  }, []);

  const setCoreDailyTarget = useCallback((trainerId: CoreTrainerId, value: number) => {
    setDb((prev) => ({
      ...prev,
      coreDailyTargets: {
        ...prev.coreDailyTargets,
        [trainerId]: Math.max(5, Math.round(value)),
      },
    }));
  }, []);

  const updateCoreWeeklyScheduleDay = useCallback((dayNumber: number, updated: DailyScheduleDay) => {
    setDb((prev) => ({
      ...prev,
      coreWeeklySchedule: prev.coreWeeklySchedule.map((d) => (d.dayNumber === dayNumber ? updated : d)),
    }));
    toast(`Day ${dayNumber} schedule saved`, 'success');
  }, [toast]);

  const resetCoreWeeklySchedule = useCallback(() => {
    setDb((prev) => ({
      ...prev,
      coreWeeklySchedule: DEFAULT_WEEKLY_SCHEDULE.map((d) => ({ ...d, slots: d.slots.map((s) => ({ ...s })) })),
    }));
    toast('7-day routine reset to default');
  }, [toast]);

  const openAcademy = useCallback(() => {
    setOpenAcademyRequest(true);
    setActiveTab('workout');
  }, []);

  const updateAcademyProfile = useCallback((patch: Partial<CareerSelectionProfile>) => {
    setDb((prev) => ({
      ...prev,
      academyProfile: {
        ...prev.academyProfile,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const toggleAcademyDayComplete = useCallback((dayKey: string) => {
    setDb((prev) => {
      const exists = prev.academyProfile.completedDayKeys.includes(dayKey);
      return {
        ...prev,
        academyProfile: {
          ...prev.academyProfile,
          completedDayKeys: exists
            ? prev.academyProfile.completedDayKeys.filter((k) => k !== dayKey)
            : [...prev.academyProfile.completedDayKeys, dayKey],
          updatedAt: new Date().toISOString(),
        },
      };
    });
  }, []);

  const addSelectionStandard = useCallback(
    (rec: Omit<SelectionStandardRecord, 'id'>) => {
      const entry: SelectionStandardRecord = {
        ...rec,
        id: `std_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      setDb((prev) => ({
        ...prev,
        selectionStandards: [entry, ...prev.selectionStandards],
      }));
      toast('Selection standard saved', 'success');
    },
    [toast]
  );

  const updateSelectionStandard = useCallback((id: string, patch: Partial<SelectionStandardRecord>) => {
    setDb((prev) => ({
      ...prev,
      selectionStandards: prev.selectionStandards.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  }, []);

  const deleteSelectionStandard = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      selectionStandards: prev.selectionStandards.filter((s) => s.id !== id),
    }));
  }, []);

  const addRunningRecord = useCallback(
    (rec: Omit<RunningRecord, 'id' | 'timestamp'>) => {
      const entry: RunningRecord = {
        ...rec,
        id: `run_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };
      const prevBest = db.runningRecords
        .filter((r) => r.distanceM === rec.distanceM)
        .reduce((best, r) => (r.durationSec < best ? r.durationSec : best), Infinity);
      const isPR = rec.durationSec > 0 && rec.durationSec < prevBest;

      setDb((prev) => ({
        ...prev,
        runningRecords: [entry, ...prev.runningRecords],
      }));

      if (isPR) {
        playSound('achievement', db.settings.soundEnabled);
        triggerHaptic([70, 40, 110], db.settings.vibrationEnabled);
        toast(`New ${rec.distanceM}m running PR saved!`, 'success');
      } else {
        playSound('set_complete', db.settings.soundEnabled);
        triggerHaptic(50, db.settings.vibrationEnabled);
        toast(`Logged ${rec.distanceM}m run`, 'success');
      }
    },
    [db.runningRecords, db.settings.soundEnabled, db.settings.vibrationEnabled, toast]
  );

  const deleteRunningRecord = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      runningRecords: prev.runningRecords.filter((r) => r.id !== id),
    }));
  }, []);

  const addMockTest = useCallback(
    (test: Omit<MockTestResult, 'id' | 'timestamp'>) => {
      const entry: MockTestResult = {
        ...test,
        id: `mock_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        mockTests: [entry, ...prev.mockTests],
      }));
      playSound('workout_finish', db.settings.soundEnabled);
      triggerHaptic([80, 40, 120], db.settings.vibrationEnabled);
      toast(`Practice test saved (${test.passedCount}/${test.totalCount} targets met)`, 'success');
    },
    [db.settings.soundEnabled, db.settings.vibrationEnabled, toast]
  );

  const deleteMockTest = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      mockTests: prev.mockTests.filter((m) => m.id !== id),
    }));
  }, []);

  const openBodyGarage = useCallback(() => {
    setOpenBodyGarageRequest(true);
    setActiveTab('trainer');
  }, []);

  const saveAdaptiveAssessment = useCallback(
    (patch: Partial<AdaptiveAssessment>, profilePatch?: Partial<UserProfile>) => {
      setDb((prev) => {
        const nextProfile: UserProfile = {
          ...prev.profile,
          ...(profilePatch || {}),
          ...(patch.availableEquipment ? { equipment: patch.availableEquipment } : {}),
          ...(patch.daysPerWeek ? { trainingDaysPerWeek: patch.daysPerWeek } : {}),
          updatedAt: new Date().toISOString(),
        };
        const nextAssessment: AdaptiveAssessment = {
          ...prev.adaptiveAssessment,
          ...patch,
          strength: {
            ...prev.adaptiveAssessment.strength,
            ...(patch.strength || {}),
          },
          completed: true,
          updatedAt: new Date().toISOString(),
        };
        const updatedDb: DatabaseState = {
          ...prev,
          profile: nextProfile,
          adaptiveAssessment: nextAssessment,
        };
        return {
          ...updatedDb,
          adaptiveSchedule: generateAdaptiveSchedule(updatedDb),
        };
      });
      toast('Muscle Mania assessment saved & adaptive schedule rebuilt', 'success');
    },
    [toast]
  );

  const regenerateAdaptiveSchedule = useCallback(
    (silent = false) => {
      setDb((prev) => ({
        ...prev,
        adaptiveSchedule: generateAdaptiveSchedule(prev),
      }));
      if (!silent) toast('Adaptive 7-day schedule updated from latest recovery & logs', 'success');
    },
    [toast]
  );

  const recordExerciseFeedback = useCallback(
    (
      entry: Omit<ExerciseFeedbackRecord, 'id' | 'timestamp' | 'nextActionSummary' | 'nextWeightKg' | 'nextReps'>
    ): ExerciseFeedbackRecord | null => {
      const ex = getExerciseById(entry.exerciseId);
      if (!ex) return null;
      const outcome = computeImmediateFeedbackOutcome(entry, ex, db.adaptiveAssessment.programId);
      const record: ExerciseFeedbackRecord = {
        ...entry,
        ...outcome,
        id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };

      setDb((prev) => {
        const nextFeedback = [record, ...prev.exerciseFeedback];
        const nextDb: DatabaseState = {
          ...prev,
          exerciseFeedback: nextFeedback,
        };
        // Preserve previously completed exercise flags for the same date
        const prevDay = prev.adaptiveSchedule.find((d) => d.date === entry.date);
        const completedIds = new Set(
          prevDay ? prevDay.exercises.filter((e) => e.completed).map((e) => e.exerciseId) : []
        );
        completedIds.add(entry.exerciseId);

        // Immediately recompute upcoming schedule from recorded feedback!
        const rebuilt = generateAdaptiveSchedule(nextDb);
        const adjusted = rebuilt.map((day) => {
          if (day.date !== entry.date) return day;
          return {
            ...day,
            exercises: day.exercises.map((e) =>
              completedIds.has(e.exerciseId) ? { ...e, completed: true } : e
            ),
          };
        });
        return {
          ...nextDb,
          adaptiveSchedule: adjusted,
        };
      });

      if (entry.painReported) {
        toast(`Safety pause active for ${ex.name} — next load reduced`, 'warning');
      } else {
        toast(`Feedback saved: ${outcome.nextActionSummary}`, 'success');
      }
      return record;
    },
    [db.adaptiveAssessment.programId, toast]
  );

  const markAdaptiveDayCompleted = useCallback((dateISO: string, sessionId?: string) => {
    setDb((prev) => ({
      ...prev,
      adaptiveSchedule: prev.adaptiveSchedule.map((day) =>
        day.date === dateISO
          ? { ...day, status: 'completed', completedSessionId: sessionId || day.completedSessionId }
          : day
      ),
    }));
  }, []);

  const addAdaptiveCoachMessage = useCallback((msg: Omit<AdaptiveCoachMessage, 'id' | 'timestamp'>) => {
    const entry: AdaptiveCoachMessage = {
      ...msg,
      id: `acm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    setDb((prev) => ({
      ...prev,
      adaptiveCoachMessages: [...prev.adaptiveCoachMessages.slice(-40), entry],
    }));
  }, []);

  const clearAdaptiveCoachMessages = useCallback(() => {
    setDb((prev) => ({ ...prev, adaptiveCoachMessages: [] }));
  }, []);

  const replaceAdaptiveExercise = useCallback(
    (dateISO: string, oldExerciseId: string, newExerciseId: string, reason: string, rememberPreference = false) => {
      const oldEx = getExerciseById(oldExerciseId);
      const newEx = getExerciseById(newExerciseId);
      if (!oldEx || !newEx) return;

      setDb((prev) => {
        const program = ADAPTIVE_PROGRAMS[prev.adaptiveAssessment.programId] || ADAPTIVE_PROGRAMS.muscle_building;
        const recoveryMap = computeMuscleRecoveryMap(prev.workoutSessions, prev.exerciseFeedback, prev.coreTrainerLogs);
        const subMap = computeSubMuscleRecoveryMap(
          prev.workoutSessions,
          prev.exerciseFeedback,
          prev.coreTrainerLogs,
          prev.muscleSoreness
        );

        const nextSchedule = prev.adaptiveSchedule.map((day) => {
          if (day.date !== dateISO) return day;
          const nextExercises = day.exercises.map((item) => {
            if (item.exerciseId !== oldExerciseId) return item;
            const replaced = computeAdaptivePrescription(
              newEx,
              item.role,
              program,
              prev.profile,
              prev.adaptiveAssessment,
              prev.workoutSessions,
              prev.exerciseFeedback,
              recoveryMap,
              oldEx.name,
              subMap
            );
            return { ...replaced, replacedFromName: oldEx.name };
          });
          return { ...day, status: 'adjusted' as const, exercises: nextExercises };
        });

        const swapLog: ExerciseSwapLogEntry = {
          id: `swp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          date: dateISO,
          fromId: oldEx.id,
          fromName: oldEx.name,
          toId: newEx.id,
          toName: newEx.name,
          reason,
        };

        const nextPrefs = { ...prev.exercisePreferences };
        if (rememberPreference) {
          nextPrefs[oldEx.id] = {
            ...(nextPrefs[oldEx.id] || {}),
            preferredSubstituteId: newEx.id,
            lastReplacedAt: new Date().toISOString(),
          };
        }

        return {
          ...prev,
          adaptiveSchedule: nextSchedule,
          exercisePreferences: nextPrefs,
          exerciseSwapsLog: [swapLog, ...prev.exerciseSwapsLog].slice(0, 60),
        };
      });
      toast(`Replaced ${oldEx.name} with ${newEx.name}`, 'success');
    },
    [toast]
  );

  const skipAdaptiveExercise = useCallback(
    (dateISO: string, exerciseId: string) => {
      setDb((prev) => ({
        ...prev,
        adaptiveSchedule: prev.adaptiveSchedule.map((day) =>
          day.date !== dateISO
            ? day
            : {
                ...day,
                status: 'adjusted' as const,
                exercises: day.exercises.map((ex) =>
                  ex.exerciseId === exerciseId ? { ...ex, skipped: !ex.skipped } : ex
                ),
              }
        ),
      }));
      toast('Updated exercise status for today');
    },
    [toast]
  );

  const adjustAdaptiveWeight = useCallback((dateISO: string, exerciseId: string, newWeightKg: number) => {
    const cleanWeight = Math.max(0, Math.round(newWeightKg * 2) / 2);
    setDb((prev) => ({
      ...prev,
      adaptiveSchedule: prev.adaptiveSchedule.map((day) =>
        day.date !== dateISO
          ? day
          : {
              ...day,
              exercises: day.exercises.map((ex) =>
                ex.exerciseId === exerciseId
                  ? { ...ex, recommendedWeightKg: cleanWeight, manualWeightOverrideKg: cleanWeight }
                  : ex
              ),
            }
      ),
    }));
  }, []);

  const setMuscleSoreness = useCallback(
    (muscleKey: string, level: 0 | 1 | 2 | 3) => {
      setDb((prev) => {
        const nextSoreness = { ...prev.muscleSoreness };
        if (level === 0) {
          delete nextSoreness[muscleKey];
        } else {
          nextSoreness[muscleKey] = { level, reportedAt: new Date().toISOString() };
        }
        const updatedDb: DatabaseState = { ...prev, muscleSoreness: nextSoreness };
        return {
          ...updatedDb,
          adaptiveSchedule: generateAdaptiveSchedule(updatedDb),
        };
      });
      toast(
        level === 0
          ? `${muscleKey} soreness cleared`
          : `${muscleKey} soreness logged (${level}/3) — recovery updated`,
        level >= 2 ? 'warning' : 'neutral'
      );
    },
    [toast]
  );

  const toggleQuickEquipment = useCallback(
    (equipment: EquipmentType) => {
      setDb((prev) => {
        const current = prev.adaptiveAssessment.availableEquipment;
        const exists = current.includes(equipment);
        const nextEquip = exists
          ? current.filter((e) => e !== equipment)
          : [...current, equipment];
        const safeEquip: EquipmentType[] = nextEquip.length > 0 ? nextEquip : ['Bodyweight'];
        const updatedDb: DatabaseState = {
          ...prev,
          profile: { ...prev.profile, equipment: safeEquip },
          adaptiveAssessment: {
            ...prev.adaptiveAssessment,
            availableEquipment: safeEquip,
            updatedAt: new Date().toISOString(),
          },
        };
        return {
          ...updatedDb,
          adaptiveSchedule: generateAdaptiveSchedule(updatedDb),
        };
      });
      toast(`Updated available equipment: ${equipment}`);
    },
    [toast]
  );

  const updateNotificationSettings = useCallback((patch: Partial<NotificationSettings>) => {
    setDb((prev) => ({
      ...prev,
      notificationSettings: { ...prev.notificationSettings, ...patch },
    }));
  }, []);

  const dismissSmartReminder = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      notificationSettings: {
        ...prev.notificationSettings,
        dismissedIds: Array.from(new Set([...prev.notificationSettings.dismissedIds, id])).slice(-80),
      },
    }));
  }, []);

  const saveGeminiPlanProposal = useCallback((proposal: GeminiPlanProposal) => {
    setDb((prev) => ({
      ...prev,
      aiPlanProposals: [proposal, ...prev.aiPlanProposals.filter((p) => p.id !== proposal.id)].slice(0, 20),
      lastAiSyncAt: new Date().toISOString(),
    }));
  }, []);

  const approveGeminiPlanProposal = useCallback(
    (proposalId: string) => {
      const today = todayISO();
      let appliedTitle = '';
      setDb((prev) => {
        const proposal = prev.aiPlanProposals.find((p) => p.id === proposalId);
        if (!proposal) return prev;
        appliedTitle = proposal.title;

        const mappedExercises = proposal.exercises
          .map((rec, idx) => {
            const ex = getExerciseById(rec.exerciseId);
            if (!ex) return null;
            const subInfo = getSubMusclesForExercise(ex);
            const nums = (rec.repRange || ex.defaultReps).match(/\d+/g)?.map(Number) || [8, 12];
            const minRep = nums[0] || 8;
            const maxRep = nums[1] || minRep;
            const lastFb = prev.exerciseFeedback.find((f) => f.exerciseId === ex.id);
            const role: 'compound' | 'secondary' | 'isolation' | 'core' | 'conditioning' =
              ex.primaryMuscle === 'Abs'
                ? 'core'
                : ex.equipment === 'Cardio' || ex.equipment === 'Mobility' || ex.equipment === 'Stretching'
                ? 'conditioning'
                : idx === 0
                ? 'compound'
                : idx <= 2
                ? 'secondary'
                : 'isolation';

            return {
              exerciseId: ex.id,
              exerciseName: ex.name,
              primaryMuscle: ex.primaryMuscle,
              secondaryMuscles: ex.secondaryMuscles,
              targetSubMuscles: subInfo.primary,
              equipment: ex.equipment,
              role,
              sets: rec.sets,
              repRange: rec.repRange,
              targetRepsMin: minRep,
              targetRepsMax: maxRep,
              recommendedWeightKg: rec.recommendedWeightKg,
              restSec: rec.restSec,
              targetRir: 2,
              tempo: ex.tempo,
              startingWeightBasis: 'Gemini AI Trainer approved prescription based on your logged records and recovery.',
              progressionAction: rec.progressionStatus,
              progressionReason: rec.reason,
              previousSessionSummary: lastFb
                ? `${lastFb.date}: ${lastFb.actualWeightKg}kg × ${lastFb.completedSets}×${lastFb.completedReps} (${lastFb.difficultyRating}/5)`
                : 'No prior feedback logged.',
              nextTargetLabel: `${rec.sets}×${rec.repRange}${rec.recommendedWeightKg > 0 ? ` @ ${rec.recommendedWeightKg}kg` : ''}`,
              preStartCues: ex.execution.slice(0, 3),
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        if (mappedExercises.length === 0) return prev;

        const muscleGroups = Array.from(new Set(mappedExercises.map((e) => e.primaryMuscle)));
        const warnings = proposal.safetyNotice ? [proposal.safetyNotice] : [];
        const existingTodayIdx = prev.adaptiveSchedule.findIndex((d) => d.date === today);
        const updatedWorkout = {
          id: existingTodayIdx >= 0 ? prev.adaptiveSchedule[existingTodayIdx].id : `ai_day_${today}`,
          date: today,
          dayIndex: existingTodayIdx >= 0 ? prev.adaptiveSchedule[existingTodayIdx].dayIndex : 0,
          programId: prev.adaptiveAssessment.programId,
          title: proposal.title,
          focusLabel: proposal.focusLabel,
          isRecoveryDay: false,
          estimatedMinutes: proposal.estimatedMinutes,
          muscleGroups,
          exercises: mappedExercises,
          coachBriefing: proposal.coachRationale,
          recoveryWarnings: warnings,
          status: 'adjusted' as const,
          generatedAt: proposal.generatedAt,
        };

        const nextSchedule =
          existingTodayIdx >= 0
            ? prev.adaptiveSchedule.map((d, i) => (i === existingTodayIdx ? updatedWorkout : d))
            : [updatedWorkout, ...prev.adaptiveSchedule].slice(0, 7);

        return {
          ...prev,
          adaptiveSchedule: nextSchedule,
          aiPlanProposals: prev.aiPlanProposals.map((p) =>
            p.id === proposalId ? { ...p, status: 'approved' as const, appliedDate: today } : p
          ),
          lastAiSyncAt: new Date().toISOString(),
        };
      });

      if (appliedTitle) {
        toast(`Applied "${appliedTitle}" to today's workout`, 'success');
      }
    },
    [toast]
  );

  const dismissGeminiPlanProposal = useCallback(
    (proposalId: string) => {
      setDb((prev) => ({
        ...prev,
        aiPlanProposals: prev.aiPlanProposals.map((p) =>
          p.id === proposalId ? { ...p, status: 'dismissed' as const } : p
        ),
      }));
      toast('AI plan suggestion dismissed');
    },
    [toast]
  );

  const saveGeminiReport = useCallback((report: GeminiFitnessReportRecord) => {
    setDb((prev) => ({
      ...prev,
      latestAiReport: report,
      lastAiSyncAt: new Date().toISOString(),
    }));
  }, []);

  const updateAthleteProfileMeta = useCallback(
    (patch: Partial<AthleteProfileMeta>) => {
      setDb((prev) => ({
        ...prev,
        athleteProfileMeta: {
          ...prev.athleteProfileMeta,
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      }));
      toast('Athlete profile updated', 'success');
    },
    [toast]
  );

  const saveCalorieRecord = useCallback(
    (record: Omit<CalorieRecord, 'id' | 'timestamp'>) => {
      const entry: CalorieRecord = {
        ...record,
        id: `cal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };
      setDb((prev) => {
        const nextDb: DatabaseState = {
          ...prev,
          calorieRecords: [entry, ...prev.calorieRecords].slice(0, 300),
        };
        const wk = buildWeeklyAnalyticsSnapshot(nextDb);
        return {
          ...nextDb,
          weeklyAnalytics: [wk, ...prev.weeklyAnalytics.filter((w) => w.weekStartISO !== wk.weekStartISO)].slice(0, 26),
        };
      });
      toast(`Logged ${record.label} (~${record.caloriesBurned} kcal est.)`, 'success');
    },
    [toast]
  );

  const deleteCalorieRecord = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      calorieRecords: prev.calorieRecords.filter((c) => c.id !== id),
    }));
  }, []);

  const saveRunningSession = useCallback(
    (
      run: Omit<RunningSession, 'id' | 'dedupKey' | 'isPR'>,
      allowDuplicate = false
    ): { saved: boolean; duplicateOf?: RunningSession; isPR: boolean } => {
      if (!allowDuplicate) {
        const dup = isDuplicateRunningSession(db.runningSessions, {
          date: run.date,
          distanceKm: run.distanceKm,
          durationSec: run.durationSec,
          source: run.source,
        });
        if (dup) {
          return { saved: false, duplicateOf: dup, isPR: false };
        }
      }

      const prevBestPace = db.runningSessions
        .filter((r) => Math.abs(r.distanceKm - run.distanceKm) <= 0.3 && r.paceMinPerKm > 0)
        .reduce((best, r) => (r.paceMinPerKm < best ? r.paceMinPerKm : best), Infinity);
      const isPR = run.distanceKm >= 0.4 && run.paceMinPerKm > 0 && run.paceMinPerKm < prevBestPace;

      const entry: RunningSession = {
        ...run,
        id: `runs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        dedupKey: `run:${run.date}:${Math.round(run.distanceKm * 100)}:${Math.round(run.durationSec / 10)}`,
        isPR,
      };

      setDb((prev) => {
        const nextDb: DatabaseState = {
          ...prev,
          runningSessions: [entry, ...prev.runningSessions].slice(0, 200),
        };
        const perf = evaluateAthletePerformance(nextDb);
        const rec = evaluateSmartRecovery(nextDb);
        const wk = buildWeeklyAnalyticsSnapshot(nextDb);
        return {
          ...nextDb,
          performanceRecords: [perf, ...prev.performanceRecords.filter((p) => p.date !== perf.date)].slice(0, 60),
          recoveryRecords: [rec, ...prev.recoveryRecords.filter((r) => r.date !== rec.date)].slice(0, 60),
          weeklyAnalytics: [wk, ...prev.weeklyAnalytics.filter((w) => w.weekStartISO !== wk.weekStartISO)].slice(0, 26),
        };
      });

      if (isPR) {
        playSound('achievement', db.settings.soundEnabled);
        triggerHaptic([70, 40, 110], db.settings.vibrationEnabled);
        toast(`New running PR! ${run.distanceKm.toFixed(2)} km saved.`, 'success');
      } else {
        playSound('set_complete', db.settings.soundEnabled);
        toast(`Run saved — ${run.distanceKm.toFixed(2)} km (~${run.caloriesBurned} kcal est.)`, 'success');
      }
      return { saved: true, isPR };
    },
    [db.runningSessions, db.settings.soundEnabled, db.settings.vibrationEnabled, toast]
  );

  const deleteRunningSession = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      runningSessions: prev.runningSessions.filter((r) => r.id !== id),
    }));
  }, []);

  const saveActiveWorkoutDraft = useCallback((draft: ActiveWorkoutDraft) => {
    setDb((prev) => ({ ...prev, activeWorkoutDraft: draft }));
  }, []);

  const clearActiveWorkoutDraft = useCallback(() => {
    setDb((prev) => ({ ...prev, activeWorkoutDraft: undefined }));
  }, []);

  const addMuscleFatigueLog = useCallback(
    (entry: Omit<MuscleFatigueLog, 'id' | 'timestamp'>) => {
      const record: MuscleFatigueLog = {
        ...entry,
        id: `mfat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        muscleFatigueLogs: [record, ...prev.muscleFatigueLogs].slice(0, 250),
      }));
      if (entry.painReported) {
        playSound('tap', db.settings.soundEnabled);
        triggerHaptic([120, 60, 120], db.settings.vibrationEnabled);
        toast('Pain logged — stop loading this area until symptoms resolve.', 'warning');
      } else {
        playSound('set_complete', db.settings.soundEnabled);
        toast('Muscle fatigue log saved — recovery map updated.', 'success');
      }
    },
    [db.settings.soundEnabled, db.settings.vibrationEnabled, toast]
  );

  const saveCalibrationRecord = useCallback(
    (entry: Omit<CalibrationRecord, 'id' | 'timestamp'>) => {
      const record: CalibrationRecord = {
        ...entry,
        id: `cal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        calibrationRecords: [record, ...prev.calibrationRecords].slice(0, 100),
      }));
      if (entry.painReported) {
        toast('Calibration saved with safety warning — avoid heavy loading.', 'warning');
      } else {
        playSound('set_complete', db.settings.soundEnabled);
        const w = entry.overrideWeightKg ?? entry.recommendedWeightKg;
        toast(w > 0 ? `Calibration saved (${w} kg × ${entry.repRange})` : 'Calibration saved', 'success');
      }
    },
    [db.settings.soundEnabled, toast]
  );

  const saveTempoSessionLog = useCallback(
    (entry: Omit<TempoSessionLog, 'id' | 'timestamp'>) => {
      const record: TempoSessionLog = {
        ...entry,
        id: `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        tempoLogs: [record, ...prev.tempoLogs].slice(0, 250),
      }));
      if (entry.controlLostReported) {
        playSound('tap', db.settings.soundEnabled);
        toast('Tempo set logged — consider reducing weight so you keep full control.', 'warning');
      } else {
        playSound('set_complete', db.settings.soundEnabled);
        toast(`Tempo set saved (${entry.completedReps} reps · ${entry.consistencyPct}% pacing consistency)`, 'success');
      }
    },
    [db.settings.soundEnabled, toast]
  );

  const updateTempoPreferences = useCallback((patch: Partial<TempoPreferences>) => {
    setDb((prev) => ({
      ...prev,
      tempoPreferences: {
        ...prev.tempoPreferences,
        ...patch,
      },
    }));
  }, []);

  const setSopStage = useCallback((stageId: SopStageId) => {
    setDb((prev) => ({
      ...prev,
      sopProgress: {
        ...prev.sopProgress,
        currentStageId: stageId,
        lastUpdatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const markSopStageStatus = useCallback(
    (stageId: SopStageId, status: SopStageStatus, advanceTo?: SopStageId | null) => {
      setDb((prev) => ({
        ...prev,
        sopProgress: {
          ...prev.sopProgress,
          currentStageId: advanceTo ?? prev.sopProgress.currentStageId,
          stageStatuses: {
            ...prev.sopProgress.stageStatuses,
            [stageId]: status,
          },
          lastUpdatedAt: new Date().toISOString(),
        },
      }));
      if (status === 'completed') {
        playSound('set_complete', db.settings.soundEnabled);
        toast('SOP stage completed & saved', 'success');
      } else if (status === 'skipped') {
        toast('Stage skipped — you can revisit it anytime.');
      }
    },
    [db.settings.soundEnabled, toast]
  );

  const toggleDailySopStep = useCallback(
    (date: string, step: number) => {
      setDb((prev) => {
        const dayMap = prev.sopProgress.dailyChecklistByDate[date] || {};
        const nextVal = !dayMap[step];
        return {
          ...prev,
          sopProgress: {
            ...prev.sopProgress,
            dailyChecklistByDate: {
              ...prev.sopProgress.dailyChecklistByDate,
              [date]: {
                ...dayMap,
                [step]: nextVal,
              },
            },
            lastUpdatedAt: new Date().toISOString(),
          },
        };
      });
      playSound('tap', db.settings.soundEnabled);
    },
    [db.settings.soundEnabled]
  );

  const resetSopDailyChecklist = useCallback(
    (date: string) => {
      setDb((prev) => ({
        ...prev,
        sopProgress: {
          ...prev.sopProgress,
          dailyChecklistByDate: {
            ...prev.sopProgress.dailyChecklistByDate,
            [date]: {},
          },
          lastUpdatedAt: new Date().toISOString(),
        },
      }));
      toast('Daily checklist reset for today');
    },
    [toast]
  );

  const setSopBeginnerMode = useCallback(
    (enabled: boolean) => {
      setDb((prev) => ({
        ...prev,
        sopProgress: {
          ...prev.sopProgress,
          beginnerMode: enabled,
          lastUpdatedAt: new Date().toISOString(),
        },
      }));
      toast(enabled ? 'Beginner Mode enabled' : 'Standard Mode enabled');
    },
    [toast]
  );

  const setSopAudioEnabled = useCallback((enabled: boolean) => {
    setDb((prev) => ({
      ...prev,
      sopProgress: {
        ...prev.sopProgress,
        audioEnabled: enabled,
        lastUpdatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const triggerAlarmForItem = useCallback(
    (item: RoutineItem, isTest = false) => {
      const prefs = db.routineState.preferences;
      setActiveAlarm(item);
      startLoopingAlarm(item.soundId, prefs.alarmVolume, prefs.vibrationEnabled);
      const speech = buildVoiceAnnouncement(item, db);
      // Slight delay so initial alarm chime lands clearly before voice announcement
      window.setTimeout(() => {
        speakAlarmAnnouncement(speech, prefs.alarmVolume, prefs.voiceEnabled);
      }, 650);
      if (!isTest) {
        sendSystemNotification(item.title, speech, `bg-alarm-${item.id}-${todayISO()}`);
      }
    },
    [db]
  );

  const dismissActiveAlarm = useCallback(
    (scheduleFollowUp = true) => {
      stopLoopingAlarm();
      if (activeAlarm && scheduleFollowUp) {
        const today = todayISO();
        const done = db.routineState.completions.some(
          (c) => c.date === today && c.itemId === activeAlarm.id && (c.status === 'completed' || c.status === 'skipped')
        );
        if (!done && db.routineState.preferences.followUpIntervalMin > 0) {
          const triggerAtISO = new Date(
            Date.now() + db.routineState.preferences.followUpIntervalMin * 60_000
          ).toISOString();
          setDb((prev) => ({
            ...prev,
            routineState: {
              ...prev.routineState,
              followUps: [
                ...prev.routineState.followUps.filter((f) => !(f.date === today && f.itemId === activeAlarm.id)),
                { date: today, itemId: activeAlarm.id, triggerAtISO, sent: false },
              ].slice(-40),
            },
          }));
        }
      }
      setActiveAlarm(null);
    },
    [activeAlarm, db.routineState.completions, db.routineState.preferences.followUpIntervalMin]
  );

  const completeRoutineItem = useCallback(
    (itemId: string, status: 'completed' | 'skipped' = 'completed', date = todayISO()) => {
      stopLoopingAlarm();
      setActiveAlarm((cur) => (cur?.id === itemId ? null : cur));
      setDb((prev) => ({
        ...prev,
        routineState: {
          ...prev.routineState,
          completions: [
            { date, itemId, status, timestamp: new Date().toISOString() },
            ...prev.routineState.completions.filter((c) => !(c.date === date && c.itemId === itemId)),
          ].slice(0, 600),
          // Cancel pending snoozes / follow-ups once completed or skipped!
          snoozes: prev.routineState.snoozes.filter((s) => !(s.date === date && s.itemId === itemId)),
          followUps: prev.routineState.followUps.filter((f) => !(f.date === date && f.itemId === itemId)),
        },
      }));
      if (status === 'completed') {
        playSound('set_complete', db.settings.soundEnabled);
        toast('Activity marked completed', 'success');
      } else {
        toast('Skipped for today');
      }
    },
    [db.settings.soundEnabled, toast]
  );

  const snoozeActiveAlarm = useCallback(
    (minutes?: number) => {
      if (!activeAlarm) return;
      stopLoopingAlarm();
      const mins = Math.max(1, minutes ?? db.routineState.preferences.snoozeMinutes ?? 10);
      const snoozedUntilISO = new Date(Date.now() + mins * 60_000).toISOString();
      const today = todayISO();
      setDb((prev) => {
        const existing = prev.routineState.snoozes.find((s) => s.date === today && s.itemId === activeAlarm.id);
        return {
          ...prev,
          routineState: {
            ...prev.routineState,
            snoozes: [
              ...prev.routineState.snoozes.filter((s) => !(s.date === today && s.itemId === activeAlarm.id)),
              { date: today, itemId: activeAlarm.id, snoozedUntilISO, snoozeCount: (existing?.snoozeCount || 0) + 1 },
            ].slice(-50),
          },
        };
      });
      toast(`Snoozed "${activeAlarm.title}" for ${mins} min`);
      setActiveAlarm(null);
    },
    [activeAlarm, db.routineState.preferences.snoozeMinutes, toast]
  );

  const rescheduleRoutineItem = useCallback(
    (itemId: string, newTimeHHMM: string) => {
      setDb((prev) => ({
        ...prev,
        routineState: {
          ...prev.routineState,
          items: prev.routineState.items.map((it) =>
            it.id === itemId ? { ...it, timeHHMM: newTimeHHMM, isUserEdited: true } : it
          ),
        },
      }));
      toast(`Reminder rescheduled to ${newTimeHHMM}`, 'success');
    },
    [toast]
  );

  const updateRoutineItem = useCallback((itemId: string, patch: Partial<RoutineItem>) => {
    setDb((prev) => ({
      ...prev,
      routineState: {
        ...prev.routineState,
        items: prev.routineState.items.map((it) =>
          it.id === itemId ? { ...it, ...patch, isUserEdited: true } : it
        ),
      },
    }));
  }, []);

  const addRoutineItem = useCallback(
    (item: Omit<RoutineItem, 'id'>) => {
      const id = `rt_custom_${Date.now()}`;
      setDb((prev) => ({
        ...prev,
        routineState: {
          ...prev.routineState,
          items: [...prev.routineState.items, { ...item, id, isUserEdited: true }],
        },
      }));
      toast(`Added "${item.title}" to daily routine`, 'success');
    },
    [toast]
  );

  const syncTransformationReminders = useCallback((reminders: RoutineItem[]) => {
    setDb((prev) => {
      const preserved = prev.routineState.items.filter((it) => !it.id.startsWith('rt_tp_'));
      return {
        ...prev,
        routineState: {
          ...prev.routineState,
          items: [...preserved, ...reminders],
        },
      };
    });
  }, []);

  const deleteRoutineItem = useCallback(
    (itemId: string) => {
      setDb((prev) => ({
        ...prev,
        routineState: {
          ...prev.routineState,
          items: prev.routineState.items.filter((it) => it.id !== itemId),
        },
      }));
      toast('Routine item removed');
    },
    [toast]
  );

  const swapRoutineItemOrder = useCallback(
    (itemId: string, direction: 'up' | 'down') => {
      setDb((prev) => {
        const sorted = [...prev.routineState.items].sort(
          (a, b) => timeToMinutes(a.timeHHMM) - timeToMinutes(b.timeHHMM)
        );
        const idx = sorted.findIndex((it) => it.id === itemId);
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return prev;
        const aTime = sorted[idx].timeHHMM;
        const bTime = sorted[targetIdx].timeHHMM;
        const nextItems = sorted.map((it, i) => {
          if (i === idx) return { ...it, timeHHMM: bTime, isUserEdited: true };
          if (i === targetIdx) return { ...it, timeHHMM: aTime, isUserEdited: true };
          return it;
        });
        return {
          ...prev,
          routineState: {
            ...prev.routineState,
            items: nextItems,
          },
        };
      });
    },
    []
  );

  const adaptDailyRoutineForReason = useCallback(
    (reason: RoutineAdaptationReason) => {
      setDb((prev) => {
        const { items, note } = adaptDailyRoutine(prev, reason);
        toast(note, 'success');
        return {
          ...prev,
          routineState: {
            ...prev.routineState,
            items,
          },
        };
      });
    },
    [toast]
  );

  const updateAdaptiveScheduleDay = useCallback(
    (date: string, choice: Exclude<WorkoutDayPresetId, 'today'> | 'recovery') => {
      setDb((prev) => {
        const nextSchedule = prev.adaptiveSchedule.map((day) => {
          if (day.date !== date) return day;
          if (choice === 'recovery') {
            return {
              ...day,
              title: 'Active Recovery & Mobility',
              focusLabel: 'Recovery · Walking · Sleep',
              isRecoveryDay: true,
              estimatedMinutes: 20,
              muscleGroups: ['Full Body' as const],
              exercises: [],
              coachBriefing:
                'Manually set as a recovery day to support energy, mobility, and joint comfort. All past workout history is preserved.',
              status: 'adjusted' as const,
            };
          }
          const built = buildSmartWorkoutSequence(choice, prev);
          return {
            ...built,
            id: day.id,
            date: day.date,
            dayIndex: day.dayIndex,
            status: 'adjusted' as const,
          };
        });
        return {
          ...prev,
          adaptiveSchedule: nextSchedule,
        };
      });
      toast(
        choice === 'recovery'
          ? `Set ${date} as Active Recovery Day (history preserved)`
          : `Updated ${date} to smart ${choice.replace('_', ' ')} workout (history preserved)`,
        'success'
      );
    },
    [toast]
  );

  const updateRoutinePreferences = useCallback((patch: Partial<RoutinePreferences>) => {
    setDb((prev) => ({
      ...prev,
      routineState: {
        ...prev.routineState,
        preferences: {
          ...prev.routineState.preferences,
          ...patch,
          categoryEnabled: patch.categoryEnabled
            ? { ...prev.routineState.preferences.categoryEnabled, ...patch.categoryEnabled }
            : prev.routineState.preferences.categoryEnabled,
        },
      },
    }));
  }, []);

  const regenerateDailyRoutine = useCallback(
    (silent = false, prefsOverride?: RoutinePreferences) => {
      setDb((prev) => {
        const nextPrefs = prefsOverride
          ? { ...prev.routineState.preferences, ...prefsOverride }
          : prev.routineState.preferences;
        const generated = generatePersonalizedRoutine(prev, nextPrefs);
        return {
          ...prev,
          routineState: {
            ...prev.routineState,
            preferences: { ...nextPrefs, generatedFromProfileAt: new Date().toISOString() },
            items: generated,
            lastGeneratedWeekISO: todayISO(),
          },
        };
      });
      if (!silent) {
        toast('Personalized daily routine & meal/water alarms generated', 'success');
      }
    },
    [toast]
  );

  // Auto-generate personalized routine once when empty (zero manual setup friction)
  useEffect(() => {
    if (db.routineState.items.length === 0) {
      regenerateDailyRoutine(true);
    }
  }, [db.routineState.items.length, regenerateDailyRoutine]);

  // Unified wall-clock alarm scheduler (handles exact local HH:MM, dedup across DST/tz, snooze & quiet follow-up!)
  useEffect(() => {
    const checkAlarms = () => {
      const prefs = db.routineState.preferences;
      if (!prefs.alarmsMasterEnabled) return;
      const now = new Date();
      const today = todayISO();
      const dow = now.getDay();
      const hhmm = currentHHMM(now);
      const nowMs = now.getTime();

      // 1. Check snoozed alarms due now
      for (const sn of db.routineState.snoozes) {
        if (sn.date !== today) continue;
        if (nowMs >= new Date(sn.snoozedUntilISO).getTime()) {
          const item = db.routineState.items.find((i) => i.id === sn.itemId);
          const alreadyDone = db.routineState.completions.some(
            (c) => c.date === today && c.itemId === sn.itemId && (c.status === 'completed' || c.status === 'skipped')
          );
          if (item && !alreadyDone && !activeAlarm) {
            setDb((prev) => ({
              ...prev,
              routineState: {
                ...prev.routineState,
                snoozes: prev.routineState.snoozes.filter((x) => !(x.date === today && x.itemId === sn.itemId)),
              },
            }));
            triggerAlarmForItem(item);
            return;
          }
        }
      }

      // 2. Check quiet follow-up notifications (NO repeat loud siren!)
      for (const fu of db.routineState.followUps) {
        if (fu.sent || fu.date !== today) continue;
        if (nowMs >= new Date(fu.triggerAtISO).getTime() && !isWithinQuietHours(hhmm, prefs)) {
          const item = db.routineState.items.find((i) => i.id === fu.itemId);
          const alreadyDone = db.routineState.completions.some(
            (c) => c.date === today && c.itemId === fu.itemId && (c.status === 'completed' || c.status === 'skipped')
          );
          setDb((prev) => ({
            ...prev,
            routineState: {
              ...prev.routineState,
              followUps: prev.routineState.followUps.map((x) =>
                x.date === today && x.itemId === fu.itemId ? { ...x, sent: true } : x
              ),
            },
          }));
          if (item && !alreadyDone) {
            const msg = `Follow-up: "${item.title}" is still open. Tap to complete, reschedule, or skip today.`;
            toast(msg, 'neutral');
            sendSystemNotification(`Follow-up · ${item.title}`, msg, `bg-fu-${item.id}-${today}`);
          }
        }
      }

      // 3. Check fixed-time alarms matching current local minute (duplicate-proof!)
      if (activeAlarm) return;
      for (const item of db.routineState.items) {
        if (!item.enabled || !item.alarmEnabled) continue;
        if (!prefs.categoryEnabled[item.category]) continue;
        if (!item.repeatDays.includes(dow)) continue;
        if (item.timeHHMM !== hhmm) continue;
        if (isWithinQuietHours(hhmm, prefs) && item.category !== 'sleep') continue;

        const key = `${today}|${hhmm}|${item.id}`;
        if (db.routineState.firedKeys.includes(key)) continue;

        const alreadyDone = db.routineState.completions.some(
          (c) => c.date === today && c.itemId === item.id && (c.status === 'completed' || c.status === 'skipped')
        );
        if (alreadyDone) continue;

        setDb((prev) => ({
          ...prev,
          routineState: {
            ...prev.routineState,
            firedKeys: [...prev.routineState.firedKeys, key].slice(-300),
          },
        }));
        triggerAlarmForItem(item);
        return;
      }
    };

    const id = window.setInterval(checkAlarms, 15000);
    // Keep unused imports clean: touch minutesToTime/timeToMinutes only where needed
    void minutesToTime;
    void timeToMinutes;
    return () => window.clearInterval(id);
  }, [db.routineState, activeAlarm, triggerAlarmForItem, toast]);

  const replaceDatabase = useCallback(
    (next: DatabaseState) => {
      setDb(next);
      toast('Backup restored successfully', 'success');
    },
    [toast]
  );

  const markBackupCompleted = useCallback(() => {
    setDb((prev) => ({ ...prev, lastBackupAt: new Date().toISOString() }));
    toast('Backup file downloaded', 'success');
  }, [toast]);

  const resetAllData = useCallback(() => {
    const fresh = clearDatabaseStorage();
    void clearIndexedDb();
    void clearLocalRelationalDb();
    clearSyncQueue();
    setPendingSyncCount(0);
    setLastSyncError(null);
    setDb(fresh);
    toast('All local data cleared', 'warning');
  }, [toast]);

  const checkForUpdatesNow = useCallback(async () => {
    setIsCheckingUpdate(true);
    try {
      const res = await checkForAppUpdate();
      setUpdateInfo(res);
    } finally {
      setIsCheckingUpdate(false);
    }
  }, []);

  const saveVideoOverride = useCallback(
    (override: Omit<VideoMappingOverride, 'updatedAt'>) => {
      const entry: VideoMappingOverride = {
        ...override,
        updatedAt: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        videoOverrides: {
          ...(prev.videoOverrides || {}),
          [entry.exerciseKey]: entry,
        },
      }));
      toast(`Saved verified video mapping for ${entry.exerciseName}`, 'success');
    },
    [toast]
  );

  const removeVideoOverride = useCallback(
    (exerciseKey: string) => {
      setDb((prev) => {
        const next = { ...(prev.videoOverrides || {}) };
        delete next[exerciseKey];
        return { ...prev, videoOverrides: next };
      });
      toast('Removed custom video mapping', 'neutral');
    },
    [toast]
  );

  const triggerManualSync = useCallback(
    async (accessToken?: string) => {
      if (isSyncing) return;
      if (!cloudConfigured) {
        setLastSyncError(null);
        toast('Cloud backend not configured — running in Local-Only Mode.', 'neutral');
        return;
      }
      setIsSyncing(true);
      try {
        const res = await pushAndPullSync(dbRef.current, accessToken);
        if (res.notConfigured) {
          setLastSyncError(null);
          toast('Cloud backend not configured — running in Local-Only Mode.', 'neutral');
          return;
        }
        if (!res.ok) {
          setLastSyncError(res.error || 'Synchronization failed.');
          toast(res.error || 'Synchronization failed.', 'warning');
          return;
        }
        if (res.merged) {
          skipNextEnqueueRef.current = true;
          setDb(res.merged);
        }
        const syncedAt = res.syncedAt || new Date().toISOString();
        setLastSyncedAt(syncedAt);
        setLastSyncError(null);
        setPendingSyncCount(0);
        toast('Web & device data synchronized.', 'success');
      } finally {
        setIsSyncing(false);
      }
    },
    [cloudConfigured, isSyncing, toast]
  );

  // Listen to browser/Android connectivity events and retry queued syncs when back online
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (cloudConfigured && loadSyncQueue().length > 0) {
        void triggerManualSync();
      }
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [cloudConfigured, triggerManualSync]);

  // Check for official latest release on mount and when returning to the app after >15 minutes
  const lastUpdateCheckRef = React.useRef<number>(0);
  useEffect(() => {
    const maybeCheck = () => {
      if (typeof navigator === 'undefined' || !navigator.onLine) return;
      const now = Date.now();
      if (now - lastUpdateCheckRef.current < 15 * 60 * 1000) return;
      lastUpdateCheckRef.current = now;
      void checkForUpdatesNow();
    };
    maybeCheck();
    const onVisible = () => {
      if (document.visibilityState === 'visible') maybeCheck();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [checkForUpdatesNow]);

  const syncMeta: SyncMetadataState = useMemo(
    () => ({
      status: computeSyncStatus({
        isOnline,
        cloudConfigured,
        pendingCount: pendingSyncCount,
        lastError: lastSyncError,
      }),
      lastSyncedAt,
      lastError: lastSyncError,
      pendingCount: pendingSyncCount,
      cloudConfigured,
      isOnline,
    }),
    [isOnline, cloudConfigured, pendingSyncCount, lastSyncError, lastSyncedAt]
  );

  const value: AppContextValue = {
    db,
    activeTab,
    setActiveTab,
    showSettings,
    setShowSettings,
    showDownloadPage,
    setShowDownloadPage,
    showMorningGate,
    setShowMorningGate,
    showMotivationHub,
    setShowMotivationHub,
    showTransformationPlanner,
    setShowTransformationPlanner,
    showOnboarding,
    setShowOnboarding,
    showMentor,
    mentorInit,
    openMentor,
    closeMentor,
    trainerDraft,
    launchTrainerWithWorkout,
    clearTrainerDraft,
    nutritionTargets,
    allFoods,
    updateProfile,
    saveProfileWithVerification,
    updateSettings,
    addWorkoutSession,
    deleteWorkoutSession,
    saveCustomProgramDay,
    resetCustomProgramDay,
    addFoodLog,
    deleteFoodLog,
    addCustomFood,
    applyMealTemplateEntries,
    setWaterForDate,
    addWeightRecord,
    deleteWeightRecord,
    addBodyMeasurement,
    addProgressPhoto,
    deleteProgressPhoto,
    addActivityRecord,
    deleteActivityRecord,
    addCoreTrainerLog,
    deleteCoreTrainerLog,
    setCoreDailyTarget,
    updateCoreWeeklyScheduleDay,
    resetCoreWeeklySchedule,
    activeCoreTrainerId,
    setActiveCoreTrainerId,
    openAcademyRequest,
    setOpenAcademyRequest,
    openAcademy,
    updateAcademyProfile,
    toggleAcademyDayComplete,
    addSelectionStandard,
    updateSelectionStandard,
    deleteSelectionStandard,
    addRunningRecord,
    deleteRunningRecord,
    addMockTest,
    deleteMockTest,
    saveAdaptiveAssessment,
    regenerateAdaptiveSchedule,
    recordExerciseFeedback,
    markAdaptiveDayCompleted,
    addAdaptiveCoachMessage,
    clearAdaptiveCoachMessages,
    openBodyGarageRequest,
    setOpenBodyGarageRequest,
    openBodyGarage,
    replaceAdaptiveExercise,
    skipAdaptiveExercise,
    adjustAdaptiveWeight,
    setMuscleSoreness,
    toggleQuickEquipment,
    updateNotificationSettings,
    dismissSmartReminder,
    saveGeminiPlanProposal,
    approveGeminiPlanProposal,
    dismissGeminiPlanProposal,
    saveGeminiReport,
    updateAthleteProfileMeta,
    saveCalorieRecord,
    deleteCalorieRecord,
    saveRunningSession,
    deleteRunningSession,
    saveActiveWorkoutDraft,
    clearActiveWorkoutDraft,
    addMuscleFatigueLog,
    saveCalibrationRecord,
    saveTempoSessionLog,
    updateTempoPreferences,
    setSopStage,
    markSopStageStatus,
    toggleDailySopStep,
    resetSopDailyChecklist,
    setSopBeginnerMode,
    setSopAudioEnabled,
    activeAlarm,
    triggerAlarmForItem,
    dismissActiveAlarm,
    snoozeActiveAlarm,
    completeRoutineItem,
    rescheduleRoutineItem,
    updateRoutineItem,
    addRoutineItem,
    syncTransformationReminders,
    deleteRoutineItem,
    swapRoutineItemOrder,
    adaptDailyRoutineForReason,
    updateAdaptiveScheduleDay,
    updateRoutinePreferences,
    regenerateDailyRoutine,
    replaceDatabase,
    markBackupCompleted,
    resetAllData,
    toast,
    toasts,
    dismissToast,
    storageError,
    syncMeta,
    isSyncing,
    triggerManualSync,
    updateInfo,
    isCheckingUpdate,
    checkForUpdatesNow,
    saveVideoOverride,
    removeVideoOverride,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
