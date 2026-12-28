import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Database,
  History,
  Search,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Exercise } from '../../types/fitness';
import { formatWeight, shortDateLabel } from '../../engines/science';
import {
  MUSCLE_BUCKETS,
  MuscleBucket,
  buildMuscleProgressionSeries,
  buildWorkoutCalendarMonth,
  getAllExerciseMemoryRecords,
  getMemoryStorageStatus,
  getTrackedExerciseCatalogSummary,
} from '../../engines/workoutMemoryEngine';
import { ExerciseIllustration } from '../visuals/ExerciseIllustration';
import { ExerciseHistoryModal } from './ExerciseHistoryModal';

const WEEKDAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function WorkoutMemoryPanel() {
  const { db } = useApp();

  // Calendar state
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);

  // Muscle progression graph state
  const [muscleBucket, setMuscleBucket] = useState<MuscleBucket>('Chest');
  const [timeframe, setTimeframe] = useState<'weekly' | 'monthly'>('weekly');

  // Exercise memory index state
  const [query, setQuery] = useState('');
  const [historyExercise, setHistoryExercise] = useState<Exercise | null>(null);

  const allRecords = useMemo(
    () => getAllExerciseMemoryRecords(db.workoutSessions),
    [db.workoutSessions]
  );
  const storageStatus = useMemo(() => getMemoryStorageStatus(), [allRecords.length]);

  const calendarDays = useMemo(
    () =>
      buildWorkoutCalendarMonth(
        calYear,
        calMonth,
        db.workoutSessions,
        db.profile.trainingDaysPerWeek
      ),
    [calYear, calMonth, db.workoutSessions, db.profile.trainingDaysPerWeek]
  );

  const firstDayOffset = new Date(calYear, calMonth, 1).getDay();
  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const selectedDayInfo = useMemo(
    () => calendarDays.find((d) => d.date === selectedDateStr) || null,
    [calendarDays, selectedDateStr]
  );

  const completedInMonth = calendarDays.filter((d) => d.status === 'completed').length;
  const missedInMonth = calendarDays.filter((d) => d.status === 'missed').length;

  const progressionSeries = useMemo(
    () => buildMuscleProgressionSeries(db.workoutSessions, muscleBucket, timeframe),
    [db.workoutSessions, muscleBucket, timeframe]
  );

  const catalogSummary = useMemo(
    () => getTrackedExerciseCatalogSummary(db.workoutSessions),
    [db.workoutSessions]
  );

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalogSummary;
    return catalogSummary.filter(
      (item) =>
        item.exercise.name.toLowerCase().includes(q) ||
        item.exercise.primaryMuscle.toLowerCase().includes(q)
    );
  }, [catalogSummary, query]);

  const prevMonth = () => {
    setSelectedDateStr(null);
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    setSelectedDateStr(null);
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-5">
      {/* Offline Permanent Android Storage Status */}
      <section className="rounded-2xl bg-gradient-to-r from-[#13171F] to-[#1A1614] border border-orange-500/25 p-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-orange-600/20 border border-orange-500/35 flex items-center justify-center shrink-0">
            <Database className="w-4 h-4 text-orange-400" />
          </div>
          <div>
            <h2 className="text-sm font-bold">Permanent Offline Workout Memory</h2>
            <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
              Saved locally with IndexedDB + backup archive. Survives app restarts, APK updates, and offline workouts—never overwritten when changing plans.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0 font-mono-num text-xs">
          <div className="px-3 py-1.5 rounded-xl bg-white/8 border border-white/10">
            <span className="text-slate-400 text-[10px] block">Saved Records</span>
            <strong className="text-orange-300">{allRecords.length}</strong>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-white/8 border border-white/10">
            <span className="text-slate-400 text-[10px] block">Storage</span>
            <strong className="text-emerald-300">
              {storageStatus.idbSupported ? 'Local DB' : 'Archive'}
            </strong>
          </div>
        </div>
      </section>

      {/* WORKOUT CALENDAR */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#111318] dark:text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-orange-500" /> Workout Calendar
            </h3>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
              <strong className="text-emerald-600 dark:text-emerald-400">{completedInMonth}</strong> completed ·{' '}
              <strong className="text-rose-600 dark:text-rose-400">{missedInMonth}</strong> missed this month
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={prevMonth}
              aria-label="Previous month"
              className="w-8 h-8 rounded-lg bg-[#F5F6F8] dark:bg-[#1B2029] border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold min-w-[100px] text-center">{monthLabel}</span>
            <button
              onClick={nextMonth}
              aria-label="Next month"
              className="w-8 h-8 rounded-lg bg-[#F5F6F8] dark:bg-[#1B2029] border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[#5A6270] dark:text-[#949BA6]">
          {WEEKDAY_LABELS.map((w) => (
            <div key={w} className="py-1">{w}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: firstDayOffset }).map((_, i) => (
            <div key={`pad-${i}`} className="h-9 sm:h-10" />
          ))}
          {calendarDays.map((day) => {
            const isSelected = selectedDateStr === day.date;
            const style =
              day.status === 'completed'
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-800 dark:text-emerald-200 font-bold'
                : day.status === 'missed'
                ? 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-300'
                : day.status === 'today'
                ? 'bg-orange-600/20 border-orange-500 text-orange-700 dark:text-orange-200 font-bold'
                : 'bg-[#F5F6F8] dark:bg-[#171B22] border-transparent text-[#5A6270] dark:text-[#949BA6]';
            return (
              <button
                key={day.date}
                onClick={() => setSelectedDateStr(day.date)}
                className={`h-9 sm:h-10 rounded-lg border text-xs font-mono-num flex flex-col items-center justify-center transition-all ${style} ${
                  isSelected ? 'ring-2 ring-orange-500' : ''
                }`}
              >
                <span>{day.dayOfMonth}</span>
                {day.status === 'completed' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 -mt-0.5" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[10px] text-[#5A6270] dark:text-[#949BA6]">
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-emerald-500/40" /> Completed</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-rose-500/35" /> Missed</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-orange-500/50" /> Today</span>
        </div>

        {selectedDayInfo && (
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 space-y-2 text-xs">
            <p className="font-bold text-[#111318] dark:text-white">
              {shortDateLabel(selectedDayInfo.date)} —{' '}
              {selectedDayInfo.status === 'completed'
                ? `${selectedDayInfo.records.length} exercise(s) · ${selectedDayInfo.totalVolumeKg} kg volume`
                : selectedDayInfo.status === 'missed'
                ? 'Scheduled workout missed'
                : selectedDayInfo.status === 'today'
                ? 'Today (pending)'
                : 'Rest / Upcoming'}
            </p>
            {selectedDayInfo.records.length > 0 && (
              <div className="space-y-1">
                {selectedDayInfo.records.map((r) => (
                  <div key={r.recordId} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-semibold text-[#111318] dark:text-slate-200">{r.exerciseName}</span>
                    <span className="font-mono-num text-[#5A6270] dark:text-[#949BA6] shrink-0">
                      {formatWeight(r.topWeightKg, db.settings.units)} · {r.setsCompleted}×{r.avgReps}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* MUSCLE PROGRESSION GRAPHS (Weekly & Monthly) */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#111318] dark:text-white">
              Muscle Progression Graphs
            </h3>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
              Total training volume (kg) by muscle group across weeks or months.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#EBECEF] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] self-start sm:self-auto">
            {(['weekly', 'monthly'] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                  timeframe === tf
                    ? 'bg-white dark:bg-[#252B36] text-[#111318] dark:text-white shadow-sm'
                    : 'text-[#5A6270] dark:text-[#949BA6]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        <div className="scroll-rail flex items-center gap-1.5 pb-1">
          {MUSCLE_BUCKETS.map((b) => (
            <button
              key={b}
              onClick={() => setMuscleBucket(b)}
              className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors ${
                muscleBucket === b
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
              }`}
            >
              {b}
            </button>
          ))}
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={progressionSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#262D38" opacity={0.35} />
              <XAxis dataKey="period" tick={{ fontSize: 10, fill: '#94A3B8' }} />
              <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} width={40} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#11151C',
                  borderColor: '#2B3342',
                  borderRadius: '10px',
                  fontSize: '11px',
                }}
              />
              <Bar dataKey="volumeKg" name={`${muscleBucket} Volume (kg)`} fill="#F97316" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* EXERCISE MEMORY INDEX */}
      <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 sm:p-5 space-y-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-[#111318] dark:text-white flex items-center gap-2">
            <History className="w-4 h-4 text-orange-500" /> Exercise Memory Index
          </h3>
          <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
            Every exercise keeps its full historical log forever—even after switching workout schedules.
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#5A6270] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any exercise history..."
            className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] text-xs focus:outline-none focus:border-orange-500"
          />
        </div>

        <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B] max-h-96 overflow-y-auto">
          {filteredCatalog.slice(0, 30).map((item) => (
            <div key={item.exercise.id} className="py-2.5 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ExerciseIllustration exercise={item.exercise} size="thumb" className="!w-11 !h-11" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#111318] dark:text-white truncate">{item.exercise.name}</p>
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">
                    {item.sessionCount > 0
                      ? `Last: ${formatWeight(item.lastTopWeightKg, db.settings.units)} · ${item.lastSets}×${item.lastAvgReps} (${shortDateLabel(item.lastDate!)})`
                      : `${item.exercise.primaryMuscle} · No history yet`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setHistoryExercise(item.exercise)}
                className="min-h-[32px] px-2.5 rounded-lg bg-orange-600/12 hover:bg-orange-600 text-orange-600 dark:text-orange-300 hover:text-white text-[10px] font-bold flex items-center gap-1 shrink-0 transition-colors"
              >
                <History className="w-3 h-3" /> History
              </button>
            </div>
          ))}
        </div>
      </section>

      <ExerciseHistoryModal
        exercise={historyExercise}
        open={Boolean(historyExercise)}
        onClose={() => setHistoryExercise(null)}
      />
    </div>
  );
}
