import { DatabaseState } from '../types/fitness';
import { MoodOption } from '../types/localDb';
import { ACCOUNTABILITY_DELAY_TEMPLATES, MORNING_MOOD_CARDS } from '../data/motivationalContent';
import { logNotificationHistoryEntry } from '../storage/localDb';
import { sendSystemNotification } from './alarmAudio';
import { speakMotivationText } from './motivationEngine';
import { todayISO } from './science';

export type AccountabilityStage =
  | 'completed'
  | 'in_progress'
  | 'postponed'
  | 'rest_recommended'
  | 'on_track'
  | 'planned_reminder'
  | 'first_delay'
  | 'second_delay'
  | 'third_delay'
  | 'long_delay'
  | 'final_gentle';

export interface AccountabilitySettings {
  enabled: boolean;
  morningMotivationHHMM: string;
  plannedWorkoutHHMM: string;
  firstDelayOffsetMin: number;
  secondDelayOffsetMin: number;
  thirdDelayOffsetMin: number;
  eveningReminderHHMM: string;
  maxRemindersPerDay: number;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  vibrationEnabled: boolean;
  language: 'en' | 'ne';
}

export interface AccountabilityDailyState {
  dateISO: string;
  workoutOpenedAt: string | null;
  workoutStartedAt: string | null;
  workoutCompletedAt: string | null;
  postponedToHHMM: string | null;
  restDeclaredReason: 'illness' | 'pain' | 'exhaustion' | null;
  firedStages: string[];
  deliveredMessages: string[];
  remindersSentToday: number;
  delayedDatesHistory: string[]; // dates where workout started >= 15m late or missed
}

export interface AccountabilitySnapshot {
  dateISO: string;
  scheduledHHMM: string;
  actualStartHHMM: string | null;
  delayMinutes: number;
  stage: AccountabilityStage;
  statusLabel: string;
  workoutOpened: boolean;
  workoutStarted: boolean;
  workoutCompleted: boolean;
  delayedCountThisWeek: number;
  weeklyConsistencyPct: number;
  restDaysThisWeek: number;
  activeMessage: string | null;
  messageSource: 'gemini_ai' | 'offline_template';
  shouldStopReminders: boolean;
}

const SETTINGS_KEY = 'bg_accountability_settings_v1';
const STATE_KEY = 'bg_accountability_state_v1';

export const DEFAULT_ACCOUNTABILITY_SETTINGS: AccountabilitySettings = {
  enabled: true,
  morningMotivationHHMM: '07:00',
  plannedWorkoutHHMM: '07:30',
  firstDelayOffsetMin: 15,
  secondDelayOffsetMin: 45,
  thirdDelayOffsetMin: 90,
  eveningReminderHHMM: '20:30',
  maxRemindersPerDay: 4,
  soundEnabled: true,
  voiceEnabled: false,
  vibrationEnabled: true,
  language: 'en',
};

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '07:30').split(':').map((n) => parseInt(n, 10) || 0);
  return h * 60 + m;
}

function nowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

export function loadAccountabilitySettings(): AccountabilitySettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_ACCOUNTABILITY_SETTINGS };
    return { ...DEFAULT_ACCOUNTABILITY_SETTINGS, ...(JSON.parse(raw) as Partial<AccountabilitySettings>) };
  } catch {
    return { ...DEFAULT_ACCOUNTABILITY_SETTINGS };
  }
}

export function saveAccountabilitySettings(settings: AccountabilitySettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

function createEmptyDailyState(dateISO: string, prevDelayed: string[] = []): AccountabilityDailyState {
  return {
    dateISO,
    workoutOpenedAt: null,
    workoutStartedAt: null,
    workoutCompletedAt: null,
    postponedToHHMM: null,
    restDeclaredReason: null,
    firedStages: [],
    deliveredMessages: [],
    remindersSentToday: 0,
    delayedDatesHistory: prevDelayed.slice(-60),
  };
}

export function loadAccountabilityState(): AccountabilityDailyState {
  const today = todayISO();
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return createEmptyDailyState(today);
    const parsed = JSON.parse(raw) as AccountabilityDailyState;
    if (parsed.dateISO !== today) {
      const delayed = Array.isArray(parsed.delayedDatesHistory) ? [...parsed.delayedDatesHistory] : [];
      if (parsed.firedStages?.includes('first_delay') && !delayed.includes(parsed.dateISO)) {
        delayed.push(parsed.dateISO);
      }
      const fresh = createEmptyDailyState(today, delayed);
      saveAccountabilityState(fresh);
      return fresh;
    }
    return parsed;
  } catch {
    return createEmptyDailyState(today);
  }
}

export function saveAccountabilityState(state: AccountabilityDailyState): void {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function markAccountabilityWorkoutOpened(): AccountabilityDailyState {
  const st = loadAccountabilityState();
  if (!st.workoutOpenedAt) {
    st.workoutOpenedAt = new Date().toISOString();
    saveAccountabilityState(st);
  }
  return st;
}

export function markAccountabilityWorkoutStarted(): AccountabilityDailyState {
  const st = loadAccountabilityState();
  if (!st.workoutStartedAt) {
    st.workoutStartedAt = new Date().toISOString();
    saveAccountabilityState(st);
  }
  return st;
}

export function markAccountabilityWorkoutCompleted(): AccountabilityDailyState {
  const st = loadAccountabilityState();
  const now = new Date().toISOString();
  st.workoutStartedAt = st.workoutStartedAt || now;
  st.workoutCompletedAt = now;
  saveAccountabilityState(st);
  return st;
}

export function postponeTodayWorkout(newTimeHHMM: string): AccountabilityDailyState {
  const st = loadAccountabilityState();
  st.postponedToHHMM = newTimeHHMM;
  st.firedStages = []; // Allow fresh schedule at new postponed time
  saveAccountabilityState(st);
  void logNotificationHistoryEntry({
    workout_id: null,
    notification_type: 'workout_postponed',
    message: `Workout gently postponed to ${newTimeHHMM}.`,
    scheduled_at: new Date().toISOString(),
    delivered_at: new Date().toISOString(),
    notification_status: 'dismissed',
  });
  return st;
}

export function declareRestForReason(reason: 'illness' | 'pain' | 'exhaustion'): AccountabilityDailyState {
  const st = loadAccountabilityState();
  st.restDeclaredReason = reason;
  saveAccountabilityState(st);
  return st;
}

export function clearDeclaredRest(): AccountabilityDailyState {
  const st = loadAccountabilityState();
  st.restDeclaredReason = null;
  saveAccountabilityState(st);
  return st;
}

export function buildMoodDelayMessage(params: {
  stage: 'first_delay' | 'second_delay' | 'third_delay' | 'long_delay' | 'final_gentle';
  mood: MoodOption;
  language: 'en' | 'ne';
  previousMessages: string[];
}): string {
  const pool = ACCOUNTABILITY_DELAY_TEMPLATES[params.stage][params.language] || ACCOUNTABILITY_DELAY_TEMPLATES[params.stage].en;
  const fresh = pool.filter((m) => !params.previousMessages.includes(m));
  const baseMsg = (fresh.length > 0 ? fresh : pool)[0];

  const moodMeta = MORNING_MOOD_CARDS.find((m) => m.id === params.mood);
  if (!moodMeta) return baseMsg;

  if (params.language === 'ne') {
    if (params.mood === 'tired' || params.mood === 'sore') {
      return `${baseMsg} (थकान भए हल्का १०–१५ मिनेटको स्ट्रेचिङ पनि पर्याप्त हुन्छ।)`;
    }
    if (params.mood === 'sad') {
      return `${baseMsg} (आज आफैंप्रति कोमल रहनुहोस्।)`;
    }
    return baseMsg;
  }

  switch (params.mood) {
    case 'lazy':
      return `${baseMsg} (10-minute rule: just start the warm-up.)`;
    case 'tired':
    case 'sore':
      return `${baseMsg} (Low energy today? Lighter weights or mobility count.)`;
    case 'frustrated':
      return `${baseMsg} (No pressure for perfection—progress is quiet before it shows.)`;
    case 'confident':
    case 'motivated':
      return `${baseMsg} (Bring that fire to set one!)`;
    case 'sad':
      return `${baseMsg} (Be kind to yourself—gentle movement still wins.)`;
    default:
      return baseMsg;
  }
}

export function computeAccountabilitySnapshot(
  db: DatabaseState,
  mood: MoodOption = 'motivated',
  settings = loadAccountabilitySettings(),
  state = loadAccountabilityState()
): AccountabilitySnapshot {
  const today = todayISO();
  const completedToday =
    Boolean(state.workoutCompletedAt) ||
    db.workoutSessions.some((s) => (s.finishedAt || s.startedAt || '').slice(0, 10) === today);
  const startedToday = completedToday || Boolean(state.workoutStartedAt) || Boolean(db.activeWorkoutDraft);
  const scheduledHHMM = state.postponedToHHMM || db.routineState?.preferences?.workoutTimeHHMM || settings.plannedWorkoutHHMM;

  const schedMin = hhmmToMinutes(scheduledHHMM);
  const curMin = nowMinutes();
  const rawDelay = Math.max(0, curMin - schedMin);
  const delayMinutes = startedToday || completedToday ? 0 : rawDelay;

  // Weekly metrics from real local workoutSessions
  const weekCutoff = new Date();
  weekCutoff.setDate(weekCutoff.getDate() - 6);
  const weekStartISO = weekCutoff.toISOString().slice(0, 10);
  const uniqueTrainedDates = new Set(
    db.workoutSessions
      .map((s) => (s.finishedAt || s.startedAt || '').slice(0, 10))
      .filter((d) => d >= weekStartISO && d <= today)
  );
  const targetDays = Math.max(1, Math.min(7, db.profile.trainingDaysPerWeek || 4));
  const weeklyConsistencyPct = Math.min(100, Math.round((uniqueTrainedDates.size / targetDays) * 100));
  const restDaysThisWeek = Math.max(0, 7 - uniqueTrainedDates.size);
  const delayedCountThisWeek = state.delayedDatesHistory.filter((d) => d >= weekStartISO).length + (delayMinutes >= settings.firstDelayOffsetMin ? 1 : 0);

  let stage: AccountabilityStage = 'on_track';
  let statusLabel = 'On track';
  let shouldStopReminders = false;

  if (completedToday) {
    stage = 'completed';
    statusLabel = 'Completed — reminders stopped';
    shouldStopReminders = true;
  } else if (state.restDeclaredReason) {
    stage = 'rest_recommended';
    statusLabel = `Rest day (${state.restDeclaredReason})`;
    shouldStopReminders = true;
  } else if (startedToday) {
    stage = 'in_progress';
    statusLabel = 'In progress — reminders paused';
    shouldStopReminders = true;
  } else if (state.postponedToHHMM && curMin < schedMin) {
    stage = 'postponed';
    statusLabel = `Postponed to ${state.postponedToHHMM}`;
  } else if (curMin >= hhmmToMinutes(settings.eveningReminderHHMM) && rawDelay >= settings.thirdDelayOffsetMin) {
    stage = 'final_gentle';
    statusLabel = 'Evening check-in';
  } else if (rawDelay >= settings.thirdDelayOffsetMin + 45) {
    stage = 'long_delay';
    statusLabel = `Delayed ${rawDelay}m`;
  } else if (rawDelay >= settings.thirdDelayOffsetMin) {
    stage = 'third_delay';
    statusLabel = `Delayed ${rawDelay}m`;
  } else if (rawDelay >= settings.secondDelayOffsetMin) {
    stage = 'second_delay';
    statusLabel = `Delayed ${rawDelay}m`;
  } else if (rawDelay >= settings.firstDelayOffsetMin) {
    stage = 'first_delay';
    statusLabel = `Delayed ${rawDelay}m`;
  } else if (curMin >= schedMin) {
    stage = 'planned_reminder';
    statusLabel = 'Scheduled now';
  }

  let activeMessage: string | null = null;
  if (stage === 'rest_recommended') {
    activeMessage =
      settings.language === 'ne'
        ? 'तपाईंको शरीरलाई आराम आवश्यक छ। पानी पिउनुहोस्, हल्का आराम गर्नुहोस् र ठीक भएपछि फर्कनुहोस्।'
        : `Smart Coach recommends recovery for your ${state.restDeclaredReason}. Hydrate, rest well, and consult a healthcare professional if pain or illness persists.`;
  } else if (
    stage === 'first_delay' ||
    stage === 'second_delay' ||
    stage === 'third_delay' ||
    stage === 'long_delay' ||
    stage === 'final_gentle'
  ) {
    activeMessage = buildMoodDelayMessage({
      stage,
      mood,
      language: settings.language,
      previousMessages: state.deliveredMessages,
    });
  } else if (stage === 'planned_reminder') {
    activeMessage =
      settings.language === 'ne'
        ? `तपाईंको कसरतको समय भयो (${scheduledHHMM})। एक गिलास पानी पिएर वार्म-अप सुरु गरौं!`
        : `It's your planned workout time (${scheduledHHMM}). Grab water and start your warm-up whenever ready.`;
  }

  return {
    dateISO: today,
    scheduledHHMM,
    actualStartHHMM: state.workoutStartedAt ? state.workoutStartedAt.slice(11, 16) : null,
    delayMinutes,
    stage,
    statusLabel,
    workoutOpened: Boolean(state.workoutOpenedAt),
    workoutStarted: startedToday,
    workoutCompleted: completedToday,
    delayedCountThisWeek,
    weeklyConsistencyPct,
    restDaysThisWeek,
    activeMessage,
    messageSource: 'offline_template',
    shouldStopReminders,
  };
}

/**
 * Generates and optionally dispatches a NEW delay reminder (never repeating earlier messages),
 * persists to local `notification_history`, and attempts Capacitor LocalNotifications when available.
 */
export async function dispatchAccountabilityReminderIfDue(params: {
  db: DatabaseState;
  mood: MoodOption;
}): Promise<{ dispatched: boolean; message?: string; stage?: AccountabilityStage; source?: 'gemini_ai' | 'offline_template' }> {
  const settings = loadAccountabilitySettings();
  if (!settings.enabled) return { dispatched: false };

  const state = loadAccountabilityState();
  const snap = computeAccountabilitySnapshot(params.db, params.mood, settings, state);

  if (snap.shouldStopReminders) return { dispatched: false };
  if (state.remindersSentToday >= settings.maxRemindersPerDay) return { dispatched: false };
  if (
    snap.stage !== 'first_delay' &&
    snap.stage !== 'second_delay' &&
    snap.stage !== 'third_delay' &&
    snap.stage !== 'long_delay' &&
    snap.stage !== 'final_gentle'
  ) {
    return { dispatched: false };
  }
  if (state.firedStages.includes(snap.stage)) return { dispatched: false };

  let message = snap.activeMessage || buildMoodDelayMessage({
    stage: snap.stage,
    mood: params.mood,
    language: settings.language,
    previousMessages: state.deliveredMessages,
  });
  let source: 'gemini_ai' | 'offline_template' = 'offline_template';

  // Optional Gemini personalization for delay reminder
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 7000);
      const res = await fetch('/api/motivation/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          mode: 'delay_reminder',
          delayStage: snap.stage,
          delayMinutes: snap.delayMinutes,
          mood: params.mood,
          language: settings.language,
          athleteName: params.db.profile.name,
          fitnessGoal: params.db.profile.primaryGoal,
          previousMessages: state.deliveredMessages.slice(-4),
        }),
      });
      window.clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as { coachMessage?: string };
        if (data?.coachMessage && !state.deliveredMessages.includes(data.coachMessage)) {
          message = data.coachMessage;
          source = 'gemini_ai';
        }
      }
    } catch {
      // keep offline message cleanly
    }
  }

  // Persist anti-repeat state + local notification history
  state.firedStages.push(snap.stage);
  state.deliveredMessages.push(message);
  state.remindersSentToday += 1;
  if (snap.stage === 'first_delay' && !state.delayedDatesHistory.includes(snap.dateISO)) {
    state.delayedDatesHistory.push(snap.dateISO);
  }
  saveAccountabilityState(state);

  await logNotificationHistoryEntry({
    workout_id: null,
    notification_type: `accountability_${snap.stage}`,
    message,
    scheduled_at: new Date().toISOString(),
    delivered_at: new Date().toISOString(),
    notification_status: 'delivered',
  });

  // Deliver via browser Notification API + optional Capacitor LocalNotifications + voice + vibration
  sendSystemNotification('Muscle Mania Accountability Coach', message, `bg-accountability-${snap.stage}`);
  if (settings.vibrationEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([120, 60, 120]);
    } catch {
      // ignore
    }
  }
  if (settings.voiceEnabled) {
    speakMotivationText(message, settings.language);
  }

  // Capacitor native local notification scheduling if running inside Android APK
  try {
    const cap = (window as unknown as {
      Capacitor?: {
        Plugins?: {
          LocalNotifications?: {
            schedule: (opts: { notifications: Record<string, unknown>[] }) => Promise<unknown>;
          };
        };
      };
    }).Capacitor;
    if (cap?.Plugins?.LocalNotifications?.schedule) {
      await cap.Plugins.LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 100000),
            title: 'Muscle Mania Coach',
            body: message,
            schedule: { at: new Date(Date.now() + 1000) },
          },
        ],
      });
    }
  } catch {
    // Web fallback already handled
  }

  return { dispatched: true, message, stage: snap.stage, source };
}
