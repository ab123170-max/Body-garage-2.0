import { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Dumbbell,
  Flame,
  Repeat,
  ShieldCheck,
  SkipForward,
  Trophy,
  TrendingUp,
} from 'lucide-react';
import { WorkoutCompletionReportData, getStageMeta } from '../../engines/workoutSequenceEngine';
import { formatDuration, formatWeight } from '../../engines/science';
import { Exercise, UnitSystem, WorkoutMonitoringRecord } from '../../types/fitness';
import { getExerciseById } from '../../data/exercises';
import { getMonitoringStatusVisual } from '../../engines/workoutMonitoringEngine';
import { ExerciseDevelopmentModal } from './ExerciseDevelopmentModal';

interface WorkoutCompletionReportProps {
  report: WorkoutCompletionReportData;
  monitoring?: WorkoutMonitoringRecord;
  units: UnitSystem;
  onViewAnalytics: () => void;
  onBackToPlan: () => void;
}

export function WorkoutCompletionReport({
  report,
  monitoring,
  units,
  onViewAnalytics,
  onBackToPlan,
}: WorkoutCompletionReportProps) {
  const [devExercise, setDevExercise] = useState<Exercise | null>(null);
  const maxMuscleSets = Math.max(1, ...report.musclesTrained.map((m) => m.sets));

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-10">
      {/* Header Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-orange-600 to-amber-600 text-white p-6 space-y-2 shadow-lg">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/15 px-3 py-1 rounded-full">
          <CheckCircle2 className="w-3.5 h-3.5" /> Workout Saved
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
          {report.workoutTitle}
        </h2>
        <p className="text-xs sm:text-sm text-white/90">
          {report.completedExercises.length} completed · {report.skippedExercises.length} skipped
          {report.incompleteExercises.length > 0 ? ` · ${report.incompleteExercises.length} partial/unlogged` : ''}
        </p>
      </section>

      {/* Core Metric Tiles */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-1">
          <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-orange-500" /> Duration
          </p>
          <p className="font-mono-num text-xl font-extrabold text-[#111318] dark:text-white">
            {formatDuration(report.durationSec)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-1">
          <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1">
            <Repeat className="w-3.5 h-3.5 text-sky-500" /> Sets / Reps
          </p>
          <p className="font-mono-num text-xl font-extrabold text-[#111318] dark:text-white">
            {report.totalSets} <span className="text-xs font-semibold text-[#5A6270]">/ {report.totalReps}</span>
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-1">
          <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1">
            <Dumbbell className="w-3.5 h-3.5 text-violet-500" /> Volume
          </p>
          <p className="font-mono-num text-xl font-extrabold text-[#111318] dark:text-white">
            {formatWeight(report.totalVolumeKg, units, 0)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-1">
          <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-orange-500" /> Est. Calories
          </p>
          <p className="font-mono-num text-xl font-extrabold text-orange-600 dark:text-orange-400">
            ~{report.estimatedCalories}
          </p>
        </div>
      </section>

      {/* Personal Records & Progress */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-500" /> Personal Records & Progress
        </h3>
        {report.prsAchieved.length > 0 ? (
          <div className="space-y-2">
            {report.prsAchieved.map((pr) => (
              <div
                key={`${pr.exerciseId}-${pr.metric}`}
                className="rounded-xl bg-amber-500/10 border border-amber-500/35 px-3.5 py-2.5 flex items-center justify-between text-xs"
              >
                <span className="font-bold text-[#111318] dark:text-white">{pr.exerciseName}</span>
                <span className="font-mono-num font-extrabold text-amber-700 dark:text-amber-300">
                  NEW PR · {pr.metric}: {formatWeight(pr.value, units)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6] flex items-start gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              Baseline and consistency progress logged. Complete future sessions with clean form to unlock automatic load increases and new estimated 1RM records.
            </span>
          </p>
        )}
      </section>

      {/* Muscles Trained */}
      {report.musclesTrained.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#111318] dark:text-white">Muscles Trained</h3>
          <div className="space-y-2.5">
            {report.musclesTrained.map((m) => (
              <div key={m.muscle} className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#111318] dark:text-white">
                    {m.muscle}{' '}
                    <span className="text-[10px] font-normal text-[#5A6270] dark:text-[#949BA6]">
                      ({m.role})
                    </span>
                  </span>
                  <span className="font-mono-num text-[#5A6270] dark:text-[#949BA6]">
                    {m.sets} eff. set{m.sets === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#EBECEF] dark:bg-[#1F242D] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${m.role === 'Primary' ? 'bg-orange-600' : 'bg-amber-500/80'}`}
                    style={{ width: `${Math.max(12, Math.round((m.sets / maxMuscleSets) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Completed Exercises */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
        <h3 className="text-sm font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4" /> Completed Exercises ({report.completedExercises.length})
        </h3>
        {report.completedExercises.length > 0 ? (
          <div className="divide-y divide-[#E2E5EA] dark:divide-[#222730] text-xs">
            {report.completedExercises.map((ex) => {
              const stageMeta = getStageMeta(ex.stage);
              return (
                <div key={ex.exerciseId} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-[#111318] dark:text-white truncate">
                      {ex.exerciseName}
                      {ex.isPR && (
                        <span className="ml-1.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                          PR
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                      {stageMeta.label} · {ex.completedSets} sets · {ex.totalReps} reps
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right font-mono-num">
                      <p className="font-bold text-[#111318] dark:text-white">
                        {ex.topWeightKg > 0 ? formatWeight(ex.topWeightKg, units) : 'BW'}
                      </p>
                      {ex.volumeKg > 0 && (
                        <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">
                          {formatWeight(ex.volumeKg, units, 0)} vol
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => {
                        const found = getExerciseById(ex.exerciseId);
                        if (found) setDevExercise(found);
                      }}
                      title="Analyze progression & AI coach"
                      aria-label={`Analyze ${ex.exerciseName} progression`}
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-orange-600/10 hover:bg-orange-600 text-orange-600 dark:text-orange-400 hover:text-white flex items-center justify-center transition-colors"
                    >
                      <Activity className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">No exercises reached full set completion.</p>
        )}
      </section>

      {/* Skipped Exercises (explicitly separated from Completed!) */}
      {report.skippedExercises.length > 0 && (
        <section className="rounded-2xl bg-amber-500/8 border border-amber-500/35 p-5 space-y-2.5">
          <h3 className="text-sm font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <SkipForward className="w-4 h-4" /> Skipped Exercises ({report.skippedExercises.length})
          </h3>
          <div className="space-y-1.5 text-xs">
            {report.skippedExercises.map((ex) => (
              <div key={ex.exerciseId} className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#111318] dark:text-white">{ex.exerciseName}</span>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300">
                  SKIPPED
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Partial / Unlogged Exercises */}
      {report.incompleteExercises.length > 0 && (
        <section className="rounded-2xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-2">
          <h3 className="text-xs font-bold text-[#5A6270] dark:text-[#949BA6]">
            Partial / Unfinished ({report.incompleteExercises.length})
          </h3>
          <div className="space-y-1 text-xs">
            {report.incompleteExercises.map((ex) => (
              <div key={ex.exerciseId} className="flex items-center justify-between gap-2">
                <span className="text-[#111318] dark:text-white">{ex.exerciseName}</span>
                <span className="font-mono-num text-[#5A6270] dark:text-[#949BA6]">
                  {ex.completedSets}/{ex.requiredSets} sets
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* AI Workout Monitoring & Supervisor Summary */}
      {monitoring && (
        <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              AI Monitoring Compliance Score
            </h3>
            <span className="font-mono-num text-xl font-extrabold text-orange-600 dark:text-orange-400">
              {monitoring.complianceScore}%
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[11px]">
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2">
              <p className="text-[#5A6270]">Exercises</p>
              <p className="font-mono-num font-bold">{monitoring.breakdown.exercisesScore}/35</p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2">
              <p className="text-[#5A6270]">Sets</p>
              <p className="font-mono-num font-bold">{monitoring.breakdown.setsScore}/25</p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2">
              <p className="text-[#5A6270]">Reps</p>
              <p className="font-mono-num font-bold">{monitoring.breakdown.repsScore}/20</p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2">
              <p className="text-[#5A6270]">Rest/Dur.</p>
              <p className="font-mono-num font-bold">{monitoring.breakdown.adherenceScore}/10</p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2 col-span-2 sm:col-span-1">
              <p className="text-[#5A6270]">Sequence</p>
              <p className="font-mono-num font-bold">{monitoring.breakdown.sequenceScore}/10</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[10px]">
            {monitoring.exercises.map((ex) => {
              const vis = getMonitoringStatusVisual(ex.status);
              return (
                <span key={ex.exerciseId} className={`px-2 py-0.5 rounded border font-semibold ${vis.badgeClass}`}>
                  {ex.exerciseName}: {vis.label} ({ex.source === 'none' ? 'unlogged' : ex.source.replace('_', ' ')})
                </span>
              );
            })}
          </div>

          <div className="space-y-1.5 pt-1">
            {monitoring.supervisorInsights.map((ins) => (
              <div
                key={ins.id}
                className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3 text-xs space-y-0.5"
              >
                <p className="font-bold text-[#111318] dark:text-white">{ins.title}</p>
                <p className="text-[#5A6270] dark:text-[#949BA6]">{ins.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] text-center">
        Calories shown are estimates ({report.calorieFormulaNote}). Your adaptive schedule and progression targets have been updated from logged sets only.
      </p>

      {/* Large One-Handed Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <button
          onClick={onBackToPlan}
          className="min-h-[52px] px-5 rounded-2xl border border-[#E2E5EA] dark:border-[#262C36] bg-white dark:bg-[#13161B] text-sm font-bold text-[#111318] dark:text-white hover:border-orange-500/50"
        >
          Back to Workout Plan
        </button>
        <button
          onClick={onViewAnalytics}
          className="min-h-[52px] px-5 rounded-2xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold"
        >
          View Calories & Analytics
        </button>
      </div>

      <ExerciseDevelopmentModal
        exercise={devExercise}
        open={Boolean(devExercise)}
        onClose={() => setDevExercise(null)}
        onSelectExercise={(ex) => setDevExercise(ex)}
      />
    </div>
  );
}
