import { useEffect, useState } from 'react';
import {
  Bell,
  Clock,
  Flame,
  Heart,
  ImageDown,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  MORNING_MOOD_CARDS,
  MOTIVATION_CATEGORIES,
  SEED_MOTIVATIONAL_CONTENT,
} from '../../data/motivationalContent';
import {
  DailyMoodRow,
  MoodOption,
  MotivationCategory,
  MotivationHistoryRow,
  NotificationHistoryRow,
} from '../../types/localDb';
import {
  DailyMotivationBundle,
  computeMotivationStreak,
  downloadMotivationPoster,
  generateAndSaveDailyMotivation,
  goalToMotivationCategory,
  markMotivationCompletedToday,
  selectLocalMotivationBundle,
  shareMotivationPosterOrText,
  speakMotivationText,
  stopSpeakingMotivation,
} from '../../engines/motivationEngine';
import {
  AccountabilitySettings,
  clearDeclaredRest,
  computeAccountabilitySnapshot,
  declareRestForReason,
  dispatchAccountabilityReminderIfDue,
  loadAccountabilitySettings,
  postponeTodayWorkout,
  saveAccountabilitySettings,
} from '../../engines/accountabilityEngine';
import {
  getMotivationHistory,
  getNotificationHistory,
  getRecentMoods,
  getTodayMood,
  updateMotivationFeedback,
} from '../../storage/localDb';
import { ModalSheet } from '../ui/Primitives';

interface DailyMotivationHubProps {
  open: boolean;
  onClose: () => void;
  onStartWorkout: () => void;
  onOpenMorningGate: () => void;
}

export function DailyMotivationHub({
  open,
  onClose,
  onStartWorkout,
  onOpenMorningGate,
}: DailyMotivationHubProps) {
  const { db, toast } = useApp();
  const [tab, setTab] = useState<'today' | 'accountability' | 'history'>('today');
  const [language, setLanguage] = useState<'en' | 'ne'>('en');
  const [category, setCategory] = useState<MotivationCategory>(() =>
    goalToMotivationCategory(db.profile.primaryGoal)
  );
  const [todayMood, setTodayMood] = useState<DailyMoodRow | null>(null);
  const [bundle, setBundle] = useState<DailyMotivationBundle | null>(null);
  const [recentMoods, setRecentMoods] = useState<DailyMoodRow[]>([]);
  const [history, setHistory] = useState<MotivationHistoryRow[]>([]);
  const [notifHistory, setNotifHistory] = useState<NotificationHistoryRow[]>([]);
  const [streak, setStreak] = useState(() => computeMotivationStreak());
  const [accSettings, setAccSettings] = useState<AccountabilitySettings>(() =>
    loadAccountabilitySettings()
  );
  const [postponeTime, setPostponeTime] = useState('18:30');
  const [isLoading, setIsLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [onlyFavourites, setOnlyFavourites] = useState(false);

  const refreshData = async () => {
    const [m, moods, hist, notifs] = await Promise.all([
      getTodayMood(),
      getRecentMoods(14),
      getMotivationHistory(30),
      getNotificationHistory(20),
    ]);
    setTodayMood(m);
    setRecentMoods(moods);
    setHistory(hist);
    setNotifHistory(notifs);
    setStreak(computeMotivationStreak());
    const activeMood: MoodOption = m?.selected_mood || 'motivated';
    setBundle(
      selectLocalMotivationBundle({
        db,
        mood: activeMood,
        category,
        language,
        recentHistory: hist,
      })
    );
  };

  useEffect(() => {
    if (!open) {
      stopSpeakingMotivation();
      setIsSpeaking(false);
      return;
    }
    void refreshData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, category, language]);

  const activeMood: MoodOption = todayMood?.selected_mood || 'motivated';
  const accSnap = computeAccountabilitySnapshot(db, activeMood, accSettings);

  const handleRegenerate = async () => {
    setIsLoading(true);
    try {
      const next = await generateAndSaveDailyMotivation({
        db,
        mood: activeMood,
        category,
        language,
        forceRegenerate: true,
      });
      setBundle(next);
      await refreshData();
      setBundle(next);
      toast(
        next.source === 'gemini_ai'
          ? 'Generated fresh AI motivation & saved locally'
          : 'Loaded fresh offline motivation',
        'success'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCompleteDailyMotivation = () => {
    const res = markMotivationCompletedToday();
    setStreak(res.streak);
    toast(`Daily motivation complete — ${res.streak}-day streak!`, 'success');
  };

  const handleToggleFavouriteHistory = async (row: MotivationHistoryRow) => {
    const nextFav = !row.saved_favourite;
    await updateMotivationFeedback(row.id, {
      saved_favourite: nextFav,
      user_feedback: nextFav ? 'loved' : 'none',
    });
    setHistory((prev) =>
      prev.map((h) => (h.id === row.id ? { ...h, saved_favourite: nextFav } : h))
    );
  };

  const handleSaveAccSettings = (patch: Partial<AccountabilitySettings>) => {
    const updated = { ...accSettings, ...patch };
    setAccSettings(updated);
    saveAccountabilitySettings(updated);
  };

  const handleTestReminder = async () => {
    const res = await dispatchAccountabilityReminderIfDue({ db, mood: activeMood });
    if (res.dispatched && res.message) {
      toast(res.message, 'neutral');
      await refreshData();
    } else {
      toast('Reminders are paused or not yet due for today.', 'neutral');
    }
  };

  const filteredHistory = onlyFavourites ? history.filter((h) => h.saved_favourite) : history;
  const moodCounts = recentMoods.reduce<Record<string, number>>((acc, m) => {
    acc[m.selected_mood] = (acc[m.selected_mood] || 0) + 1;
    return acc;
  }, {});
  const poemLibrary = SEED_MOTIVATIONAL_CONTENT.filter(
    (c) => c.content_type === 'poem' && c.language === language
  );

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Daily Motivation & Accountability"
      subtitle={`Offline-first quotes, EN/Nepali poems, posters & smart workout reminders · ${streak}-day streak`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Navigation + Language toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex rounded-xl border border-[#E2E5EA] dark:border-[#262C36] overflow-hidden bg-[#F5F6F8] dark:bg-[#171B22]">
            {(
              [
                ['today', 'Today & Studio'],
                ['accountability', 'Accountability Coach'],
                ['history', 'Mood & History'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`min-h-[38px] px-3 text-xs font-semibold transition-colors ${
                  tab === id
                    ? 'bg-orange-600 text-white'
                    : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-[#E2E5EA] dark:border-[#262C36] overflow-hidden">
              <button
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1.5 text-[11px] font-bold ${
                  language === 'en' ? 'bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10]' : 'text-[#5A6270]'
                }`}
              >
                EN
              </button>
              <button
                onClick={() => setLanguage('ne')}
                className={`px-2.5 py-1.5 text-[11px] font-bold ${
                  language === 'ne' ? 'bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10]' : 'text-[#5A6270]'
                }`}
              >
                नेपाली
              </button>
            </div>
            <button
              onClick={() => {
                onClose();
                onOpenMorningGate();
              }}
              className="min-h-[34px] px-3 rounded-lg border border-orange-500/40 text-orange-600 dark:text-orange-400 text-[11px] font-bold hover:bg-orange-500/10"
            >
              Morning Check-In
            </button>
          </div>
        </div>

        {/* TAB 1: TODAY & POSTER STUDIO */}
        {tab === 'today' && bundle && (
          <div className="space-y-4">
            {/* 8 Motivation Categories */}
            <div className="flex flex-wrap gap-1.5">
              {MOTIVATION_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    category === cat.id
                      ? 'bg-orange-600 border-orange-600 text-white'
                      : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6] hover:border-orange-500/40'
                  }`}
                >
                  {language === 'ne' ? cat.labelNe : cat.label}
                </button>
              ))}
            </div>

            {/* Hero Quote / Wallpaper Preview */}
            <div className="relative rounded-2xl overflow-hidden border border-[#E2E5EA] dark:border-[#262C36] min-h-[240px] flex flex-col justify-end p-5 text-white">
              <img
                src={bundle.imagePath}
                alt="Motivational gym background"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/62 to-black/35" />
              <div className="relative z-10 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-orange-300 font-semibold">
                  <span>{bundle.category.replace(/_/g, ' ').toUpperCase()}</span>
                  <span>{bundle.source === 'gemini_ai' ? 'Gemini AI · Local Copy' : 'Offline Library'}</span>
                </div>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-orange-400 leading-tight">
                  {bundle.slogan}
                </p>
                <p className="text-base sm:text-lg font-semibold leading-snug">“{bundle.quote}”</p>
                <p className="text-xs text-slate-300">— {bundle.author}</p>
              </div>
            </div>

            {/* Interactive Controls */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button
                onClick={() => void handleRegenerate()}
                disabled={isLoading}
                className="min-h-[40px] px-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                Fresh AI
              </button>
              <button
                onClick={() => {
                  if (isSpeaking) {
                    stopSpeakingMotivation();
                    setIsSpeaking(false);
                  } else {
                    const ok = speakMotivationText(`${bundle.slogan}. ${bundle.quote}. ${bundle.coachMessage}`, language);
                    if (ok) setIsSpeaking(true);
                  }
                }}
                className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                {isSpeaking ? <VolumeX className="w-3.5 h-3.5 text-orange-500" /> : <Volume2 className="w-3.5 h-3.5" />}
                {isSpeaking ? 'Stop' : 'Listen'}
              </button>
              <button
                onClick={() => void downloadMotivationPoster(bundle).then((ok) => ok && toast('Poster saved!', 'success'))}
                className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <ImageDown className="w-3.5 h-3.5 text-orange-500" />
                Poster
              </button>
              <button
                onClick={() =>
                  void shareMotivationPosterOrText(bundle).then((r) =>
                    toast(r === 'copied' ? 'Quote copied' : r === 'shared' ? 'Shared!' : 'Share unavailable', 'neutral')
                  )
                }
                className="min-h-[40px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
              <button
                onClick={handleCompleteDailyMotivation}
                className="col-span-2 sm:col-span-1 min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Flame className="w-3.5 h-3.5" />
                Done
              </button>
            </div>

            {/* Coach Message + EN/Nepali Poems */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-2">
                <p className="text-xs font-bold text-orange-500 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> Personalized Coach Message
                </p>
                <p className="text-xs leading-relaxed text-[#111318] dark:text-[#E5E9F0]">{bundle.coachMessage}</p>
                <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  Challenge: {bundle.todayChallenge}
                </p>
                <button
                  onClick={() => {
                    onClose();
                    onStartWorkout();
                  }}
                  className="w-full min-h-[38px] mt-1 rounded-lg bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] text-xs font-bold"
                >
                  Start Today’s Workout
                </button>
              </div>

              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-2">
                <p className="text-xs font-bold text-[#111318] dark:text-white">
                  {language === 'ne' ? 'नेपाली प्रेरणादायक कविता' : 'Featured Poems'}
                </p>
                <div className="space-y-2.5 max-h-40 overflow-y-auto pr-1">
                  {poemLibrary.map((p) => (
                    <div key={p.id} className="text-xs space-y-0.5">
                      <p className="font-semibold text-orange-600 dark:text-orange-400">{p.title}</p>
                      <p className="text-[#5A6270] dark:text-[#CBD5E1] whitespace-pre-line leading-relaxed">{p.poem}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: AI SMART WORKOUT ACCOUNTABILITY COACH */}
        {tab === 'accountability' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3">
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Planned vs Actual</p>
                <p className="font-mono-num text-sm font-bold text-[#111318] dark:text-white mt-0.5">
                  {accSnap.scheduledHHMM} / {accSnap.actualStartHHMM || '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3">
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Weekly Consistency</p>
                <p className="font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {accSnap.weeklyConsistencyPct}%
                </p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3">
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Delayed (7d)</p>
                <p className="font-mono-num text-sm font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                  {accSnap.delayedCountThisWeek}
                </p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3">
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Rest Days (7d)</p>
                <p className="font-mono-num text-sm font-bold text-[#111318] dark:text-white mt-0.5">
                  {accSnap.restDaysThisWeek}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-orange-500/30 bg-orange-500/8 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-orange-700 dark:text-orange-300 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" /> Status: {accSnap.statusLabel}
                </span>
                <button
                  onClick={() => void handleTestReminder()}
                  className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 underline"
                >
                  Check Due Reminder
                </button>
              </div>
              <p className="text-xs text-[#111318] dark:text-[#E5E9F0] leading-relaxed">
                {accSnap.activeMessage ||
                  'Your schedule is clear! Reminders automatically pause the moment your workout starts or completes.'}
              </p>

              {/* Postpone or Smart Rest Options */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="time"
                  value={postponeTime}
                  onChange={(e) => setPostponeTime(e.target.value)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-xs font-mono-num"
                />
                <button
                  onClick={() => {
                    postponeTodayWorkout(postponeTime);
                    toast(`Workout postponed cleanly to ${postponeTime}`, 'success');
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] text-[11px] font-bold"
                >
                  Postpone
                </button>
                <button
                  onClick={() => {
                    declareRestForReason('exhaustion');
                    toast('Smart rest day activated — reminders paused kindly.', 'success');
                  }}
                  className="min-h-[36px] px-3 rounded-lg border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold"
                >
                  Exhausted / Rest
                </button>
                <button
                  onClick={() => {
                    declareRestForReason('pain');
                    toast('Rest advised for pain — prioritize recovery.', 'warning');
                  }}
                  className="min-h-[36px] px-3 rounded-lg border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[11px] font-semibold"
                >
                  Pain / Injury
                </button>
                {accSnap.stage === 'rest_recommended' && (
                  <button
                    onClick={() => {
                      clearDeclaredRest();
                      toast('Rest flag cleared — back on schedule.', 'neutral');
                    }}
                    className="text-[11px] underline text-[#5A6270]"
                  >
                    Clear Rest
                  </button>
                )}
              </div>
            </div>

            {/* Customizable Schedule */}
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-orange-500" /> Customizable Reminder Schedule
                </h4>
                <label className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <input
                    type="checkbox"
                    checked={accSettings.enabled}
                    onChange={(e) => handleSaveAccSettings({ enabled: e.target.checked })}
                    className="accent-orange-600"
                  />
                  Active
                </label>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <label className="space-y-1">
                  <span className="text-[#5A6270]">Morning</span>
                  <input
                    type="time"
                    value={accSettings.morningMotivationHHMM}
                    onChange={(e) => handleSaveAccSettings({ morningMotivationHHMM: e.target.value })}
                    className="w-full min-h-[36px] px-2 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#5A6270]">Workout</span>
                  <input
                    type="time"
                    value={accSettings.plannedWorkoutHHMM}
                    onChange={(e) => handleSaveAccSettings({ plannedWorkoutHHMM: e.target.value })}
                    className="w-full min-h-[36px] px-2 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#5A6270]">Evening Check</span>
                  <input
                    type="time"
                    value={accSettings.eveningReminderHHMM}
                    onChange={(e) => handleSaveAccSettings({ eveningReminderHHMM: e.target.value })}
                    className="w-full min-h-[36px] px-2 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#5A6270]">Max / Day</span>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={accSettings.maxRemindersPerDay}
                    onChange={(e) => handleSaveAccSettings({ maxRemindersPerDay: Number(e.target.value) || 3 })}
                    className="w-full min-h-[36px] px-2 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-4 text-[11px] pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accSettings.soundEnabled}
                    onChange={(e) => handleSaveAccSettings({ soundEnabled: e.target.checked })}
                    className="accent-orange-600"
                  />
                  Sound
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accSettings.voiceEnabled}
                    onChange={(e) => handleSaveAccSettings({ voiceEnabled: e.target.checked })}
                    className="accent-orange-600"
                  />
                  Spoken Motivation
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accSettings.vibrationEnabled}
                    onChange={(e) => handleSaveAccSettings({ vibrationEnabled: e.target.checked })}
                    className="accent-orange-600"
                  />
                  Vibration
                </label>
              </div>
            </div>

            {notifHistory.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-[#5A6270] dark:text-[#949BA6]">
                  Recent Local Notification Log
                </p>
                <div className="max-h-36 overflow-y-auto space-y-1.5">
                  {notifHistory.slice(0, 6).map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg border border-[#E2E5EA] dark:border-[#262C36] px-3 py-2 text-[11px] flex items-start justify-between gap-2"
                    >
                      <span className="text-[#111318] dark:text-[#E5E9F0]">{n.message}</span>
                      <span className="font-mono-num text-[10px] text-[#5A6270] shrink-0">
                        {n.scheduled_at.slice(11, 16)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: MOOD PATTERNS & MOTIVATION HISTORY */}
        {tab === 'history' && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Weekly Mood Patterns (Private Local Log)
                </p>
                <span className="font-mono-num text-[11px] text-[#5A6270]">{recentMoods.length} check-ins</span>
              </div>
              {recentMoods.length === 0 ? (
                <p className="text-xs text-[#5A6270]">No moods logged yet. Open Morning Check-In to log today’s mood.</p>
              ) : (
                <div className="flex flex-wrap gap-2 pt-1">
                  {Object.entries(moodCounts).map(([mId, count]) => {
                    const meta = MORNING_MOOD_CARDS.find((c) => c.id === mId);
                    return (
                      <div
                        key={mId}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold"
                      >
                        {meta?.emoji || '🙂'} {meta?.label || mId}: <span className="font-mono-num">{count}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#5A6270] dark:text-[#949BA6]">
                Saved Motivation History ({filteredHistory.length})
              </p>
              <button
                onClick={() => setOnlyFavourites((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                  onlyFavourites
                    ? 'bg-rose-600/15 border-rose-500/40 text-rose-500'
                    : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270]'
                }`}
              >
                {onlyFavourites ? 'Showing Favourites' : 'Show Favourites Only'}
              </button>
            </div>

            {filteredHistory.length === 0 ? (
              <p className="text-xs text-[#5A6270] py-4 text-center">No saved motivation entries match yet.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {filteredHistory.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-xl border border-[#E2E5EA] dark:border-[#262C36] p-3 text-xs flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-[#111318] dark:text-[#E5E9F0] leading-relaxed">{row.generated_message}</p>
                      <p className="text-[10px] text-[#5A6270]">
                        {row.displayed_at.slice(0, 10)} · {row.source === 'gemini_ai' ? 'Gemini AI' : 'Offline Library'}
                      </p>
                    </div>
                    <button
                      onClick={() => void handleToggleFavouriteHistory(row)}
                      aria-label="Toggle favourite"
                      className={`p-1.5 rounded-lg shrink-0 ${
                        row.saved_favourite ? 'text-rose-500' : 'text-[#5A6270] hover:text-rose-500'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${row.saved_favourite ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
