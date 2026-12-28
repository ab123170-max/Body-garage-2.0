import { useMemo } from 'react';
import {
  AlarmClock,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Download,
  Droplets,
  HeartPulse,
  Scale,
  Sparkles,
  Target,
  Utensils,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ModalSheet } from '../ui/Primitives';
import { todayISO } from '../../engines/science';
import { formatTime12h } from '../../engines/routineAlarmEngine';
import { checkMissedScheduledWorkout } from '../../engines/workoutMonitoringEngine';
import { assessDeloadStatus } from '../../engines/progression';
import { buildUnifiedWeeklyReport } from '../../engines/unifiedAnalyticsEngine';
import { getSyncedDashboardSnapshot } from '../../engines/workoutSyncEngine';

interface NotificationsSheetProps {
  open: boolean;
  onClose: () => void;
  onStartWorkout?: () => void;
}

export function NotificationsSheet({ open, onClose, onStartWorkout }: NotificationsSheetProps) {
  const {
    db,
    nutritionTargets,
    updateInfo,
    setActiveTab,
    setShowDownloadPage,
    setShowMotivationHub,
    setShowMorningGate,
    setShowTransformationPlanner,
    openBodyGarage,
  } = useApp();

  const today = todayISO();
  const hour = new Date().getHours();

  const missedWorkout = useMemo(() => checkMissedScheduledWorkout(db), [db]);
  const deloadStatus = useMemo(() => assessDeloadStatus(db.workoutSessions), [db.workoutSessions]);
  const synced = useMemo(() => getSyncedDashboardSnapshot(db), [db]);
  const weekly = useMemo(() => buildUnifiedWeeklyReport(db), [db]);

  const todayFoodCount = useMemo(
    () => db.foodLogs.filter((f) => f.date === today).length,
    [db.foodLogs, today]
  );
  const todayWater = useMemo(
    () => db.waterLogs.find((w) => w.date === today)?.liters || 0,
    [db.waterLogs, today]
  );
  const daysSinceWeighIn = useMemo(() => {
    const latest = [...db.weightRecords].sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!latest) return 999;
    return Math.floor((Date.now() - new Date(latest.date).getTime()) / (1000 * 60 * 60 * 24));
  }, [db.weightRecords]);

  // Smart non-duplicate reminders grounded strictly in real database state
  const smartNudges = useMemo(() => {
    const items: {
      id: string;
      icon: React.ComponentType<{ className?: string }>;
      iconClass: string;
      title: string;
      detail: string;
      actionLabel: string;
      onAction: () => void;
    }[] = [];

    if (!synced.isTodayCompleted && synced.todayDay && !missedWorkout) {
      items.push({
        id: `nudge_workout_${today}`,
        icon: AlarmClock,
        iconClass: 'text-orange-500',
        title: `Scheduled: ${synced.todayDay.title}`,
        detail: `${synced.todayDay.slots.length} exercises · ~${synced.todayDay.estimatedMinutes} min ready in Train & Plan.`,
        actionLabel: 'Start',
        onAction: () => {
          onClose();
          if (onStartWorkout) onStartWorkout();
          else setActiveTab('trainer');
        },
      });
    }

    if (synced.todayDay?.isRecovery) {
      items.push({
        id: `nudge_recovery_day_${today}`,
        icon: HeartPulse,
        iconClass: 'text-emerald-500',
        title: 'Scheduled Recovery Day',
        detail: 'Light walking, mobility, and protein help muscle repair today.',
        actionLabel: 'Plan',
        onAction: () => {
          onClose();
          setActiveTab('trainer');
        },
      });
    }

    if (todayFoodCount === 0 && hour >= 10) {
      items.push({
        id: `nudge_meal_${today}`,
        icon: Utensils,
        iconClass: 'text-emerald-500',
        title: 'Meal tracking reminder',
        detail: `No meals logged today yet. Target estimate: ${nutritionTargets.calories} kcal · ${nutritionTargets.proteinG}g protein.`,
        actionLabel: 'Log',
        onAction: () => {
          onClose();
          setActiveTab('nutrition');
        },
      });
    }

    if (todayWater < db.settings.waterTargetLiters * 0.45 && hour >= 12) {
      items.push({
        id: `nudge_water_${today}`,
        icon: Droplets,
        iconClass: 'text-sky-500',
        title: 'Hydration check-in',
        detail: `${todayWater.toFixed(1)} / ${db.settings.waterTargetLiters} L logged today.`,
        actionLabel: 'Track',
        onAction: () => {
          onClose();
          setActiveTab('nutrition');
        },
      });
    }

    if (daysSinceWeighIn >= 7) {
      items.push({
        id: `nudge_weigh_${today}`,
        icon: Scale,
        iconClass: 'text-amber-500',
        title: 'Weekly weigh-in due',
        detail:
          daysSinceWeighIn >= 900
            ? 'Record your starting weight so calorie targets stay accurate.'
            : `Last check-in was ${daysSinceWeighIn} days ago.`,
        actionLabel: 'Weigh In',
        onAction: () => {
          onClose();
          try {
            sessionStorage.setItem('mm_open_progress_tab', 'transformation');
          } catch {
            // ignore
          }
          setActiveTab('progress');
          window.dispatchEvent(new Event('mm:progress-tab'));
        },
      });
    }

    if (weekly.workoutsCompleted > 0) {
      items.push({
        id: `nudge_weekly_${weekly.periodEndISO}`,
        icon: BarChart3,
        iconClass: 'text-orange-400',
        title: 'Weekly progress report ready',
        detail: `${weekly.workoutsCompleted}/${weekly.workoutsPlanned} workouts (${weekly.consistencyPct}% consistency) · ${weekly.totalSteps.toLocaleString()} steps.`,
        actionLabel: 'Report',
        onAction: () => {
          onClose();
          try {
            sessionStorage.setItem('mm_open_progress_tab', 'analytics');
          } catch {
            // ignore
          }
          setActiveTab('progress');
          window.dispatchEvent(new Event('mm:progress-tab'));
        },
      });
    }

    // Keep calm & non-excessive: cap to top 4 deduplicated smart reminders
    return items.slice(0, 4);
  }, [
    synced,
    missedWorkout,
    today,
    todayFoodCount,
    todayWater,
    daysSinceWeighIn,
    hour,
    nutritionTargets.calories,
    nutritionTargets.proteinG,
    db.settings.waterTargetLiters,
    weekly,
    onClose,
    onStartWorkout,
    setActiveTab,
  ]);

  const pendingRoutineItems = useMemo(() => {
    const doneSet = new Set(
      db.routineState.completions
        .filter((c) => c.date === today && (c.status === 'completed' || c.status === 'skipped'))
        .map((c) => c.itemId)
    );
    return db.routineState.items
      .filter((item) => item.enabled && !doneSet.has(item.id))
      .sort((a, b) => a.timeHHMM.localeCompare(b.timeHHMM))
      .slice(0, 4);
  }, [db.routineState.items, db.routineState.completions, today]);

  const hasAlerts =
    Boolean(missedWorkout) ||
    deloadStatus.recommendDeload ||
    Boolean(updateInfo?.updateAvailable) ||
    smartNudges.length > 0 ||
    pendingRoutineItems.length > 0;

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Reminders & Alerts"
      subtitle="Smart, non-duplicate reminders based on your real logs"
      maxWidth="max-w-lg"
    >
      <div className="space-y-3">
        {updateInfo?.updateAvailable && (
          <div className="rounded-xl bg-orange-500/10 border border-orange-500/30 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Download className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#111318] dark:text-white">
                  Muscle Mania v{updateInfo.latestVersion} available
                </p>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                  Install the latest update while keeping all saved workouts.
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                onClose();
                setShowDownloadPage(true);
              }}
              className="min-h-[36px] px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold shrink-0 whitespace-nowrap"
            >
              Update
            </button>
          </div>
        )}

        {missedWorkout && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#111318] dark:text-white">
                  Scheduled session missed: {missedWorkout.title}
                </p>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5 leading-relaxed">
                  No pressure — train now, condense to a short session, or reschedule.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {onStartWorkout && (
                <button
                  onClick={() => {
                    onClose();
                    onStartWorkout();
                  }}
                  className="min-h-[36px] px-3.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold whitespace-nowrap"
                >
                  Train Now
                </button>
              )}
              <button
                onClick={() => {
                  onClose();
                  openBodyGarage();
                }}
                className="min-h-[36px] px-3.5 rounded-lg border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[11px] font-semibold whitespace-nowrap"
              >
                Reschedule
              </button>
            </div>
          </div>
        )}

        {deloadStatus.recommendDeload && (
          <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 p-3.5 flex items-start gap-2.5">
            <HeartPulse className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#111318] dark:text-white">Recovery Advisory</p>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5 leading-relaxed">
                {deloadStatus.message}
              </p>
            </div>
          </div>
        )}

        {smartNudges.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#5A6270] dark:text-[#949BA6]">
              Smart reminders
            </p>
            <div className="divide-y divide-[#E2E5EA] dark:divide-[#1F242C] rounded-xl border border-[#E2E5EA] dark:border-[#222730] bg-[#F8F9FB] dark:bg-[#14181F]">
              {smartNudges.map((n) => {
                const Icon = n.icon;
                return (
                  <div key={n.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${n.iconClass}`} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111318] dark:text-white truncate">{n.title}</p>
                        <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] leading-snug">{n.detail}</p>
                      </div>
                    </div>
                    <button
                      onClick={n.onAction}
                      className="min-h-[34px] px-2.5 rounded-lg border border-[#E2E5EA] dark:border-[#2A313D] hover:border-orange-500/40 text-[11px] font-semibold text-[#111318] dark:text-white shrink-0 whitespace-nowrap"
                    >
                      {n.actionLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {pendingRoutineItems.length > 0 && (
          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold text-[#5A6270] dark:text-[#949BA6]">
              Routine schedule
            </p>
            <div className="divide-y divide-[#E2E5EA] dark:divide-[#1F242C] rounded-xl border border-[#E2E5EA] dark:border-[#222730] bg-[#F8F9FB] dark:bg-[#14181F]">
              {pendingRoutineItems.map((item) => (
                <div key={item.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AlarmClock className="w-4 h-4 text-orange-500 shrink-0" />
                    <span className="text-xs font-semibold text-[#111318] dark:text-white truncate">
                      {item.title}
                    </span>
                  </div>
                  <span className="font-mono-num text-[11px] text-[#5A6270] dark:text-[#949BA6] shrink-0">
                    {formatTime12h(item.timeHHMM)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {!hasAlerts && (
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#151921] p-5 text-center space-y-1.5">
            <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
            <p className="text-sm font-semibold text-[#111318] dark:text-white">All caught up</p>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
              No missed workouts or pending reminders right now.
            </p>
          </div>
        )}

        <div className="pt-2 border-t border-[#E2E5EA] dark:border-[#1F242C] grid grid-cols-2 gap-2">
          <button
            onClick={() => {
              onClose();
              setShowMorningGate(true);
            }}
            className="min-h-[42px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/40 text-xs font-semibold text-[#111318] dark:text-white flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-orange-500" />
            Morning Check-In
          </button>
          <button
            onClick={() => {
              onClose();
              setShowMotivationHub(true);
            }}
            className="min-h-[42px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/40 text-xs font-semibold text-[#111318] dark:text-white flex items-center justify-center gap-1.5"
          >
            <Target className="w-3.5 h-3.5 text-emerald-500" />
            Motivation Hub
          </button>
        </div>

        <button
          onClick={() => {
            onClose();
            setShowTransformationPlanner(true);
          }}
          className="w-full min-h-[42px] px-3 rounded-xl bg-emerald-600/12 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors"
        >
          Open Transformation Planner
        </button>
      </div>
    </ModalSheet>
  );
}
