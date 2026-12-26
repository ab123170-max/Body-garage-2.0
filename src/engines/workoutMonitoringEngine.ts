import {
  AdaptiveDailyWorkout,
  AdaptiveExercisePrescription,
  DatabaseState,
  ExerciseCompletionStatus,
  ExerciseMonitoringRecord,
  MonitoringMethod,
  MonitoringSource,
  MonitoringVerificationStatus,
  SupervisorInsight,
  WorkoutMonitoringAlert,
  WorkoutMonitoringRecord,
  WorkoutSession,
} from '../types/fitness';
import { todayISO } from './science';
import { estimateExerciseCalories } from './calorieEngine';

export interface MonitoringStatusVisual {
  color: 'green' | 'yellow' | 'red' | 'grey';
  label: string;
  badgeClass: string;
  dotClass: string;
}

export function getMonitoringStatusVisual(status: MonitoringVerificationStatus): MonitoringStatusVisual {
  switch (status) {
    case 'completed':
      return {
        color: 'green',
        label: 'Completed',
        badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
        dotClass: 'bg-emerald-500',
      };
    case 'in_progress':
      return {
        color: 'yellow',
        label: 'In Progress',
        badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40',
        dotClass: 'bg-amber-500',
      };
    case 'needs_confirmation':
      return {
        color: 'yellow',
        label: 'Needs Confirmation',
        badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40',
        dotClass: 'bg-amber-400',
      };
    case 'skipped':
      return {
        color: 'red',
        label: 'Skipped',
        badgeClass: 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/35',
        dotClass: 'bg-red-500',
      };
    case 'missed':
      return {
        color: 'red',
        label: 'Missed',
        badgeClass: 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/35',
        dotClass: 'bg-red-500',
      };
    default:
      return {
        color: 'grey',
        label: 'Not Started',
        badgeClass: 'bg-[#F5F6F8] dark:bg-[#1A1E26] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#262C36]',
        dotClass: 'bg-[#949BA6]',
      };
  }
}

export function deriveVerificationStatus(params: {
  completionStatus: ExerciseCompletionStatus;
  completedSets: number;
  requiredSets: number;
  pendingAutoDetectedReps: number;
  started: boolean;
}): MonitoringVerificationStatus {
  const { completionStatus, completedSets, requiredSets, pendingAutoDetectedReps, started } = params;
  if (completionStatus === 'SKIPPED') return 'skipped';
  // Never award full completion simply because a button was toggled without logging required sets
  if (completedSets >= Math.max(1, requiredSets) && pendingAutoDetectedReps === 0) {
    return 'completed';
  }
  if (pendingAutoDetectedReps > 0) return 'needs_confirmation';
  if (completedSets > 0 || started || completionStatus === 'IN_PROGRESS') return 'in_progress';
  return 'not_started';
}

export function deriveSource(manualReps: number, confirmedAutoReps: number, methodUsed?: MonitoringMethod): MonitoringSource {
  if (manualReps > 0 && confirmedAutoReps > 0) return 'mixed';
  if (confirmedAutoReps > 0) return methodUsed === 'camera_pose' ? 'camera_pose' : 'motion_sensor';
  if (manualReps > 0) return 'manual';
  return 'none';
}

/**
 * Computes an honest, weighted Exercise Compliance Score (0–100%).
 * Skipped, missed, or unverified exercises NEVER earn full completion points.
 */
export function calculateComplianceScore(records: ExerciseMonitoringRecord[]): WorkoutMonitoringRecord['breakdown'] & {
  total: number;
  sequenceFollowedPct: number;
} {
  if (records.length === 0) {
    return {
      exercisesScore: 0,
      setsScore: 0,
      repsScore: 0,
      adherenceScore: 0,
      sequenceScore: 0,
      total: 0,
      sequenceFollowedPct: 0,
    };
  }

  // Only verified 'completed' exercises earn full exercise credit.
  const completedCount = records.filter((r) => r.status === 'completed').length;
  const exercisesScore = Math.round((completedCount / records.length) * 35);

  // Required sets completed (skipping earns 0)
  const totalPlannedSets = Math.max(1, records.reduce((s, r) => s + Math.max(1, r.plannedSets), 0));
  const totalCompletedSets = records.reduce(
    (s, r) => s + (r.status === 'skipped' || r.status === 'missed' ? 0 : Math.min(r.plannedSets, r.completedSets)),
    0
  );
  const setsScore = Math.round((totalCompletedSets / totalPlannedSets) * 25);

  // Verified reps completed (only manual + explicitly confirmed auto-detected reps count!)
  const totalPlannedReps = Math.max(1, records.reduce((s, r) => s + Math.max(1, r.plannedReps), 0));
  const totalVerifiedReps = records.reduce(
    (s, r) =>
      s +
      (r.status === 'skipped' || r.status === 'missed'
        ? 0
        : Math.min(r.plannedReps * 1.15, r.manualReps + r.confirmedAutoReps)),
    0
  );
  const repsScore = Math.min(20, Math.round((totalVerifiedReps / totalPlannedReps) * 20));

  // Duration & rest adherence (penalizes repeated rest overruns gently)
  const totalOverruns = records.reduce((s, r) => s + r.restOverrunCount, 0);
  const engagedCount = records.filter((r) => r.status === 'completed' || r.status === 'in_progress').length;
  const rawAdherence = (engagedCount / records.length) * 10 - Math.min(4, totalOverruns * 1.0);
  const adherenceScore = Math.max(0, Math.min(10, Math.round(rawAdherence)));

  // Sequence adherence
  const startedOrDone = records.filter((r) => r.status !== 'not_started' && r.status !== 'missed');
  const seqPool = startedOrDone.length > 0 ? startedOrDone : records;
  const followedCount = seqPool.filter((r) => r.followedSequence).length;
  const sequenceFollowedPct = Math.round((followedCount / Math.max(1, seqPool.length)) * 100);
  const sequenceScore = Math.round((followedCount / Math.max(1, seqPool.length)) * 10);

  const total = Math.max(0, Math.min(100, exercisesScore + setsScore + repsScore + adherenceScore + sequenceScore));

  return {
    exercisesScore,
    setsScore,
    repsScore,
    adherenceScore,
    sequenceScore,
    total,
    sequenceFollowedPct,
  };
}

export function buildMonitoringAlert(
  kind: WorkoutMonitoringAlert['kind'],
  title: string,
  message: string,
  severity: WorkoutMonitoringAlert['severity']
): WorkoutMonitoringAlert {
  return {
    id: `m_al_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind,
    title,
    message,
    severity,
    timestamp: new Date().toISOString(),
  };
}

/**
 * AI Exercise Supervisor: compares planned exercises against recorded performance,
 * detects missed exercises, repeated incomplete sets, sequence deviations, and recovery needs.
 */
export function buildSupervisorInsights(
  records: ExerciseMonitoringRecord[],
  complianceScore: number,
  priorSessions: WorkoutSession[],
  anyPainReported: boolean
): SupervisorInsight[] {
  const insights: SupervisorInsight[] = [];
  const skipped = records.filter((r) => r.status === 'skipped' || r.status === 'missed');
  const partial = records.filter((r) => r.status === 'in_progress' || r.status === 'needs_confirmation');
  const outOfSeq = records.filter((r) => !r.followedSequence && r.status !== 'not_started');
  const overruns = records.reduce((s, r) => s + r.restOverrunCount, 0);

  if (complianceScore >= 85 && !anyPainReported) {
    insights.push({
      id: 'sup_high_comp',
      category: 'compliance',
      severity: 'positive',
      title: 'Strong Session Compliance',
      detail: `${complianceScore}% of assigned sets, reps, and sequence targets were completed and verified.`,
    });
  } else if (complianceScore < 60) {
    insights.push({
      id: 'sup_low_comp',
      category: 'compliance',
      severity: 'action',
      title: 'Lower Than Planned Compliance',
      detail: `Only ${complianceScore}% of planned work was verified. If time or energy was tight, switch the next session to a shorter 30–35 min layout instead of skipping core lifts.`,
    });
  }

  if (anyPainReported) {
    insights.push({
      id: 'sup_pain_rec',
      category: 'recovery',
      severity: 'caution',
      title: 'Recovery Priority Flagged',
      detail: 'Pain or discomfort was logged during this session. Load increases are paused automatically — consider an active recovery day or safer exercise swap next time.',
    });
  }

  if (skipped.length > 0) {
    insights.push({
      id: 'sup_skipped',
      category: 'compliance',
      severity: 'caution',
      title: `${skipped.length} Exercise${skipped.length > 1 ? 's' : ''} Skipped`,
      detail: `Skipped: ${skipped.map((s) => s.exerciseName).join(', ')}. Skipped exercises do not count toward compliance or progression.`,
    });
  }

  if (partial.length > 0) {
    insights.push({
      id: 'sup_partial',
      category: 'consistency',
      severity: 'action',
      title: `${partial.length} Incomplete / Unconfirmed Exercise${partial.length > 1 ? 's' : ''}`,
      detail: `Partially logged: ${partial.map((p) => `${p.exerciseName} (${p.completedSets}/${p.plannedSets} sets)`).join(', ')}.`,
    });
  }

  if (outOfSeq.length > 0) {
    insights.push({
      id: 'sup_seq',
      category: 'sequence',
      severity: 'caution',
      title: 'Workout Sequence Adjusted',
      detail: `${outOfSeq.length} movement${outOfSeq.length > 1 ? 's were' : ' was'} performed out of recommended order. Doing heavy compounds before isolation lifts preserves strength and reduces fatigue.`,
    });
  }

  if (overruns >= 2) {
    insights.push({
      id: 'sup_rest',
      category: 'consistency',
      severity: 'caution',
      title: 'Rest Windows Ran Long',
      detail: `Planned rest was exceeded ${overruns} times. Long rests can be fine for heavy compounds — or signal rising fatigue.`,
    });
  }

  // Detect repeated incomplete sets across last 3 sessions
  const recent3 = priorSessions.slice(-3);
  const repeatedIncompleteCount = recent3.filter((s) => (s.monitoring?.complianceScore ?? 100) < 70).length;
  if (repeatedIncompleteCount >= 2 && complianceScore < 75) {
    insights.push({
      id: 'sup_repeat_inc',
      category: 'recovery',
      severity: 'action',
      title: 'Repeated Incomplete Sessions Detected',
      detail: 'Multiple recent workouts finished under 75% compliance. Consider scheduling a lighter recovery day or reducing daily training volume temporarily.',
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: 'sup_steady',
      category: 'progression',
      severity: 'positive',
      title: 'Steady Execution',
      detail: 'Continue logging actual weights and clean reps. Progression increases automatically once you consistently hit target reps pain-free.',
    });
  }

  return insights;
}

export function buildWorkoutMonitoringRecord(params: {
  exercises: AdaptiveExercisePrescription[];
  records: ExerciseMonitoringRecord[];
  activeMethodsUsed: MonitoringMethod[];
  alertsTriggered: WorkoutMonitoringAlert[];
  priorSessions: WorkoutSession[];
  durationSec: number;
  totalRestSec: number;
  bodyWeightKg: number;
  anyPainReported: boolean;
}): WorkoutMonitoringRecord {
  const breakdown = calculateComplianceScore(params.records);
  const calEst = estimateExerciseCalories({
    exerciseOrId: params.exercises[0]?.exerciseName || 'bench_press',
    bodyWeightKg: params.bodyWeightKg,
    durationMinutes: Math.max(1, params.durationSec / 60),
    restMinutes: Math.min(Math.max(0, params.durationSec / 60) * 0.75, params.totalRestSec / 60),
    intensityRpe: 7.5,
  });

  const supervisorInsights = buildSupervisorInsights(
    params.records,
    breakdown.total,
    params.priorSessions,
    params.anyPainReported
  );

  return {
    complianceScore: breakdown.total,
    breakdown: {
      exercisesScore: breakdown.exercisesScore,
      setsScore: breakdown.setsScore,
      repsScore: breakdown.repsScore,
      adherenceScore: breakdown.adherenceScore,
      sequenceScore: breakdown.sequenceScore,
    },
    exercises: params.records,
    activeMethodsUsed: Array.from(new Set(params.activeMethodsUsed)),
    alertsTriggered: params.alertsTriggered,
    supervisorInsights,
    estimatedCalories: calEst.calories,
    totalRestSec: params.totalRestSec,
    sequenceFollowedPct: breakdown.sequenceFollowedPct,
  };
}

export interface MonitoringPeriodReport {
  period: 'daily' | 'weekly';
  plannedWorkouts: number;
  completedWorkouts: number;
  missedWorkouts: number;
  exercisesFollowed: number;
  exercisesSkipped: number;
  totalSets: number;
  totalReps: number;
  totalDurationSec: number;
  avgCompliancePct: number;
  consistencyPct: number;
  priorWeekWorkouts: number;
  weekDeltaWorkouts: number;
  estimatedCalories: number;
  recoveryRecommendation: string;
  monitoringSources: Record<MonitoringSource, number>;
}

export function buildMonitoringPeriodReport(
  db: DatabaseState,
  period: 'daily' | 'weekly'
): MonitoringPeriodReport {
  const today = todayISO();
  const nowMs = Date.now();
  const sevenDaysMs = 7 * 86400_000;
  const fourteenDaysMs = 14 * 86400_000;

  const sessions = db.workoutSessions.filter((s) => {
    const t = new Date(s.finishedAt).getTime();
    if (period === 'daily') return s.finishedAt.slice(0, 10) === today;
    return nowMs - t <= sevenDaysMs;
  });

  const priorWeekSessions = db.workoutSessions.filter((s) => {
    const age = nowMs - new Date(s.finishedAt).getTime();
    return age > sevenDaysMs && age <= fourteenDaysMs;
  });

  const scheduledToday = db.adaptiveSchedule.find((d) => d.date === today);
  const plannedWorkouts =
    period === 'daily'
      ? scheduledToday && !scheduledToday.isRecoveryDay
        ? 1
        : 0
      : Math.max(1, db.adaptiveAssessment.daysPerWeek || db.profile.trainingDaysPerWeek || 4);

  const completedWorkouts = sessions.length;
  const missedWorkouts = Math.max(0, plannedWorkouts - completedWorkouts);

  let exercisesFollowed = 0;
  let exercisesSkipped = 0;
  let totalSets = 0;
  let totalReps = 0;
  let totalDurationSec = 0;
  let estimatedCalories = 0;
  const complianceScores: number[] = [];
  const monitoringSources: Record<MonitoringSource, number> = {
    manual: 0,
    motion_sensor: 0,
    camera_pose: 0,
    mixed: 0,
    none: 0,
  };

  for (const s of sessions) {
    totalDurationSec += s.durationSec;
    totalSets += s.totalSets;
    const sessReps = s.exercises.reduce(
      (sum, ex) => sum + ex.sets.reduce((rs, st) => rs + (st.completed ? st.reps : 0), 0),
      0
    );
    totalReps += sessReps;

    if (s.monitoring) {
      complianceScores.push(s.monitoring.complianceScore);
      estimatedCalories += s.monitoring.estimatedCalories;
      for (const ex of s.monitoring.exercises) {
        if (ex.status === 'completed') exercisesFollowed += 1;
        else if (ex.status === 'skipped' || ex.status === 'missed') exercisesSkipped += 1;
        monitoringSources[ex.source] = (monitoringSources[ex.source] || 0) + 1;
      }
    } else {
      exercisesFollowed += s.exercises.length;
      estimatedCalories += Math.round((s.durationSec / 60) * 5.2);
      monitoringSources.manual += s.exercises.length;
    }
  }

  const avgCompliancePct =
    complianceScores.length > 0
      ? Math.round(complianceScores.reduce((a, b) => a + b, 0) / complianceScores.length)
      : completedWorkouts > 0
      ? 100
      : 0;

  const consistencyPct =
    plannedWorkouts > 0 ? Math.min(100, Math.round((completedWorkouts / plannedWorkouts) * 100)) : completedWorkouts > 0 ? 100 : 0;

  const anyPain = sessions.some((s) => s.overallRecovery === 'poor' || s.exercises.some((e) => e.painReported));
  let recoveryRecommendation = 'Normal recovery rhythm. Keep steady hydration, protein, and 7–9 hours of sleep.';
  if (anyPain) {
    recoveryRecommendation = 'Pain/discomfort flagged in recent session — prioritize mobility, lighter loads, and extra rest before progressing.';
  } else if (period === 'weekly' && missedWorkouts >= 2) {
    recoveryRecommendation = 'Several workouts were missed this week. Trim session length to 30–35 minutes if busy rather than skipping completely.';
  } else if (period === 'weekly' && avgCompliancePct >= 85 && completedWorkouts >= plannedWorkouts) {
    recoveryRecommendation = 'Great week! Maintain sleep and nutrition — qualified exercises will progress gradually based on clean logged reps.';
  }

  return {
    period,
    plannedWorkouts,
    completedWorkouts,
    missedWorkouts,
    exercisesFollowed,
    exercisesSkipped,
    totalSets,
    totalReps,
    totalDurationSec,
    avgCompliancePct,
    consistencyPct,
    priorWeekWorkouts: priorWeekSessions.length,
    weekDeltaWorkouts: completedWorkouts - priorWeekSessions.length,
    estimatedCalories,
    recoveryRecommendation,
    monitoringSources,
  };
}

/**
 * Helper to check if a scheduled workout today has been missed (after workout window + 90m).
 */
export function checkMissedScheduledWorkout(db: DatabaseState, now = new Date()): AdaptiveDailyWorkout | null {
  const today = todayISO();
  const plan = db.adaptiveSchedule.find((d) => d.date === today);
  if (!plan || plan.isRecoveryDay || plan.status === 'completed') return null;

  const doneToday = db.workoutSessions.some((s) => s.finishedAt.slice(0, 10) === today);
  if (doneToday) return null;

  const [wh, wm] = (db.routineState.preferences.workoutTimeHHMM || '17:30').split(':').map(Number);
  if (!Number.isFinite(wh) || !Number.isFinite(wm)) return null;
  const scheduledMin = wh * 60 + wm;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return nowMin >= scheduledMin + 90 ? plan : null;
}
