import { useState } from 'react';
import {
  AlarmClock,
  CheckCircle2,
  Clock,
  Droplets,
  ExternalLink,
  SkipForward,
  Utensils,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  computeDailyNutritionHydrationSummary,
  formatTime12h,
} from '../../engines/routineAlarmEngine';
import { todayISO } from '../../engines/science';

export function ActiveAlarmOverlay() {
  const {
    db,
    activeAlarm,
    dismissActiveAlarm,
    snoozeActiveAlarm,
    completeRoutineItem,
    rescheduleRoutineItem,
    setWaterForDate,
    setActiveTab,
    openBodyGarage,
    toast,
  } = useApp();

  const [showReschedule, setShowReschedule] = useState(false);
  const [newTime, setNewTime] = useState('');

  if (!activeAlarm) return null;

  const today = todayISO();
  const summary = computeDailyNutritionHydrationSummary(db, today);
  const todayPlan = db.adaptiveSchedule.find((d) => d.date === today) || db.adaptiveSchedule[0];

  const handleOpenTarget = () => {
    dismissActiveAlarm(false);
    const target = activeAlarm.actionTarget;
    if (target === 'nutrition_log' || target === 'water_tracker') {
      setActiveTab('nutrition');
    } else if (
      target === 'today_workout' ||
      target === 'muscle_recovery' ||
      target === 'rep_tempo' ||
      target === 'daily_sop' ||
      target === 'reports'
    ) {
      openBodyGarage();
    }
  };

  const handleQuickDrink = (ml: number) => {
    const curL = db.waterLogs.find((w) => w.date === today)?.liters || 0;
    const nextL = Math.round((curL + ml / 1000) * 100) / 100;
    setWaterForDate(today, nextL);
    toast(`Recorded +${ml} ml (${Math.round(nextL * 1000)} ml today)`, 'success');
    completeRoutineItem(activeAlarm.id, 'completed', today);
  };

  const handleSaveReschedule = () => {
    if (!newTime) return;
    rescheduleRoutineItem(activeAlarm.id, newTime);
    setShowReschedule(false);
    dismissActiveAlarm(false);
  };

  const Icon =
    activeAlarm.category === 'hydration'
      ? Droplets
      : activeAlarm.category === 'meal'
      ? Utensils
      : AlarmClock;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={`Alarm: ${activeAlarm.title}`}
      className="fixed inset-0 z-[100] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#11151C] border border-orange-500/50 text-white p-6 space-y-5 shadow-2xl">
        {/* Pulsing Alarm Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-orange-600/25 border border-orange-500/50 flex items-center justify-center animate-pulse">
              <Icon className="w-6 h-6 text-orange-400" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-orange-400">
                Active Alarm · {formatTime12h(activeAlarm.timeHHMM)}
              </p>
              <h2 className="font-display text-2xl font-extrabold leading-tight">
                {activeAlarm.title}
              </h2>
            </div>
          </div>
          <button
            aria-label="Dismiss alarm"
            onClick={() => dismissActiveAlarm(true)}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-slate-200 leading-relaxed">{activeAlarm.description}</p>

        {/* Contextual Meal Details */}
        {activeAlarm.category === 'meal' && activeAlarm.plannedFood && (
          <div className="rounded-2xl bg-emerald-500/12 border border-emerald-500/35 p-4 space-y-1 text-xs">
            <p className="font-bold text-emerald-300">Planned Food & Serving</p>
            <p className="text-sm font-bold text-white">{activeAlarm.plannedFood}</p>
            <p className="text-emerald-200">
              {activeAlarm.servingLabel || 'Standard portion'}
              {activeAlarm.estimatedCalories ? ` · ~${activeAlarm.estimatedCalories} kcal` : ''}
            </p>
          </div>
        )}

        {/* Contextual Hydration Progress + One-Tap Log */}
        {activeAlarm.category === 'hydration' && (
          <div className="rounded-2xl bg-sky-500/12 border border-sky-500/35 p-4 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <span className="font-bold text-sky-300">Today&apos;s Hydration Progress</span>
              <span className="font-mono-num font-bold text-white">
                {summary.waterMl} / {summary.waterTargetMl} ml ({summary.waterPct}%)
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full rounded-full bg-sky-400" style={{ width: `${summary.waterPct}%` }} />
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleQuickDrink(250)}
                className="flex-1 min-h-[42px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold"
              >
                +250 ml Logged
              </button>
              <button
                onClick={() => handleQuickDrink(activeAlarm.waterMlSuggestion || 350)}
                className="flex-1 min-h-[42px] rounded-xl bg-white/12 hover:bg-white/20 font-bold"
              >
                +{activeAlarm.waterMlSuggestion || 350} ml
              </button>
            </div>
            <p className="text-[10px] text-sky-200/80">
              Drink at a comfortable pace and follow any medical fluid guidance.
            </p>
          </div>
        )}

        {/* Contextual Workout Preview */}
        {activeAlarm.category === 'workout' && todayPlan && !todayPlan.isRecoveryDay && (
          <div className="rounded-2xl bg-orange-600/12 border border-orange-500/35 p-4 space-y-1.5 text-xs">
            <p className="font-bold text-orange-300">Today&apos;s Session: {todayPlan.title}</p>
            <ul className="space-y-1 text-slate-200">
              {todayPlan.exercises.slice(0, 4).map((ex) => (
                <li key={ex.exerciseId} className="flex justify-between gap-2">
                  <span className="truncate">{ex.exerciseName}</span>
                  <span className="font-mono-num text-orange-300 shrink-0">{ex.sets} sets</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Contextual End-of-Day Summary */}
        {activeAlarm.isSummaryAlert && (
          <div className="rounded-2xl bg-violet-500/12 border border-violet-500/35 p-4 space-y-2 text-xs">
            <p className="font-bold text-violet-300">Today&apos;s Nutrition & Water Summary</p>
            <div className="grid grid-cols-2 gap-2 text-slate-200">
              <p>Meals done: <strong>{summary.mealsCompleted}/{summary.mealsPlanned}</strong></p>
              <p>Calories: <strong>{summary.totalCalories} kcal</strong></p>
              <p>Protein: <strong>{summary.totalProteinG} g</strong></p>
              <p>Water: <strong>{summary.waterMl} ml ({summary.waterPct}%)</strong></p>
            </div>
            <p className="text-[11px] text-violet-200">{summary.encouragement}</p>
          </div>
        )}

        {/* Optional Inline Reschedule */}
        {showReschedule && (
          <div className="flex items-center gap-2">
            <input
              type="time"
              value={newTime || activeAlarm.timeHHMM}
              onChange={(e) => setNewTime(e.target.value)}
              className="flex-1 min-h-[42px] px-3 rounded-xl bg-white/10 border border-white/20 text-white text-sm"
            />
            <button
              onClick={handleSaveReschedule}
              className="min-h-[42px] px-4 rounded-xl bg-orange-600 font-bold text-xs"
            >
              Save Time
            </button>
          </div>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <button
            onClick={() => completeRoutineItem(activeAlarm.id, 'completed', today)}
            className="col-span-2 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-sm flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-5 h-5" /> Mark Completed
          </button>
          <button
            onClick={() => snoozeActiveAlarm()}
            className="min-h-[44px] rounded-xl bg-white/12 hover:bg-white/20 font-bold flex items-center justify-center gap-1.5"
          >
            <Clock className="w-4 h-4 text-orange-400" /> Snooze ({db.routineState.preferences.snoozeMinutes}m)
          </button>
          <button
            onClick={() => setShowReschedule((v) => !v)}
            className="min-h-[44px] rounded-xl bg-white/12 hover:bg-white/20 font-bold flex items-center justify-center gap-1.5"
          >
            Reschedule
          </button>
          <button
            onClick={() => completeRoutineItem(activeAlarm.id, 'skipped', today)}
            className="min-h-[42px] rounded-xl border border-white/20 text-slate-200 font-semibold flex items-center justify-center gap-1.5"
          >
            <SkipForward className="w-4 h-4" /> Skip Today
          </button>
          <button
            onClick={() => dismissActiveAlarm(true)}
            className="min-h-[42px] rounded-xl border border-white/20 text-slate-200 font-semibold flex items-center justify-center gap-1.5"
          >
            <VolumeX className="w-4 h-4" /> Dismiss
          </button>
          {activeAlarm.actionTarget !== 'none' && (
            <button
              onClick={handleOpenTarget}
              className="col-span-2 min-h-[42px] rounded-xl bg-orange-600 hover:bg-orange-500 font-bold flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4" />
              {activeAlarm.category === 'workout' ? 'Start Workout' : 'Open Planner'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
