import { useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowDown,
  ArrowUp,
  Bell,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  Droplets,
  PauseCircle,
  Play,
  Plus,
  RefreshCw,
  Settings2,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Trash2,
  Utensils,
  Volume2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AlarmSoundId, RoutineCategory, RoutineItem } from '../../types/fitness';
import {
  ROUTINE_CATEGORY_META,
  buildWeeklyRoutineReview,
  computeDailyNutritionHydrationSummary,
  downloadRoutineIcs,
  formatTime12h,
  getNextUpcomingRoutineItem,
  timeToMinutes,
} from '../../engines/routineAlarmEngine';
import {
  ALARM_SOUND_OPTIONS,
  getBrowserNotificationState,
  playAlarmPatternOnce,
  requestBrowserNotificationPermission,
} from '../../engines/alarmAudio';
import { todayISO } from '../../engines/science';

type RoutineView = 'timeline' | 'nutrition_water' | 'weekly' | 'settings';

export function DailyRoutineAlarmHub({
  onOpenWorkout,
  onOpenNutrition,
  initialView = 'timeline',
}: {
  onOpenWorkout?: () => void;
  onOpenNutrition?: () => void;
  initialView?: RoutineView;
}) {
  const {
    db,
    completeRoutineItem,
    rescheduleRoutineItem,
    updateRoutineItem,
    addRoutineItem,
    deleteRoutineItem,
    swapRoutineItemOrder,
    adaptDailyRoutineForReason,
    updateRoutinePreferences,
    regenerateDailyRoutine,
    triggerAlarmForItem,
    setWaterForDate,
    toast,
  } = useApp();

  const [view, setView] = useState<RoutineView>(initialView);
  const [notifState, setNotifState] = useState(() => getBrowserNotificationState());
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('14:00');
  const [newCategory, setNewCategory] = useState<RoutineCategory>('personal');
  const [newDesc, setNewDesc] = useState('');

  const today = todayISO();
  const prefs = db.routineState.preferences;

  const sortedItems = useMemo(
    () => [...db.routineState.items].sort((a, b) => timeToMinutes(a.timeHHMM) - timeToMinutes(b.timeHHMM)),
    [db.routineState.items]
  );

  const nextInfo = useMemo(() => getNextUpcomingRoutineItem(db), [db]);
  const summary = useMemo(() => computeDailyNutritionHydrationSummary(db, today), [db, today]);
  const weeklyReview = useMemo(() => buildWeeklyRoutineReview(db), [db]);

  const statusForItem = (itemId: string) =>
    db.routineState.completions.find((c) => c.date === today && c.itemId === itemId)?.status || 'pending';

  const handleRequestNotif = async () => {
    const res = await requestBrowserNotificationPermission();
    setNotifState(res);
    toast(
      res === 'granted'
        ? 'Browser notifications enabled'
        : 'Notifications not granted — in-app loud alarms still work while open.',
      res === 'granted' ? 'success' : 'warning'
    );
  };

  const handleQuickWater = (item: RoutineItem) => {
    const addMl = item.waterMlSuggestion || 250;
    const curL = db.waterLogs.find((w) => w.date === today)?.liters || 0;
    const nextL = Math.round((curL + addMl / 1000) * 100) / 100;
    setWaterForDate(today, nextL);
    completeRoutineItem(item.id, 'completed', today);
    toast(`+${addMl} ml water recorded (${Math.round(nextL * 1000)} ml today)`, 'success');
  };

  const handleExportIcs = () => {
    downloadRoutineIcs(sortedItems);
    toast('Calendar alarm file (.ics) downloaded — import into Android Clock / Google Calendar for OS-level wake-up alarms.', 'success');
  };

  const completionPct =
    nextInfo.todayTotal > 0 ? Math.round((nextInfo.todayDone / nextInfo.todayTotal) * 100) : 0;

  const mealAndWaterItems = sortedItems.filter((i) => i.category === 'meal' || i.category === 'hydration' || i.isSummaryAlert);

  return (
    <div className="space-y-5">
      {/* Honest Platform Capability Banner */}
      <div className="rounded-2xl bg-sky-500/10 border border-sky-500/30 p-3.5 text-xs text-sky-900 dark:text-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
          <p className="leading-relaxed">
            <strong>Unified Routine & Alarm Engine:</strong> Loud Web Audio alarms, voice announcements, vibration, and notifications run automatically while this app is open or backgrounded. For guaranteed OS wake-up alarms when the browser is fully closed or after device reboot, export your schedule to Android Clock / Calendar below.
          </p>
        </div>
        <button
          onClick={handleExportIcs}
          className="min-h-[38px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" /> Export .ics Alarms
        </button>
      </div>

      {/* Top Orientation Card: Next Activity Countdown + Daily Completion */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-7 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
            <AlarmClock className="w-3.5 h-3.5" />
            {nextInfo.item
              ? `Next Alarm · ${formatTime12h(nextInfo.item.timeHHMM)} (in ${Math.floor(nextInfo.minutesUntil / 60)}h ${nextInfo.minutesUntil % 60}m)`
              : 'All Scheduled Activities Completed'}
          </p>
          <h2 className="font-display text-2xl font-extrabold text-[#111318] dark:text-white">
            {nextInfo.item ? nextInfo.item.title : 'Great Discipline Today!'}
          </h2>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
            {nextInfo.item ? nextInfo.item.description : 'Rest, hydrate comfortably, and recover for tomorrow.'}
          </p>
        </div>

        <div className="md:col-span-5 grid grid-cols-2 gap-2.5 text-center text-xs">
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Today&apos;s Completion</p>
            <p className="font-mono-num text-2xl font-extrabold text-orange-600 dark:text-orange-400">{completionPct}%</p>
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">{nextInfo.todayDone}/{nextInfo.todayTotal} items</p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Water Today</p>
            <p className="font-mono-num text-2xl font-extrabold text-sky-600 dark:text-sky-400">{summary.waterPct}%</p>
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">{summary.waterMl}/{summary.waterTargetMl} ml</p>
          </div>
        </div>
      </div>

      {/* Internal Navigation */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730] overflow-x-auto">
        {([
          { id: 'timeline', label: "Today's Timeline", icon: Clock },
          { id: 'nutrition_water', label: 'Food & Water Alarms', icon: Utensils },
          { id: 'weekly', label: 'Weekly Automation', icon: Calendar },
          { id: 'settings', label: 'Alarm Settings', icon: Settings2 },
        ] as { id: RoutineView; label: string; icon: React.ComponentType<{ className?: string }> }[]).map((t) => {
          const Icon = t.icon;
          const active = view === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setView(t.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                active
                  ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                  : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-orange-500" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ================= 1. TODAY'S COMPLETE ROUTINE TIMELINE ================= */}
      {view === 'timeline' && (
        <div className="space-y-3">
          {/* Smart Routine Adaptation Strip */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-orange-500" />
                Smart Routine Adaptation
              </p>
              <button
                onClick={() => setShowAddForm((v) => !v)}
                className="min-h-[34px] px-3 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-bold flex items-center gap-1 hover:border-orange-500/50"
              >
                <Plus className="w-3.5 h-3.5 text-orange-500" />
                {showAddForm ? 'Close' : 'Add Activity'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              <button
                onClick={() => adaptDailyRoutineForReason('fatigue_recovery')}
                className="min-h-[34px] px-3 rounded-lg bg-amber-500/12 border border-amber-500/35 text-amber-800 dark:text-amber-200 font-semibold"
              >
                Feeling Fatigued · Recovery Day
              </button>
              <button
                onClick={() => adaptDailyRoutineForReason('limited_time')}
                className="min-h-[34px] px-3 rounded-lg bg-sky-500/12 border border-sky-500/35 text-sky-800 dark:text-sky-200 font-semibold"
              >
                Short Time · 30-Min Day
              </button>
              <button
                onClick={() => adaptDailyRoutineForReason('missed_workout')}
                className="min-h-[34px] px-3 rounded-lg bg-orange-600/12 border border-orange-500/35 text-orange-700 dark:text-orange-300 font-semibold"
              >
                Missed Workout · Reschedule
              </button>
              <button
                onClick={() => adaptDailyRoutineForReason('goal_change')}
                className="min-h-[34px] px-3 rounded-lg bg-emerald-500/12 border border-emerald-500/35 text-emerald-800 dark:text-emerald-200 font-semibold"
              >
                Sync From Profile &amp; Goals
              </button>
            </div>

            {showAddForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleanTitle = newTitle.trim();
                  if (!cleanTitle) {
                    toast('Enter a title for the custom routine activity', 'warning');
                    return;
                  }
                  addRoutineItem({
                    title: cleanTitle,
                    description: newDesc.trim() || 'Custom scheduled activity.',
                    timeHHMM: newTime,
                    durationMin: 15,
                    category: newCategory,
                    enabled: true,
                    alarmEnabled: true,
                    repeatDays: [0, 1, 2, 3, 4, 5, 6],
                    soundId: 'gentle_ping',
                    actionTarget: 'none',
                  });
                  setNewTitle('');
                  setNewDesc('');
                  setShowAddForm(false);
                }}
                className="pt-2 border-t border-[#E2E5EA] dark:border-[#222730] grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs"
              >
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Activity title (e.g. Evening Stretch)"
                  className="sm:col-span-4 min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36]"
                />
                <input
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  className="sm:col-span-2 min-h-[38px] px-2 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                />
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as RoutineCategory)}
                  className="sm:col-span-3 min-h-[38px] px-2 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36]"
                >
                  {(Object.keys(ROUTINE_CATEGORY_META) as RoutineCategory[]).map((cat) => (
                    <option key={cat} value={cat}>{ROUTINE_CATEGORY_META[cat].label}</option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="sm:col-span-3 min-h-[38px] px-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold"
                >
                  Save Activity
                </button>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Optional notes or instructions..."
                  className="sm:col-span-12 min-h-[36px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36]"
                />
              </form>
            )}
          </div>

          {/* Non-Shaming Daily Nutrition & Water Strip */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap gap-4">
              <span>Meals: <strong>{summary.mealsCompleted}/{summary.mealsPlanned}</strong></span>
              <span>Calories: <strong>{summary.totalCalories} kcal</strong></span>
              <span>Protein: <strong>{summary.totalProteinG} g</strong></span>
              <span>Water: <strong>{summary.waterMl} ml</strong></span>
            </div>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">{summary.encouragement}</p>
          </div>

          {sortedItems.map((item, idx) => {
            const st = statusForItem(item.id);
            const catMeta = ROUTINE_CATEGORY_META[item.category];
            const catOn = prefs.categoryEnabled[item.category];
            const isPaused = !item.enabled;
            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isPaused
                    ? 'bg-[#F5F6F8] dark:bg-[#101318] border-dashed border-[#D2D6DC] dark:border-[#2A303C] opacity-65'
                    : st === 'completed'
                    ? 'bg-emerald-500/6 border-emerald-500/35'
                    : st === 'skipped'
                    ? 'bg-[#F5F6F8] dark:bg-[#101318] border-[#E2E5EA] dark:border-[#222730] opacity-70'
                    : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    aria-label={`Toggle completion for ${item.title}`}
                    onClick={() => completeRoutineItem(item.id, st === 'completed' ? 'skipped' : 'completed', today)}
                    className="mt-0.5 shrink-0"
                  >
                    {st === 'completed' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    ) : st === 'skipped' ? (
                      <SkipForward className="w-5 h-5 text-amber-500" />
                    ) : (
                      <Circle className="w-5 h-5 text-[#949BA6]" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-xs font-extrabold text-orange-600 dark:text-orange-400">
                        {formatTime12h(item.timeHHMM)}
                      </span>
                      <span className={`text-[10px] font-bold uppercase ${catMeta.color}`}>
                        {catMeta.label}
                      </span>
                      {isPaused && (
                        <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                          Paused
                        </span>
                      )}
                      {!catOn && !isPaused && (
                        <span className="text-[10px] text-[#949BA6]">(category muted)</span>
                      )}
                    </div>
                    <h3 className={`text-sm font-bold ${st === 'completed' ? 'line-through text-[#5A6270] dark:text-[#949BA6]' : 'text-[#111318] dark:text-white'}`}>
                      {item.title}
                    </h3>
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <div className="flex items-center gap-1">
                    <button
                      aria-label={`Move ${item.title} earlier`}
                      disabled={idx === 0}
                      onClick={() => swapRoutineItemOrder(item.id, 'up')}
                      className="min-h-[34px] w-8 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      aria-label={`Move ${item.title} later`}
                      disabled={idx === sortedItems.length - 1}
                      onClick={() => swapRoutineItemOrder(item.id, 'down')}
                      className="min-h-[34px] w-8 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    aria-label={`Time for ${item.title}`}
                    type="time"
                    value={item.timeHHMM}
                    onChange={(e) => rescheduleRoutineItem(item.id, e.target.value)}
                    className="min-h-[34px] px-2 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-mono-num"
                  />
                  <button
                    aria-label={isPaused ? `Resume ${item.title}` : `Pause ${item.title}`}
                    title={isPaused ? 'Resume activity' : 'Pause / disable activity'}
                    onClick={() => updateRoutineItem(item.id, { enabled: !item.enabled })}
                    className={`min-h-[34px] px-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                      isPaused
                        ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    <PauseCircle className="w-3.5 h-3.5" />
                    {isPaused ? 'Resume' : 'Pause'}
                  </button>
                  {item.category === 'hydration' && st !== 'completed' && !isPaused && (
                    <button
                      onClick={() => handleQuickWater(item)}
                      className="min-h-[34px] px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <Droplets className="w-3 h-3" /> +{item.waterMlSuggestion || 250}ml
                    </button>
                  )}
                  {item.category === 'workout' && onOpenWorkout && !isPaused && (
                    <button
                      onClick={onOpenWorkout}
                      className="min-h-[34px] px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <Play className="w-3 h-3 fill-current" /> Workout
                    </button>
                  )}
                  <button
                    onClick={() => triggerAlarmForItem(item, true)}
                    title="Test alarm for this activity"
                    className="min-h-[34px] px-2 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold flex items-center gap-1 hover:border-orange-500/50"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-orange-500" />
                  </button>
                  {item.id.startsWith('rt_custom_') && (
                    <button
                      aria-label={`Delete ${item.title}`}
                      onClick={() => deleteRoutineItem(item.id)}
                      className="min-h-[34px] w-8 rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= 2. FOOD & WATER ALARMS (Unified!) ================= */}
      {view === 'nutrition_water' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                Meal & Hydration Alarms (Powered by Unified Reminder Engine)
              </h3>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                Customize exact meal times, planned food/servings, and safe hydration intervals.
              </p>
            </div>
            {onOpenNutrition && (
              <button
                onClick={onOpenNutrition}
                className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                Open Nutrition & Water Tracker
              </button>
            )}
          </div>

          <div className="space-y-3">
            {mealAndWaterItems.map((item) => {
              const st = statusForItem(item.id);
              return (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {item.category === 'hydration' ? (
                        <Droplets className="w-4 h-4 text-sky-500" />
                      ) : (
                        <Utensils className="w-4 h-4 text-emerald-500" />
                      )}
                      <h4 className="text-sm font-bold text-[#111318] dark:text-white">{item.title}</h4>
                      <span className="text-[11px] font-mono-num text-orange-600 dark:text-orange-400 font-bold">
                        {formatTime12h(item.timeHHMM)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.alarmEnabled}
                          onChange={(e) => updateRoutineItem(item.id, { alarmEnabled: e.target.checked })}
                          className="accent-orange-600"
                        />
                        Loud Alarm
                      </label>
                      <button
                        onClick={() => triggerAlarmForItem(item, true)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold"
                      >
                        Test
                      </button>
                    </div>
                  </div>

                  {item.category === 'meal' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <input
                        type="text"
                        value={item.plannedFood || ''}
                        onChange={(e) =>
                          updateRoutineItem(item.id, {
                            plannedFood: e.target.value,
                            description: `Planned: ${e.target.value}${item.servingLabel ? ` (${item.servingLabel})` : ''}.`,
                          })
                        }
                        placeholder="Planned meal..."
                        className="sm:col-span-2 min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36]"
                      />
                      <input
                        type="time"
                        value={item.timeHHMM}
                        onChange={(e) => rescheduleRoutineItem(item.id, e.target.value)}
                        className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                      />
                    </div>
                  )}

                  {item.category === 'hydration' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#5A6270] dark:text-[#949BA6]">
                        Suggested: ~{item.waterMlSuggestion || 250} ml · Remaining: {Math.max(0, summary.waterTargetMl - summary.waterMl)} ml
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={item.timeHHMM}
                          onChange={(e) => rescheduleRoutineItem(item.id, e.target.value)}
                          className="min-h-[36px] px-2 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                        />
                        {st !== 'completed' && (
                          <button
                            onClick={() => handleQuickWater(item)}
                            className="min-h-[36px] px-3 rounded-lg bg-sky-600 text-white font-bold"
                          >
                            Log +{item.waterMlSuggestion || 250} ml
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= 3. WEEKLY ROUTINE AUTOMATION ================= */}
      {view === 'weekly' && (
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
          <h3 className="text-base font-extrabold text-[#111318] dark:text-white">
            Weekly Routine Automation Review
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center text-xs">
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Workouts (7d)</p>
              <p className="font-mono-num text-xl font-extrabold text-[#111318] dark:text-white">
                {weeklyReview.sessionsLast7Days}/{weeklyReview.targetSessions}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Missed Targets</p>
              <p className="font-mono-num text-xl font-extrabold text-orange-600 dark:text-orange-400">
                {weeklyReview.missedWorkouts}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3 col-span-2 sm:col-span-1">
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Routine Adherence</p>
              <p className="font-mono-num text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {weeklyReview.avgCompletionPct}%
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-orange-600/8 border border-orange-500/30 p-4 text-xs text-[#111318] dark:text-[#E5E9F0] leading-relaxed">
            <strong>Next-Week Automation Rule:</strong> {weeklyReview.recommendation}
          </div>

          <button
            onClick={() => regenerateDailyRoutine(false)}
            className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" /> Regenerate Next Week&apos;s Personalized Routine
          </button>
        </div>
      )}

      {/* ================= 4. DEDICATED ALARM & REMINDER SETTINGS ================= */}
      {view === 'settings' && (
        <div className="space-y-5">
          {/* Core Personal Schedule Inputs */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                1. Your Daily Schedule Anchors
              </h3>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.alarmsMasterEnabled}
                  onChange={(e) => updateRoutinePreferences({ alarmsMasterEnabled: e.target.checked })}
                  className="accent-orange-600 w-4 h-4"
                />
                Master Alarms ON
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1 font-semibold">
                Wake-Up Time
                <input
                  type="time"
                  value={prefs.wakeTimeHHMM}
                  onChange={(e) => updateRoutinePreferences({ wakeTimeHHMM: e.target.value })}
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                />
              </label>
              <label className="space-y-1 font-semibold">
                Work Start
                <input
                  type="time"
                  value={prefs.workStartHHMM}
                  onChange={(e) => updateRoutinePreferences({ workStartHHMM: e.target.value })}
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                />
              </label>
              <label className="space-y-1 font-semibold">
                Workout Time
                <input
                  type="time"
                  value={prefs.workoutTimeHHMM}
                  onChange={(e) => updateRoutinePreferences({ workoutTimeHHMM: e.target.value })}
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                />
              </label>
              <label className="space-y-1 font-semibold">
                Bedtime
                <input
                  type="time"
                  value={prefs.bedTimeHHMM}
                  onChange={(e) => updateRoutinePreferences({ bedTimeHHMM: e.target.value })}
                  className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-4 text-xs font-semibold">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.includeMorningCardio}
                  onChange={(e) => updateRoutinePreferences({ includeMorningCardio: e.target.checked })}
                  className="accent-orange-600 w-4 h-4"
                />
                Include Morning Cardio
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.includeEveningWalk}
                  onChange={(e) => updateRoutinePreferences({ includeEveningWalk: e.target.checked })}
                  className="accent-orange-600 w-4 h-4"
                />
                Include Evening Walk
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.includeSnacks}
                  onChange={(e) => updateRoutinePreferences({ includeSnacks: e.target.checked })}
                  className="accent-orange-600 w-4 h-4"
                />
                Include Morning/Evening Snacks
              </label>
            </div>

            <button
              onClick={() => regenerateDailyRoutine(false)}
              className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Rebuild Schedule From My Times
            </button>
          </div>

          {/* Audio, Volume, Voice, Vibration, Snooze & Quiet Hours */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-[#111318] dark:text-white">
              2. Alarm Sound, Volume, Voice & Escalation
            </h3>

            <label className="block space-y-1 font-semibold">
              <span className="flex justify-between">
                <span>Alarm Volume</span>
                <span className="font-mono-num text-orange-600 dark:text-orange-400">
                  {Math.round(prefs.alarmVolume * 100)}%
                </span>
              </span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={prefs.alarmVolume}
                onChange={(e) => updateRoutinePreferences({ alarmVolume: Number(e.target.value) })}
                className="w-full accent-orange-600"
              />
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="space-y-1 font-semibold">
                Snooze (min)
                <select
                  value={prefs.snoozeMinutes}
                  onChange={(e) => updateRoutinePreferences({ snoozeMinutes: Number(e.target.value) })}
                  className="w-full min-h-[40px] px-2 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36]"
                >
                  {[5, 10, 15, 20].map((m) => (
                    <option key={m} value={m}>{m} min</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 font-semibold">
                Follow-Up (min)
                <select
                  value={prefs.followUpIntervalMin}
                  onChange={(e) => updateRoutinePreferences({ followUpIntervalMin: Number(e.target.value) })}
                  className="w-full min-h-[40px] px-2 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36]"
                >
                  {[0, 10, 15, 20, 30].map((m) => (
                    <option key={m} value={m}>{m === 0 ? 'Off' : `${m} min`}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 font-semibold">
                Quiet Start
                <input
                  type="time"
                  value={prefs.quietStartHHMM}
                  onChange={(e) => updateRoutinePreferences({ quietStartHHMM: e.target.value })}
                  className="w-full min-h-[40px] px-2 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                />
              </label>
              <label className="space-y-1 font-semibold">
                Quiet End
                <input
                  type="time"
                  value={prefs.quietEndHHMM}
                  onChange={(e) => updateRoutinePreferences({ quietEndHHMM: e.target.value })}
                  className="w-full min-h-[40px] px-2 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-4 font-semibold">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.voiceEnabled}
                  onChange={(e) => updateRoutinePreferences({ voiceEnabled: e.target.checked })}
                  className="accent-orange-600 w-4 h-4"
                />
                Voice Announcements (TTS)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.vibrationEnabled}
                  onChange={(e) => updateRoutinePreferences({ vibrationEnabled: e.target.checked })}
                  className="accent-orange-600 w-4 h-4"
                />
                Vibration
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.quietHoursEnabled}
                  onChange={(e) => updateRoutinePreferences({ quietHoursEnabled: e.target.checked })}
                  className="accent-orange-600 w-4 h-4"
                />
                Respect Quiet Hours
              </label>
            </div>

            {/* Preview Distinct Alarm Sounds */}
            <div className="space-y-1.5 pt-2 border-t border-[#E2E5EA] dark:border-[#222730]">
              <p className="font-semibold text-[#5A6270] dark:text-[#949BA6]">Preview Alarm Sounds:</p>
              <div className="flex flex-wrap gap-1.5">
                {ALARM_SOUND_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => playAlarmPatternOnce(opt.id as AlarmSoundId, prefs.alarmVolume)}
                    className="min-h-[34px] px-3 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/50 font-semibold flex items-center gap-1"
                  >
                    <Volume2 className="w-3 h-3 text-orange-500" /> {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Permission Status & Real Alarm Test */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E5EA] dark:border-[#222730]">
              <button
                onClick={handleRequestNotif}
                className="min-h-[40px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] font-bold flex items-center gap-1.5"
              >
                <Bell className="w-4 h-4 text-orange-500" />
                Notifications: {notifState}
              </button>
              <button
                onClick={() => {
                  const target = sortedItems.find((i) => i.category === 'workout') || sortedItems[0];
                  if (target) triggerAlarmForItem(target, true);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold flex items-center gap-1.5"
              >
                <AlarmClock className="w-4 h-4" /> Test Loud Alarm Screen
              </button>
            </div>
          </div>

          {/* 9 Category Switches */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-[#111318] dark:text-white">
              3. Smart Reminder Categories
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {(Object.keys(ROUTINE_CATEGORY_META) as RoutineCategory[]).map((cat) => (
                <label
                  key={cat}
                  className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] cursor-pointer font-semibold"
                >
                  <input
                    type="checkbox"
                    checked={prefs.categoryEnabled[cat]}
                    onChange={(e) =>
                      updateRoutinePreferences({
                        categoryEnabled: {
                          ...prefs.categoryEnabled,
                          [cat]: e.target.checked,
                        },
                      })
                    }
                    className="accent-orange-600 w-4 h-4"
                  />
                  {ROUTINE_CATEGORY_META[cat].label}
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
