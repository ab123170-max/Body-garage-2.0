import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, History, Play } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Exercise, ProgramDay, WorkoutProgram } from '../../types/fitness';
import { getExerciseById } from '../../data/exercises';
import { formatWeight, shortDateLabel, todayISO } from '../../engines/science';
import { getLastSessionSnapshot } from '../../engines/workoutMemoryEngine';
import { computeRecommendedWeight } from '../../engines/exerciseIllustrationEngine';
import { AnimatedExerciseIcon } from '../visuals/AnimatedExerciseIcon';
import { ExerciseHistoryModal } from '../memory/ExerciseHistoryModal';

interface TodayWorkoutShowcaseProps {
  program: WorkoutProgram;
  day: ProgramDay;
  onStartWorkout: () => void;
}

export function TodayWorkoutShowcase({
  program,
  day,
  onStartWorkout,
}: TodayWorkoutShowcaseProps) {
  const { db } = useApp();
  const [historyEx, setHistoryEx] = useState<Exercise | null>(null);
  const today = todayISO();

  // Check which exercises in today's plan have already been completed today
  const completedTodaySet = useMemo(() => {
    const done = new Set<string>();
    for (const s of db.workoutSessions) {
      const sDate = (s.finishedAt || s.startedAt || '').slice(0, 10);
      if (sDate !== today) continue;
      for (const e of s.exercises) {
        if (e.sets.some((st) => st.completed)) {
          done.add(e.exerciseId);
        }
      }
    }
    return done;
  }, [db.workoutSessions, today]);

  const rows = useMemo(() => {
    return day.slots
      .map((slot) => {
        const ex = getExerciseById(slot.exerciseId);
        if (!ex) return null;
        const last = getLastSessionSnapshot(ex.id, db.workoutSessions);
        const recWeight = computeRecommendedWeight(ex, db);
        return {
          slot,
          exercise: ex,
          last,
          recWeight,
          doneToday: completedTodaySet.has(ex.id),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [day.slots, db, completedTodaySet]);

  const completedCount = rows.filter((r) => r.doneToday).length;
  const pct = Math.round((completedCount / Math.max(1, rows.length)) * 100);

  return (
    <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              Today&apos;s Selected Workout
            </span>
            <span className="font-mono-num px-2 py-0.5 rounded-md bg-orange-600/12 border border-orange-500/30 text-[10px] font-bold text-orange-700 dark:text-orange-300">
              {completedCount}/{rows.length} Done ({pct}%)
            </span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#111318] dark:text-white mt-0.5 truncate">
            {day.title}
          </h2>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
            {program.name} · {rows.length} exercises with live movement icons
          </p>
        </div>
        <button
          onClick={onStartWorkout}
          className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          {completedCount === rows.length && rows.length > 0 ? 'Train Again' : 'Start Sequence'}
        </button>
      </div>

      {/* Session progress strip */}
      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#222730] overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-orange-600 to-emerald-500 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
        {rows.map((row, idx) => {
          const isNextUp = !row.doneToday && rows.slice(0, idx).every((r) => r.doneToday);
          return (
            <div
              key={row.exercise.id}
              className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
                isNextUp ? 'bg-orange-600/[0.04] -mx-2 px-2 rounded-xl' : ''
              }`}
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                <div className="relative shrink-0">
                  <AnimatedExerciseIcon
                    exercise={row.exercise}
                    size="md"
                    animated={isNextUp || !row.doneToday}
                    active={isNextUp}
                  />
                  <span
                    className={`absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center border border-[#0E1217] ${
                      row.doneToday
                        ? 'bg-emerald-500 text-white'
                        : isNextUp
                        ? 'bg-orange-600 text-white'
                        : 'bg-[#252D3A] text-slate-200'
                    }`}
                  >
                    {row.doneToday ? <CheckCircle2 className="w-3 h-3" /> : idx + 1}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-[#111318] dark:text-white leading-snug truncate">
                      {row.exercise.name}
                    </h3>
                    {row.doneToday && (
                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        Completed
                      </span>
                    )}
                    {isNextUp && (
                      <span className="text-[10px] font-bold text-orange-600 dark:text-orange-400">
                        Next Up
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] truncate">
                    {row.exercise.primaryMuscle}
                    {row.exercise.secondaryMuscles.length
                      ? ` · ${row.exercise.secondaryMuscles.slice(0, 2).join(', ')}`
                      : ''}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono-num text-[#111318] dark:text-slate-200 pt-0.5">
                    <span>{row.slot.sets} × {row.slot.reps}</span>
                    <span className="inline-flex items-center gap-1 text-[#5A6270] dark:text-[#949BA6]">
                      <Clock className="w-3 h-3" /> {row.slot.restSec}s rest
                    </span>
                    <span className="text-orange-600 dark:text-orange-300 font-semibold">
                      Wt: {row.last ? formatWeight(row.last.topWeightKg, db.settings.units) : row.recWeight.display}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">
                    {row.last
                      ? `Previous (${shortDateLabel(row.last.date)}): ${formatWeight(row.last.topWeightKg, db.settings.units)} × ${row.last.repsAtTopWeight} reps × ${row.last.setsCompleted} sets`
                      : 'Previous: No session logged yet'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setHistoryEx(row.exercise)}
                className="self-start sm:self-center min-h-[34px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A2029] hover:bg-orange-600 text-[#5A6270] dark:text-slate-200 hover:text-white border border-[#E2E5EA] dark:border-[#28303E] text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors"
              >
                <History className="w-3.5 h-3.5" /> History
              </button>
            </div>
          );
        })}
      </div>

      <ExerciseHistoryModal
        exercise={historyEx}
        open={Boolean(historyEx)}
        onClose={() => setHistoryEx(null)}
      />
    </section>
  );
}
