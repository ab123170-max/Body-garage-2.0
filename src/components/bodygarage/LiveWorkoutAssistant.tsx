import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  ListChecks,
  Minus,
  Pause,
  Play,
  Plus,
  Scan,
  ShieldCheck,
  SkipForward,
  Smartphone,
  Sparkles,
  Timer,
  Video,
  Wind,
  X,
} from 'lucide-react';
import {
  ActiveWorkoutDraft,
  AdaptiveDailyWorkout,
  AdaptiveExercisePrescription,
  CompletedSet,
  EquipmentType,
  Exercise,
  ExerciseCompletionStatus,
  ExerciseMonitoringRecord,
  LoggedExercise,
  MonitoringMethod,
  WorkoutMonitoringAlert,
  WorkoutMonitoringRecord,
  WorkoutSession,
} from '../../types/fitness';
import { ALL_EQUIPMENT_TYPES, getExerciseById } from '../../data/exercises';
import { useApp } from '../../context/AppContext';
import { estimate1RM, formatDuration, formatWeight, todayISO } from '../../engines/science';
import { estimateExerciseCalories } from '../../engines/calorieEngine';
import {
  WorkoutCompletionReportData,
  buildWorkoutCompletionReport,
  computeAdaptiveRestRecommendation,
  getStageMeta,
  sequenceExistingWorkout,
} from '../../engines/workoutSequenceEngine';
import { computeSubMuscleRecoveryMap } from '../../engines/muscleIntelligence';
import { playSound, speakCue, triggerHaptic } from '../../engines/audio';
import { StickmanAnimator } from '../StickmanAnimator';
import { ExerciseVideoModal } from '../ExerciseVideoPlayer';
import { InlineTrainerVideo } from '../InlineTrainerVideo';
import { BeginnerCoachingGuide } from '../BeginnerCoachingGuide';
import {
  buildBeginnerCoachingProfile,
  getBeginnerRestRecommendation,
  getBeginnerStartingWeightAdvice,
} from '../../engines/beginnerCoachingEngine';
import { VideoSearchTarget } from '../../engines/videoSearch';
import { SubstitutionModal } from './SubstitutionModal';
import { RepTempoCoach } from './RepTempoCoach';
import { IsolatedMuscleVisualizer } from './IsolatedMuscleVisualizer';
import { WorkoutCompletionReport } from './WorkoutCompletionReport';
import { CameraPoseMonitor } from './CameraPoseMonitor';
import {
  buildMonitoringAlert,
  buildWorkoutMonitoringRecord,
  calculateComplianceScore,
  deriveSource,
  deriveVerificationStatus,
  getMonitoringStatusVisual,
} from '../../engines/workoutMonitoringEngine';
import {
  MotionDetectorController,
  MotionMonitorSnapshot,
  getMotionSupportState,
  isExerciseMotionSupported,
  requestMotionPermission,
  startMotionSensorMonitor,
} from '../../engines/motionSensorMonitor';
import { ModalSheet } from '../ui/Primitives';

interface SetFeedbackDraft {
  weightKg: number;
  reps: number;
  rpe: number; // 6–10
  techniqueClean: boolean;
  painReported: boolean;
  completed: boolean;
  loggedAt?: string;
}

interface LiveWorkoutAssistantProps {
  workout: AdaptiveDailyWorkout;
  customWorkoutDayId?: string;
  resumeDraft?: ActiveWorkoutDraft;
  onExit: () => void;
  onFinished: () => void;
}

function statusBadgeClasses(status: ExerciseCompletionStatus): string {
  if (status === 'COMPLETED') {
    return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40';
  }
  if (status === 'SKIPPED') {
    return 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40';
  }
  if (status === 'IN_PROGRESS') {
    return 'bg-orange-600/15 text-orange-700 dark:text-orange-300 border-orange-500/40';
  }
  return 'bg-[#F5F6F8] dark:bg-[#1A1E26] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#262C36]';
}

export function LiveWorkoutAssistant({
  workout,
  customWorkoutDayId,
  resumeDraft,
  onExit,
  onFinished,
}: LiveWorkoutAssistantProps) {
  const {
    db,
    addWorkoutSession,
    recordExerciseFeedback,
    markAdaptiveDayCompleted,
    replaceAdaptiveExercise,
    toggleQuickEquipment,
    saveActiveWorkoutDraft,
    clearActiveWorkoutDraft,
    setSopBeginnerMode,
    toast,
  } = useApp();
  const beginnerMode = db.sopProgress.beginnerMode;

  const subMuscleMap = useMemo(
    () =>
      computeSubMuscleRecoveryMap(
        db.workoutSessions,
        db.exerciseFeedback,
        db.coreTrainerLogs,
        db.muscleSoreness
      ),
    [db.workoutSessions, db.exerciseFeedback, db.coreTrainerLogs, db.muscleSoreness]
  );

  // Use custom ordered workout if present (or resumeDraft.customWorkout), otherwise keep synced with schedule day and auto-sequence.
  const [localWorkout, setLocalWorkout] = useState<AdaptiveDailyWorkout>(() => {
    const base = resumeDraft?.customWorkout || workout;
    return sequenceExistingWorkout(base, db, subMuscleMap);
  });

  const liveWorkout = useMemo(() => {
    if (customWorkoutDayId || resumeDraft?.customWorkoutDayId || localWorkout.id.startsWith('seq_')) {
      return localWorkout;
    }
    const scheduled = db.adaptiveSchedule.find((d) => d.date === workout.date);
    return scheduled ? sequenceExistingWorkout(scheduled, db, subMuscleMap) : localWorkout;
  }, [customWorkoutDayId, resumeDraft?.customWorkoutDayId, localWorkout, db, workout.date, subMuscleMap]);

  const exercisesList = liveWorkout.exercises;
  const [activeIdx, setActiveIdx] = useState(resumeDraft?.activeIdx ?? 0);
  const [startedAt] = useState(() => resumeDraft?.startedAt || new Date().toISOString());
  const [elapsedSec, setElapsedSec] = useState(resumeDraft?.elapsedSec ?? 0);
  const [paused, setPaused] = useState(resumeDraft?.paused ?? false);
  const [totalRestSec, setTotalRestSec] = useState(resumeDraft?.totalRestSecAccumulated ?? 0);

  const [restRemaining, setRestRemaining] = useState(0);
  const [restReason, setRestReason] = useState('');
  const restWarnedRef = useRef(false);

  // Smart Next Exercise transition countdown overlay
  const [nextTransition, setNextTransition] = useState<{
    nextIdx: number;
    countdownSec: number;
    recommendedRestSec: number;
    restReason: string;
  } | null>(null);

  const [mediaMode, setMediaMode] = useState<'video' | 'demo' | 'muscles' | 'hidden'>('video');
  const [showInstructions, setShowInstructions] = useState(true);
  const [showQueue, setShowQueue] = useState(false);
  const [showEquipBar, setShowEquipBar] = useState(false);
  const [videoTarget, setVideoTarget] = useState<VideoSearchTarget | null>(null);
  const [swapTargetEx, setSwapTargetEx] = useState<Exercise | null>(null);
  const [showTempoCoach, setShowTempoCoach] = useState(false);
  const [showPracticeModal, setShowPracticeModal] = useState(false);
  const [showBeginnerSlowDemo, setShowBeginnerSlowDemo] = useState(false);

  // Fitness Blender-style Exercise Countdown Timer (never auto-completes a set!)
  const [workTimerPresetSec, setWorkTimerPresetSec] = useState(45);
  const [workTimerRemaining, setWorkTimerRemaining] = useState(45);
  const [workTimerRunning, setWorkTimerRunning] = useState(false);
  const [workTimerDoneNotice, setWorkTimerDoneNotice] = useState(false);

  // Skip / incomplete confirmation modal (prevents accidental skipping)
  const [skipPrompt, setSkipPrompt] = useState<{
    targetNextIdx: number | null;
    mode: 'skip_button' | 'next_incomplete';
  } | null>(null);

  // Workout completion report displayed after saving
  const [completionReport, setCompletionReport] = useState<WorkoutCompletionReportData | null>(null);
  const [completionMonitoring, setCompletionMonitoring] = useState<WorkoutMonitoringRecord | null>(null);

  // Real-time AI Workout Monitoring state
  const [monitoringMethod, setMonitoringMethod] = useState<MonitoringMethod>('manual');
  const [methodsUsed, setMethodsUsed] = useState<MonitoringMethod[]>(['manual']);
  const [autoDetectedByEx, setAutoDetectedByEx] = useState<Record<string, number>>({});
  const [confirmedAutoByEx, setConfirmedAutoByEx] = useState<Record<string, number>>({});
  const [postureNotesByEx, setPostureNotesByEx] = useState<Record<string, string[]>>({});
  const [startedAtByEx, setStartedAtByEx] = useState<Record<string, string>>({});
  const [durationByEx, setDurationByEx] = useState<Record<string, number>>({});
  const [actualRestByEx, setActualRestByEx] = useState<Record<string, number>>({});
  const [restOverrunByEx, setRestOverrunByEx] = useState<Record<string, number>>({});
  const [inactivityPromptsByEx, setInactivityPromptsByEx] = useState<Record<string, number>>({});
  const [outOfSequenceByEx, setOutOfSequenceByEx] = useState<Record<string, boolean>>({});
  const [monitoringAlerts, setMonitoringAlerts] = useState<WorkoutMonitoringAlert[]>([]);
  const [lastActivitySec, setLastActivitySec] = useState(0);
  const [restEndedAtSec, setRestEndedAtSec] = useState<number | null>(null);
  const [showInactivityPrompt, setShowInactivityPrompt] = useState(false);

  // Phone Motion Sensor controller state
  const motionControllerRef = useRef<MotionDetectorController | null>(null);
  const [motionSnap, setMotionSnap] = useState<MotionMonitorSnapshot>({
    running: false,
    candidateReps: 0,
    confidence: 'none',
    signalMagnitude: 0,
    note: '',
  });
  const [motionError, setMotionError] = useState<string | null>(null);

  const [skippedIds, setSkippedIds] = useState<Record<string, boolean>>(resumeDraft?.skippedIds ?? {});
  const [setsByEx, setSetsByEx] = useState<Record<string, SetFeedbackDraft[]>>(() => {
    if (resumeDraft && Object.keys(resumeDraft.setsByEx).length > 0) {
      return resumeDraft.setsByEx;
    }
    const init: Record<string, SetFeedbackDraft[]> = {};
    for (const rx of liveWorkout.exercises) {
      init[rx.exerciseId] = Array.from({ length: rx.sets }, () => ({
        weightKg: rx.recommendedWeightKg,
        reps: Math.max(1, rx.targetRepsMax),
        rpe: Math.min(10, Math.max(6, 10 - rx.targetRir)),
        techniqueClean: true,
        painReported: false,
        completed: false,
      }));
    }
    return init;
  });

  const [completionStatuses, setCompletionStatuses] = useState<Record<string, ExerciseCompletionStatus>>(() => {
    if (resumeDraft?.completionStatuses) {
      return resumeDraft.completionStatuses;
    }
    const init: Record<string, ExerciseCompletionStatus> = {};
    for (const rx of liveWorkout.exercises) {
      if (resumeDraft?.skippedIds?.[rx.exerciseId]) {
        init[rx.exerciseId] = 'SKIPPED';
      } else {
        const savedSets = resumeDraft?.setsByEx?.[rx.exerciseId] || [];
        const doneCount = savedSets.filter((s) => s.completed).length;
        init[rx.exerciseId] =
          doneCount >= rx.sets && rx.sets > 0
            ? 'COMPLETED'
            : doneCount > 0
            ? 'IN_PROGRESS'
            : 'PENDING';
      }
    }
    return init;
  });

  // Ensure any swapped/new exercise gets initialized drafts and PENDING status
  useEffect(() => {
    setSetsByEx((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const rx of exercisesList) {
        if (!next[rx.exerciseId]) {
          changed = true;
          next[rx.exerciseId] = Array.from({ length: rx.sets }, () => ({
            weightKg: rx.recommendedWeightKg,
            reps: Math.max(1, rx.targetRepsMax),
            rpe: Math.min(10, Math.max(6, 10 - rx.targetRir)),
            techniqueClean: true,
            painReported: false,
            completed: false,
          }));
        }
      }
      return changed ? next : prev;
    });
    setCompletionStatuses((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const rx of exercisesList) {
        if (!next[rx.exerciseId]) {
          changed = true;
          next[rx.exerciseId] = 'PENDING';
        }
      }
      return changed ? next : prev;
    });
  }, [exercisesList]);

  // Elapsed workout timer (respects Pause and stops once completion report is open)
  useEffect(() => {
    if (paused || completionReport) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [paused, completionReport]);

  // Reset exercise countdown when moving to a different exercise
  useEffect(() => {
    setWorkTimerRunning(false);
    setWorkTimerDoneNotice(false);
    setWorkTimerRemaining(workTimerPresetSec);
  }, [activeIdx, workTimerPresetSec]);

  // Guided exercise countdown timer (never auto-completes sets or exercises!)
  useEffect(() => {
    if (!workTimerRunning || paused || completionReport) return;
    const id = window.setInterval(() => {
      setWorkTimerRemaining((prev) => {
        if (prev === 4) {
          playSound('rest_tick', db.settings.soundEnabled);
        }
        if (prev <= 1) {
          setWorkTimerRunning(false);
          setWorkTimerDoneNotice(true);
          playSound('rest_complete', db.settings.soundEnabled);
          triggerHaptic([80, 40, 80], db.settings.vibrationEnabled);
          speakCue('Timer finished. Confirm your reps and complete the set when ready.', db.settings.voiceEnabled);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [workTimerRunning, paused, completionReport, db.settings.soundEnabled, db.settings.vibrationEnabled, db.settings.voiceEnabled]);

  // Rest countdown timer + per-exercise rest tracking + rest-complete marker
  useEffect(() => {
    if (paused || completionReport || restRemaining <= 0) {
      if (restRemaining <= 0) restWarnedRef.current = false;
      return;
    }
    const id = window.setInterval(() => {
      setTotalRestSec((t) => t + 1);
      const curExId = exercisesList[Math.min(activeIdx, Math.max(0, exercisesList.length - 1))]?.exerciseId;
      if (curExId) {
        setActualRestByEx((prev) => ({ ...prev, [curExId]: (prev[curExId] || 0) + 1 }));
      }
      setRestRemaining((prev) => {
        if (prev === 4 && !restWarnedRef.current) {
          restWarnedRef.current = true;
          playSound('rest_tick', db.settings.soundEnabled);
        }
        if (prev <= 1) {
          playSound('rest_complete', db.settings.soundEnabled);
          triggerHaptic([90, 50, 90], db.settings.vibrationEnabled);
          speakCue('Rest complete. Next set ready.', db.settings.voiceEnabled);
          setRestEndedAtSec((cur) => cur ?? elapsedSec);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [paused, completionReport, restRemaining, db.settings.soundEnabled, db.settings.vibrationEnabled, db.settings.voiceEnabled, exercisesList, activeIdx, elapsedSec]);

  // Smart Next Exercise short preparation countdown (NEVER rushes/auto-advances in Beginner Mode!)
  useEffect(() => {
    if (paused || completionReport || !nextTransition) return;
    if (nextTransition.countdownSec <= 0) {
      if (beginnerMode) return;
      setActiveIdx(nextTransition.nextIdx);
      setRestRemaining(nextTransition.recommendedRestSec);
      setRestReason(nextTransition.restReason);
      setNextTransition(null);
      return;
    }
    const id = window.setInterval(() => {
      setNextTransition((prev) =>
        prev ? { ...prev, countdownSec: Math.max(0, prev.countdownSec - 1) } : null
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [paused, completionReport, nextTransition, beginnerMode]);

  const safeIdx = Math.min(activeIdx, Math.max(0, exercisesList.length - 1));
  const currentRx: AdaptiveExercisePrescription | undefined = exercisesList[safeIdx];
  const currentExerciseMeta = currentRx ? getExerciseById(currentRx.exerciseId) : undefined;
  const currentSets = currentRx ? setsByEx[currentRx.exerciseId] || [] : [];
  const activeSetIdx = currentSets.findIndex((s) => !s.completed);
  const completedSetsCount = currentSets.filter((s) => s.completed).length;
  const remainingSetsCount = Math.max(0, currentSets.length - completedSetsCount);
  const currentStatus: ExerciseCompletionStatus = currentRx
    ? completionStatuses[currentRx.exerciseId] || 'PENDING'
    : 'PENDING';

  const completedExercisesCount = useMemo(
    () => exercisesList.filter((rx) => completionStatuses[rx.exerciseId] === 'COMPLETED').length,
    [exercisesList, completionStatuses]
  );
  const skippedExercisesCount = useMemo(
    () => exercisesList.filter((rx) => completionStatuses[rx.exerciseId] === 'SKIPPED').length,
    [exercisesList, completionStatuses]
  );
  const totalCompletedAll = useMemo(
    () =>
      Object.values(setsByEx).reduce(
        (sum, arr) => sum + arr.filter((st) => st.completed).length,
        0
      ),
    [setsByEx]
  );

  const liveCalorieEst = useMemo(() => {
    const durMin = Math.max(0.5, elapsedSec / 60);
    const restMin = Math.min(durMin * 0.75, totalRestSec / 60);
    return estimateExerciseCalories({
      exerciseOrId: exercisesList[safeIdx]?.exerciseName || 'bench_press',
      bodyWeightKg: db.profile.currentWeightKg,
      durationMinutes: durMin,
      restMinutes: restMin,
      intensityRpe: 7.5,
    });
  }, [elapsedSec, totalRestSec, exercisesList, safeIdx, db.profile.currentWeightKg]);

  const pushAlert = useCallback(
    (kind: WorkoutMonitoringAlert['kind'], title: string, message: string, severity: WorkoutMonitoringAlert['severity']) => {
      setMonitoringAlerts((prev) => [buildMonitoringAlert(kind, title, message, severity), ...prev].slice(0, 12));
    },
    []
  );

  // Clean up motion sensor whenever leaving motion mode or unmounting
  useEffect(() => {
    if (monitoringMethod !== 'motion_sensor' && motionControllerRef.current) {
      motionControllerRef.current.stop();
      motionControllerRef.current = null;
      setMotionSnap((s) => ({ ...s, running: false }));
    }
    return () => {
      motionControllerRef.current?.stop();
      motionControllerRef.current = null;
    };
  }, [monitoringMethod]);

  // Track active exercise duration + detect rest overruns & unexpected inactivity (asks, never assumes stopped!)
  useEffect(() => {
    if (paused || completionReport || !currentRx) return;
    const exId = currentRx.exerciseId;
    setStartedAtByEx((prev) => (prev[exId] ? prev : { ...prev, [exId]: new Date().toISOString() }));
    const id = window.setInterval(() => {
      setDurationByEx((prev) => ({ ...prev, [exId]: (prev[exId] || 0) + 1 }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [paused, completionReport, currentRx]);

  useEffect(() => {
    if (paused || completionReport || !currentRx || restRemaining > 0) return;
    const exId = currentRx.exerciseId;
    // Rest overrun check: 45s after planned rest ended with no set logged
    if (restEndedAtSec !== null && elapsedSec - restEndedAtSec === 45) {
      setRestOverrunByEx((prev) => ({ ...prev, [exId]: (prev[exId] || 0) + 1 }));
      pushAlert(
        'rest_overrun',
        'Rest Time Exceeded',
        `Planned rest for ${currentRx.exerciseName} ended 45s ago. Ready for your next set?`,
        'warning'
      );
    }
    // Unexpected long inactivity check (3 minutes without logging a set while unpaused)
    if (!showInactivityPrompt && elapsedSec - lastActivitySec >= 180) {
      setShowInactivityPrompt(true);
      setInactivityPromptsByEx((prev) => ({ ...prev, [exId]: (prev[exId] || 0) + 1 }));
      pushAlert(
        'inactivity_check',
        'Still Working Out?',
        `No set logged for 3 minutes on ${currentRx.exerciseName}. Are you resting, paused, or finished?`,
        'info'
      );
    }
  }, [elapsedSec, paused, completionReport, currentRx, restRemaining, restEndedAtSec, lastActivitySec, showInactivityPrompt, pushAlert]);

  // Real-time monitoring records & compliance score (updated dynamically from verified/recorded sets)
  const liveMonitoringRecords: ExerciseMonitoringRecord[] = useMemo(() => {
    return exercisesList.map((rx) => {
      const drafts = setsByEx[rx.exerciseId] || [];
      const completedDrafts = drafts.filter((s) => s.completed);
      const manualReps = completedDrafts.reduce((sum, s) => sum + Math.max(0, s.reps || 0), 0);
      const autoDetected = autoDetectedByEx[rx.exerciseId] || 0;
      const confirmedAuto = confirmedAutoByEx[rx.exerciseId] || 0;
      const pendingAuto = Math.max(0, autoDetected - confirmedAuto);
      const plannedReps = Math.max(1, rx.sets * Math.max(1, rx.targetRepsMin));
      const compStatus = completionStatuses[rx.exerciseId] || 'PENDING';
      const status = deriveVerificationStatus({
        completionStatus: compStatus,
        completedSets: completedDrafts.length,
        requiredSets: rx.sets,
        pendingAutoDetectedReps: pendingAuto,
        started: Boolean(startedAtByEx[rx.exerciseId]),
      });
      const source = deriveSource(manualReps, confirmedAuto, monitoringMethod);
      return {
        exerciseId: rx.exerciseId,
        exerciseName: rx.exerciseName,
        plannedSets: rx.sets,
        completedSets: completedDrafts.length,
        plannedReps,
        manualReps,
        autoDetectedReps: autoDetected,
        confirmedAutoReps: confirmedAuto,
        startedAt: startedAtByEx[rx.exerciseId],
        durationSec: durationByEx[rx.exerciseId] || 0,
        plannedRestSec: rx.restSec,
        actualRestSec: actualRestByEx[rx.exerciseId] || 0,
        restOverrunCount: restOverrunByEx[rx.exerciseId] || 0,
        inactivityPrompts: inactivityPromptsByEx[rx.exerciseId] || 0,
        followedSequence: !outOfSequenceByEx[rx.exerciseId],
        status,
        source,
        postureNotes: postureNotesByEx[rx.exerciseId],
      };
    });
  }, [
    exercisesList,
    setsByEx,
    autoDetectedByEx,
    confirmedAutoByEx,
    completionStatuses,
    startedAtByEx,
    durationByEx,
    actualRestByEx,
    restOverrunByEx,
    inactivityPromptsByEx,
    outOfSequenceByEx,
    postureNotesByEx,
    monitoringMethod,
  ]);

  const liveCompliance = useMemo(
    () => calculateComplianceScore(liveMonitoringRecords),
    [liveMonitoringRecords]
  );

  const handleToggleMotionSensor = async () => {
    setMotionError(null);
    if (!currentRx) return;
    if (motionControllerRef.current) {
      motionControllerRef.current.stop();
      motionControllerRef.current = null;
      setMotionSnap((s) => ({ ...s, running: false }));
      return;
    }
    const support = getMotionSupportState();
    if (support === 'unsupported') {
      setMotionError('Motion sensors are not supported on this device/browser. Use Manual or opt-in Camera mode.');
      return;
    }
    if (support === 'permission_required') {
      const ok = await requestMotionPermission();
      if (!ok) {
        setMotionError('Motion sensor permission denied. Manual tracking continues normally.');
        return;
      }
    }
    setMethodsUsed((prev) => (prev.includes('motion_sensor') ? prev : [...prev, 'motion_sensor']));
    motionControllerRef.current = startMotionSensorMonitor(currentRx.exerciseName, (snap) => {
      setMotionSnap(snap);
      setAutoDetectedByEx((prev) => ({
        ...prev,
        [currentRx.exerciseId]: snap.candidateReps,
      }));
    });
  };

  const handleConfirmAutoReps = (exRx: AdaptiveExercisePrescription, reps: number, notes?: string[]) => {
    if (reps <= 0) return;
    setConfirmedAutoByEx((prev) => ({
      ...prev,
      [exRx.exerciseId]: Math.max(prev[exRx.exerciseId] || 0, reps),
    }));
    if (notes && notes.length > 0) {
      setPostureNotesByEx((prev) => ({ ...prev, [exRx.exerciseId]: notes }));
    }
    // Pre-fill the next incomplete set's reps with the explicitly confirmed count (does NOT skip user verification!)
    const targetIdx = (setsByEx[exRx.exerciseId] || []).findIndex((s) => !s.completed);
    if (targetIdx >= 0) {
      updateSetField(exRx.exerciseId, targetIdx, { reps });
    }
    setLastActivitySec(elapsedSec);
    setShowInactivityPrompt(false);
    toast(`Confirmed ${reps} detected reps for ${exRx.exerciseName}. Tap complete set when ready.`, 'success');
  };

  // Helper to persist full draft immediately (zero data loss on close/background)
  const persistDraftNow = useCallback(
    (overrides?: {
      nextIdx?: number;
      nextPaused?: boolean;
      nextSkipped?: Record<string, boolean>;
      nextStatuses?: Record<string, ExerciseCompletionStatus>;
      nextSets?: Record<string, SetFeedbackDraft[]>;
    }) => {
      if (completionReport) return;
      saveActiveWorkoutDraft({
        workoutDate: liveWorkout.date,
        workoutTitle: liveWorkout.title,
        programId: liveWorkout.programId,
        startedAt,
        lastSavedAt: new Date().toISOString(),
        elapsedSec,
        paused: overrides?.nextPaused ?? paused,
        activeIdx: overrides?.nextIdx ?? safeIdx,
        totalRestSecAccumulated: totalRestSec,
        skippedIds: overrides?.nextSkipped ?? skippedIds,
        completionStatuses: overrides?.nextStatuses ?? completionStatuses,
        customWorkoutDayId: customWorkoutDayId || resumeDraft?.customWorkoutDayId,
        customWorkout: liveWorkout,
        setsByEx: overrides?.nextSets ?? setsByEx,
        liveEstimatedCalories: liveCalorieEst.calories,
      });
    },
    [
      completionReport,
      saveActiveWorkoutDraft,
      liveWorkout,
      startedAt,
      elapsedSec,
      paused,
      safeIdx,
      totalRestSec,
      skippedIds,
      completionStatuses,
      customWorkoutDayId,
      resumeDraft?.customWorkoutDayId,
      setsByEx,
      liveCalorieEst.calories,
    ]
  );

  // Auto-save every 5 seconds while running and on pagehide/visibilitychange
  useEffect(() => {
    if (completionReport) return;
    if (elapsedSec > 0 && elapsedSec % 5 === 0) {
      persistDraftNow();
    }
  }, [elapsedSec, completionReport, persistDraftNow]);

  useEffect(() => {
    const onHide = () => persistDraftNow();
    window.addEventListener('pagehide', onHide);
    const onVis = () => {
      if (document.visibilityState === 'hidden') persistDraftNow();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [persistDraftNow]);

  const updateSetField = (
    exId: string,
    setIndex: number,
    patch: Partial<SetFeedbackDraft>
  ) => {
    setSetsByEx((prev) => {
      const next = {
        ...prev,
        [exId]: (prev[exId] || []).map((st, idx) =>
          idx === setIndex ? { ...st, ...patch } : st
        ),
      };
      return next;
    });
  };

  const applyRecommendedWeightToRemaining = (exId: string, weightKg: number) => {
    setSetsByEx((prev) => ({
      ...prev,
      [exId]: (prev[exId] || []).map((st) =>
        st.completed ? st : { ...st, weightKg: Math.max(0, Math.round(weightKg * 2) / 2) }
      ),
    }));
  };

  const completeSet = (exRx: AdaptiveExercisePrescription, setIndex: number) => {
    const existingList = setsByEx[exRx.exerciseId] || [];
    const draft = existingList[setIndex];
    if (!draft) return;

    const nowCompleted = !draft.completed;
    const nextList = existingList.map((st, idx) =>
      idx === setIndex
        ? { ...st, completed: nowCompleted, loggedAt: nowCompleted ? new Date().toISOString() : undefined }
        : st
    );
    const nextSets = { ...setsByEx, [exRx.exerciseId]: nextList };
    setSetsByEx(nextSets);

    // Update explicit completion status: ONLY mark COMPLETED once ALL required sets are checked off.
    const doneCount = nextList.filter((s) => s.completed).length;
    const requiredCount = Math.max(1, exRx.sets);
    const nextStatus: ExerciseCompletionStatus =
      doneCount >= requiredCount ? 'COMPLETED' : doneCount > 0 ? 'IN_PROGRESS' : 'PENDING';

    const nextSkipped = { ...skippedIds };
    if (doneCount > 0 && nextSkipped[exRx.exerciseId]) {
      delete nextSkipped[exRx.exerciseId];
      setSkippedIds(nextSkipped);
    }

    const nextStatuses = { ...completionStatuses, [exRx.exerciseId]: nextStatus };
    setCompletionStatuses(nextStatuses);

    // Persist immediately so closing the app never loses a completed set
    persistDraftNow({ nextSets, nextStatuses, nextSkipped });

    if (nowCompleted) {
      setLastActivitySec(elapsedSec);
      setRestEndedAtSec(null);
      setShowInactivityPrompt(false);
      playSound('set_complete', db.settings.soundEnabled);
      triggerHaptic(draft.painReported ? [120, 60, 120] : [45], db.settings.vibrationEnabled);

      const avgRpe =
        nextList.filter((s) => s.completed).reduce((s, d) => s + d.rpe, 0) / Math.max(1, doneCount);
      const anyPain = nextList.some((s) => s.completed && s.painReported);
      const recScore = subMuscleMap[exRx.primaryMuscle as keyof typeof subMuscleMap]?.recoveryScore;
      const adaptiveRest = computeAdaptiveRestRecommendation(
        exRx.sequenceStage || 'secondary_compound',
        exRx.restSec,
        { avgRpe, painReported: anyPain, recoveryScore: recScore }
      );
      const effectiveRestSec = beginnerMode
        ? getBeginnerRestRecommendation(adaptiveRest.restSec)
        : adaptiveRest.restSec;
      const effectiveRestReason = beginnerMode
        ? `${adaptiveRest.reason} · +calm beginner recovery`
        : adaptiveRest.reason;

      if (draft.painReported) {
        toast('Pain reported — progression stopped. Lower weight, rest longer, or swap safely.', 'warning');
      }

      if (nextStatus === 'COMPLETED') {
        // Completed all required sets for this exercise!
        const nextIdx = exercisesList.findIndex(
          (e, i) => i > safeIdx && nextStatuses[e.exerciseId] !== 'COMPLETED' && nextStatuses[e.exerciseId] !== 'SKIPPED'
        );
        if (nextIdx >= 0) {
          const nextEx = exercisesList[nextIdx];
          const nextRest = computeAdaptiveRestRecommendation(
            nextEx.sequenceStage || 'secondary_compound',
            nextEx.restSec,
            {
              painReported: anyPain,
              recoveryScore: subMuscleMap[nextEx.primaryMuscle as keyof typeof subMuscleMap]?.recoveryScore,
            }
          );
          const nextEffectiveRest = beginnerMode
            ? getBeginnerRestRecommendation(nextRest.restSec)
            : nextRest.restSec;
          const nextEffectiveReason = beginnerMode
            ? `${nextRest.reason} · +calm beginner recovery`
            : nextRest.reason;
          playSound('achievement', db.settings.soundEnabled);
          speakCue(`Completed ${exRx.exerciseName}. Next up: ${nextEx.exerciseName}.`, db.settings.voiceEnabled);
          setNextTransition({
            nextIdx,
            countdownSec: beginnerMode ? 15 : 10,
            recommendedRestSec: nextEffectiveRest,
            restReason: nextEffectiveReason,
          });
        } else {
          toast(`Completed ${exRx.exerciseName}! Tap Finish when ready.`, 'success');
        }
      } else {
        setRestRemaining(effectiveRestSec);
        setRestReason(effectiveRestReason);
      }
    }
  };

  const addExtraSet = (exRx: AdaptiveExercisePrescription) => {
    setSetsByEx((prev) => {
      const existing = prev[exRx.exerciseId] || [];
      const last = existing[existing.length - 1];
      return {
        ...prev,
        [exRx.exerciseId]: [
          ...existing,
          {
            weightKg: last?.weightKg ?? exRx.recommendedWeightKg,
            reps: last?.reps ?? Math.max(1, exRx.targetRepsMax),
            rpe: last?.rpe ?? 8,
            techniqueClean: true,
            painReported: false,
            completed: false,
          },
        ],
      };
    });
  };

  const handleRequestNext = () => {
    if (!currentRx) return;
    if (safeIdx >= exercisesList.length - 1) {
      finishWorkout();
      return;
    }
    const done = currentSets.filter((s) => s.completed).length;
    const isCompleteOrSkipped =
      currentStatus === 'COMPLETED' || currentStatus === 'SKIPPED' || done >= currentRx.sets;
    if (!isCompleteOrSkipped) {
      setSkipPrompt({ targetNextIdx: safeIdx + 1, mode: 'next_incomplete' });
      return;
    }
    const nextIdx = safeIdx + 1;
    setActiveIdx(nextIdx);
    persistDraftNow({ nextIdx });
  };

  const handleRequestSkip = () => {
    if (!currentRx) return;
    if (currentStatus === 'SKIPPED') {
      // Unskipping is safe without confirmation
      const nextSkipped = { ...skippedIds };
      delete nextSkipped[currentRx.exerciseId];
      const done = currentSets.filter((s) => s.completed).length;
      const nextStatus: ExerciseCompletionStatus =
        done >= currentRx.sets ? 'COMPLETED' : done > 0 ? 'IN_PROGRESS' : 'PENDING';
      const nextStatuses = { ...completionStatuses, [currentRx.exerciseId]: nextStatus };
      setSkippedIds(nextSkipped);
      setCompletionStatuses(nextStatuses);
      persistDraftNow({ nextSkipped, nextStatuses });
      toast(`Restored ${currentRx.exerciseName} to active queue`);
      return;
    }
    setSkipPrompt({
      targetNextIdx: safeIdx < exercisesList.length - 1 ? safeIdx + 1 : null,
      mode: 'skip_button',
    });
  };

  const confirmSkipCurrent = () => {
    if (!currentRx) return;
    const nextSkipped = { ...skippedIds, [currentRx.exerciseId]: true };
    const nextStatuses: Record<string, ExerciseCompletionStatus> = {
      ...completionStatuses,
      [currentRx.exerciseId]: 'SKIPPED',
    };
    const nextIdx =
      skipPrompt?.targetNextIdx !== null && skipPrompt?.targetNextIdx !== undefined
        ? skipPrompt.targetNextIdx
        : safeIdx;
    setSkippedIds(nextSkipped);
    setCompletionStatuses(nextStatuses);
    setActiveIdx(nextIdx);
    setSkipPrompt(null);
    persistDraftNow({ nextSkipped, nextStatuses, nextIdx });
    toast(`Marked "${currentRx.exerciseName}" as SKIPPED`, 'warning');
  };

  const keepPartialAndAdvance = () => {
    if (!currentRx) return;
    const done = currentSets.filter((s) => s.completed).length;
    const nextStatus: ExerciseCompletionStatus = done > 0 ? 'IN_PROGRESS' : 'PENDING';
    const nextStatuses: Record<string, ExerciseCompletionStatus> = {
      ...completionStatuses,
      [currentRx.exerciseId]: nextStatus,
    };
    const nextIdx =
      skipPrompt?.targetNextIdx !== null && skipPrompt?.targetNextIdx !== undefined
        ? skipPrompt.targetNextIdx
        : Math.min(exercisesList.length - 1, safeIdx + 1);
    setCompletionStatuses(nextStatuses);
    setActiveIdx(nextIdx);
    setSkipPrompt(null);
    persistDraftNow({ nextStatuses, nextIdx });
  };

  const handleReplaceExercise = (newEx: Exercise, reason: string, remember: boolean) => {
    if (!swapTargetEx) return;
    if (customWorkoutDayId || localWorkout.id.startsWith('seq_')) {
      // Update local custom sequence in-place while keeping its stage
      setLocalWorkout((prev) => ({
        ...prev,
        exercises: prev.exercises.map((item) =>
          item.exerciseId === swapTargetEx.id
            ? {
                ...item,
                exerciseId: newEx.id,
                exerciseName: newEx.name,
                primaryMuscle: newEx.primaryMuscle,
                secondaryMuscles: newEx.secondaryMuscles,
                equipment: newEx.equipment,
                replacedFromName: swapTargetEx.name,
                preStartCues: newEx.execution.slice(0, 3),
                progressionReason: `Replaced ${swapTargetEx.name}: ${reason}`,
              }
            : item
        ),
      }));
      toast(`Replaced ${swapTargetEx.name} with ${newEx.name}`, 'success');
    } else {
      replaceAdaptiveExercise(liveWorkout.date, swapTargetEx.id, newEx.id, reason, remember);
    }
    setSwapTargetEx(null);
  };

  const finishWorkout = () => {
    const finishedAt = new Date().toISOString();
    const today = todayISO();
    const loggedExercises: LoggedExercise[] = [];
    let totalVolumeKg = 0;
    let totalSets = 0;
    const prsAchieved: WorkoutSession['prsAchieved'] = [];

    for (const rx of exercisesList) {
      if (completionStatuses[rx.exerciseId] === 'SKIPPED' || skippedIds[rx.exerciseId]) continue;
      const drafts = (setsByEx[rx.exerciseId] || []).filter((s) => s.completed);
      if (drafts.length === 0) continue;

      const completedSets: CompletedSet[] = drafts.map((d, i) => {
        totalVolumeKg += (d.weightKg || 0) * (d.reps || 0);
        totalSets += 1;
        return {
          id: `st_${Date.now()}_${rx.exerciseId}_${i}`,
          setNumber: i + 1,
          weightKg: d.weightKg,
          reps: d.reps,
          rir: Math.max(0, Math.min(5, Math.round(10 - d.rpe))),
          completed: true,
          timestamp: d.loggedAt || finishedAt,
        };
      });

      const anyPain = drafts.some((d) => d.painReported);
      const allClean = drafts.every((d) => d.techniqueClean);
      const avgRpe = drafts.reduce((sum, d) => sum + d.rpe, 0) / drafts.length;
      const difficultyRating = Math.min(5, Math.max(1, Math.round(avgRpe - 5))) as 1 | 2 | 3 | 4 | 5;

      const priorBest1RM = db.workoutSessions.reduce((best, s) => {
        const match = s.exercises.find((e) => e.exerciseId === rx.exerciseId);
        if (!match) return best;
        const mBest = Math.max(
          0,
          ...match.sets
            .filter((st) => st.completed && !st.isWarmup && st.weightKg > 0 && st.reps > 0)
            .map((st) => estimate1RM(st.weightKg, st.reps))
        );
        return Math.max(best, mBest);
      }, 0);

      const todayBest1RM = Math.max(
        0,
        ...completedSets
          .filter((st) => st.weightKg > 0 && st.reps > 0)
          .map((st) => estimate1RM(st.weightKg, st.reps))
      );

      if (priorBest1RM > 0 && todayBest1RM > priorBest1RM + 0.5) {
        prsAchieved.push({
          exerciseId: rx.exerciseId,
          exerciseName: rx.exerciseName,
          metric: 'Est. 1RM',
          value: Math.round(todayBest1RM * 10) / 10,
        });
      }

      loggedExercises.push({
        exerciseId: rx.exerciseId,
        sets: completedSets,
        painReported: anyPain,
        recoveryRating: anyPain ? 'poor' : 'good',
      });

      // Only record progression feedback for exercises that actually had logged sets (never SKIPPED)
      if (rx.sequenceStage !== 'warmup' && rx.sequenceStage !== 'cooldown') {
        const topWeight = Math.max(...drafts.map((d) => d.weightKg));
        const minReps = Math.min(...drafts.map((d) => d.reps));
        recordExerciseFeedback({
          date: today,
          exerciseId: rx.exerciseId,
          exerciseName: rx.exerciseName,
          prescribedWeightKg: rx.recommendedWeightKg,
          actualWeightKg: topWeight,
          prescribedReps: rx.repRange,
          completedReps: minReps,
          completedSets: drafts.length,
          difficultyRating,
          techniqueClean: allClean,
          painReported: anyPain,
          recoveryRating: anyPain ? 'poor' : 'good',
        });
      }
    }

    if (loggedExercises.length === 0) {
      toast('Complete at least one set before finishing the workout', 'warning');
      return;
    }

    const report = buildWorkoutCompletionReport({
      workoutTitle: liveWorkout.title,
      exercises: exercisesList,
      setsByEx,
      completionStatuses,
      durationSec: Math.max(60, elapsedSec),
      estimatedCalories: liveCalorieEst.calories,
      calorieFormulaNote: liveCalorieEst.formulaNote,
      priorSessions: db.workoutSessions,
      prsAchieved,
    });

    const completeAlert = buildMonitoringAlert(
      'workout_completed',
      'Workout Completed',
      `Logged ${totalSets} verified sets across ${loggedExercises.length} exercises.`,
      'success'
    );
    const monitoringRecord = buildWorkoutMonitoringRecord({
      exercises: exercisesList,
      records: liveMonitoringRecords,
      activeMethodsUsed: methodsUsed,
      alertsTriggered: [completeAlert, ...monitoringAlerts].slice(0, 15),
      priorSessions: db.workoutSessions,
      durationSec: Math.max(60, elapsedSec),
      totalRestSec,
      bodyWeightKg: db.profile.currentWeightKg,
      anyPainReported: loggedExercises.some((e) => e.painReported),
    });

    const sessionId = `ws_bg_${Date.now()}`;
    const session: WorkoutSession = {
      id: sessionId,
      programId: `body_garage_${liveWorkout.programId}`,
      title: `Muscle Mania: ${liveWorkout.title}`,
      startedAt,
      finishedAt,
      durationSec: Math.max(60, elapsedSec),
      totalVolumeKg: Math.round(totalVolumeKg),
      totalSets,
      exercises: loggedExercises,
      prsAchieved,
      overallRecovery: loggedExercises.some((e) => e.painReported) ? 'poor' : 'good',
      hypertrophyModeUsed: liveWorkout.programId === 'muscle_building' || liveWorkout.programId === 'aesthetic',
      monitoring: monitoringRecord,
    };

    motionControllerRef.current?.stop();
    addWorkoutSession(session);
    if (!customWorkoutDayId && !localWorkout.id.startsWith('seq_')) {
      markAdaptiveDayCompleted(liveWorkout.date, sessionId);
    }
    clearActiveWorkoutDraft();
    playSound(prsAchieved.length > 0 ? 'achievement' : 'workout_finish', db.settings.soundEnabled);
    setCompletionMonitoring(monitoringRecord);
    setCompletionReport(report);
  };

  // Show Workout Completion Report once session is saved
  if (completionReport) {
    return (
      <WorkoutCompletionReport
        report={completionReport}
        monitoring={completionMonitoring || undefined}
        units={db.settings.units}
        onViewAnalytics={onFinished}
        onBackToPlan={onExit}
      />
    );
  }

  if (!currentRx) return null;

  const stageMeta = getStageMeta(currentRx.sequenceStage);
  const painInCurrent = currentSets.some((s) => s.painReported);
  const nextUpEx = nextTransition ? exercisesList[nextTransition.nextIdx] : undefined;
  const nextUpStageMeta = nextUpEx ? getStageMeta(nextUpEx.sequenceStage) : null;
  const setProgressPct =
    currentSets.length > 0 ? Math.round((completedSetsCount / currentSets.length) * 100) : 0;
  const beginnerGuideProfile = currentExerciseMeta
    ? buildBeginnerCoachingProfile(currentExerciseMeta)
    : null;
  const displayRestSec = beginnerMode
    ? getBeginnerRestRecommendation(currentRx.restSec)
    : currentRx.restSec;

  return (
    <div className="max-w-2xl mx-auto space-y-4 pb-12">
      {/* STICKY TOP BAR (Minimal, thumb-friendly for one-handed use) */}
      <div className="sticky top-0 z-20 -mx-1 px-3 py-2.5 rounded-2xl bg-white/95 dark:bg-[#13161B]/95 backdrop-blur border border-[#E2E5EA] dark:border-[#222730] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => {
              persistDraftNow();
              onExit();
            }}
            aria-label="Save and exit live workout"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center shrink-0 hover:bg-slate-100 dark:hover:bg-[#1C2027]"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              Step {safeIdx + 1} of {exercisesList.length} · {completedExercisesCount} done
              {skippedExercisesCount > 0 ? ` · ${skippedExercisesCount} skipped` : ''}
            </p>
            <h2 className="text-sm font-bold text-[#111318] dark:text-white truncate">
              {liveWorkout.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono-num text-xs font-bold px-2.5 py-2 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] text-[#111318] dark:text-white">
            {formatDuration(elapsedSec)}
          </span>
          <button
            onClick={() => {
              const nextP = !paused;
              setPaused(nextP);
              persistDraftNow({ nextPaused: nextP });
            }}
            aria-label={paused ? 'Resume workout' : 'Pause workout'}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center"
          >
            {paused ? <Play className="w-4 h-4 text-emerald-500" /> : <Pause className="w-4 h-4 text-orange-500" />}
          </button>
          <button
            onClick={finishWorkout}
            className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap"
          >
            Finish ({totalCompletedAll})
          </button>
        </div>
      </div>

      {/* SMART PAUSE NOTICE */}
      {paused && (
        <div className="rounded-2xl bg-amber-500/12 border border-amber-500/40 p-3.5 flex items-center justify-between gap-3 text-xs">
          <span className="font-bold text-amber-800 dark:text-amber-300">
            Workout Paused — progress saved automatically.
          </span>
          <button
            onClick={() => {
              setPaused(false);
              setLastActivitySec(elapsedSec);
              persistDraftNow({ nextPaused: false });
            }}
            className="min-h-[40px] px-4 rounded-xl bg-orange-600 text-white font-bold"
          >
            Resume
          </button>
        </div>
      )}

      {/* UNEXPECTED INACTIVITY CONFIRMATION (Never assumes user stopped!) */}
      {showInactivityPrompt && !paused && (
        <div className="rounded-2xl bg-sky-500/12 border border-sky-500/40 p-4 space-y-2.5 text-xs">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#111318] dark:text-white">
                Checking in — are you still resting, paused, or finished?
              </p>
              <p className="text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                No set logged for 3 minutes on {currentRx.exerciseName}. We never stop your workout automatically.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setShowInactivityPrompt(false);
                setLastActivitySec(elapsedSec);
              }}
              className="min-h-[36px] px-3 rounded-lg bg-sky-600 text-white font-bold"
            >
              Still Resting
            </button>
            <button
              onClick={() => {
                setShowInactivityPrompt(false);
                setPaused(true);
                persistDraftNow({ nextPaused: true });
              }}
              className="min-h-[36px] px-3 rounded-lg bg-amber-600 text-white font-bold"
            >
              Pause Workout
            </button>
            <button
              onClick={() => {
                setShowInactivityPrompt(false);
                setLastActivitySec(elapsedSec);
              }}
              className="min-h-[36px] px-3 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] font-semibold"
            >
              Logging Set Now
            </button>
            <button
              onClick={finishWorkout}
              className="min-h-[36px] px-3 rounded-lg bg-emerald-600 text-white font-bold"
            >
              End &amp; Save
            </button>
          </div>
        </div>
      )}

      {/* AI WORKOUT MONITORING BAR: Compliance + Method Switcher */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span className="font-bold text-[#111318] dark:text-white">
              Live Monitoring · Compliance{' '}
              <span className="font-mono-num text-orange-600 dark:text-orange-400">
                {liveCompliance.total}%
              </span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold">
            <button
              onClick={() => setSopBeginnerMode(!beginnerMode)}
              aria-pressed={beginnerMode}
              className={`min-h-[28px] px-2.5 rounded-full border flex items-center gap-1 font-bold transition-colors ${
                beginnerMode
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-[#F5F6F8] dark:bg-[#171B22] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#262C36] hover:border-emerald-500/45'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              Beginner Mode {beginnerMode ? 'ON' : 'OFF'}
            </button>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" />{liveMonitoringRecords.filter((r) => r.status === 'completed').length}</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500" />{liveMonitoringRecords.filter((r) => r.status === 'in_progress' || r.status === 'needs_confirmation').length}</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" />{liveMonitoringRecords.filter((r) => r.status === 'skipped' || r.status === 'missed').length}</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#949BA6]" />{liveMonitoringRecords.filter((r) => r.status === 'not_started').length}</span>
          </div>
        </div>

        <div className="h-2 rounded-full bg-[#EBECEF] dark:bg-[#1F242D] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              liveCompliance.total >= 80
                ? 'bg-emerald-500'
                : liveCompliance.total >= 50
                ? 'bg-amber-500'
                : 'bg-orange-600'
            }`}
            style={{ width: `${Math.max(4, liveCompliance.total)}%` }}
          />
        </div>

        {/* Monitoring Method Selector */}
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'manual', label: 'Manual', icon: CheckCircle2 },
              { id: 'motion_sensor', label: 'Motion Sensor', icon: Smartphone },
              { id: 'camera_pose', label: 'Camera (Opt-in)', icon: Camera },
            ] as { id: MonitoringMethod; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((m) => {
            const Icon = m.icon;
            const active = monitoringMethod === m.id;
            return (
              <button
                key={m.id}
                onClick={() => {
                  setMonitoringMethod(m.id);
                  if (m.id === 'camera_pose') {
                    setMethodsUsed((prev) => (prev.includes('camera_pose') ? prev : [...prev, 'camera_pose']));
                  }
                }}
                className={`min-h-[36px] px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-colors ${
                  active
                    ? 'bg-orange-600/12 border-orange-500 text-orange-700 dark:text-orange-300'
                    : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Motion Sensor Live Panel */}
        {monitoringMethod === 'motion_sensor' && (
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-orange-500" />
                  Phone Motion Sensor ({isExerciseMotionSupported(currentRx.exerciseName) ? 'Cyclic Pattern' : 'Low Reliability'})
                </p>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                  Auto-detected reps are estimates only and never auto-complete a set.
                </p>
              </div>
              <button
                onClick={handleToggleMotionSensor}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-bold ${
                  motionSnap.running ? 'bg-red-600 text-white' : 'bg-orange-600 text-white'
                }`}
              >
                {motionSnap.running ? 'Stop Sensor' : 'Start Sensor'}
              </button>
            </div>
            {motionSnap.running && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                <span>
                  Detected (Needs Confirm):{' '}
                  <strong className="font-mono-num text-amber-600 dark:text-amber-400">
                    {motionSnap.candidateReps} reps
                  </strong>{' '}
                  · confidence: {motionSnap.confidence} · accel: {motionSnap.signalMagnitude} m/s²
                </span>
                <button
                  onClick={() => handleConfirmAutoReps(currentRx, motionSnap.candidateReps)}
                  disabled={motionSnap.candidateReps <= 0}
                  className="min-h-[32px] px-3 rounded-lg bg-emerald-600 disabled:opacity-40 text-white font-bold"
                >
                  Confirm Reps
                </button>
              </div>
            )}
            {motionError && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">{motionError}</p>
            )}
          </div>
        )}

        {/* Opt-in Camera Pose/Motion Panel */}
        {monitoringMethod === 'camera_pose' && (
          <CameraPoseMonitor
            exerciseName={currentRx.exerciseName}
            onDetectedRepsChange={(reps, notes) => {
              setAutoDetectedByEx((prev) => ({ ...prev, [currentRx.exerciseId]: reps }));
              if (notes.length > 0) {
                setPostureNotesByEx((prev) => ({ ...prev, [currentRx.exerciseId]: notes }));
              }
            }}
            onConfirmReps={(reps, notes) => handleConfirmAutoReps(currentRx, reps, notes)}
          />
        )}

        {/* Recent Smart Monitoring Alerts */}
        {monitoringAlerts.length > 0 && (
          <div className="pt-2 border-t border-[#E2E5EA] dark:border-[#222730] space-y-1">
            {monitoringAlerts.slice(0, 2).map((al) => (
              <p
                key={al.id}
                className={`text-[11px] flex items-center gap-1.5 ${
                  al.severity === 'warning' || al.severity === 'danger'
                    ? 'text-amber-700 dark:text-amber-300'
                    : al.severity === 'success'
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-[#5A6270] dark:text-[#949BA6]'
                }`}
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span><strong>{al.title}:</strong> {al.message}</span>
              </p>
            ))}
          </div>
        )}
      </section>

      {/* SMART NEXT EXERCISE PREPARATION COUNTDOWN */}
      {nextTransition && nextUpEx && nextUpStageMeta && (
        <section className="rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-5 space-y-4 shadow-lg">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                Completed {currentRx.exerciseName} · Up Next
              </p>
              <h3 className="font-display text-2xl font-extrabold leading-tight">
                {nextUpEx.exerciseName}
              </h3>
              <span className="inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-white/20">
                {nextUpStageMeta.label}
              </span>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] uppercase tracking-wider text-emerald-100">
                {beginnerMode && nextTransition.countdownSec <= 0 ? 'No Rush' : 'Prep in'}
              </p>
              <p className="font-mono-num text-4xl font-extrabold">
                {beginnerMode && nextTransition.countdownSec <= 0 ? 'Ready' : `${nextTransition.countdownSec}s`}
              </p>
            </div>
          </div>
          {beginnerMode && nextTransition.countdownSec <= 0 && (
            <p className="text-xs font-semibold text-emerald-50 bg-white/15 rounded-xl px-3 py-2">
              Take all the time you need to breathe, grab water, and set up calmly. Tap <strong>Start Next</strong> only when you feel ready.
            </p>
          )}

          <div className="rounded-2xl bg-white/12 p-3.5 text-xs space-y-1">
            <p>
              <strong>Target muscles next:</strong>{' '}
              {[nextUpEx.primaryMuscle, ...nextUpEx.secondaryMuscles].join(', ')}
            </p>
            <p>
              <strong>Recommended rest:</strong> {nextTransition.recommendedRestSec}s ({nextTransition.restReason})
            </p>
            <p>
              <strong>Starting target:</strong> {nextUpEx.sets}×{nextUpEx.repRange}
              {nextUpEx.recommendedWeightKg > 0 ? ` @ ${formatWeight(nextUpEx.recommendedWeightKg, db.settings.units)}` : ' · Bodyweight'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() =>
                setNextTransition((p) => (p ? { ...p, countdownSec: p.countdownSec + 15 } : null))
              }
              className="min-h-[48px] rounded-xl bg-white/20 hover:bg-white/30 text-sm font-bold"
            >
              +15s Prep
            </button>
            <button
              onClick={() => {
                setActiveIdx(nextTransition.nextIdx);
                setRestRemaining(nextTransition.recommendedRestSec);
                setRestReason(nextTransition.restReason);
                setNextTransition(null);
              }}
              className="min-h-[48px] rounded-xl bg-white text-emerald-800 text-sm font-extrabold flex items-center justify-center gap-1.5"
            >
              Start Next <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* REST TIMER BANNER */}
      {restRemaining > 0 && !nextTransition && (
        <div className="rounded-2xl bg-orange-600 text-white p-4 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs opacity-90 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Rest Countdown {paused ? '(Paused)' : ''}
              </p>
              <p className="font-mono-num text-3xl font-extrabold">{formatDuration(restRemaining)}</p>
              {restReason && <p className="text-[11px] opacity-90 mt-0.5">{restReason}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setRestRemaining((r) => r + 15)}
                className="min-h-[46px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold"
              >
                +15s
              </button>
              <button
                onClick={() => setRestRemaining(0)}
                className="min-h-[46px] px-4 rounded-xl bg-white text-orange-700 text-xs font-extrabold flex items-center gap-1"
              >
                <SkipForward className="w-3.5 h-3.5" /> Ready
              </button>
            </div>
          </div>
          {beginnerMode && beginnerGuideProfile && (
            <p className="text-[11px] bg-white/15 rounded-xl px-3 py-2 leading-relaxed">
              <strong>Next set reminder:</strong> {beginnerGuideProfile.techniqueReminder} ·{' '}
              <em>Breathe steadily—no need to rush.</em>
            </p>
          )}
        </div>
      )}

      {/* REMAINING EXERCISES QUEUE TOGGLE */}
      <button
        onClick={() => setShowQueue((v) => !v)}
        className="w-full min-h-[44px] px-4 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] flex items-center justify-between text-xs font-bold text-[#111318] dark:text-white"
      >
        <span className="flex items-center gap-2">
          <ListChecks className="w-4 h-4 text-orange-500" />
          Workout Sequence ({completedExercisesCount}/{exercisesList.length} completed)
        </span>
        {showQueue ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {showQueue && (
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] divide-y divide-[#E2E5EA] dark:divide-[#222730] overflow-hidden">
          {exercisesList.map((ex, i) => {
            const status = completionStatuses[ex.exerciseId] || 'PENDING';
            const monRec = liveMonitoringRecords.find((r) => r.exerciseId === ex.exerciseId);
            const monVis = getMonitoringStatusVisual(monRec?.status || 'not_started');
            const done = (setsByEx[ex.exerciseId] || []).filter((s) => s.completed).length;
            const sMeta = getStageMeta(ex.sequenceStage);
            return (
              <button
                key={ex.exerciseId}
                onClick={() => {
                  const firstPendingIdx = exercisesList.findIndex(
                    (e) =>
                      completionStatuses[e.exerciseId] !== 'COMPLETED' &&
                      completionStatuses[e.exerciseId] !== 'SKIPPED'
                  );
                  if (firstPendingIdx >= 0 && i > firstPendingIdx) {
                    setOutOfSequenceByEx((prev) => ({ ...prev, [ex.exerciseId]: true }));
                    pushAlert(
                      'wrong_sequence',
                      'Out-of-Sequence Jump',
                      `Started ${ex.exerciseName} before ${exercisesList[firstPendingIdx].exerciseName}. Heavy compounds work best earlier.`,
                      'warning'
                    );
                  }
                  setActiveIdx(i);
                  setShowQueue(false);
                }}
                className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 text-xs transition-colors ${
                  i === safeIdx ? 'bg-orange-600/8' : 'hover:bg-[#F5F6F8] dark:hover:bg-[#1A1E26]'
                }`}
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${monVis.dotClass}`} />
                  <div className="min-w-0">
                    <p className="font-bold text-[#111318] dark:text-white truncate">
                      {i + 1}. {ex.exerciseName}
                    </p>
                    <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">
                      {sMeta.label} · {done}/{ex.sets} sets
                      {monRec && monRec.source !== 'none' ? ` · ${monRec.source.replace('_', ' ')}` : ''}
                    </p>
                  </div>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${monVis.badgeClass || statusBadgeClasses(status)}`}>
                  {monVis.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* PROMINENT CURRENT EXERCISE CARD */}
      <article className="rounded-3xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4 shadow-sm">
        {/* Stage Badge + Status + Title */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${stageMeta.badgeClass}`}>
              {stageMeta.shortLabel} · {stageMeta.label}
            </span>
            <span className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border ${statusBadgeClasses(currentStatus)}`}>
              {currentStatus}
            </span>
          </div>

          <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111318] dark:text-white tracking-tight leading-tight">
            {currentRx.exerciseName}
          </h3>

          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
            <strong className="text-[#111318] dark:text-white">Target:</strong>{' '}
            {currentRx.primaryMuscle}
            {currentRx.secondaryMuscles.length > 0 ? ` (+ ${currentRx.secondaryMuscles.join(', ')})` : ''} ·{' '}
            {currentRx.equipment}
          </p>
        </div>

        {/* Set Completion Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-[#111318] dark:text-white">
              Completed: {completedSetsCount} set{completedSetsCount === 1 ? '' : 's'}
            </span>
            <span className="text-orange-600 dark:text-orange-400">
              Remaining: {remainingSetsCount} set{remainingSetsCount === 1 ? '' : 's'}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[#EBECEF] dark:bg-[#1F242D] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                completedSetsCount >= currentSets.length && currentSets.length > 0
                  ? 'bg-emerald-500'
                  : 'bg-orange-600'
              }`}
              style={{ width: `${setProgressPct}%` }}
            />
          </div>
        </div>

        {/* Key Prescription Summary Grid */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2.5">
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Sets × Reps</p>
            <p className="font-mono-num text-sm font-extrabold text-[#111318] dark:text-white">
              {currentRx.sets}×{currentRx.repRange}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2.5">
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Recommended</p>
            <p className="font-mono-num text-sm font-extrabold text-orange-600 dark:text-orange-400">
              {currentRx.recommendedWeightKg > 0 ? formatWeight(currentRx.recommendedWeightKg, db.settings.units) : 'BW'}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2.5">
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">
              Rest Time {beginnerMode ? '(Calm)' : ''}
            </p>
            <p className="font-mono-num text-sm font-extrabold text-[#111318] dark:text-white">
              {displayRestSec}s
            </p>
          </div>
        </div>

        {/* Dedicated Beginner Coaching Card (calm pacing, breathing cue & Practice First) */}
        {beginnerMode && currentExerciseMeta && beginnerGuideProfile && (
          <div className="rounded-2xl bg-emerald-500/8 border border-emerald-500/35 p-3.5 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Beginner Coach · Take Your Time
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setShowBeginnerSlowDemo((v) => !v)}
                  className="min-h-[32px] px-2.5 rounded-lg border border-emerald-500/45 bg-white/80 dark:bg-[#13161B] text-emerald-800 dark:text-emerald-300 text-[11px] font-bold"
                >
                  {showBeginnerSlowDemo ? 'Hide Slow Demo' : 'Slow Demo 0.5×'}
                </button>
                <button
                  onClick={() => setShowPracticeModal(true)}
                  className="min-h-[32px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1"
                >
                  <Play className="w-3 h-3" /> Practice First
                </button>
              </div>
            </div>
            {showBeginnerSlowDemo && (
              <StickmanAnimator
                exercise={currentExerciseMeta}
                compact
                autoPlay
                showControls
                initialSpeed={0.5}
              />
            )}
            <p className="text-[11px] text-[#111318] dark:text-[#E5E9F0] flex items-start gap-1.5 leading-relaxed">
              <Wind className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
              <span><strong>Breathing:</strong> {beginnerGuideProfile.breathingSimple}</span>
            </p>
            <p className="text-[11px] text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">
              <strong className="text-[#111318] dark:text-white">Reminder:</strong> {beginnerGuideProfile.techniqueReminder}
            </p>
            <p className="text-[11px] text-[#5A6270] dark:text-[#C5CBD6]">
              <strong className="text-[#111318] dark:text-white">Starting load:</strong>{' '}
              {getBeginnerStartingWeightAdvice(currentExerciseMeta)} ·{' '}
              <strong className="text-[#111318] dark:text-white">Extra calm rest:</strong>{' '}
              {displayRestSec}s between sets
            </p>
          </div>
        )}

        {/* Workout Overall Progress & Remaining Counter */}
        <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] px-3 py-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
            <span className="text-[#111318] dark:text-white">
              Workout Progress:{' '}
              <strong className="font-mono-num text-orange-600 dark:text-orange-400">
                {exercisesList.length > 0 ? Math.round((completedExercisesCount / exercisesList.length) * 100) : 0}%
              </strong>
            </span>
            <span className="text-[#5A6270] dark:text-[#949BA6] font-mono-num">
              {completedExercisesCount} done · {Math.max(0, exercisesList.length - completedExercisesCount - skippedExercisesCount)} left
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[#E2E5EA] dark:bg-[#262C36] overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{
                width: `${exercisesList.length > 0 ? Math.round((completedExercisesCount / exercisesList.length) * 100) : 0}%`,
              }}
            />
          </div>
        </div>

        {/* Media Switcher: Trainer Video / Demo / Isolated Muscles / Tempo */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            onClick={() => setMediaMode((m) => (m === 'video' ? 'hidden' : 'video'))}
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
              mediaMode === 'video'
                ? 'bg-orange-600/12 border-orange-500/40 text-orange-700 dark:text-orange-300'
                : 'border-[#E2E5EA] dark:border-[#262C36]'
            }`}
          >
            <Video className="w-3.5 h-3.5 text-orange-500" /> Trainer Video
          </button>
          <button
            onClick={() => setMediaMode((m) => (m === 'demo' ? 'hidden' : 'demo'))}
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
              mediaMode === 'demo'
                ? 'bg-orange-600/12 border-orange-500/40 text-orange-700 dark:text-orange-300'
                : 'border-[#E2E5EA] dark:border-[#262C36]'
            }`}
          >
            <Play className="w-3.5 h-3.5" /> Form Demo
          </button>
          <button
            onClick={() => setMediaMode((m) => (m === 'muscles' ? 'hidden' : 'muscles'))}
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
              mediaMode === 'muscles'
                ? 'bg-orange-600/12 border-orange-500/40 text-orange-700 dark:text-orange-300'
                : 'border-[#E2E5EA] dark:border-[#262C36]'
            }`}
          >
            <Scan className="w-3.5 h-3.5" /> Muscles
          </button>
          <button
            onClick={() => setShowTempoCoach(true)}
            className="min-h-[44px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Timer className="w-3.5 h-3.5 text-orange-500" /> Tempo
          </button>
        </div>

        {/* Visual Media Display */}
        {mediaMode === 'video' && (
          <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#0E1116] border border-[#E2E5EA] dark:border-[#222730] p-2.5 space-y-2">
            <InlineTrainerVideo
              exerciseId={currentRx.exerciseId}
              exerciseName={currentRx.exerciseName}
              muscleGroup={currentRx.primaryMuscle}
              equipment={currentRx.equipment}
              difficulty={currentExerciseMeta?.difficulty}
            />
            <button
              onClick={() =>
                setVideoTarget({
                  exerciseId: currentRx.exerciseId,
                  exerciseName: currentRx.exerciseName,
                  muscleGroup: currentRx.primaryMuscle,
                  equipment: currentRx.equipment,
                  difficulty: currentExerciseMeta?.difficulty,
                })
              }
              className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline px-1"
            >
              Open full-screen video search & alternate coaches
            </button>
          </div>
        )}
        {mediaMode === 'demo' && currentExerciseMeta && (
          <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#0E1116] border border-[#E2E5EA] dark:border-[#222730] p-2">
            <StickmanAnimator
              exercise={currentExerciseMeta}
              compact
              autoPlay
              showControls
              initialSpeed={beginnerMode ? 0.5 : 1}
            />
          </div>
        )}
        {mediaMode === 'muscles' && currentExerciseMeta && (
          <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#0E1116] border border-[#E2E5EA] dark:border-[#222730] p-3">
            <IsolatedMuscleVisualizer
              exercise={currentExerciseMeta}
              compact
              recoveryByMuscle={Object.fromEntries(
                Object.entries(subMuscleMap).map(([k, v]) => [
                  k,
                  {
                    label:
                      v.recoveryScore >= 80
                        ? 'Ready'
                        : v.recoveryScore >= 55
                        ? 'Recovering'
                        : 'Fatigued',
                    score: Math.round(v.recoveryScore),
                  },
                ])
              )}
            />
          </div>
        )}

        {/* Guided Exercise Countdown Timer (Never auto-completes sets!) */}
        <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#5A6270] dark:text-[#949BA6]">
                Exercise Countdown Timer
              </p>
              <p className="font-mono-num text-2xl font-extrabold text-[#111318] dark:text-white leading-tight">
                {formatDuration(workTimerRemaining)}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  if (workTimerRemaining <= 0) setWorkTimerRemaining(workTimerPresetSec);
                  setWorkTimerDoneNotice(false);
                  setWorkTimerRunning((r) => !r);
                }}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold flex items-center gap-1.5 ${
                  workTimerRunning
                    ? 'bg-amber-600 text-white'
                    : 'bg-orange-600 hover:bg-orange-500 text-white'
                }`}
              >
                {workTimerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {workTimerRunning ? 'Pause' : 'Start'}
              </button>
              <button
                onClick={() => {
                  setWorkTimerRunning(false);
                  setWorkTimerDoneNotice(false);
                  setWorkTimerRemaining(workTimerPresetSec);
                }}
                className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold"
              >
                Reset
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[30, 45, 60, 90].map((sec) => (
              <button
                key={sec}
                onClick={() => {
                  setWorkTimerPresetSec(sec);
                  setWorkTimerRemaining(sec);
                  setWorkTimerRunning(false);
                  setWorkTimerDoneNotice(false);
                }}
                className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-mono-num font-bold border ${
                  workTimerPresetSec === sec
                    ? 'bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] border-transparent'
                    : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
          {workTimerDoneNotice && (
            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2.5 py-1.5">
              Interval finished — confirm your actual reps below and tap <strong>Complete Set</strong> when ready.
            </p>
          )}
        </div>

        {/* Instructions Accordion */}
        <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] overflow-hidden">
          <button
            onClick={() => setShowInstructions((v) => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-[#111318] dark:text-white"
          >
            <span className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-orange-500" /> Instructions & Why This Order
            </span>
            {showInstructions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showInstructions && (
            <div className="px-3.5 pb-3.5 space-y-2 text-xs text-[#5A6270] dark:text-[#C5CBD6]">
              {currentRx.sequenceReason && (
                <p className="font-medium text-orange-700 dark:text-orange-300">
                  {currentRx.sequenceReason}
                </p>
              )}
              <ul className="list-disc list-inside space-y-1">
                {(currentExerciseMeta?.execution || currentRx.preStartCues).slice(0, 4).map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
              {currentRx.previousSessionSummary && (
                <p className="text-[11px] pt-1 border-t border-[#E2E5EA] dark:border-[#262C36]">
                  <strong>Last session:</strong> {currentRx.previousSessionSummary}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Pain Safety Warning */}
        {painInCurrent && (
          <div className="rounded-xl bg-red-500/12 border border-red-500/35 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Pain/discomfort flagged. Never train through sharp pain — lower load, swap exercise, or skip safely.
            </span>
          </div>
        )}

        {/* Quick accept recommended weight */}
        {currentRx.recommendedWeightKg > 0 && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#5A6270] dark:text-[#949BA6]">
              {activeSetIdx >= 0 ? `Next: Set ${activeSetIdx + 1}` : 'All required sets complete!'}
            </span>
            <button
              onClick={() => applyRecommendedWeightToRemaining(currentRx.exerciseId, currentRx.recommendedWeightKg)}
              className="text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:underline"
            >
              Fill recommended ({currentRx.recommendedWeightKg} kg)
            </button>
          </div>
        )}

        {/* Large One-Handed Set Logger */}
        <div className="space-y-2.5">
          {currentSets.map((st, sIdx) => (
            <div
              key={sIdx}
              className={`rounded-2xl border p-3.5 space-y-2.5 transition-colors ${
                st.completed
                  ? 'bg-emerald-500/8 border-emerald-500/40'
                  : sIdx === activeSetIdx
                  ? 'bg-[#F5F6F8] dark:bg-[#171B22] border-orange-500/70'
                  : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-num text-xs font-extrabold text-[#111318] dark:text-white">
                  SET {sIdx + 1}
                </span>

                <div className="flex items-center gap-2">
                  {/* Weight control */}
                  <div className="flex items-center bg-white dark:bg-[#13161B] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] px-1">
                    <button
                      aria-label="Decrease weight"
                      onClick={() =>
                        updateSetField(currentRx.exerciseId, sIdx, {
                          weightKg: Math.max(0, Math.round((st.weightKg - 2.5) * 2) / 2),
                        })
                      }
                      className="min-h-[44px] min-w-[34px] flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={st.weightKg}
                      onChange={(e) =>
                        updateSetField(currentRx.exerciseId, sIdx, {
                          weightKg: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-12 text-center font-mono-num text-xs font-bold bg-transparent text-[#111318] dark:text-white focus:outline-none"
                    />
                    <button
                      aria-label="Increase weight"
                      onClick={() =>
                        updateSetField(currentRx.exerciseId, sIdx, {
                          weightKg: Math.round((st.weightKg + 2.5) * 2) / 2,
                        })
                      }
                      className="min-h-[44px] min-w-[34px] flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Reps control */}
                  <div className="flex items-center bg-white dark:bg-[#13161B] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] px-1">
                    <button
                      aria-label="Decrease reps"
                      onClick={() =>
                        updateSetField(currentRx.exerciseId, sIdx, {
                          reps: Math.max(0, st.reps - 1),
                        })
                      }
                      className="min-h-[44px] min-w-[34px] flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      value={st.reps}
                      onChange={(e) =>
                        updateSetField(currentRx.exerciseId, sIdx, {
                          reps: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-10 text-center font-mono-num text-xs font-bold bg-transparent text-[#111318] dark:text-white focus:outline-none"
                    />
                    <button
                      aria-label="Increase reps"
                      onClick={() =>
                        updateSetField(currentRx.exerciseId, sIdx, {
                          reps: st.reps + 1,
                        })
                      }
                      className="min-h-[44px] min-w-[34px] flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <select
                    aria-label={beginnerMode ? 'How hard did that set feel?' : 'Set RPE'}
                    value={st.rpe}
                    onChange={(e) =>
                      updateSetField(currentRx.exerciseId, sIdx, { rpe: Number(e.target.value) })
                    }
                    className="min-h-[38px] px-2 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
                  >
                    {[6, 7, 8, 9, 10].map((v) => (
                      <option key={v} value={v}>
                        {beginnerMode
                          ? ({ 6: 'Easy', 7: 'Comfortable', 8: 'Steady', 9: 'Challenging', 10: 'All Out' } as Record<number, string>)[v]
                          : `RPE ${v}`}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() =>
                      updateSetField(currentRx.exerciseId, sIdx, { techniqueClean: !st.techniqueClean })
                    }
                    className={`min-h-[38px] px-2.5 rounded-lg font-semibold border ${
                      st.techniqueClean
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {st.techniqueClean ? 'Clean' : 'Form Slip'}
                  </button>
                  <button
                    onClick={() =>
                      updateSetField(currentRx.exerciseId, sIdx, { painReported: !st.painReported })
                    }
                    className={`min-h-[38px] px-2.5 rounded-lg font-semibold border ${
                      st.painReported
                        ? 'bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-400'
                        : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    {st.painReported ? 'Pain' : 'No Pain'}
                  </button>
                </div>

                <button
                  onClick={() => completeSet(currentRx, sIdx)}
                  className={`min-h-[48px] px-5 rounded-xl text-sm font-extrabold flex items-center gap-1.5 ${
                    st.completed
                      ? 'bg-emerald-600 text-white'
                      : 'bg-orange-600 hover:bg-orange-500 text-white'
                  }`}
                >
                  <Check className="w-4 h-4" /> {st.completed ? 'Completed' : 'Complete Set'}
                </button>
              </div>
            </div>
          ))}

          <button
            onClick={() => addExtraSet(currentRx)}
            className="w-full min-h-[46px] rounded-xl border border-dashed border-[#E2E5EA] dark:border-[#262C36] text-xs font-bold text-[#5A6270] dark:text-[#949BA6] hover:border-orange-500 hover:text-orange-500 flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Extra Set
          </button>
        </div>

        {/* Utility row: Replace, Skip (confirmed!), Equipment */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {currentExerciseMeta && (
            <button
              onClick={() => setSwapTargetEx(currentExerciseMeta)}
              className="min-h-[44px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-orange-500" /> Replace
            </button>
          )}
          <button
            onClick={handleRequestSkip}
            className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
              currentStatus === 'SKIPPED'
                ? 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300'
                : 'border-[#E2E5EA] dark:border-[#262C36]'
            }`}
          >
            <SkipForward className="w-3.5 h-3.5" /> {currentStatus === 'SKIPPED' ? 'Unskip' : 'Skip Exercise'}
          </button>
          <button
            onClick={() => setShowEquipBar((v) => !v)}
            className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:text-orange-500"
          >
            Equipment
          </button>
        </div>

        {showEquipBar && (
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3 flex flex-wrap gap-1.5">
            {ALL_EQUIPMENT_TYPES.map((eq: EquipmentType) => {
              const active = db.adaptiveAssessment.availableEquipment.includes(eq);
              return (
                <button
                  key={eq}
                  onClick={() => toggleQuickEquipment(eq)}
                  className={`min-h-[38px] px-3 rounded-lg text-[11px] font-semibold border ${
                    active
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-white dark:bg-[#13161B] text-[#5A6270] border-[#E2E5EA] dark:border-[#262C36]'
                  }`}
                >
                  {eq}
                </button>
              );
            })}
          </div>
        )}

        {/* Next Exercise Preview Strip */}
        {safeIdx < exercisesList.length - 1 && (
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#5A6270] dark:text-[#949BA6]">
                Up Next ({safeIdx + 2} of {exercisesList.length})
              </p>
              <p className="font-bold text-[#111318] dark:text-white truncate">
                {exercisesList[safeIdx + 1].exerciseName}
              </p>
            </div>
            <span className="font-mono-num text-[11px] font-semibold text-orange-600 dark:text-orange-400 shrink-0">
              {exercisesList[safeIdx + 1].sets}×{exercisesList[safeIdx + 1].repRange}
            </span>
          </div>
        )}

        {/* Large Primary Bottom Navigation */}
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E2E5EA] dark:border-[#222730]">
          <button
            disabled={safeIdx === 0}
            onClick={() => {
              const prev = Math.max(0, safeIdx - 1);
              setActiveIdx(prev);
              persistDraftNow({ nextIdx: prev });
            }}
            className="min-h-[52px] px-4 rounded-2xl border border-[#E2E5EA] dark:border-[#262C36] text-sm font-bold disabled:opacity-40 flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Previous
          </button>
          {safeIdx < exercisesList.length - 1 ? (
            <button
              onClick={handleRequestNext}
              className="min-h-[52px] px-5 rounded-2xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-extrabold flex items-center justify-center gap-1.5"
            >
              Next Exercise <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={finishWorkout}
              className="min-h-[52px] px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold flex items-center justify-center gap-1.5"
            >
              Finish Workout <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </article>

      {/* SKIP / INCOMPLETE CONFIRMATION MODAL (No accidental skipping!) */}
      <ModalSheet
        open={Boolean(skipPrompt)}
        onClose={() => setSkipPrompt(null)}
        title={skipPrompt?.mode === 'skip_button' ? 'Skip this exercise?' : 'Exercise not completed yet'}
        subtitle={`${completedSetsCount} of ${currentRx.sets} required sets completed`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 p-3 text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              <strong>{currentRx.exerciseName}</strong> still has{' '}
              <strong>{remainingSetsCount} remaining set{remainingSetsCount === 1 ? '' : 's'}</strong>. It will{' '}
              <strong>NOT</strong> be marked as COMPLETED unless you finish its required sets.
            </span>
          </div>

          <div className="space-y-2.5">
            <button
              onClick={() => setSkipPrompt(null)}
              className="w-full min-h-[48px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-extrabold"
            >
              Continue This Exercise (Recommended)
            </button>
            {skipPrompt?.mode === 'next_incomplete' && (
              <button
                onClick={keepPartialAndAdvance}
                className="w-full min-h-[46px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-bold text-[#111318] dark:text-white"
              >
                Leave In Progress & Move Next
              </button>
            )}
            <button
              onClick={confirmSkipCurrent}
              className="w-full min-h-[46px] rounded-xl border border-amber-500/45 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs font-bold"
            >
              Mark as SKIPPED{skipPrompt?.targetNextIdx !== null ? ' & Move Next' : ''}
            </button>
          </div>
        </div>
      </ModalSheet>

      {/* Substitution Modal */}
      <SubstitutionModal
        open={Boolean(swapTargetEx)}
        exercise={swapTargetEx}
        availableEquipment={db.adaptiveAssessment.availableEquipment}
        limitations={db.adaptiveAssessment.limitations}
        experience={db.profile.experience}
        onClose={() => setSwapTargetEx(null)}
        onSelect={handleReplaceExercise}
      />

      {/* Video Modal */}
      <ExerciseVideoModal
        open={Boolean(videoTarget)}
        onClose={() => setVideoTarget(null)}
        target={videoTarget}
        exerciseId={currentRx.exerciseId}
        autoPlayFirst
      />

      {/* Guided Practice Mode Modal (never logs a workout set!) */}
      {currentExerciseMeta && (
        <ModalSheet
          open={showPracticeModal}
          onClose={() => setShowPracticeModal(false)}
          title={`Practice Mode · ${currentRx.exerciseName}`}
          subtitle="Try the movement slowly first — practice steps are never counted as completed sets"
          maxWidth="max-w-2xl"
        >
          <BeginnerCoachingGuide
            exercise={currentExerciseMeta}
            beginnerMode
            defaultPracticeOpen
            voiceEnabled={db.settings.voiceEnabled}
            onReadyToStart={() => setShowPracticeModal(false)}
          />
        </ModalSheet>
      )}

      {/* Tempo Coach Modal */}
      <ModalSheet
        open={showTempoCoach}
        onClose={() => setShowTempoCoach(false)}
        title={`Tempo Coach · ${currentRx.exerciseName}`}
        maxWidth="max-w-4xl"
      >
        <RepTempoCoach initialExerciseId={currentRx.exerciseId} compactModal />
      </ModalSheet>
    </div>
  );
}
