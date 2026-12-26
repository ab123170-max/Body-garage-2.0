import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Brain,
  CheckCircle2,
  ClipboardList,
  Dumbbell,
  Flame,
  Info,
  Loader2,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  Video,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { AdaptiveDailyWorkout, Exercise, RecoveryStatusLabel } from '../../types/fitness';
import { getExerciseById } from '../../data/exercises';
import { computeSubMuscleRecoveryMap } from '../../engines/muscleIntelligence';
import {
  buildAnonymizedCoachContext,
  computeFitnessMonitorMetrics,
  pingGeminiServer,
  requestGeminiFitnessReport,
  requestGeminiWorkoutPlan,
} from '../../engines/geminiTrainerClient';
import { formatWeight, todayISO } from '../../engines/science';
import { EmptyState, MetaRow } from '../ui/Primitives';
import { MentorMarkdown } from '../MentorMarkdown';
import { ExerciseVideoModal } from '../ExerciseVideoPlayer';
import { VideoSearchTarget } from '../../engines/videoSearch';
import { ExerciseKnowledgeModal } from './ExerciseKnowledgeModal';

const GEMINI_QUICK_PROMPTS = [
  'What should I train today?',
  'Which dumbbell weight should I use?',
  'I cannot complete 12 repetitions.',
  'Review my missed workouts',
  'How is my consistency?',
];

function badgeTone(status: RecoveryStatusLabel | string): string {
  if (status === 'NEEDS RECOVERY') return 'text-red-600 dark:text-red-400 bg-red-500/12 border-red-500/30';
  if (status === 'MODERATE FATIGUE') return 'text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-500/30';
  return 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 border-emerald-500/30';
}

function progressionLabel(status: string): string {
  if (status === 'increase_weight') return 'Increase Weight';
  if (status === 'increase_reps') return 'Add Reps';
  if (status === 'deload') return 'Deload / Safety';
  if (status === 'hold') return 'Hold Load';
  return 'Baseline';
}

export function GeminiTrainerDashboard({
  onStartWorkout,
}: {
  onStartWorkout: (workout: AdaptiveDailyWorkout) => void;
}) {
  const {
    db,
    saveGeminiPlanProposal,
    approveGeminiPlanProposal,
    dismissGeminiPlanProposal,
    saveGeminiReport,
    addAdaptiveCoachMessage,
    clearAdaptiveCoachMessages,
    toast,
  } = useApp();

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [healthStatus, setHealthStatus] = useState<{
    checked: boolean;
    model: string;
    geminiConfigured: boolean;
  }>({ checked: false, model: 'gemini-helium', geminiConfigured: false });
  const [pingState, setPingState] = useState<{
    testing: boolean;
    ok?: boolean;
    latencyMs?: number;
    model?: string;
    message?: string;
  }>({ testing: false });

  const [goalNote, setGoalNote] = useState('');
  const [planningLoading, setPlanningLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [knowledgeEx, setKnowledgeEx] = useState<{
    exercise: Exercise;
    sets?: number;
    reps?: string;
    restSec?: number;
  } | null>(null);
  const [videoTarget, setVideoTarget] = useState<VideoSearchTarget | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const checkHealth = async () => {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) return;
      const json = (await res.json()) as { model?: string; geminiConfigured?: boolean };
      setHealthStatus({
        checked: true,
        model: json.model || 'gemini-helium',
        geminiConfigured: Boolean(json.geminiConfigured),
      });
    } catch {
      setHealthStatus((prev) => ({ ...prev, checked: true, geminiConfigured: false }));
    }
  };

  const handleTestConnection = async () => {
    setPingState({ testing: true });
    await checkHealth();
    const res = await pingGeminiServer();
    if (res.ok) {
      setPingState({
        testing: false,
        ok: true,
        latencyMs: res.latencyMs,
        model: res.model,
        message: `Verified live response from ${res.model}${res.latencyMs !== undefined ? ` in ${res.latencyMs} ms` : ''}.`,
      });
      toast(`Gemini connected (${res.latencyMs ?? '?'} ms)`, 'success');
    } else {
      setPingState({
        testing: false,
        ok: false,
        model: res.model,
        message: res.error || 'Gemini connection test failed.',
      });
      toast('Gemini connection test failed', 'warning');
    }
  };

  useEffect(() => {
    if (isOnline) void checkHealth();
  }, [isOnline]);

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

  const monitor = useMemo(
    () => computeFitnessMonitorMetrics(db, subMuscleMap),
    [db, subMuscleMap]
  );

  const today = todayISO();
  const todayWorkout = db.adaptiveSchedule.find((d) => d.date === today) || db.adaptiveSchedule[0];
  const pendingProposal = db.aiPlanProposals.find((p) => p.status === 'pending');

  const handleGeneratePlan = async () => {
    setPlanError(null);
    setPlanningLoading(true);
    const result = await requestGeminiWorkoutPlan(db, subMuscleMap, goalNote.trim());
    setPlanningLoading(false);
    if (!result.ok || !result.data) {
      setPlanError(result.error || 'Could not reach Gemini AI Trainer right now.');
      toast('AI plan request unavailable — local plan unchanged', 'warning');
      return;
    }
    saveGeminiPlanProposal(result.data);
    setGoalNote('');
    toast('New AI workout proposal ready for your review', 'success');
  };

  const handleGenerateReport = async () => {
    setReportError(null);
    setReportLoading(true);
    const result = await requestGeminiFitnessReport(db, monitor);
    setReportLoading(false);
    if (!result.ok || !result.data) {
      setReportError(result.error || 'Could not generate Gemini report right now.');
      return;
    }
    saveGeminiReport(result.data);
    toast('Personal training report analyzed by Gemini', 'success');
  };

  const handleAskGemini = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || chatSending) return;
    setChatError(null);
    setChatInput('');
    addAdaptiveCoachMessage({ role: 'user', text: q, source: 'user' });
    setChatSending(true);

    try {
      const history = db.adaptiveCoachMessages
        .slice(-8)
        .filter((m) => m.source === 'gemini' || m.role === 'user')
        .map((m) => ({ role: m.role === 'user' ? 'user' : 'model', text: m.text }));

      const res = await fetch('/api/adaptive/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          contextSummary: buildAnonymizedCoachContext(db, subMuscleMap, monitor),
          conversationHistory: history,
        }),
      });
      const json = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !json.reply) {
        setChatError(
          json.error || 'Gemini AI Trainer is currently unavailable. Your local workout data and charts remain fully accessible.'
        );
        return;
      }
      addAdaptiveCoachMessage({ role: 'trainer', text: json.reply, source: 'gemini' });
    } catch {
      setChatError(
        'Offline or server unreachable. No AI response was generated — try again when connected.'
      );
    } finally {
      setChatSending(false);
    }
  };

  const geminiLive = isOnline && healthStatus.geminiConfigured;

  return (
    <div className="space-y-5">
      {/* 1. HEADER & SYNC STATUS BAR */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Gemini AI Personal Trainer
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                  geminiLive
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30'
                }`}
              >
                {geminiLive ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {geminiLive
                  ? `Live · ${healthStatus.model}`
                  : isOnline && healthStatus.checked
                  ? 'Offline / Key Not Configured'
                  : isOnline
                  ? 'Checking AI Status…'
                  : 'Offline Mode'}
              </span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#111318] dark:text-white">
              Intelligent Workout & Fitness Monitor
            </h2>
            <MetaRow
              items={[
                `Records synced: ${db.workoutSessions.length} workouts`,
                `${db.exerciseFeedback.length} feedback logs`,
                db.lastAiSyncAt
                  ? `Last AI sync: ${new Date(db.lastAiSyncAt).toLocaleString()}`
                  : 'No AI sync yet',
                'Anonymous profile only (no name/email sent)',
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => void handleTestConnection()}
              disabled={pingState.testing}
              className="min-h-[44px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/45 bg-white dark:bg-[#171B22] text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-1.5 disabled:opacity-50"
            >
              {pingState.testing ? (
                <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
              ) : (
                <Wifi className="w-4 h-4 text-orange-500" />
              )}
              Test Connection
            </button>
            <button
              onClick={() => void checkHealth()}
              aria-label="Refresh AI status"
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/45 flex items-center justify-center text-[#5A6270] dark:text-[#949BA6]"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={() => void handleGenerateReport()}
              disabled={reportLoading}
              className="min-h-[44px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/45 bg-white dark:bg-[#171B22] text-xs font-semibold text-[#111318] dark:text-white flex items-center gap-1.5 disabled:opacity-50"
            >
              {reportLoading ? <Loader2 className="w-4 h-4 animate-spin text-orange-500" /> : <ClipboardList className="w-4 h-4 text-orange-500" />}
              Analyze Report
            </button>
          </div>
        </div>

        {pingState.message && (
          <div
            className={`rounded-xl p-3 text-xs flex items-start gap-2 border ${
              pingState.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
            }`}
          >
            {pingState.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
            )}
            <span>{pingState.message}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[#E2E5EA] dark:border-[#222730]">
          <input
            type="text"
            value={goalNote}
            onChange={(e) => setGoalNote(e.target.value)}
            placeholder="Optional focus note for today (e.g., '30 min dumbbell upper body, sore legs')..."
            className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs text-[#111318] dark:text-white focus:outline-none focus:border-orange-500"
          />
          <button
            onClick={() => void handleGeneratePlan()}
            disabled={planningLoading}
            className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            {planningLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            Generate Today&apos;s AI Plan
          </button>
        </div>

        {planError && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{planError}</span>
          </div>
        )}
      </section>

      {/* 2. PENDING AI PLAN APPROVAL CARD (EXPLICIT APPROVAL GATE) */}
      {pendingProposal && (
        <section className="rounded-2xl bg-orange-600/8 border-2 border-orange-500/50 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                  Awaiting Your Approval
                </span>
                {pendingProposal.isSignificantChange && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                    Significant Change
                  </span>
                )}
              </div>
              <h3 className="text-lg font-extrabold text-[#111318] dark:text-white">
                {pendingProposal.title}
              </h3>
              <MetaRow
                items={[
                  pendingProposal.focusLabel,
                  `~${pendingProposal.estimatedMinutes} min`,
                  `${pendingProposal.exercises.length} exercises`,
                  `Model: ${pendingProposal.model}`,
                ]}
              />
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                onClick={() => approveGeminiPlanProposal(pendingProposal.id)}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                Approve &amp; Apply to Today
              </button>
              <button
                onClick={() => dismissGeminiPlanProposal(pendingProposal.id)}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-white dark:bg-[#13161B] text-xs font-semibold text-[#5A6270] dark:text-[#C5CBD6] flex items-center gap-1.5 hover:border-red-500/40"
              >
                <XCircle className="w-4 h-4" />
                Dismiss
              </button>
            </div>
          </div>

          <p className="text-xs text-[#111318] dark:text-[#E5E9F0] leading-relaxed">
            <strong className="text-orange-600 dark:text-orange-400">AI Rationale: </strong>
            {pendingProposal.coachRationale}
          </p>

          {pendingProposal.rescheduleAdvice && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-900 dark:text-amber-200">
              <strong>Missed Session Advice: </strong>
              {pendingProposal.rescheduleAdvice}
            </div>
          )}

          {pendingProposal.safetyNotice && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{pendingProposal.safetyNotice}</span>
            </div>
          )}

          {/* Proposed Exercises */}
          <div className="space-y-2">
            {pendingProposal.exercises.map((rec, idx) => {
              const ex = getExerciseById(rec.exerciseId);
              if (!ex) return null;
              return (
                <div
                  key={`${rec.exerciseId}-${idx}`}
                  className="rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-[#949BA6] font-bold">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="font-bold text-[#111318] dark:text-white">{ex.name}</span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-orange-600/10 text-orange-700 dark:text-orange-300">
                        {progressionLabel(rec.progressionStatus)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] sm:pl-6">{rec.reason}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 sm:pl-2">
                    <div className="font-mono-num text-right">
                      <p className="font-extrabold text-orange-600 dark:text-orange-400">
                        {rec.recommendedWeightKg > 0
                          ? formatWeight(rec.recommendedWeightKg, db.settings.units)
                          : 'BW'}
                      </p>
                      <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                        {rec.sets}×{rec.repRange} · {rec.restSec}s
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        setKnowledgeEx({
                          exercise: ex,
                          sets: rec.sets,
                          reps: rec.repRange,
                          restSec: rec.restSec,
                        })
                      }
                      aria-label={`View knowledge card for ${ex.name}`}
                      className="min-h-[40px] min-w-[40px] rounded-lg border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center hover:border-orange-500/45"
                    >
                      <Info className="w-4 h-4 text-orange-500" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {(pendingProposal.warmup.length > 0 || pendingProposal.cooldown.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {pendingProposal.warmup.length > 0 && (
                <div className="rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] p-3">
                  <p className="font-bold text-[#111318] dark:text-white mb-1">Warm-Up Cues</p>
                  <ul className="list-disc list-inside text-[#5A6270] dark:text-[#949BA6] space-y-0.5">
                    {pendingProposal.warmup.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
              {pendingProposal.cooldown.length > 0 && (
                <div className="rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] p-3">
                  <p className="font-bold text-[#111318] dark:text-white mb-1">Cooldown Cues</p>
                  <ul className="list-disc list-inside text-[#5A6270] dark:text-[#949BA6] space-y-0.5">
                    {pendingProposal.cooldown.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 3. TODAY'S ACTIVE PRESCRIPTION SNAPSHOT */}
      {todayWorkout && (
        <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                Today&apos;s Active Plan
              </p>
              <h3 className="text-lg font-extrabold text-[#111318] dark:text-white">
                {todayWorkout.title}
              </h3>
              <MetaRow
                items={[
                  todayWorkout.focusLabel,
                  `~${todayWorkout.estimatedMinutes} min`,
                  `Status: ${todayWorkout.status}`,
                ]}
              />
            </div>
            {!todayWorkout.isRecoveryDay && todayWorkout.exercises.length > 0 && (
              <button
                onClick={() => onStartWorkout(todayWorkout)}
                className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center justify-center gap-2 shrink-0"
              >
                <Play className="w-4 h-4 fill-current" /> Start Workout
              </button>
            )}
          </div>

          {todayWorkout.exercises.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {todayWorkout.exercises.map((rx) => {
                const exMeta = getExerciseById(rx.exerciseId);
                return (
                  <div
                    key={rx.exerciseId}
                    className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#111318] dark:text-white truncate">
                        {rx.exerciseName}
                      </p>
                      <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] font-mono-num">
                        {rx.recommendedWeightKg > 0
                          ? `${formatWeight(rx.recommendedWeightKg, db.settings.units)} · `
                          : 'BW · '}
                        {rx.sets}×{rx.repRange} · {progressionLabel(rx.progressionAction)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {exMeta && (
                        <button
                          onClick={() =>
                            setKnowledgeEx({
                              exercise: exMeta,
                              sets: rx.sets,
                              reps: rx.repRange,
                              restSec: rx.restSec,
                            })
                          }
                          aria-label={`Instructions for ${rx.exerciseName}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center hover:border-orange-500/45"
                        >
                          <Info className="w-3.5 h-3.5 text-orange-500" />
                        </button>
                      )}
                      <button
                        onClick={() =>
                          setVideoTarget({
                            exerciseName: rx.exerciseName,
                            muscleGroup: rx.primaryMuscle,
                            equipment: rx.equipment,
                          })
                        }
                        aria-label={`Video for ${rx.exerciseName}`}
                        className="min-h-[38px] min-w-[38px] rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center hover:border-orange-500/45"
                      >
                        <Video className="w-3.5 h-3.5 text-orange-500" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">{todayWorkout.coachBriefing}</p>
          )}
        </section>
      )}

      {/* 4. FITNESS MONITOR DASHBOARD (REAL LOCAL DATA) */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-orange-500" /> AI Fitness Monitor
            </h3>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
              Calculated strictly from your recorded local workouts, weigh-ins, and feedback — zero placeholder numbers.
            </p>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Today</p>
            <p className="font-bold text-sm text-[#111318] dark:text-white mt-1 flex items-center gap-1">
              {monitor.completedToday ? (
                <><CheckCircle2 className="w-4 h-4 text-emerald-500" /> Done</>
              ) : (
                'Pending'
              )}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Weekly Plan</p>
            <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
              {monitor.weeklyCompletionPct}%
            </p>
            <p className="text-[10px] text-[#5A6270]">
              {monitor.weeklySessionsCompleted}/{monitor.weeklySessionsTarget} sessions
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Consistency</p>
            <p className="font-mono-num text-lg font-extrabold text-orange-600 dark:text-orange-400">
              {monitor.consistencyScore}/100
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Total PRs</p>
            <p className="font-mono-num text-lg font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <Trophy className="w-4 h-4" /> {monitor.totalPRs}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Body Weight</p>
            <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
              {formatWeight(monitor.latestBodyWeightKg, db.settings.units)}
            </p>
            <p className="text-[10px] text-[#5A6270]">
              {monitor.weightChange30dKg !== null
                ? `${monitor.weightChange30dKg >= 0 ? '+' : ''}${monitor.weightChange30dKg} kg trend`
                : 'Log more weigh-ins'}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5">
            <p className="text-[#5A6270] dark:text-[#949BA6]">Pain Flags (7d)</p>
            <p
              className={`font-mono-num text-lg font-extrabold ${
                monitor.painIncidents7d > 0 ? 'text-red-500' : 'text-[#111318] dark:text-white'
              }`}
            >
              {monitor.painIncidents7d}
            </p>
          </div>
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Volume 7d */}
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-orange-500" /> 7-Day Training Volume (kg)
              </p>
              <span className="font-mono-num text-[11px] text-[#5A6270]">
                {monitor.weeklyVolumeKg.toLocaleString()} kg
              </span>
            </div>
            {monitor.weeklyVolumeKg > 0 ? (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monitor.volumeSeries7d} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#949BA6', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#949BA6', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#13161B', border: '1px solid #262C36', borderRadius: '10px', fontSize: '11px', color: '#F2F4F7' }}
                    />
                    <Bar dataKey="volumeKg" fill="#EA580C" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                title="No volume logged yet"
                description="Finish a workout session to chart daily tonnage."
              />
            )}
          </div>

          {/* Muscle-Group Frequency */}
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-2">
            <p className="text-xs font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <Dumbbell className="w-3.5 h-3.5 text-orange-500" /> Muscle-Group Sets (Last 7 Days)
            </p>
            {monitor.muscleFrequency.length > 0 ? (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monitor.muscleFrequency} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                    <XAxis dataKey="muscle" tick={{ fill: '#949BA6', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#949BA6', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#13161B', border: '1px solid #262C36', borderRadius: '10px', fontSize: '11px', color: '#F2F4F7' }}
                    />
                    <Bar dataKey="sets" fill="#16A34A" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                title="No muscle frequency yet"
                description="Logged working sets will display distribution across muscle groups."
              />
            )}
          </div>

          {/* Strength Progression */}
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-2">
            <p className="text-xs font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-orange-500" /> Strength Progression{' '}
              {monitor.topLiftName ? `(${monitor.topLiftName} est. 1RM)` : ''}
            </p>
            {monitor.strengthSeries.length >= 2 ? (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monitor.strengthSeries} margin={{ top: 6, right: 10, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#949BA6', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#949BA6', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#13161B', border: '1px solid #262C36', borderRadius: '10px', fontSize: '11px', color: '#F2F4F7' }}
                    />
                    <Line type="monotone" dataKey="est1RM" stroke="#EA580C" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                title="Need 2+ weighted sessions"
                description="Log weighted sets across at least two workouts to chart estimated 1RM progression."
              />
            )}
          </div>

          {/* Body Weight Trend */}
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-2">
            <p className="text-xs font-bold text-[#111318] dark:text-white">Body-Weight Trend (kg)</p>
            {monitor.weightSeries.length >= 2 ? (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monitor.weightSeries} margin={{ top: 6, right: 10, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#949BA6', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis domain={['auto', 'auto']} tick={{ fill: '#949BA6', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#13161B', border: '1px solid #262C36', borderRadius: '10px', fontSize: '11px', color: '#F2F4F7' }}
                    />
                    <Line type="monotone" dataKey="weightKg" stroke="#0EA5E9" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                title="Need 2+ weigh-ins"
                description="Record your body weight in the Progress tab to plot a trend line."
              />
            )}
          </div>
        </div>

        {/* Exercise Performance Matrix */}
        {monitor.exercisePerformance.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-[#111318] dark:text-white uppercase tracking-wider">
              Exercise Performance Matrix
            </h4>
            <div className="overflow-x-auto rounded-xl border border-[#E2E5EA] dark:border-[#262C36]">
              <table className="w-full text-left text-xs min-w-[640px]">
                <thead className="bg-[#F5F6F8] dark:bg-[#171B22] text-[#5A6270] dark:text-[#949BA6]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Exercise</th>
                    <th className="px-3 py-2.5 font-semibold">Prev Load</th>
                    <th className="px-3 py-2.5 font-semibold">Sets × Target</th>
                    <th className="px-3 py-2.5 font-semibold">Effort</th>
                    <th className="px-3 py-2.5 font-semibold">Form</th>
                    <th className="px-3 py-2.5 font-semibold">Recovery</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E5EA] dark:divide-[#222730]">
                  {monitor.exercisePerformance.slice(0, 12).map((row) => (
                    <tr key={row.exerciseId}>
                      <td className="px-3 py-2.5 font-semibold text-[#111318] dark:text-white">
                        {row.exerciseName}{' '}
                        {row.hasPR && (
                          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            PR
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono-num text-[#5A6270] dark:text-[#C5CBD6]">
                        {row.previousWeightKg > 0
                          ? `${formatWeight(row.previousWeightKg, db.settings.units)} × ${row.previousReps}`
                          : `BW × ${row.previousReps}`}
                      </td>
                      <td className="px-3 py-2.5 font-mono-num text-[#5A6270] dark:text-[#C5CBD6]">
                        {row.completedSets} × {row.targetReps}
                      </td>
                      <td className="px-3 py-2.5 font-mono-num text-[#5A6270] dark:text-[#C5CBD6]">
                        {row.difficulty}/5
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                            row.formConfidence === 'Clean'
                              ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 border-emerald-500/30'
                              : 'text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-500/30'
                          }`}
                        >
                          {row.formConfidence}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${badgeTone(
                            row.recoveryStatus
                          )}`}
                        >
                          {row.recoveryStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* 5. PERSONAL TRAINING REPORT (GEMINI ANALYSIS + LOCAL) */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-orange-500" /> Personal Training Report
            </h3>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
              Daily, weekly, and monthly assessment generated on demand from your real training logs.
            </p>
          </div>
          <button
            onClick={() => void handleGenerateReport()}
            disabled={reportLoading}
            className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
          >
            {reportLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Analyze with Gemini
          </button>
        </div>

        {reportError && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{reportError}</span>
          </div>
        )}

        {db.latestAiReport ? (
          <div className="space-y-3 text-xs">
            <MetaRow
              items={[
                `Generated ${new Date(db.latestAiReport.generatedAt).toLocaleString()}`,
                `Model: ${db.latestAiReport.model}`,
              ]}
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5 space-y-1">
                <p className="font-bold text-orange-600 dark:text-orange-400">Daily</p>
                <p className="text-[#111318] dark:text-[#E5E9F0] leading-relaxed">{db.latestAiReport.dailySummary}</p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5 space-y-1">
                <p className="font-bold text-orange-600 dark:text-orange-400">Weekly</p>
                <p className="text-[#111318] dark:text-[#E5E9F0] leading-relaxed">{db.latestAiReport.weeklySummary}</p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5 space-y-1">
                <p className="font-bold text-orange-600 dark:text-orange-400">Monthly</p>
                <p className="text-[#111318] dark:text-[#E5E9F0] leading-relaxed">{db.latestAiReport.monthlySummary}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5 space-y-1">
                <p className="font-bold text-[#111318] dark:text-white">Strength Development</p>
                <p className="text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">{db.latestAiReport.strengthDevelopment}</p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5 space-y-1">
                <p className="font-bold text-[#111318] dark:text-white">Body-Weight Trend</p>
                <p className="text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">{db.latestAiReport.bodyWeightTrend}</p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5 space-y-1">
                <p className="font-bold text-[#111318] dark:text-white">Consistency</p>
                <p className="text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">{db.latestAiReport.consistencyAssessment}</p>
              </div>
            </div>
            {db.latestAiReport.recommendedImprovements.length > 0 && (
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5 space-y-1.5">
                <p className="font-bold text-[#111318] dark:text-white">Recommended Improvements</p>
                <ul className="list-disc list-inside text-[#5A6270] dark:text-[#C5CBD6] space-y-1">
                  {db.latestAiReport.recommendedImprovements.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/25 p-3 text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{db.latestAiReport.safetyAndRecoveryNotes}</span>
            </div>
          </div>
        ) : (
          <EmptyState
            title="No Gemini report generated yet"
            description="Tap Analyze with Gemini to get a structured daily, weekly, and monthly assessment based on your real local data."
          />
        )}
      </section>

      {/* 6. ASK GEMINI (GEMINI TRAINER CHAT) */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <Brain className="w-4 h-4 text-orange-500" /> Ask Gemini Trainer
            </h3>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
              Conversational training guidance powered by live Gemini using anonymized progress records.
            </p>
          </div>
          {db.adaptiveCoachMessages.length > 0 && (
            <button
              onClick={() => {
                clearAdaptiveCoachMessages();
                setChatError(null);
              }}
              className="text-xs font-semibold text-[#5A6270] hover:text-red-500 shrink-0"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {GEMINI_QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              onClick={() => void handleAskGemini(prompt)}
              disabled={chatSending}
              className="min-h-[38px] px-3 rounded-lg bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold text-[#111318] dark:text-[#E5E9F0] hover:border-orange-500/45 disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {chatError && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{chatError}</span>
          </div>
        )}

        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
          {db.adaptiveCoachMessages.length === 0 ? (
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 text-xs text-[#5A6270] dark:text-[#949BA6]">
              Ask Gemini about today&apos;s workout, starting dumbbell weights, missed sessions, or how to adjust sets and reps safely.
            </div>
          ) : (
            db.adaptiveCoachMessages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-2xl p-4 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-orange-600 text-white ml-8'
                    : 'bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] mr-4'
                }`}
              >
                {msg.role === 'trainer' && (
                  <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 mb-1">
                    {msg.source === 'gemini' ? 'GEMINI TRAINER · Live' : 'Local Engine'}
                  </p>
                )}
                {msg.role === 'trainer' ? (
                  <MentorMarkdown text={msg.text} />
                ) : (
                  <p>{msg.text}</p>
                )}
              </div>
            ))
          )}
          {chatSending && (
            <div className="flex items-center gap-2 text-xs text-[#5A6270] dark:text-[#949BA6] pl-2">
              <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
              Consulting Gemini Trainer...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAskGemini(chatInput);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Ask Gemini about weights, sets, recovery, or missed workouts..."
            className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs text-[#111318] dark:text-white focus:outline-none focus:border-orange-500"
          />
          <button
            type="submit"
            disabled={chatSending || !chatInput.trim()}
            aria-label="Send message to Gemini Trainer"
            className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-white flex items-center justify-center"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </section>

      {/* Modals */}
      <ExerciseKnowledgeModal
        open={Boolean(knowledgeEx)}
        exercise={knowledgeEx?.exercise || null}
        prescribedSets={knowledgeEx?.sets}
        prescribedReps={knowledgeEx?.reps}
        prescribedRestSec={knowledgeEx?.restSec}
        onClose={() => setKnowledgeEx(null)}
        onOpenVideo={(ex) => {
          setKnowledgeEx(null);
          setVideoTarget({
            exerciseName: ex.name,
            muscleGroup: ex.primaryMuscle,
            equipment: ex.equipment,
          });
        }}
        onSelectAlternative={(alt) =>
          setKnowledgeEx({
            exercise: alt,
            sets: alt.defaultSets,
            reps: alt.defaultReps,
            restSec: alt.defaultRestSec,
          })
        }
      />

      <ExerciseVideoModal
        open={Boolean(videoTarget)}
        onClose={() => setVideoTarget(null)}
        target={videoTarget}
        autoPlayFirst
      />
    </div>
  );
}
