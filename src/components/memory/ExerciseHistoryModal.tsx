import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Clock, History, TrendingDown, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Exercise } from '../../types/fitness';
import { formatDuration, formatWeight, shortDateLabel } from '../../engines/science';
import {
  computeSmartWeightRecommendation,
  getExerciseHistory,
  getLastSessionSnapshot,
} from '../../engines/workoutMemoryEngine';
import { ExerciseIllustration } from '../visuals/ExerciseIllustration';
import { ModalSheet } from '../ui/Primitives';

interface ExerciseHistoryModalProps {
  exercise: Exercise | null;
  open: boolean;
  onClose: () => void;
}

export function ExerciseHistoryModal({
  exercise,
  open,
  onClose,
}: ExerciseHistoryModalProps) {
  const { db } = useApp();

  const history = useMemo(
    () => (exercise ? getExerciseHistory(exercise.id, db.workoutSessions) : []),
    [exercise, db.workoutSessions]
  );
  const last = useMemo(
    () => (exercise ? getLastSessionSnapshot(exercise.id, db.workoutSessions) : null),
    [exercise, db.workoutSessions]
  );
  const rec = useMemo(
    () => computeSmartWeightRecommendation(last, db.settings.units),
    [last, db.settings.units]
  );

  const chartData = useMemo(
    () =>
      [...history]
        .reverse()
        .map((r) => ({
          date: shortDateLabel(r.date),
          weight: r.topWeightKg,
          volume: r.totalVolumeKg,
          e1rm: r.estimated1RMKg,
        })),
    [history]
  );

  return (
    <ModalSheet
      open={open && Boolean(exercise)}
      onClose={onClose}
      title={exercise ? `${exercise.name} — History` : 'Exercise History'}
      subtitle={
        exercise
          ? `${history.length} permanently saved session${history.length === 1 ? '' : 's'} · ${exercise.primaryMuscle}`
          : ''
      }
      maxWidth="max-w-2xl"
    >
      {exercise && (
        <div className="space-y-4 text-xs">
          {/* Header with visual illustration & Last Session */}
          <div className="flex items-start gap-3">
            <ExerciseIllustration exercise={exercise} size="thumb" className="!w-16 !h-16" />
            <div className="min-w-0 flex-1 space-y-1">
              {last ? (
                <>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                    Last Session · {shortDateLabel(last.date)}
                  </p>
                  <div className="grid grid-cols-2 min-[420px]:grid-cols-4 gap-2 pt-0.5">
                    <div className="rounded-lg bg-[#F5F6F8] dark:bg-[#191D24] p-2">
                      <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Weight</p>
                      <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                        {formatWeight(last.topWeightKg, db.settings.units)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F5F6F8] dark:bg-[#191D24] p-2">
                      <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Reps</p>
                      <p className="font-mono-num font-bold text-[#111318] dark:text-white">{last.repsAtTopWeight}</p>
                    </div>
                    <div className="rounded-lg bg-[#F5F6F8] dark:bg-[#191D24] p-2">
                      <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Sets</p>
                      <p className="font-mono-num font-bold text-[#111318] dark:text-white">{last.setsCompleted}</p>
                    </div>
                    <div className="rounded-lg bg-orange-600/10 border border-orange-500/25 p-2">
                      <p className="text-[10px] text-orange-700 dark:text-orange-300">Best PR</p>
                      <p className="font-mono-num font-bold text-orange-700 dark:text-orange-300">
                        {formatWeight(last.personalRecordWeightKg, db.settings.units)}
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#191D24] p-3 text-[#5A6270] dark:text-[#949BA6]">
                  No sessions recorded yet for <strong className="text-[#111318] dark:text-white">{exercise.name}</strong>. Complete a workout to begin permanent offline tracking.
                </div>
              )}
            </div>
          </div>

          {/* Smart Weight Recommendation (gentle, never forced) */}
          <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 p-3.5 space-y-1">
            <p className="font-bold text-sky-800 dark:text-sky-300 text-xs">
              Smart Next-Session Suggestion — {rec.headline}
            </p>
            <p className="text-[#5A6270] dark:text-slate-300 leading-relaxed">{rec.detail}</p>
          </div>

          {/* Progression Trend Chart */}
          {chartData.length >= 2 && (
            <div className="rounded-xl bg-white dark:bg-[#14181F] border border-[#E2E5EA] dark:border-[#242B36] p-3.5 space-y-2">
              <p className="font-bold text-[#111318] dark:text-white text-xs">Estimated 1RM Strength Trend</p>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="memTrendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#F97316" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#F97316" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262D38" opacity={0.35} />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} width={36} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#11151C',
                        borderColor: '#2B3342',
                        borderRadius: '10px',
                        fontSize: '11px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="e1rm"
                      name="Est. 1RM (kg)"
                      stroke="#F97316"
                      strokeWidth={2.2}
                      fill="url(#memTrendFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Full Permanent Session List */}
          <div className="space-y-2">
            <h4 className="font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <History className="w-4 h-4 text-orange-500" /> All Recorded Sessions ({history.length})
            </h4>

            {history.length === 0 ? (
              <p className="text-center py-6 text-[#5A6270] dark:text-[#949BA6]">
                History stays saved permanently on this device even if you switch workout plans.
              </p>
            ) : (
              <div className="space-y-2.5">
                {history.map((recItem, idx) => {
                  const prev = history[idx + 1];
                  const wtDiff = prev ? Number((recItem.topWeightKg - prev.topWeightKg).toFixed(1)) : 0;
                  const volDiff = prev ? recItem.totalVolumeKg - prev.totalVolumeKg : 0;

                  return (
                    <div
                      key={recItem.recordId}
                      className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#252B36] p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-[#111318] dark:text-white">
                            {shortDateLabel(recItem.date)}
                          </span>
                          {recItem.isPersonalRecord && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-600/15 border border-orange-500/35 text-orange-600 dark:text-orange-300 text-[10px] font-bold">
                              <Award className="w-3 h-3" /> PR
                            </span>
                          )}
                          {prev && wtDiff !== 0 && (
                            <span
                              className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${
                                wtDiff > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {wtDiff > 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                              {wtDiff > 0 ? '+' : ''}
                              {formatWeight(wtDiff, db.settings.units)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 text-[10px] text-[#5A6270] dark:text-[#949BA6]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Rest {recItem.restSec}s
                          </span>
                          {recItem.durationSec > 0 && (
                            <span>{formatDuration(recItem.durationSec)}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-num text-[11px]">
                        <span className="text-[#111318] dark:text-white font-bold">
                          Top: {formatWeight(recItem.topWeightKg, db.settings.units)}
                        </span>
                        <span className="text-[#5A6270] dark:text-[#CBD5E1]">
                          {recItem.setsCompleted} sets · avg {recItem.avgReps} reps
                        </span>
                        <span className="text-[#5A6270] dark:text-[#CBD5E1]">
                          Vol: {recItem.totalVolumeKg} kg
                          {prev && volDiff !== 0 && (
                            <span className={volDiff > 0 ? 'text-emerald-500 ml-1' : 'text-amber-500 ml-1'}>
                              ({volDiff > 0 ? '+' : ''}{volDiff})
                            </span>
                          )}
                        </span>
                      </div>

                      {/* Individual set breakdown */}
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {recItem.setDetails.map((s) => (
                          <span
                            key={`${recItem.recordId}-s${s.setNumber}`}
                            className="px-2 py-0.5 rounded bg-white dark:bg-[#202631] border border-[#E2E5EA] dark:border-[#2C3444] font-mono-num text-[10px] text-[#111318] dark:text-slate-200"
                          >
                            S{s.setNumber}: {formatWeight(s.weightKg, db.settings.units)} × {s.reps}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </ModalSheet>
  );
}
