import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  MessageSquareText,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Timer,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import {
  AcademyProgramSpec,
  CareerPath,
} from '../../data/academyData';
import {
  calculateRunMetrics,
  computeRunningPRs,
  evaluateMockTest,
  formatDistanceLabel,
  formatPace,
  getRecommendedIntervals,
  getWeeklyRunImprovement,
  isSafeHttpUrl,
  STANDARD_DISTANCES_M,
} from '../../engines/academyEngine';
import { formatDuration, todayISO } from '../../engines/science';
import { MockTestEventResult, RunningRecord, SelectionStandardRecord, StandardDistanceM } from '../../types/fitness';
import { EmptyState, MetaRow } from '../ui/Primitives';

/* ============================================================================
 * RUNNING PERFORMANCE ENGINE
 * ============================================================================ */

export function AcademyRunningPanel() {
  const { db, addRunningRecord, deleteRunningRecord } = useApp();
  const [distanceM, setDistanceM] = useState<StandardDistanceM>(2400);
  const [workoutType, setWorkoutType] = useState<RunningRecord['workoutType']>('time_trial');
  const [manualMin, setManualMin] = useState('12');
  const [manualSec, setManualSec] = useState('0');
  const [note, setNote] = useState('');

  // Drift-free Date.now() stopwatch
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startRef = useRef<number | null>(null);
  const accRef = useRef<number>(0);

  useEffect(() => {
    if (!running) return;
    startRef.current = Date.now();
    const id = setInterval(() => {
      if (startRef.current === null) return;
      setElapsedMs(accRef.current + (Date.now() - startRef.current));
    }, 100);
    return () => clearInterval(id);
  }, [running]);

  const elapsedSec = Math.floor(elapsedMs / 1000);
  const elapsedTenths = Math.floor((elapsedMs % 1000) / 100);

  const toggleRun = () => {
    if (running) {
      accRef.current = elapsedMs;
      startRef.current = null;
      setRunning(false);
    } else {
      setRunning(true);
    }
  };

  const resetTimer = () => {
    setRunning(false);
    setElapsedMs(0);
    accRef.current = 0;
    startRef.current = null;
  };

  const saveRun = (durationSeconds: number) => {
    if (durationSeconds <= 0) return;
    const metrics = calculateRunMetrics(distanceM, durationSeconds);
    addRunningRecord({
      date: todayISO(),
      distanceM,
      durationSec: Math.round(durationSeconds),
      avgSpeedKmh: metrics.avgSpeedKmh,
      paceMinPerKm: metrics.paceMinPerKm,
      workoutType,
      note: note.trim() || undefined,
    });
    setNote('');
    if (running) resetTimer();
  };

  const prs = useMemo(() => computeRunningPRs(db.runningRecords), [db.runningRecords]);
  const weeklyStats = useMemo(() => getWeeklyRunImprovement(db.runningRecords), [db.runningRecords]);
  const intervals = useMemo(
    () => getRecommendedIntervals(distanceM, db.academyProfile.runningAbility),
    [distanceM, db.academyProfile.runningAbility]
  );

  const chartData = useMemo(() => {
    return db.runningRecords
      .filter((r) => r.distanceM === distanceM)
      .slice(0, 12)
      .reverse()
      .map((r) => ({
        label: r.date.slice(5),
        durationSec: r.durationSec,
      }));
  }, [db.runningRecords, distanceM]);

  return (
    <div className="space-y-5">
      {/* Distance selector */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#111318] dark:text-white">Running Performance Engine</h3>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
            Track 100m to 5km with live stopwatch or manual entry. Speed, pace, PRs, and weekly improvement calculate automatically.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {STANDARD_DISTANCES_M.map((d) => (
            <button
              key={d}
              onClick={() => setDistanceM(d)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-mono-num font-semibold border transition-colors ${
                distanceM === d
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-[#F5F6F8] dark:bg-[#1A1E26] text-[#111318] dark:text-[#E5E9F0] border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/45'
              }`}
            >
              {formatDistanceLabel(d)}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pt-1">
          {/* Live stopwatch */}
          <div className="lg:col-span-6 rounded-2xl bg-[#F5F6F8] dark:bg-[#0E1116] border border-[#E2E5EA] dark:border-[#222730] p-5 text-center space-y-3">
            <div className="text-xs text-[#5A6270] dark:text-[#949BA6] flex items-center justify-center gap-1.5">
              <Timer className="w-3.5 h-3.5 text-orange-500" />
              <span>{formatDistanceLabel(distanceM)} Timer · {running ? 'Running' : elapsedMs > 0 ? 'Paused' : 'Ready'}</span>
            </div>
            <p className="font-mono-num text-4xl sm:text-5xl font-extrabold text-[#111318] dark:text-white tracking-tight">
              {formatDuration(elapsedSec)}
              <span className="text-2xl text-[#5A6270] dark:text-[#949BA6]">.{elapsedTenths}</span>
            </p>
            <p className="font-mono-num text-xs text-[#5A6270] dark:text-[#949BA6]">
              {elapsedSec > 0
                ? `${calculateRunMetrics(distanceM, elapsedSec).avgSpeedKmh} km/h · Pace ${formatPace(calculateRunMetrics(distanceM, elapsedSec).paceMinPerKm)}`
                : 'Live pace and speed appear while timing'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                onClick={toggleRun}
                className={`min-h-[44px] px-5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 ${
                  running ? 'bg-amber-600 hover:bg-amber-500' : 'bg-orange-600 hover:bg-orange-500'
                }`}
              >
                {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                {running ? 'Pause' : elapsedMs > 0 ? 'Resume' : 'Start Run'}
              </button>
              <button
                onClick={() => saveRun(elapsedSec)}
                disabled={elapsedSec <= 0}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" /> Save Run
              </button>
              <button
                onClick={resetTimer}
                aria-label="Reset running timer"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center hover:bg-slate-200/70 dark:hover:bg-[#1C2027]"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Manual run logger */}
          <div className="lg:col-span-6 space-y-3">
            <p className="text-xs font-semibold text-[#111318] dark:text-white">Manual Time Entry (No GPS required)</p>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                Minutes
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={manualMin}
                  onChange={(e) => setManualMin(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-sm font-bold text-[#111318] dark:text-white"
                />
              </label>
              <label className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                Seconds
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={manualSec}
                  onChange={(e) => setManualSec(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-sm font-bold text-[#111318] dark:text-white"
                />
              </label>
              <label className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                Type
                <select
                  value={workoutType}
                  onChange={(e) => setWorkoutType(e.target.value as RunningRecord['workoutType'])}
                  className="mt-1 w-full min-h-[40px] px-2 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold text-[#111318] dark:text-white"
                >
                  <option value="time_trial">Time Trial</option>
                  <option value="interval">Interval</option>
                  <option value="endurance">Endurance</option>
                  <option value="sprint">Sprint</option>
                </select>
              </label>
            </div>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note (track, weather, split feeling)..."
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
            />
            <button
              onClick={() => saveRun((Number(manualMin) || 0) * 60 + (Number(manualSec) || 0))}
              className="w-full min-h-[44px] rounded-xl bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] text-xs font-semibold"
            >
              Log {formatDistanceLabel(distanceM)} Manual Time
            </button>
          </div>
        </div>
      </div>

      {/* Weekly KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4">
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">Runs (Last 7 Days)</p>
          <p className="font-mono-num text-2xl font-bold text-[#111318] dark:text-white mt-0.5">{weeklyStats.runsThisWeek}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4">
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">Distance (Last 7 Days)</p>
          <p className="font-mono-num text-2xl font-bold text-orange-600 dark:text-orange-400 mt-0.5">
            {formatDistanceLabel(weeklyStats.distanceThisWeekM)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4">
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">Week-over-Week Volume</p>
          <p className="font-mono-num text-2xl font-bold text-[#111318] dark:text-white mt-0.5">
            {weeklyStats.distanceLastWeekM === 0
              ? 'Baseline'
              : `${weeklyStats.volumeChangePct > 0 ? '+' : ''}${weeklyStats.volumeChangePct}%`}
          </p>
        </div>
      </div>

      {/* Chart + Interval recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#111318] dark:text-white">
            {formatDistanceLabel(distanceM)} Time Trend (seconds — lower is faster)
          </h4>
          {chartData.length > 0 ? (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#949BA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#949BA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#13161B', border: '1px solid #262C36', borderRadius: '12px', fontSize: '12px', color: '#F2F4F7' }}
                    formatter={(v) => [formatDuration(Number(v ?? 0)), 'Duration']}
                  />
                  <Bar dataKey="durationSec" fill="#EA580C" radius={[6, 6, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title={`No ${formatDistanceLabel(distanceM)} runs logged`}
              description="Time or log your first run above to track speed, pace, and improvement trends."
            />
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#111318] dark:text-white">
            Interval Schedule for {formatDistanceLabel(distanceM)}
          </h4>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
            Scaled to your {db.academyProfile.runningAbility} running level. Always warm up 8–10 minutes first.
          </p>
          <div className="space-y-2.5">
            {intervals.map((iv, i) => (
              <div key={i} className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 text-xs space-y-1">
                <p className="font-bold text-[#111318] dark:text-white">{iv.title}</p>
                <MetaRow items={[iv.sets, iv.effort, `Rest: ${iv.rest}`]} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Personal bests table + history */}
      {prs.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E5EA] dark:border-[#222730]">
            <h4 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" /> Personal Records by Distance
            </h4>
          </div>
          <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
            {prs.map((pr) => (
              <div key={pr.distanceM} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-[#111318] dark:text-white">{formatDistanceLabel(pr.distanceM)}</p>
                  <MetaRow items={[`${pr.count} runs`, `Best pace ${pr.bestPace}`]} />
                </div>
                <div className="text-right font-mono-num">
                  <p className="font-bold text-orange-600 dark:text-orange-400">{formatDuration(pr.bestSec)}</p>
                  {pr.count > 1 && pr.improvementSec !== 0 && (
                    <p className={`text-[11px] ${pr.improvementSec > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#5A6270]'}`}>
                      {pr.improvementSec > 0 ? `${pr.improvementSec}s faster` : `+${Math.abs(pr.improvementSec)}s vs first`}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {db.runningRecords.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E5EA] dark:border-[#222730]">
            <h4 className="text-sm font-bold text-[#111318] dark:text-white">Running Log ({db.runningRecords.length})</h4>
          </div>
          <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B] max-h-72 overflow-y-auto">
            {db.runningRecords.slice(0, 30).map((r) => (
              <div key={r.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[#111318] dark:text-white">
                    {formatDistanceLabel(r.distanceM)} · <span className="capitalize">{r.workoutType.replace('_', ' ')}</span>
                  </p>
                  <MetaRow items={[r.date, `${r.avgSpeedKmh} km/h`, formatPace(r.paceMinPerKm), r.note]} />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-num font-bold text-orange-600 dark:text-orange-400">{formatDuration(r.durationSec)}</span>
                  <button
                    onClick={() => deleteRunningRecord(r.id)}
                    aria-label="Delete run record"
                    className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-[#5A6270] hover:text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * OFFICIAL SELECTION REQUIREMENTS DATABASE (NO INVENTED OFFICIAL STANDARDS)
 * ============================================================================ */

export function AcademyStandardsPanel({
  career,
  program,
}: {
  career: CareerPath | null;
  program: AcademyProgramSpec;
}) {
  const {
    db,
    addSelectionStandard,
    deleteSelectionStandard,
    updateSelectionStandard,
    openMentor,
  } = useApp();

  const [formOpen, setFormOpen] = useState(false);
  const [organization, setOrganization] = useState(db.academyProfile.organization || career?.defaultOrg || '');
  const [country, setCountry] = useState(db.academyProfile.country || career?.defaultCountry || 'Nepal');
  const [recruitmentCategory, setRecruitmentCategory] = useState('General Entry');
  const [testName, setTestName] = useState('');
  const [requiredDistanceM, setRequiredDistanceM] = useState('');
  const [requiredTimeSec, setRequiredTimeSec] = useState('');
  const [minReps, setMinReps] = useState('');
  const [requiredScore, setRequiredScore] = useState('');
  const [source, setSource] = useState('');
  const [officialUrl, setOfficialUrl] = useState('');
  const [lastVerifiedDate, setLastVerifiedDate] = useState(todayISO());
  const [verifiedOfficial, setVerifiedOfficial] = useState(false);

  const handleSave = () => {
    if (!organization.trim() || !testName.trim()) return;
    addSelectionStandard({
      organization: organization.trim(),
      country: country.trim(),
      recruitmentCategory: recruitmentCategory.trim() || 'General',
      testName: testName.trim(),
      requiredDistanceM: requiredDistanceM ? Number(requiredDistanceM) : undefined,
      requiredTimeSec: requiredTimeSec ? Number(requiredTimeSec) : undefined,
      minReps: minReps ? Number(minReps) : undefined,
      requiredScore: requiredScore.trim() || undefined,
      source: source.trim() || 'User-entered notice',
      officialUrl: isSafeHttpUrl(officialUrl) ? officialUrl.trim() : undefined,
      lastVerifiedDate,
      verifiedOfficial,
    });
    setTestName('');
    setRequiredDistanceM('');
    setRequiredTimeSec('');
    setMinReps('');
    setRequiredScore('');
    setSource('');
    setOfficialUrl('');
    setVerifiedOfficial(false);
    setFormOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Honesty notice */}
      <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <p className="leading-relaxed">
            Official physical standards change by country, recruitment year, age, and applicant category. Muscle Mania <strong>never invents official standards</strong> — enter verified criteria from your recruitment notice below, and keep them separate from recommended practice targets.
          </p>
        </div>
        <button
          onClick={() =>
            openMentor({
              mode: 'coach',
              prompt: `Find official recruitment notice links and verified physical fitness test guidance for ${organization || career?.name || 'Nepal Army / Police'} (${country}). Clearly cite official sources and note anything that depends on recruitment year or age.`,
            })
          }
          className="min-h-[40px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <MessageSquareText className="w-3.5 h-3.5" /> Search Official Notices
        </button>
      </div>

      {/* 3-tier comparison overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            1. Official Standards
          </p>
          <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white">
            {db.selectionStandards.filter((s) => s.verifiedOfficial).length} verified
          </p>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">User-entered directly from official notices.</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
            2. Recommended Prep Targets
          </p>
          <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white">
            {program.practiceTargets.length} benchmarks
          </p>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">General training benchmarks for {program.shortName}.</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            3. Your Current Performance
          </p>
          <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white">
            {db.academyProfile.pushupCapacity}p · {db.academyProfile.pullupCapacity}pu · {db.academyProfile.situpCapacity}s
          </p>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">Updated from your profile & logged records.</p>
        </div>
      </div>

      {/* Add official standard button / form */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-[#111318] dark:text-white">
            Editable Selection Requirements Database ({db.selectionStandards.length})
          </h3>
          <button
            onClick={() => setFormOpen((v) => !v)}
            className="min-h-[38px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> {formOpen ? 'Close Form' : 'Add Requirement'}
          </button>
        </div>

        {formOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-[#E2E5EA] dark:border-[#222730] text-xs">
            <input value={organization} onChange={(e) => setOrganization(e.target.value)} placeholder="Organization *" className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]" />
            <input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Country" className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]" />
            <input value={recruitmentCategory} onChange={(e) => setRecruitmentCategory(e.target.value)} placeholder="Category (e.g. Male 18–22 / Officer)" className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]" />
            <input value={testName} onChange={(e) => setTestName(e.target.value)} placeholder="Test Name * (e.g. 2.4km Run)" className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]" />
            <input type="number" value={requiredDistanceM} onChange={(e) => setRequiredDistanceM(e.target.value)} placeholder="Required Distance (m)" className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]" />
            <input type="number" value={requiredTimeSec} onChange={(e) => setRequiredTimeSec(e.target.value)} placeholder="Required Time (sec)" className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]" />
            <input type="number" value={minReps} onChange={(e) => setMinReps(e.target.value)} placeholder="Minimum Reps" className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]" />
            <input value={requiredScore} onChange={(e) => setRequiredScore(e.target.value)} placeholder="Required Score (optional)" className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]" />
            <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Source (Notice / Document name)" className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]" />
            <input type="url" value={officialUrl} onChange={(e) => setOfficialUrl(e.target.value)} placeholder="Official URL (https://...)" className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]" />
            <input type="date" value={lastVerifiedDate} onChange={(e) => setLastVerifiedDate(e.target.value)} className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36]" />
            <label className="min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] flex items-center gap-2">
              <input type="checkbox" checked={verifiedOfficial} onChange={(e) => setVerifiedOfficial(e.target.checked)} />
              <span>Verified from official notice</span>
            </label>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button
                onClick={handleSave}
                disabled={!organization.trim() || !testName.trim()}
                className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold"
              >
                Save Official Requirement
              </button>
            </div>
          </div>
        )}

        {db.selectionStandards.length === 0 ? (
          <EmptyState
            title="No official requirements added yet"
            description="Add standards directly from your country or organization's recruitment notice so they remain transparent and editable."
          />
        ) : (
          <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
            {db.selectionStandards.map((std: SelectionStandardRecord) => (
              <div key={std.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#111318] dark:text-white">{std.testName}</span>
                    <span className={`font-semibold ${std.verifiedOfficial ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#5A6270]'}`}>
                      {std.verifiedOfficial ? 'Verified Official' : 'Draft / Unverified'}
                    </span>
                  </div>
                  <MetaRow
                    items={[
                      std.organization,
                      std.country,
                      std.recruitmentCategory,
                      std.requiredDistanceM ? formatDistanceLabel(std.requiredDistanceM) : undefined,
                      std.requiredTimeSec ? formatDuration(std.requiredTimeSec) : undefined,
                      std.minReps ? `${std.minReps} reps min` : undefined,
                      std.requiredScore,
                    ]}
                  />
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                    <span>Source: {std.source}</span>
                    <span aria-hidden="true">·</span>
                    <span>Verified {std.lastVerifiedDate}</span>
                    {std.officialUrl && isSafeHttpUrl(std.officialUrl) && (
                      <a
                        href={std.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-orange-600 dark:text-orange-400 hover:underline inline-flex items-center gap-0.5"
                      >
                        Notice <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => updateSelectionStandard(std.id, { verifiedOfficial: !std.verifiedOfficial, lastVerifiedDate: todayISO() })}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] hover:border-emerald-500/40 flex items-center gap-1"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Toggle Verified
                  </button>
                  <button
                    onClick={() => deleteSelectionStandard(std.id)}
                    aria-label="Delete selection standard"
                    className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-[#5A6270] hover:text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recommended preparation targets table */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-[#111318] dark:text-white">
            Recommended Preparation Targets — {program.name}
          </h3>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
            Training benchmarks to guide your preparation (not official pass/fail recruitment standards).
          </p>
        </div>
        <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
          {program.practiceTargets.map((t, i) => (
            <div key={i} className="py-2.5 flex items-center justify-between text-xs">
              <span className="font-medium text-[#111318] dark:text-white">{t.label}</span>
              <span className="font-mono-num font-bold text-orange-600 dark:text-orange-400">
                {t.unit === 'sec' ? formatDuration(t.recommendedValue) : `${t.recommendedValue} ${t.unit}`}
                {t.lowerIsBetter ? ' or faster' : ' or more'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * MOCK SELECTION TEST SIMULATOR (CLEARLY LABELED PRACTICE RESULTS)
 * ============================================================================ */

export function AcademyMockTestPanel({
  career,
  program,
}: {
  career: CareerPath | null;
  program: AcademyProgramSpec;
}) {
  const { db, addMockTest, deleteMockTest } = useApp();

  const [inputs, setInputs] = useState<Omit<MockTestEventResult, 'passedPractice'>[]>(() =>
    program.practiceTargets.map((t, i) => ({
      id: `ev_${i}_${t.eventType}`,
      eventType: t.eventType,
      label: t.label,
      unit: t.unit,
      userValue:
        t.eventType === 'pushup'
          ? db.academyProfile.pushupCapacity
          : t.eventType === 'situp'
          ? db.academyProfile.situpCapacity
          : t.eventType === 'pullup'
          ? db.academyProfile.pullupCapacity
          : t.eventType === 'plank'
          ? db.academyProfile.plankDurationSec
          : 0,
      targetValue: t.recommendedValue,
      lowerIsBetter: t.lowerIsBetter,
    }))
  );
  const [note, setNote] = useState('');

  useEffect(() => {
    setInputs(
      program.practiceTargets.map((t, i) => ({
        id: `ev_${i}_${t.eventType}`,
        eventType: t.eventType,
        label: t.label,
        unit: t.unit,
        userValue:
          t.eventType === 'pushup'
            ? db.academyProfile.pushupCapacity
            : t.eventType === 'situp'
            ? db.academyProfile.situpCapacity
            : t.eventType === 'pullup'
            ? db.academyProfile.pullupCapacity
            : t.eventType === 'plank'
            ? db.academyProfile.plankDurationSec
            : 0,
        targetValue: t.recommendedValue,
        lowerIsBetter: t.lowerIsBetter,
      }))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [program.id]);

  const handleSubmitTest = () => {
    const evaluated = evaluateMockTest(
      career?.id || program.id,
      career?.name || program.name,
      inputs,
      note.trim() || undefined
    );
    addMockTest(evaluated);
    setNote('');
  };

  const latestTest = db.mockTests[0] || null;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-sky-500/10 border border-sky-500/25 p-4 text-xs text-sky-900 dark:text-sky-200 leading-relaxed">
        <strong>Practice Simulation Only:</strong> All scores below are evaluated against configurable recommended preparation targets and are <strong>NOT official recruitment results</strong>. Manual entry — no fake sensor auto-counting.
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#111318] dark:text-white">
            Mock Selection Test — {career?.name || program.name}
          </h3>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
            Enter your practice results and adjust target benchmarks if needed.
          </p>
        </div>

        <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
          {inputs.map((ev, idx) => (
            <div key={ev.id} className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center text-xs">
              <div className="sm:col-span-5">
                <p className="font-semibold text-[#111318] dark:text-white">{ev.label}</p>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                  {ev.lowerIsBetter ? 'Lower is better' : 'Higher is better'} · Unit: {ev.unit}
                </p>
              </div>
              <label className="sm:col-span-3 text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                Your Result ({ev.unit})
                <input
                  type="number"
                  min={0}
                  value={ev.userValue}
                  onChange={(e) =>
                    setInputs((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, userValue: Math.max(0, Number(e.target.value) || 0) } : item))
                    )
                  }
                  className="mt-1 w-full min-h-[38px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
                />
              </label>
              <label className="sm:col-span-3 text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                Practice Target ({ev.unit})
                <input
                  type="number"
                  min={1}
                  value={ev.targetValue}
                  onChange={(e) =>
                    setInputs((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, targetValue: Math.max(1, Number(e.target.value) || 1) } : item))
                    )
                  }
                  className="mt-1 w-full min-h-[38px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
                />
              </label>
              <div className="sm:col-span-1 text-right font-mono-num font-bold">
                {ev.userValue > 0 ? (
                  (ev.lowerIsBetter ? ev.userValue <= ev.targetValue : ev.userValue >= ev.targetValue) ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 inline" />
                  ) : (
                    <XCircle className="w-5 h-5 text-amber-500 inline" />
                  )
                ) : (
                  <span className="text-[#5A6270]">—</span>
                )}
              </div>
            </div>
          ))}
        </div>

        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional test note (fatigue, sleep, weather, surface)..."
          className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
        />

        <button
          onClick={handleSubmitTest}
          className="w-full min-h-[46px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold"
        >
          Evaluate & Save Practice Test
        </button>
      </div>

      {/* Latest test breakdown */}
      {latestTest && (
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                Latest Practice Result — Not Official
              </p>
              <h4 className="text-base font-bold text-[#111318] dark:text-white">{latestTest.careerName}</h4>
            </div>
            <span className="font-mono-num text-2xl font-extrabold text-orange-600 dark:text-orange-400">
              {latestTest.readinessPct}% ({latestTest.passedCount}/{latestTest.totalCount})
            </span>
          </div>
          {latestTest.weakAreas.length > 0 && (
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
              <strong className="text-[#111318] dark:text-white">Areas to improve:</strong> {latestTest.weakAreas.join(', ')}
            </p>
          )}
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3 text-xs">
            <strong className="text-[#111318] dark:text-white">Recommended Next Focus:</strong>{' '}
            <span className="text-[#5A6270] dark:text-[#949BA6]">{latestTest.nextRecommendation}</span>
          </div>
        </div>
      )}

      {/* History */}
      {db.mockTests.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E5EA] dark:border-[#222730]">
            <h4 className="text-sm font-bold text-[#111318] dark:text-white">Practice Test History ({db.mockTests.length})</h4>
          </div>
          <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
            {db.mockTests.map((mt) => (
              <div key={mt.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[#111318] dark:text-white">{mt.careerName}</p>
                  <MetaRow items={[mt.date, `${mt.passedCount}/${mt.totalCount} practice targets met`, mt.note]} />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-num font-bold text-orange-600 dark:text-orange-400">{mt.readinessPct}%</span>
                  <button
                    onClick={() => deleteMockTest(mt.id)}
                    aria-label="Delete mock test"
                    className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-[#5A6270] hover:text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
