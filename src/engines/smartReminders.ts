import {
  AdaptiveDailyWorkout,
  DatabaseState,
  SubMuscleId,
  SubMuscleRecoverySnapshot,
} from '../types/fitness';
import { todayISO } from './science';

export interface SmartReminderItem {
  id: string;
  kind: 'workout' | 'upcoming' | 'recovery' | 'pr' | 'progression' | 'missed';
  title: string;
  message: string;
  actionLabel?: string;
  targetTab?: 'today' | 'schedule' | 'reports';
  tone: 'accent' | 'warning' | 'success' | 'neutral';
}

/**
 * Computes quiet, useful, non-excessive in-app reminders strictly from recorded
 * local database state. Zero spam, zero fake achievements.
 */
export function computeSmartReminders(
  db: DatabaseState,
  subMuscleMap: Record<SubMuscleId, SubMuscleRecoverySnapshot>
): SmartReminderItem[] {
  const prefs = db.notificationSettings;
  if (!prefs.enabled) return [];

  const dismissed = new Set(prefs.dismissedIds || []);
  const reminders: SmartReminderItem[] = [];
  const today = todayISO();

  const todayPlan: AdaptiveDailyWorkout | undefined =
    db.adaptiveSchedule.find((d) => d.date === today) || db.adaptiveSchedule[0];

  const sessionsSorted = db.workoutSessions
    .slice()
    .sort((a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime());

  const trainedToday = sessionsSorted.some((s) => s.finishedAt.slice(0, 10) === today);

  // 1. Today's Workout Reminder
  if (
    prefs.workoutReminders &&
    todayPlan &&
    !todayPlan.isRecoveryDay &&
    !trainedToday &&
    todayPlan.status !== 'completed' &&
    todayPlan.exercises.length > 0
  ) {
    const id = `rem_today_${today}`;
    if (!dismissed.has(id)) {
      reminders.push({
        id,
        kind: 'workout',
        title: `Today: ${todayPlan.title}`,
        message: `${todayPlan.exercises.length} exercises (~${todayPlan.estimatedMinutes} min) ready for ${todayPlan.focusLabel}.`,
        actionLabel: 'Start below',
        targetTab: 'today',
        tone: 'accent',
      });
    }
  }

  // 2. Missed Workout Nudge (only if user has prior workouts and hasn't trained in 3+ days)
  if (prefs.missedWorkoutReminders && sessionsSorted.length > 0 && !trainedToday) {
    const lastMs = new Date(sessionsSorted[0].finishedAt).getTime();
    const daysSince = Math.floor((Date.now() - lastMs) / (1000 * 60 * 60 * 24));
    if (daysSince >= 3) {
      const id = `rem_missed_${today}_${daysSince >= 5 ? '5d' : '3d'}`;
      if (!dismissed.has(id)) {
        reminders.push({
          id,
          kind: 'missed',
          title: `Resume when ready (${daysSince} days since last log)`,
          message: 'Consistency beats perfection. Even a 25-minute lighter session keeps momentum alive.',
          actionLabel: 'View today',
          targetTab: 'today',
          tone: 'neutral',
        });
      }
    }
  }

  // 3. Recovery Reminder (only if muscles genuinely need recovery)
  if (prefs.recoveryReminders) {
    const needingRecovery = Object.values(subMuscleMap).filter((m) => m.status === 'NEEDS RECOVERY');
    if (needingRecovery.length > 0) {
      const names = needingRecovery.slice(0, 3).map((m) => m.subMuscle).join(', ');
      const id = `rem_recovery_${today}_${needingRecovery.map((m) => m.subMuscle).sort().join('_').slice(0, 24)}`;
      if (!dismissed.has(id)) {
        reminders.push({
          id,
          kind: 'recovery',
          title: `Recovery focus: ${names}`,
          message: needingRecovery.some((m) => m.painFlagged)
            ? 'Recent discomfort flag detected — skip heavy loading and prioritize gentle movement or rest.'
            : 'Estimated fatigue is high (not a medical measurement). Prioritize sleep, hydration, and light mobility.',
          actionLabel: 'Recovery map',
          targetTab: 'reports',
          tone: 'warning',
        });
      }
    }
  }

  // 4. Progression Achievement Ready
  if (prefs.prReminders && todayPlan && !todayPlan.isRecoveryDay) {
    const readyLoadBumps = todayPlan.exercises.filter((e) => e.progressionAction === 'increase_weight');
    if (readyLoadBumps.length > 0) {
      const id = `rem_prog_${today}_${readyLoadBumps[0].exerciseId}`;
      if (!dismissed.has(id)) {
        reminders.push({
          id,
          kind: 'progression',
          title: `Progression earned on ${readyLoadBumps[0].exerciseName}`,
          message: `Completed consecutive clean top-rep sessions — ready for ${readyLoadBumps[0].recommendedWeightKg} kg today.`,
          targetTab: 'today',
          tone: 'success',
        });
      }
    }
  }

  // 5. Recent Personal Record (last 3 days)
  if (prefs.prReminders && sessionsSorted.length > 0) {
    const recentWithPR = sessionsSorted.find((s) => {
      const ageDays = (Date.now() - new Date(s.finishedAt).getTime()) / (1000 * 60 * 60 * 24);
      return ageDays <= 3 && s.prsAchieved.length > 0;
    });
    if (recentWithPR) {
      const id = `rem_pr_${recentWithPR.id}`;
      if (!dismissed.has(id)) {
        reminders.push({
          id,
          kind: 'pr',
          title: `New Personal Record logged`,
          message: `${recentWithPR.prsAchieved.length} PR${recentWithPR.prsAchieved.length > 1 ? 's' : ''} achieved on ${recentWithPR.finishedAt.slice(0, 10)}. Keep form crisp!`,
          actionLabel: 'View report',
          targetTab: 'reports',
          tone: 'success',
        });
      }
    }
  }

  // 6. Upcoming Session Preview (when today is rest or completed)
  if (prefs.workoutReminders && (trainedToday || todayPlan?.isRecoveryDay)) {
    const nextTrainDay = db.adaptiveSchedule.find(
      (d) => d.date > today && !d.isRecoveryDay && d.exercises.length > 0
    );
    if (nextTrainDay) {
      const id = `rem_upcoming_${nextTrainDay.date}`;
      if (!dismissed.has(id)) {
        reminders.push({
          id,
          kind: 'upcoming',
          title: `Next session: ${nextTrainDay.title}`,
          message: `Scheduled for ${nextTrainDay.date} · ${nextTrainDay.focusLabel} (~${nextTrainDay.estimatedMinutes} min).`,
          actionLabel: '7-day plan',
          targetTab: 'schedule',
          tone: 'neutral',
        });
      }
    }
  }

  // Keep UI calm: cap visible reminders to max 3 high-priority items
  return reminders.slice(0, 3);
}
