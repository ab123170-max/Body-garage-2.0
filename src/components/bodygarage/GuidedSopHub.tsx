import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  Compass,
  ExternalLink,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  EQUIPMENT_GUIDES,
  GYM_GLOSSARY,
  SopDeepLinkTab,
  buildDailyWorkoutSop,
  buildSopJourney,
  computeSopDashboard,
  getNextStageId,
  getPrevStageId,
} from '../../engines/sopEngine';
import { getExerciseById } from '../../data/exercises';
import { calculateCalibratedWeight } from '../../engines/muscleAnatomyData';
import { getTempoForExerciseWithDb } from '../../engines/tempoEngine';
import { speakCue } from '../../engines/audio';
import { formatWeight } from '../../engines/science';
import { StickmanAnimator } from '../StickmanAnimator';

type SopView = 'journey' | 'daily' | 'beginner' | 'dashboard';

interface GuidedSopHubProps {
  onNavigateTab: (tab: SopDeepLinkTab, exerciseId?: string) => void;
  initialView?: SopView;
}

export function GuidedSopHub({ onNavigateTab, initialView = 'journey' }: GuidedSopHubProps) {
  const {
    db,
    setSopStage,
    markSopStageStatus,
    toggleDailySopStep,
    resetSopDailyChecklist,
    setSopBeginnerMode,
    setSopAudioEnabled,
    toast,
  } = useApp();

  const [view, setView] = useState<SopView>(initialView);
  const [glossaryFilter, setGlossaryFilter] = useState('');

  const journey = useMemo(() => buildSopJourney(db), [db]);
  const dailySop = useMemo(() => buildDailyWorkoutSop(db), [db]);
  const dashboard = useMemo(() => computeSopDashboard(db), [db]);

  const currentStage = useMemo(
    () => journey.find((s) => s.id === db.sopProgress.currentStageId) || journey[0],
    [journey, db.sopProgress.currentStageId]
  );

  const prevStageId = getPrevStageId(currentStage.id);
  const nextStageId = getNextStageId(currentStage.id);
  const currentStatus = db.sopProgress.stageStatuses[currentStage.id];

  const demoExercise = useMemo(() => {
    const id = currentStage.demoExerciseId || dailySop.primaryExercise?.id || 'db_hammer_curl';
    return getExerciseById(id);
  }, [currentStage.demoExerciseId, dailySop.primaryExercise?.id]);

  const dailyFocusCalibration = useMemo(() => {
    if (!dailySop.primaryExercise) return null;
    return calculateCalibratedWeight({ exercise: dailySop.primaryExercise, db });
  }, [dailySop.primaryExercise, db]);

  const dailyFocusTempo = useMemo(() => {
    if (!dailySop.primaryExercise) return null;
    return getTempoForExerciseWithDb(dailySop.primaryExercise, db);
  }, [dailySop.primaryExercise, db]);

  const activeEquipmentGuides = useMemo(() => {
    const avail = new Set(db.adaptiveAssessment.availableEquipment);
    const matches = EQUIPMENT_GUIDES.filter((g) => avail.has(g.equipment));
    return matches.length > 0 ? matches : EQUIPMENT_GUIDES;
  }, [db.adaptiveAssessment.availableEquipment]);

  const filteredGlossary = useMemo(() => {
    const q = glossaryFilter.trim().toLowerCase();
    if (!q) return GYM_GLOSSARY;
    return GYM_GLOSSARY.filter(
      (item) =>
        item.term.toLowerCase().includes(q) ||
        item.simpleDefinition.toLowerCase().includes(q)
    );
  }, [glossaryFilter]);

  const speakStageGuide = (text: string) => {
    if (!db.sopProgress.audioEnabled) {
      setSopAudioEnabled(true);
      speakCue(text, true);
      toast('Audio guidance turned on', 'success');
    } else {
      speakCue(text, true);
    }
  };

  const handleMarkAndAdvance = () => {
    markSopStageStatus(currentStage.id, 'completed', nextStageId);
    if (!nextStageId) {
      setView('dashboard');
    }
  };

  const handleSkipStage = () => {
    if (!currentStage.canSkip) {
      toast('This stage keeps your workouts safe — please review and mark complete.', 'warning');
      return;
    }
    markSopStageStatus(currentStage.id, 'skipped', nextStageId);
  };

  const readinessStyles =
    dashboard.readiness.decision === 'pause'
      ? 'bg-red-500/12 border-red-500/35 text-red-800 dark:text-red-200'
      : dashboard.readiness.decision === 'decrease'
      ? 'bg-amber-500/12 border-amber-500/35 text-amber-900 dark:text-amber-200'
      : dashboard.readiness.decision === 'increase'
      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
      : 'bg-sky-500/10 border-sky-500/30 text-sky-900 dark:text-sky-200';

  return (
    <div className="space-y-5">
      {/* Persistent Orientation Header: WHERE / WHAT / HOW / NEXT */}
      <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" /> Muscle Mania · Step-by-Step User SOP
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111318] dark:text-white mt-0.5">
              Guided Training Standard Operating Procedure
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => setSopBeginnerMode(!db.sopProgress.beginnerMode)}
              className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                db.sopProgress.beginnerMode
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-[#F5F6F8] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              Beginner Mode: {db.sopProgress.beginnerMode ? 'ON' : 'OFF'}
            </button>
            <button
              aria-label="Toggle SOP audio guidance"
              onClick={() => {
                const next = !db.sopProgress.audioEnabled;
                setSopAudioEnabled(next);
                if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                }
              }}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                db.sopProgress.audioEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
              }`}
            >
              {db.sopProgress.audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              Audio
            </button>
          </div>
        </div>

        {/* 4-Question Orientation Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] font-bold uppercase text-orange-600 dark:text-orange-400">Where am I?</p>
            <p className="font-bold text-[#111318] dark:text-white mt-0.5 truncate">
              Stage {currentStage.order}/11 · {currentStage.shortTitle}
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] font-bold uppercase text-orange-600 dark:text-orange-400">What should I do?</p>
            <p className="font-bold text-[#111318] dark:text-white mt-0.5 truncate">{currentStage.title}</p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] font-bold uppercase text-orange-600 dark:text-orange-400">Daily SOP Progress</p>
            <p className="font-mono-num font-bold text-[#111318] dark:text-white mt-0.5">
              {dashboard.dailyCompleted}/{dashboard.dailyTotal} steps ({dashboard.dailyPct}%)
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
            <p className="text-[10px] font-bold uppercase text-orange-600 dark:text-orange-400">What comes next?</p>
            <p className="font-bold text-[#111318] dark:text-white mt-0.5 truncate">
              {nextStageId
                ? journey.find((s) => s.id === nextStageId)?.shortTitle || 'Next Step'
                : 'Independent Training'}
            </p>
          </div>
        </div>

        {/* Overall Journey Progress Bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-semibold">
            <span className="text-[#5A6270] dark:text-[#949BA6]">Overall SOP Journey Progress</span>
            <span className="font-mono-num text-orange-600 dark:text-orange-400">
              {dashboard.completedStages}/{dashboard.totalStages} completed ({dashboard.journeyPct}%)
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[#EBECEF] dark:bg-[#1C212A] overflow-hidden">
            <div
              className="h-full rounded-full bg-orange-600 transition-all duration-300"
              style={{ width: `${dashboard.journeyPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Internal SOP Navigation */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730] overflow-x-auto">
        {([
          { id: 'journey', label: 'Guided Journey (11)', icon: Compass },
          { id: 'daily', label: 'Daily Workout SOP (14)', icon: ListChecks },
          { id: 'beginner', label: 'Beginner Mode', icon: GraduationCap },
          { id: 'dashboard', label: 'SOP Dashboard', icon: LayoutDashboard },
        ] as { id: SopView; label: string; icon: React.ComponentType<{ className?: string }> }[]).map((tab) => {
          const Icon = tab.icon;
          const active = view === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setView(tab.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                active
                  ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                  : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-orange-500" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ================= 1. GUIDED 11-STAGE USER JOURNEY ================= */}
      {view === 'journey' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: 11-Stage Stepper */}
          <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-3.5 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5A6270] dark:text-[#949BA6] px-2 pb-1">
              Registration → Independent Training
            </p>
            {journey.map((stage) => {
              const status = db.sopProgress.stageStatuses[stage.id];
              const isCurrent = stage.id === currentStage.id;
              return (
                <button
                  key={stage.id}
                  onClick={() => setSopStage(stage.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors flex items-center gap-2.5 ${
                    isCurrent
                      ? 'bg-orange-600 text-white border-orange-600'
                      : status === 'completed'
                      ? 'bg-emerald-500/8 border-emerald-500/25 text-[#111318] dark:text-white'
                      : 'bg-[#F5F6F8] dark:bg-[#171B22] border-transparent text-[#111318] dark:text-[#E5E9F0] hover:border-orange-500/40'
                  }`}
                >
                  <span className="shrink-0">
                    {status === 'completed' ? (
                      <CheckCircle2 className={`w-4 h-4 ${isCurrent ? 'text-white' : 'text-emerald-500'}`} />
                    ) : status === 'skipped' ? (
                      <SkipForward className={`w-4 h-4 ${isCurrent ? 'text-white' : 'text-amber-500'}`} />
                    ) : (
                      <Circle className={`w-4 h-4 ${isCurrent ? 'text-white/90' : 'text-[#949BA6]'}`} />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">
                      {stage.order}. {stage.shortTitle}
                    </p>
                    <p
                      className={`text-[10px] truncate ${
                        isCurrent ? 'text-white/85' : 'text-[#5A6270] dark:text-[#949BA6]'
                      }`}
                    >
                      {status === 'completed'
                        ? 'Completed'
                        : status === 'skipped'
                        ? 'Skipped (revisit anytime)'
                        : stage.detectedComplete
                        ? 'Ready to confirm'
                        : 'Pending'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* RIGHT: Active Stage Detailed Card */}
          <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                  Stage {currentStage.order} of {journey.length}
                </span>
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111318] dark:text-white mt-0.5">
                  {currentStage.title}
                </h3>
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-1">{currentStage.summary}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                    currentStatus === 'completed'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                      : currentStatus === 'skipped'
                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35'
                      : 'bg-[#F5F6F8] dark:bg-[#1A1F28] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#262C36]'
                  }`}
                >
                  {currentStatus === 'completed'
                    ? 'Completed'
                    : currentStatus === 'skipped'
                    ? 'Skipped'
                    : currentStage.detectedComplete
                    ? 'Data Ready'
                    : 'In Progress'}
                </span>
                <button
                  onClick={() =>
                    speakStageGuide(
                      `Stage ${currentStage.order}: ${currentStage.title}. ${currentStage.instructions}`
                    )
                  }
                  className="min-h-[36px] px-3 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold flex items-center gap-1 hover:border-orange-500/50"
                >
                  <Volume2 className="w-3.5 h-3.5 text-orange-500" /> Listen
                </button>
              </div>
            </div>

            {/* Clear Instructions + Why This Matters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-4 space-y-1">
                <p className="font-bold text-[#111318] dark:text-white">How to do this step</p>
                <p className="text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{currentStage.instructions}</p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-4 space-y-1">
                <p className="font-bold text-[#111318] dark:text-white">Why this step matters</p>
                <p className="text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{currentStage.whyImportant}</p>
              </div>
            </div>

            {/* What You Need To Do */}
            <div className="space-y-2 text-xs">
              <p className="font-bold text-[#111318] dark:text-white">What you need to do:</p>
              <ul className="space-y-1.5">
                {currentStage.actionItems.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-[#111318] dark:text-[#E5E9F0]">
                    <Check className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Personalized Smart AI Note + Visual Example */}
            <div className="rounded-xl bg-orange-600/8 border border-orange-500/30 p-3.5 space-y-1 text-xs">
              <p className="font-bold text-orange-700 dark:text-orange-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Personalized AI Trainer Adaptation
              </p>
              <p className="text-[#111318] dark:text-[#E5E9F0] leading-relaxed">{currentStage.aiNote}</p>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] pt-1">
                <strong>Visual Flow:</strong> {currentStage.visualExample}
              </p>
            </div>

            {/* Exercise Demo Preview for First Workout Tutorial */}
            {currentStage.showExerciseDemo && demoExercise && (
              <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 flex flex-col sm:flex-row items-center gap-4">
                <div className="shrink-0 w-full sm:w-56">
                  <StickmanAnimator exercise={demoExercise} compact autoPlay showControls />
                </div>
                <div className="space-y-2 text-xs">
                  <p className="font-bold text-sm text-[#111318] dark:text-white">
                    Tutorial Exercise: {demoExercise.name}
                  </p>
                  <p className="text-[#5A6270] dark:text-[#949BA6] leading-relaxed">
                    {demoExercise.startingPosition}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => onNavigateTab('tempo', demoExercise.id)}
                      className="min-h-[38px] px-3 rounded-lg bg-orange-600 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <Play className="w-3 h-3 fill-current" /> Practice Tempo
                    </button>
                    <button
                      onClick={() => onNavigateTab('anatomy', demoExercise.id)}
                      className="min-h-[38px] px-3 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] bg-white dark:bg-[#13161B] text-[11px] font-semibold"
                    >
                      Inspect Muscles
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Deep-Link Action Button */}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={() => onNavigateTab(currentStage.recommendedTab)}
                className="min-h-[44px] px-4 rounded-xl border border-orange-500/40 bg-orange-600/10 text-orange-700 dark:text-orange-300 text-xs font-bold flex items-center gap-1.5 hover:bg-orange-600 hover:text-white transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {currentStage.recommendedActionLabel}
              </button>
              {currentStage.id === 'daily_execution' && (
                <button
                  onClick={() => setView('daily')}
                  className="min-h-[44px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-bold flex items-center gap-1.5 hover:border-orange-500/50"
                >
                  <ListChecks className="w-3.5 h-3.5 text-orange-500" /> Open 14-Step Daily SOP
                </button>
              )}
              {currentStage.id === 'weekly_evaluation' && (
                <button
                  onClick={() => setView('dashboard')}
                  className="min-h-[44px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-bold flex items-center gap-1.5 hover:border-orange-500/50"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 text-orange-500" /> Open SOP Dashboard
                </button>
              )}
            </div>

            {/* Navigation Footer: Previous / Skip / Mark Complete & Next */}
            <div className="pt-4 border-t border-[#E2E5EA] dark:border-[#222730] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <button
                disabled={!prevStageId}
                onClick={() => prevStageId && setSopStage(prevStageId)}
                className="min-h-[44px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <ArrowLeft className="w-4 h-4" /> Previous
              </button>

              <div className="flex flex-wrap items-center gap-2 justify-end">
                {currentStage.canSkip && (
                  <button
                    onClick={handleSkipStage}
                    className="min-h-[44px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white flex items-center gap-1.5"
                  >
                    <SkipForward className="w-3.5 h-3.5" /> Skip Safely
                  </button>
                )}
                <button
                  onClick={handleMarkAndAdvance}
                  className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {nextStageId ? 'Mark Complete & Next' : 'Finish Journey & View Dashboard'}
                  {nextStageId && <ArrowRight className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= 2. 14-STEP DAILY WORKOUT SOP ================= */}
      {view === 'daily' && (
        <div className="space-y-5">
          {/* AI Difficulty Readiness & Active Exercise Briefing */}
          <div className={`rounded-2xl border p-4 text-xs flex items-start gap-2.5 ${readinessStyles}`}>
            {dashboard.readiness.decision === 'pause' ? (
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-bold">Safety & Progression Check: {dashboard.readiness.headline}</p>
              <p className="mt-0.5 leading-relaxed">{dashboard.readiness.reason}</p>
            </div>
          </div>

          {dailySop.primaryExercise && dailyFocusCalibration && dailyFocusTempo && (
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                    Next Recommended Exercise Briefing
                  </p>
                  <h3 className="text-lg font-extrabold text-[#111318] dark:text-white">
                    {dailySop.primaryExercise.name}
                  </h3>
                  <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                    Target: {dailySop.primaryExercise.primaryMuscle} · Recovery Zone: {dailyFocusTempo.recoveryZone}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => onNavigateTab('tempo', dailySop.primaryExercise!.id)}
                    className="min-h-[38px] px-3 rounded-lg bg-orange-600 text-white text-[11px] font-bold"
                  >
                    Open Tempo ({dailyFocusTempo.spec.notation})
                  </button>
                  <button
                    onClick={() => onNavigateTab('today')}
                    className="min-h-[38px] px-3 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold"
                  >
                    Open Workout
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2.5">
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Weight</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                    {dailyFocusCalibration.recommendedWeightKg > 0
                      ? formatWeight(dailyFocusCalibration.recommendedWeightKg, db.settings.units)
                      : 'Bodyweight'}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2.5">
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Sets × Reps</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                    {dailyFocusCalibration.sets}×{dailyFocusCalibration.repRange}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2.5">
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Tempo</p>
                  <p className="font-mono-num font-bold text-orange-600 dark:text-orange-400">
                    {dailyFocusTempo.spec.notation}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-2.5">
                  <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6]">Rest</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                    {dailyFocusCalibration.restSec}s
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Header & Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#111318] dark:text-white">
              Today&apos;s Checklist ({dailySop.todayDate}): {dailySop.completedCount}/14 completed
            </p>
            <button
              onClick={() => resetSopDailyChecklist(dailySop.todayDate)}
              className="min-h-[34px] px-3 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold flex items-center gap-1 hover:border-orange-500/40"
            >
              <RotateCcw className="w-3 h-3" /> Reset Checklist
            </button>
          </div>

          <div className="space-y-2.5">
            {dailySop.steps.map((s) => {
              const checked = s.autoCompleted;
              return (
                <div
                  key={s.step}
                  className={`rounded-2xl border p-4 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    checked
                      ? 'bg-emerald-500/6 border-emerald-500/35'
                      : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730]'
                  }`}
                >
                  <button
                    onClick={() => toggleDailySopStep(dailySop.todayDate, s.step)}
                    className="flex items-start gap-3 text-left flex-1 min-w-0"
                  >
                    <span className="mt-0.5 shrink-0">
                      {checked ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                      ) : (
                        <Circle className="w-5 h-5 text-[#949BA6]" />
                      )}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <p className={`text-sm font-bold ${checked ? 'line-through text-[#5A6270] dark:text-[#949BA6]' : 'text-[#111318] dark:text-white'}`}>
                        {s.step}. {s.title}
                      </p>
                      <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{s.whatToDo}</p>
                      <p className="text-[11px] text-orange-600 dark:text-orange-400 font-medium">
                        AI Tip: {s.aiTip}
                      </p>
                    </div>
                  </button>

                  {s.targetTab && s.actionLabel && (
                    <button
                      onClick={() =>
                        onNavigateTab(
                          s.targetTab!,
                          s.targetTab === 'tempo' ? dailySop.primaryExercise?.id : undefined
                        )
                      }
                      className="min-h-[38px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-[#F5F6F8] dark:bg-[#171B22] hover:border-orange-500/50 text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      {s.actionLabel}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= 3. DEDICATED BEGINNER MODE ================= */}
      {view === 'beginner' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#111318] dark:text-white flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-orange-500" /> First-Time Gym Equipment Setup Guides
                </h3>
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                  Showing setup and safety steps for your selected equipment ({db.adaptiveAssessment.availableEquipment.length} active).
                </p>
              </div>
              <button
                onClick={() => onNavigateTab('assessment')}
                className="min-h-[36px] px-3 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold"
              >
                Edit Equipment
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {activeEquipmentGuides.map((guide) => (
                <div
                  key={guide.equipment}
                  className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-1.5"
                >
                  <p className="text-sm font-extrabold text-orange-600 dark:text-orange-400">{guide.equipment}</p>
                  <p className="text-[#111318] dark:text-[#E5E9F0]">
                    <strong>Setup:</strong> {guide.howToSetUp}
                  </p>
                  <p className="text-amber-800 dark:text-amber-300">
                    <strong>Safety:</strong> {guide.safetyRule}
                  </p>
                  <p className="text-[#5A6270] dark:text-[#949BA6]">
                    <strong>Tip:</strong> {guide.beginnerTip}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Searchable Gym Terminology Glossary */}
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#111318] dark:text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-orange-500" /> Gym Terminology Made Simple
              </h3>
              <input
                type="text"
                value={glossaryFilter}
                onChange={(e) => setGlossaryFilter(e.target.value)}
                placeholder="Search terms (e.g., tempo, RIR)..."
                className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1F28] border border-[#E2E5EA] dark:border-[#262C36] text-xs w-full sm:w-64"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {filteredGlossary.map((item) => (
                <div
                  key={item.term}
                  className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3.5 space-y-1 border border-[#E2E5EA] dark:border-[#262C36]"
                >
                  <p className="font-bold text-sm text-[#111318] dark:text-white">{item.term}</p>
                  <p className="text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{item.simpleDefinition}</p>
                  <p className="text-[11px] text-orange-600 dark:text-orange-400 pt-0.5">
                    Example: {item.example}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= 4. SOP PROGRESS DASHBOARD ================= */}
      {view === 'dashboard' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4">
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Completed Stages</p>
              <p className="font-mono-num text-3xl font-extrabold text-orange-600 dark:text-orange-400 mt-1">
                {dashboard.completedStages}/{dashboard.totalStages}
              </p>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                {dashboard.remainingStages} remaining · {dashboard.skippedStages} skipped
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4">
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Daily SOP Today</p>
              <p className="font-mono-num text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                {dashboard.dailyPct}%
              </p>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                {dashboard.dailyCompleted}/{dashboard.dailyTotal} checklist items
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4">
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Training Consistency (7d)</p>
              <p className="font-mono-num text-3xl font-extrabold text-[#111318] dark:text-white mt-1">
                {dashboard.consistencyPct}%
              </p>
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                {dashboard.sessionsThisWeek}/{dashboard.targetSessionsWeek} planned sessions
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4">
              <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Recovery Zones (18)</p>
              <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white mt-2">
                <span className="text-emerald-500">{dashboard.zoneCounts.GREEN}G</span>{' · '}
                <span className="text-yellow-500">{dashboard.zoneCounts.YELLOW}Y</span>{' · '}
                <span className="text-orange-500">{dashboard.zoneCounts.ORANGE}O</span>{' · '}
                <span className="text-red-500">{dashboard.zoneCounts.RED}R</span>
              </p>
              <p className="text-[10px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                Planning estimates
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Weekly Achievements (derived strictly from real logged data) */}
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#111318] dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-orange-500" /> Recorded Milestones & Achievements
              </h3>
              {dashboard.achievements.length === 0 ? (
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                  Complete your Assessment, run a Rep Tempo session, or finish your first workout to unlock verified milestones here.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {dashboard.achievements.map((ach, i) => (
                    <li key={i} className="flex items-center gap-2 text-[#111318] dark:text-[#E5E9F0]">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>{ach}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* AI Next-Step Guidance */}
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#111318] dark:text-white">Current Stage & Next Action</h3>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">
                Current Stage: <strong className="text-[#111318] dark:text-white">{dashboard.currentStageTitle}</strong>
                <br />
                Safety & Difficulty Rule: <strong className="text-[#111318] dark:text-white">{dashboard.readiness.headline}</strong> — {dashboard.readiness.reason}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={() => setView('journey')}
                  className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold"
                >
                  Continue Guided Journey
                </button>
                <button
                  onClick={() => setView('daily')}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-bold"
                >
                  Open Daily Checklist
                </button>
                <button
                  onClick={() => onNavigateTab('reports')}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-bold"
                >
                  Weekly Reports
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
