import { useMemo } from 'react';
import { MessageSquareText } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { buildUnifiedWeeklyReport } from '../../engines/unifiedAnalyticsEngine';
import { formatWeight, shortDateLabel } from '../../engines/science';

export function UnifiedWeeklyReportCard() {
  const { db, openMentor } = useApp();
  const report = useMemo(() => buildUnifiedWeeklyReport(db), [db]);

  const metrics: {
    label: string;
    value: string;
    note: string;
    source: 'Actual' | 'Estimate' | 'Not logged';
  }[] = [
    {
      label: 'Workout Completion',
      value: `${report.workoutsCompleted}/${report.workoutsPlanned} (${report.consistencyPct}%)`,
      note: `${report.totalSets} sets · ${report.totalVolumeKg.toLocaleString()} kg`,
      source: report.workoutsCompleted > 0 ? 'Actual' : 'Not logged',
    },
    {
      label: 'Strength & PRs',
      value: `${report.prsAchieved} PR${report.prsAchieved === 1 ? '' : 's'}`,
      note: report.strengthChangeLabel,
      source: report.workoutsCompleted > 0 ? 'Actual' : 'Not logged',
    },
    {
      label: 'Weight Change',
      value:
        report.weightDeltaKg !== null
          ? `${report.weightDeltaKg >= 0 ? '+' : ''}${formatWeight(report.weightDeltaKg, db.settings.units)}`
          : report.weightEndKg !== null
          ? formatWeight(report.weightEndKg, db.settings.units)
          : '—',
      note:
        report.weightDaysLogged >= 2
          ? `${report.weightDaysLogged} check-ins logged`
          : report.weightDaysLogged === 1
          ? 'Need 2+ check-ins for trend'
          : 'No weigh-ins this week',
      source: report.weightDaysLogged > 0 ? 'Actual' : 'Not logged',
    },
    {
      label: 'Avg Calories',
      value:
        report.avgDailyCalories !== null
          ? `${report.avgDailyCalories} kcal`
          : `Target ${report.calorieTargetEst} kcal`,
      note:
        report.avgDailyCalories !== null
          ? `vs ${report.calorieTargetEst} kcal est. (${report.nutritionDaysLogged}d logged)`
          : 'Mifflin-St Jeor estimate',
      source: report.avgDailyCalories !== null ? 'Actual' : 'Estimate',
    },
    {
      label: 'Avg Protein',
      value:
        report.avgDailyProteinG !== null
          ? `${report.avgDailyProteinG} g`
          : `Target ${report.proteinTargetEst} g`,
      note:
        report.avgDailyProteinG !== null
          ? `vs ${report.proteinTargetEst} g est. (${report.nutritionDaysLogged}d logged)`
          : 'Estimated from body weight & goal',
      source: report.avgDailyProteinG !== null ? 'Actual' : 'Estimate',
    },
    {
      label: 'Avg Water',
      value:
        report.avgDailyWaterL !== null
          ? `${report.avgDailyWaterL} L`
          : '—',
      note:
        report.avgDailyWaterL !== null
          ? `Goal ${report.waterTargetL} L (${report.waterDaysLogged}d logged)`
          : `Goal ${report.waterTargetL} L · Not logged`,
      source: report.avgDailyWaterL !== null ? 'Actual' : 'Not logged',
    },
    {
      label: 'Weekly Steps',
      value: report.totalSteps > 0 ? report.totalSteps.toLocaleString() : '—',
      note:
        report.activityDaysLogged > 0
          ? `${report.activityDaysLogged} active day${report.activityDaysLogged === 1 ? '' : 's'} logged`
          : 'No steps logged this week',
      source: report.activityDaysLogged > 0 ? 'Actual' : 'Not logged',
    },
    {
      label: 'Recovery & Sleep',
      value: report.avgRecoveryLabel,
      note: `Sleep: ${report.avgSleepHours !== null ? `${report.avgSleepHours} h` : 'Not recorded'}`,
      source: report.recoverySamples > 0 ? 'Actual' : 'Not logged',
    },
  ];

  return (
    <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#111318] dark:text-white">
            Unified Weekly Fitness Report
          </h3>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5 tabular-nums">
            {shortDateLabel(report.periodStartISO)} – {shortDateLabel(report.periodEndISO)} · Actual measurements separated from estimates
          </p>
        </div>
        <button
          onClick={() =>
            openMentor({
              mode: 'plan_review',
              prompt:
                'Review my unified weekly report (workouts, strength, weight, calories, protein, water, steps, recovery) and suggest next week adjustments without inventing missing logs.',
            })
          }
          className="min-h-[38px] px-3.5 rounded-xl bg-orange-600/12 hover:bg-orange-600 text-orange-700 dark:text-orange-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
        >
          <MessageSquareText className="w-3.5 h-3.5" />
          Review with AI Coach
        </button>
      </div>

      {report.nutritionReassessNeeded && report.nutritionReassessReason && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {report.nutritionReassessReason}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#242A34] p-3 space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-[#5A6270] dark:text-[#949BA6] truncate">
                {m.label}
              </p>
              <span
                className={`text-[10px] font-semibold shrink-0 ${
                  m.source === 'Actual'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : m.source === 'Estimate'
                    ? 'text-sky-600 dark:text-sky-400'
                    : 'text-[#7A8290]'
                }`}
              >
                {m.source}
              </span>
            </div>
            <p className="font-mono-num text-base font-bold text-[#111318] dark:text-white leading-tight truncate">
              {m.value}
            </p>
            <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6] truncate">{m.note}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
