import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Droplets,
  Flag,
  Flame,
  Footprints,
  Play,
  Shield,
  Target,
  Timer,
  Trophy,
  Video,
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
import { useApp } from '../context/AppContext';
import {
  CAREER_CATEGORIES,
  CAREER_PATHS,
  getAcademyProgramById,
  getCareerById,
  SAFETY_GUIDELINES,
  TRAINING_MODULE_CATALOG,
} from '../data/academyData';
import {
  computeRunningPRs,
  formatDistanceLabel,
  generateAdaptiveWeekPlan,
  PREP_DURATION_OPTIONS,
} from '../engines/academyEngine';
import { formatDuration } from '../engines/science';
import { CareerCategory, CoreTrainerId, PrepDurationWeeks } from '../types/fitness';
import { EmptyState, MetaRow, ProgressRing } from './ui/Primitives';
import {
  AcademyMockTestPanel,
  AcademyRunningPanel,
  AcademyStandardsPanel,
} from './academy/AcademyRunningAndTests';
import { ExerciseVideoModal } from './ExerciseVideoPlayer';
import { VideoSearchTarget } from '../engines/videoSearch';

type AcademyTab = 'dashboard' | 'careers' | 'assessment' | 'plan' | 'running' | 'standards' | 'mock';

const TABS: { id: AcademyTab; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'careers', label: 'Careers' },
  { id: 'assessment', label: 'Assessment' },
  { id: 'plan', label: 'Training Plan' },
  { id: 'running', label: 'Running' },
  { id: 'standards', label: 'Standards' },
  { id: 'mock', label: 'Mock Test' },
];

export function CareerAcademyView() {
  const {
    db,
    updateAcademyProfile,
    toggleAcademyDayComplete,
    setActiveCoreTrainerId,
    setActiveTab,
    updateProfile,
    toast,
  } = useApp();

  const [tab, setTab] = useState<AcademyTab>(db.academyProfile.careerId ? 'dashboard' : 'careers');
  const [selectedCategory, setSelectedCategory] = useState<'all' | CareerCategory>('all');
  const [planWeek, setPlanWeek] = useState<number>(db.academyProfile.currentWeek || 1);
  const [showModules, setShowModules] = useState(false);
  const [videoTarget, setVideoTarget] = useState<VideoSearchTarget | null>(null);

  const career = useMemo(() => getCareerById(db.academyProfile.careerId), [db.academyProfile.careerId]);
  const program = useMemo(
    () => getAcademyProgramById(career?.programId || 'prog_nepal_army'),
    [career]
  );

  const weekPlan = useMemo(
    () => generateAdaptiveWeekPlan(program, planWeek, db.academyProfile),
    [program, planWeek, db.academyProfile]
  );

  const runPRs = useMemo(() => computeRunningPRs(db.runningRecords), [db.runningRecords]);

  // Read live bodyweight PRs straight from the shared Core Trainer DB (zero duplication!)
  const bestPRFor = (id: CoreTrainerId) => {
    const match = db.coreTrainerPRs
      .filter((p) => p.trainerId === id)
      .sort((a, b) => b.bestValue - a.bestValue)[0];
    return match ? match.bestValue : null;
  };

  const launchCoreTrainer = (trainerId: CoreTrainerId) => {
    setActiveCoreTrainerId(trainerId);
    setActiveTab('trainer');
  };

  const totalPlanDays = db.academyProfile.prepWeeks * 7;
  const completedDaysCount = db.academyProfile.completedDayKeys.length;
  const completionPct = Math.min(100, (completedDaysCount / Math.max(1, totalPlanDays)) * 100);

  const handleSelectCareer = (careerId: string) => {
    const chosen = CAREER_PATHS.find((c) => c.id === careerId);
    if (!chosen) return;
    updateAcademyProfile({
      careerId: chosen.id,
      country: chosen.defaultCountry,
      organization: chosen.defaultOrg,
    });
    toast(`Selected ${chosen.name}`, 'success');
    setTab('assessment');
  };

  const filteredCareers = useMemo(
    () =>
      selectedCategory === 'all'
        ? CAREER_PATHS
        : CAREER_PATHS.filter((c) => c.category === selectedCategory),
    [selectedCategory]
  );

  // Simple readiness chart for dashboard using real mock tests + week completion
  const mockChartData = useMemo(() => {
    return [...db.mockTests]
      .slice(0, 8)
      .reverse()
      .map((m) => ({
        label: m.date.slice(5),
        readiness: m.readinessPct,
      }));
  }, [db.mockTests]);

  return (
    <div className="space-y-5">
      {/* Header banner */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-400">
            Career Fitness Academy
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111318] dark:text-white">
            {career ? career.name : 'Military, Police & Professional Prep'}
          </h2>
          <MetaRow
            className="mt-0.5"
            items={[
              db.academyProfile.country || 'Select country',
              `${db.academyProfile.prepWeeks}-week plan`,
              `Week ${db.academyProfile.currentWeek}`,
              `${completedDaysCount} days done`,
            ]}
          />
        </div>
        {career && (
          <button
            onClick={() => setTab('plan')}
            className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold flex items-center gap-2 self-start md:self-auto whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" /> Start Training
          </button>
        )}
      </div>

      {/* Sub-navigation bar */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730] overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ======================= 1. DASHBOARD ======================= */}
      {tab === 'dashboard' && (
        <div className="space-y-5">
          {career?.disclaimer && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{career.disclaimer}</span>
            </div>
          )}

          {/* Top Progress Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 flex items-center gap-5">
              <ProgressRing
                value={completionPct}
                max={100}
                size={84}
                strokeWidth={7}
                label={`${Math.round(completionPct)}%`}
              />
              <div className="space-y-1 min-w-0">
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">Preparation Progress</p>
                <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white">
                  Week {db.academyProfile.currentWeek} of {db.academyProfile.prepWeeks}
                </p>
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                  {completedDaysCount} / {totalPlanDays} days completed
                </p>
                {db.academyProfile.upcomingTestDate && (
                  <p className="text-xs text-orange-600 dark:text-orange-400 font-semibold">
                    Practice test: {db.academyProfile.upcomingTestDate}
                  </p>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <button
                onClick={() => launchCoreTrainer('pushup')}
                className="text-left rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 hover:border-orange-500/45 transition-colors"
              >
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Push-Up Best</p>
                <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white mt-1">
                  {bestPRFor('pushup') ?? db.academyProfile.pushupCapacity}
                </p>
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">reps · Train →</p>
              </button>
              <button
                onClick={() => launchCoreTrainer('chinup')}
                className="text-left rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 hover:border-orange-500/45 transition-colors"
              >
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Pull/Chin-Up</p>
                <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white mt-1">
                  {bestPRFor('chinup') ?? db.academyProfile.pullupCapacity}
                </p>
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">reps · Train →</p>
              </button>
              <button
                onClick={() => launchCoreTrainer('situp')}
                className="text-left rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 hover:border-orange-500/45 transition-colors"
              >
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Sit-Up Best</p>
                <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white mt-1">
                  {bestPRFor('situp') ?? db.academyProfile.situpCapacity}
                </p>
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">reps · Train →</p>
              </button>
              <button
                onClick={() => launchCoreTrainer('plank')}
                className="text-left rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 hover:border-orange-500/45 transition-colors"
              >
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Plank Hold</p>
                <p className="font-mono-num text-xl font-bold text-[#111318] dark:text-white mt-1">
                  {bestPRFor('plank') ?? db.academyProfile.plankDurationSec}s
                </p>
                <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">hold · Train →</p>
              </button>
            </div>
          </div>

          {/* Running PRs + Mock Test Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                  <Footprints className="w-4 h-4 text-orange-500" /> Running Records
                </h3>
                <button
                  onClick={() => setTab('running')}
                  className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline"
                >
                  Open Engine →
                </button>
              </div>
              {runPRs.length === 0 ? (
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6] py-4">
                  No runs logged yet. Time or record 100m to 5km sessions inside the Running tab.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
                  {runPRs.slice(0, 5).map((pr) => (
                    <div key={pr.distanceM} className="py-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#111318] dark:text-white">{formatDistanceLabel(pr.distanceM)}</span>
                      <span className="font-mono-num font-bold text-orange-600 dark:text-orange-400">
                        {formatDuration(pr.bestSec)} <span className="text-[#5A6270] font-normal">({pr.bestPace})</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-amber-500" /> Practice Test Readiness
                </h3>
                <button
                  onClick={() => setTab('mock')}
                  className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline"
                >
                  Take Mock Test →
                </button>
              </div>
              {mockChartData.length > 0 ? (
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={mockChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: '#949BA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fill: '#949BA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#13161B', border: '1px solid #262C36', borderRadius: '12px', fontSize: '12px', color: '#F2F4F7' }}
                        formatter={(v) => [`${v ?? 0}%`, 'Practice Readiness']}
                      />
                      <Bar dataKey="readiness" fill="#EA580C" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState
                  title="No practice mock tests yet"
                  description="Run a configurable practice selection test to benchmark readiness and identify weak areas."
                  actionLabel="Open Mock Test"
                  onAction={() => setTab('mock')}
                />
              )}
            </div>
          </div>

          {/* Safety Checklist */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-2.5">
            <h3 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-emerald-500" /> Training Safety & Progression Guidelines
            </h3>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-[#5A6270] dark:text-[#949BA6]">
              {SAFETY_GUIDELINES.map((g, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{g}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* ======================= 2. CAREER SELECTION ======================= */}
      {tab === 'careers' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Country / Region
              <input
                type="text"
                value={db.academyProfile.country}
                onChange={(e) => updateAcademyProfile({ country: e.target.value })}
                placeholder="e.g. Nepal, United Kingdom, USA"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white font-semibold"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Intended Recruitment Organization
              <input
                type="text"
                value={db.academyProfile.organization}
                onChange={(e) => updateAcademyProfile({ organization: e.target.value })}
                placeholder="e.g. Nepal Army, Brigade of Gurkhas, APF"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white font-semibold"
              />
            </label>
          </div>

          {/* Category filter */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setSelectedCategory('all')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold border ${
                selectedCategory === 'all'
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#222730]'
              }`}
            >
              All ({CAREER_PATHS.length})
            </button>
            {CAREER_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold border ${
                  selectedCategory === cat.id
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#222730]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCareers.map((c) => {
              const isSelected = db.academyProfile.careerId === c.id;
              return (
                <article
                  key={c.id}
                  className={`rounded-2xl bg-white dark:bg-[#13161B] border p-5 flex flex-col gap-3 transition-colors ${
                    isSelected ? 'border-orange-500' : 'border-[#E2E5EA] dark:border-[#222730] hover:border-orange-500/45'
                  }`}
                >
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      {c.category.replace('_', ' ')}
                    </p>
                    <h3 className="text-base font-bold text-[#111318] dark:text-white mt-0.5">{c.name}</h3>
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-1 leading-relaxed">{c.summary}</p>
                  </div>
                  <MetaRow items={c.keyFocus.slice(0, 3)} />
                  {c.disclaimer && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">{c.disclaimer}</p>
                  )}
                  <div className="mt-auto pt-2">
                    <button
                      onClick={() => handleSelectCareer(c.id)}
                      className={`w-full min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-orange-600 hover:bg-orange-500 text-white'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Selected Path
                        </>
                      ) : (
                        <>
                          <Compass className="w-3.5 h-3.5" /> Select Career
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ======================= 3. PROFILE & ASSESSMENT ======================= */}
      {tab === 'assessment' && (
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-[#111318] dark:text-white">Personal Selection Profile & Baseline Assessment</h3>
            <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
              Used to scale your adaptive weekly running and bodyweight volume safely. Update anytime as you progress.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Age
              <input
                type="number"
                min={13}
                max={100}
                defaultValue={db.profile.age}
                key={`ca-age-${db.profile.age}`}
                onBlur={(e) => {
                  const v = Number(e.target.value);
                  if (e.target.value.trim() !== '' && Number.isInteger(v) && v >= 13 && v <= 100) {
                    updateProfile({ age: v });
                  }
                }}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Height (cm)
              <input
                type="number"
                min={100}
                max={250}
                defaultValue={db.profile.heightCm}
                key={`ca-ht-${db.profile.heightCm}`}
                onBlur={(e) => {
                  const v = Number(e.target.value);
                  if (e.target.value.trim() !== '' && Number.isFinite(v) && v >= 100 && v <= 250) {
                    updateProfile({ heightCm: v });
                  }
                }}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Weight (kg)
              <input
                type="number"
                step="0.5"
                min={30}
                max={300}
                defaultValue={db.profile.currentWeightKg}
                key={`ca-wt-${db.profile.currentWeightKg}`}
                onBlur={(e) => {
                  const v = Number(e.target.value);
                  if (e.target.value.trim() !== '' && Number.isFinite(v) && v >= 30 && v <= 300) {
                    updateProfile({ currentWeightKg: v });
                  }
                }}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Running Ability
              <select
                value={db.academyProfile.runningAbility}
                onChange={(e) =>
                  updateAcademyProfile({
                    runningAbility: e.target.value as typeof db.academyProfile.runningAbility,
                  })
                }
                className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-semibold text-[#111318] dark:text-white"
              >
                <option value="beginner">Beginner</option>
                <option value="developing">Developing</option>
                <option value="solid">Solid</option>
                <option value="competitive">Competitive</option>
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#111318] dark:text-white">Preparation Program Duration</p>
            <div className="flex flex-wrap gap-2">
              {PREP_DURATION_OPTIONS.map((w: PrepDurationWeeks) => (
                <button
                  key={w}
                  onClick={() => {
                    updateAcademyProfile({ prepWeeks: w, currentWeek: Math.min(db.academyProfile.currentWeek, w) });
                    setPlanWeek(Math.min(planWeek, w));
                  }}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-mono-num font-bold border ${
                    db.academyProfile.prepWeeks === w
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-[#F5F6F8] dark:bg-[#1A1E26] border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white'
                  }`}
                >
                  {w} Weeks
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Max Push-Ups
              <input
                type="number"
                min={0}
                value={db.academyProfile.pushupCapacity}
                onChange={(e) => updateAcademyProfile({ pushupCapacity: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Max Sit-Ups
              <input
                type="number"
                min={0}
                value={db.academyProfile.situpCapacity}
                onChange={(e) => updateAcademyProfile({ situpCapacity: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Max Pull-Ups
              <input
                type="number"
                min={0}
                value={db.academyProfile.pullupCapacity}
                onChange={(e) => updateAcademyProfile({ pullupCapacity: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Max Plank (sec)
              <input
                type="number"
                min={0}
                value={db.academyProfile.plankDurationSec}
                onChange={(e) => updateAcademyProfile({ plankDurationSec: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Injury Limitations (optional)
              <input
                type="text"
                value={db.academyProfile.injuryLimitations}
                onChange={(e) => updateAcademyProfile({ injuryLimitations: e.target.value })}
                placeholder="e.g. mild knee soreness, shoulder tightness"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Target Practice Test Date (optional)
              <input
                type="date"
                value={db.academyProfile.upcomingTestDate || ''}
                onChange={(e) => updateAcademyProfile({ upcomingTestDate: e.target.value || undefined })}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              onClick={() => {
                toast('Selection profile & adaptive plan updated', 'success');
                setTab('plan');
              }}
              className="min-h-[44px] px-6 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold"
            >
              Generate Adaptive Plan
            </button>
          </div>
        </div>
      )}

      {/* ======================= 4. ADAPTIVE TRAINING PLAN ======================= */}
      {tab === 'plan' && (
        <div className="space-y-5">
          {/* Week switcher */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                {program.name} · {weekPlan.phaseLabel}
              </p>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5 leading-relaxed">
                {weekPlan.safetyNote}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setPlanWeek((w) => Math.max(1, w - 1))}
                disabled={planWeek <= 1}
                aria-label="Previous week"
                className="min-h-[38px] min-w-[38px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-mono-num text-sm font-bold min-w-[82px] text-center">
                Wk {planWeek} / {weekPlan.totalWeeks}
              </span>
              <button
                onClick={() => setPlanWeek((w) => Math.min(weekPlan.totalWeeks, w + 1))}
                disabled={planWeek >= weekPlan.totalWeeks}
                aria-label="Next week"
                className="min-h-[38px] min-w-[38px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {program.disclaimer && (
            <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
              {program.disclaimer}
            </p>
          )}

          {/* 7-Day grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {weekPlan.days.map((day) => {
              const isDone = db.academyProfile.completedDayKeys.includes(day.dayKey);
              return (
                <div
                  key={day.dayKey}
                  className={`rounded-2xl border p-5 space-y-3 ${
                    isDone
                      ? 'bg-emerald-500/6 border-emerald-500/35'
                      : day.isRecovery
                      ? 'bg-[#F5F6F8] dark:bg-[#101318] border-[#E2E5EA] dark:border-[#222730]'
                      : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono-num text-[11px] font-bold text-orange-600 dark:text-orange-400">
                        Day {day.dayNumber} · {day.focus}
                      </p>
                      <h3 className="text-sm font-bold text-[#111318] dark:text-white mt-0.5">{day.title}</h3>
                    </div>
                    <button
                      onClick={() => {
                        toggleAcademyDayComplete(day.dayKey);
                        if (!isDone) updateAcademyProfile({ currentWeek: planWeek });
                      }}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 ${
                        isDone
                          ? 'bg-emerald-600 text-white'
                          : 'border border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6] hover:border-emerald-500/45'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" /> {isDone ? 'Done' : 'Complete'}
                    </button>
                  </div>

                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] font-medium">{day.scaledHint}</p>

                  {day.drills.length > 0 && (
                    <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
                      {day.drills.map((dr, idx) => (
                        <div key={idx} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#111318] dark:text-white truncate">{dr.name}</p>
                            <MetaRow items={[dr.category, dr.prescription]} />
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() =>
                                setVideoTarget({
                                  exerciseName: dr.name,
                                  muscleGroup: dr.category,
                                  category: program.shortName,
                                })
                              }
                              aria-label={`Watch ${dr.name} video`}
                              title="Watch demonstration video"
                              className="min-h-[32px] min-w-[32px] rounded-lg bg-orange-600/10 hover:bg-orange-600 text-orange-600 dark:text-orange-400 hover:text-white flex items-center justify-center transition-colors"
                            >
                              <Video className="w-3.5 h-3.5" />
                            </button>
                            {dr.linkedTrainerId ? (
                              <button
                                onClick={() => launchCoreTrainer(dr.linkedTrainerId!)}
                                className="min-h-[32px] px-2.5 rounded-lg bg-orange-600/12 text-orange-700 dark:text-orange-300 hover:bg-orange-600 hover:text-white text-[11px] font-semibold whitespace-nowrap shrink-0"
                              >
                                Open Trainer
                              </button>
                            ) : dr.distanceM ? (
                              <button
                                onClick={() => setTab('running')}
                                className="min-h-[32px] px-2.5 rounded-lg bg-orange-600/12 text-orange-700 dark:text-orange-300 hover:bg-orange-600 hover:text-white text-[11px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
                              >
                                <Timer className="w-3 h-3" /> Time Run
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#E2E5EA] dark:border-[#222730] space-y-1 text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                    <p><strong className="text-[#111318] dark:text-white">Warm-up:</strong> {day.warmup}</p>
                    <p><strong className="text-[#111318] dark:text-white">Cool-down:</strong> {day.cooldown}</p>
                    <p className="flex items-center gap-1 text-sky-600 dark:text-sky-400">
                      <Droplets className="w-3 h-3 shrink-0" /> {day.hydrationTip}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 5-Pillar Training Module Catalog toggle */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                <Target className="w-4 h-4 text-orange-500" /> Complete Academy Training Modules
              </h3>
              <button
                onClick={() => setShowModules((v) => !v)}
                className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline"
              >
                {showModules ? 'Hide Catalog' : 'View All 5 Modules'}
              </button>
            </div>
            {showModules && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 border-t border-[#E2E5EA] dark:border-[#222730] text-xs">
                {Object.entries(TRAINING_MODULE_CATALOG).map(([cat, items]) => (
                  <div key={cat} className="space-y-1.5">
                    <p className="font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                      {cat === 'Running' ? <Flame className="w-3.5 h-3.5 text-orange-500" /> : <Flag className="w-3.5 h-3.5 text-orange-500" />}
                      {cat}
                    </p>
                    <ul className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
                      {items.map((item) => (
                        <li key={item} className="flex items-center justify-between gap-2">
                          <span className="truncate">{item}</span>
                          <button
                            onClick={() =>
                              setVideoTarget({
                                exerciseName: item,
                                muscleGroup: cat,
                                category: program.shortName,
                              })
                            }
                            aria-label={`Watch ${item} tutorial`}
                            className="text-orange-600 dark:text-orange-400 hover:text-orange-500 p-1 shrink-0"
                          >
                            <Video className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================= 5. RUNNING ENGINE ======================= */}
      {tab === 'running' && <AcademyRunningPanel />}

      {/* ======================= 6. OFFICIAL STANDARDS ======================= */}
      {tab === 'standards' && <AcademyStandardsPanel career={career} program={program} />}

      {/* ======================= 7. MOCK TEST ======================= */}
      {tab === 'mock' && <AcademyMockTestPanel career={career} program={program} />}

      <ExerciseVideoModal
        open={Boolean(videoTarget)}
        onClose={() => setVideoTarget(null)}
        target={videoTarget}
        autoPlayFirst
      />
    </div>
  );
}
