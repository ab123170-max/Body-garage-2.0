import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
  Wind,
} from 'lucide-react';
import { Exercise } from '../types/fitness';
import { buildBeginnerCoachingProfile } from '../engines/beginnerCoachingEngine';
import { speakCue } from '../engines/audio';
import { StickmanAnimator } from './StickmanAnimator';
import { IsolatedMuscleVisualizer } from './bodygarage/IsolatedMuscleVisualizer';

interface BeginnerCoachingGuideProps {
  exercise: Exercise;
  /** When true, highlights calm one-step-at-a-time beginner walkthrough first. */
  beginnerMode?: boolean;
  /** Start directly inside Practice Mode */
  defaultPracticeOpen?: boolean;
  /** Optional voice toggle */
  voiceEnabled?: boolean;
  /** Optional callback when user finishes Practice Mode and clicks Ready for Set 1 */
  onReadyToStart?: () => void;
  /** Compact mode for inline workout drawers / modals */
  compact?: boolean;
}

/**
 * Complete 10-point beginner-friendly explanation & interactive Practice Mode.
 * Teaches HOW to perform every exercise safely before counting repetitions.
 * Never logs a completed workout set during Practice Mode.
 */
export function BeginnerCoachingGuide({
  exercise,
  beginnerMode = false,
  defaultPracticeOpen = false,
  voiceEnabled = false,
  onReadyToStart,
  compact = false,
}: BeginnerCoachingGuideProps) {
  const guide = useMemo(() => buildBeginnerCoachingProfile(exercise), [exercise]);

  const [viewMode, setViewMode] = useState<'guide' | 'step_by_step' | 'practice'>(
    defaultPracticeOpen ? 'practice' : beginnerMode ? 'step_by_step' : 'guide'
  );
  const [stepIdx, setStepIdx] = useState(0);
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [expandedAll, setExpandedAll] = useState(!compact);
  const [showPracticeDemo, setShowPracticeDemo] = useState(true);
  const [showMuscleMap, setShowMuscleMap] = useState(false);

  // Sync cleanly whenever user switches exercises
  useEffect(() => {
    setStepIdx(0);
    setPracticeIdx(0);
    if (defaultPracticeOpen) setViewMode('practice');
    else if (beginnerMode) setViewMode('step_by_step');
  }, [exercise.id, beginnerMode, defaultPracticeOpen]);

  const readText = (text: string) => {
    speakCue(text, true);
  };

  // Ordered simple walkthrough cards for one-movement-at-a-time Beginner Mode
  const walkthroughCards = useMemo(
    () => [
      { label: '1. What This Exercise Does', body: guide.introduction, tip: guide.muscleActivation.plainNote },
      { label: '2. Starting Position', body: guide.startingPosition, tip: 'Take your time setting up before moving.' },
      ...guide.steps.map((st, idx) => ({
        label: `3.${idx + 1} Movement Step ${idx + 1}`,
        body: st,
        tip: idx === 0 ? guide.plainTempoGuide : 'Stay calm, slow, and steady.',
      })),
      { label: '4. How to Breathe', body: guide.breathingSimple, tip: 'Easy rule: exhale on the hard part.' },
      { label: '5. Easier Beginner Option', body: `${guide.beginnerModification.title}: ${guide.beginnerModification.howTo}`, tip: 'Using an easier option builds great form safely!' },
      { label: '6. Safety & Common Mistakes', body: guide.mistakes[0] ? `Avoid: ${guide.mistakes[0].mistake}. Fix: ${guide.mistakes[0].howToAvoid}` : guide.safetyNotes[0], tip: 'Stop right away if you feel sharp pain.' },
    ],
    [guide]
  );

  const safeStepIdx = Math.min(stepIdx, walkthroughCards.length - 1);
  const safePracticeIdx = Math.min(practiceIdx, guide.practiceSteps.length - 1);

  return (
    <div className="space-y-3 text-xs">
      {/* Mode Switcher: 10-Point Guide | One-Step-at-a-Time | Practice Mode */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          onClick={() => setViewMode('step_by_step')}
          className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
            viewMode === 'step_by_step'
              ? 'bg-orange-600 text-white border-orange-600'
              : 'bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#262C36]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Step-by-Step</span>
        </button>
        <button
          onClick={() => setViewMode('practice')}
          className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
            viewMode === 'practice'
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#262C36]'
          }`}
        >
          <Play className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Practice Mode</span>
        </button>
        <button
          onClick={() => setViewMode('guide')}
          className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
            viewMode === 'guide'
              ? 'bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] border-transparent'
              : 'bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#262C36]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Full 10-Point</span>
        </button>
      </div>

      {/* ONE-STEP-AT-A-TIME BEGINNER WALKTHROUGH */}
      {viewMode === 'step_by_step' && (
        <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-orange-500/35 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              {walkthroughCards[safeStepIdx].label}
            </span>
            <button
              onClick={() => readText(`${walkthroughCards[safeStepIdx].label}. ${walkthroughCards[safeStepIdx].body}`)}
              aria-label="Read step aloud"
              className="min-h-[28px] px-2 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-[10px] font-semibold flex items-center gap-1 text-[#5A6270] dark:text-[#949BA6] hover:text-orange-500"
            >
              <Volume2 className="w-3 h-3" /> Read Aloud
            </button>
          </div>
          <p className="text-sm font-medium text-[#111318] dark:text-white leading-relaxed">
            {walkthroughCards[safeStepIdx].body}
          </p>
          <p className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-3 py-2">
            <strong>Coach tip:</strong> {walkthroughCards[safeStepIdx].tip}
          </p>
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              disabled={safeStepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] font-semibold disabled:opacity-40 flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
            <span className="font-mono-num text-[11px] text-[#5A6270]">
              {safeStepIdx + 1} / {walkthroughCards.length}
            </span>
            {safeStepIdx < walkthroughCards.length - 1 ? (
              <button
                onClick={() => setStepIdx((i) => Math.min(walkthroughCards.length - 1, i + 1))}
                className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold flex items-center gap-1"
              >
                Next Step <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                onClick={() => {
                  setPracticeIdx(0);
                  setViewMode('practice');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
              >
                Try Practice <Play className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* GUIDED PRACTICE MODE (No logged reps, builds confidence first!) */}
      {viewMode === 'practice' && (
        <div className="rounded-2xl bg-emerald-500/8 border border-emerald-500/35 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Practice Mode · Not Counted Toward Workout
              </p>
              <h5 className="text-sm font-bold text-[#111318] dark:text-white">
                {guide.practiceSteps[safePracticeIdx].title}
              </h5>
            </div>
            <button
              onClick={() => setPracticeIdx(0)}
              aria-label="Restart practice"
              className="min-h-[30px] px-2.5 rounded-lg border border-emerald-500/30 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Restart
            </button>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
              <span>Slow Demonstration (0.5× speed — watch &amp; copy calmly)</span>
              <button
                onClick={() => setShowPracticeDemo((v) => !v)}
                className="underline"
              >
                {showPracticeDemo ? 'Hide demo' : 'Show demo'}
              </button>
            </div>
            {showPracticeDemo && (
              <StickmanAnimator
                exercise={exercise}
                compact
                autoPlay
                showControls
                initialSpeed={0.5}
              />
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#111318] dark:text-[#E5E9F0] leading-relaxed">
            {guide.practiceSteps[safePracticeIdx].instruction}
          </p>
          <p className="text-[11px] flex items-center gap-1.5 text-sky-700 dark:text-sky-300 bg-sky-500/10 border border-sky-500/25 rounded-lg px-3 py-2">
            <Wind className="w-3.5 h-3.5 shrink-0" />
            <span><strong>Breathing:</strong> {guide.practiceSteps[safePracticeIdx].breathingCue}</span>
          </p>
          <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
            <strong>Recommended starting weight:</strong> {guide.startingWeightAdvice}
          </p>
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              disabled={safePracticeIdx === 0}
              onClick={() => setPracticeIdx((i) => Math.max(0, i - 1))}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] font-semibold disabled:opacity-40"
            >
              Previous
            </button>
            {safePracticeIdx < guide.practiceSteps.length - 1 ? (
              <button
                onClick={() => setPracticeIdx((i) => i + 1)}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
              >
                Done, Next Practice Step <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                onClick={() => {
                  if (onReadyToStart) onReadyToStart();
                  else setViewMode('guide');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold flex items-center gap-1"
              >
                <CheckCircle2 className="w-4 h-4" /> I’m Ready to Start!
              </button>
            )}
          </div>
        </div>
      )}

      {/* COMPLETE 10-POINT BEGINNER EXPLANATION */}
      {viewMode === 'guide' && (
        <div className="space-y-2.5">
          {/* 1. Introduction */}
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 space-y-1">
            <h5 className="font-bold text-[#111318] dark:text-white">1. Exercise Introduction</h5>
            <p className="text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">{guide.introduction}</p>
          </div>

          {/* 2. Starting Position & 3. Step-by-Step */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 space-y-1">
              <h5 className="font-bold text-[#111318] dark:text-white">2. Starting Position</h5>
              <p className="text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">{guide.startingPosition}</p>
            </div>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 space-y-1">
              <h5 className="font-bold text-[#111318] dark:text-white">3. Step-by-Step Demonstration</h5>
              <ol className="list-decimal list-inside space-y-1 text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">
                {guide.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </div>
          </div>

          {compact && (
            <button
              onClick={() => setExpandedAll((v) => !v)}
              className="w-full min-h-[36px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-bold text-[#111318] dark:text-white flex items-center justify-center gap-1"
            >
              {expandedAll ? 'Hide Points 4–10' : 'Show Breathing, Mistakes, Safety & Easier/Harder Options (Points 4–10)'}
              {expandedAll ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}

          {expandedAll && (
            <>
              {/* 4. Breathing & 5. Correct Technique */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-sky-500/8 border border-sky-500/25 p-3.5 space-y-1">
                  <h5 className="font-bold text-sky-800 dark:text-sky-300 flex items-center gap-1.5">
                    <Wind className="w-3.5 h-3.5" /> 4. Breathing Instructions
                  </h5>
                  <p className="text-[#111318] dark:text-[#DCE6F2] leading-relaxed">{guide.breathingSimple}</p>
                </div>
                <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 space-y-1.5">
                  <h5 className="font-bold text-[#111318] dark:text-white">5. Correct Technique & Pace</h5>
                  <p className="text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">{guide.plainTempoGuide}</p>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px] text-[#5A6270] dark:text-[#C5CBD6]">
                    {guide.postureCues.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* 6. Common Mistakes & How to Avoid & 7. Safety Instructions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-amber-500/8 border border-amber-500/25 p-3.5 space-y-2">
                  <h5 className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> 6. Common Mistakes (Avoid vs Do This)
                  </h5>
                  <div className="space-y-2 text-[11px] leading-relaxed">
                    {guide.mistakes.map((pair, i) => (
                      <div key={i} className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <div className="rounded-lg bg-red-500/10 border border-red-500/25 px-2.5 py-1.5 text-red-900 dark:text-red-200">
                          <span className="font-bold">✗ Avoid:</span> {pair.mistake}
                        </div>
                        <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1.5 text-emerald-900 dark:text-emerald-200">
                          <span className="font-bold">✓ Do This:</span> {pair.howToAvoid}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/25 p-3.5 space-y-1.5">
                  <h5 className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" /> 7. Safety Instructions
                  </h5>
                  <ul className="list-disc list-inside space-y-1 text-[11px] text-emerald-950/90 dark:text-emerald-100/90 leading-relaxed">
                    {guide.safetyNotes.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* 8. Beginner Modification & 9. Advanced Variation */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-white dark:bg-[#13161B] border border-emerald-500/35 p-3.5 space-y-1">
                  <h5 className="font-bold text-emerald-700 dark:text-emerald-300">
                    8. Easier Beginner Option
                  </h5>
                  <p className="font-semibold text-[#111318] dark:text-white">{guide.beginnerModification.title}</p>
                  <p className="text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">{guide.beginnerModification.howTo}</p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#13161B] border border-orange-500/35 p-3.5 space-y-1">
                  <h5 className="font-bold text-orange-700 dark:text-orange-300">
                    9. Harder Advanced Option
                  </h5>
                  <p className="font-semibold text-[#111318] dark:text-white">{guide.advancedVariation.title}</p>
                  <p className="text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">{guide.advancedVariation.howTo}</p>
                </div>
              </div>

              {/* 10. Muscle Activation & Starting Load */}
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h5 className="font-bold text-[#111318] dark:text-white">10. Muscle Activation & Starting Load</h5>
                  <button
                    onClick={() => setShowMuscleMap((v) => !v)}
                    className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline"
                  >
                    {showMuscleMap ? 'Hide Muscle Model' : 'Show Muscle Model'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-orange-600/15 border border-orange-500/35 text-orange-700 dark:text-orange-300 font-bold text-[10px]">
                    Primary: {guide.muscleActivation.primary}
                  </span>
                  {guide.muscleActivation.secondary.map((sec) => (
                    <span
                      key={sec}
                      className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 font-semibold text-[10px]"
                    >
                      Secondary: {sec}
                    </span>
                  ))}
                </div>
                <p className="text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">{guide.muscleActivation.plainNote}</p>
                {showMuscleMap && (
                  <div className="pt-1">
                    <IsolatedMuscleVisualizer exercise={exercise} compact />
                  </div>
                )}
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                  <strong className="text-[#111318] dark:text-white">Beginner starting weight:</strong> {guide.startingWeightAdvice} ·{' '}
                  <strong className="text-[#111318] dark:text-white">Extra calm rest:</strong> {guide.beginnerRestSec}s
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
