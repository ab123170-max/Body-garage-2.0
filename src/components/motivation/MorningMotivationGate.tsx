import { useEffect, useState } from 'react';
import {
  Flame,
  Heart,
  ImageDown,
  RefreshCw,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MuscleManiaLogo } from '../brand/MuscleManiaLogo';
import { MORNING_MOOD_CARDS, MOTIVATION_IMAGES } from '../../data/motivationalContent';
import { MoodOption } from '../../types/localDb';
import {
  DailyMotivationBundle,
  downloadMotivationPoster,
  generateAndSaveDailyMotivation,
  getTimeGreeting,
  markMorningMotivationShownToday,
  markMotivationCompletedToday,
  shareMotivationPosterOrText,
  speakMotivationText,
  stopSpeakingMotivation,
} from '../../engines/motivationEngine';
import { updateMotivationFeedback } from '../../storage/localDb';
import { todayISO } from '../../engines/science';

interface MorningMotivationGateProps {
  open: boolean;
  onClose: () => void;
  onStartWorkout: () => void;
  initialMood?: MoodOption | null;
  initialBundle?: DailyMotivationBundle | null;
  onMoodUpdated?: (bundle: DailyMotivationBundle) => void;
}

export function MorningMotivationGate({
  open,
  onClose,
  onStartWorkout,
  initialBundle,
  onMoodUpdated,
}: MorningMotivationGateProps) {
  const { db, toast } = useApp();
  const [step, setStep] = useState<'mood' | 'motivation'>(initialBundle ? 'motivation' : 'mood');
  const [language, setLanguage] = useState<'en' | 'ne'>('en');
  const [selectedMood, setSelectedMood] = useState<MoodOption | null>(initialBundle?.mood || null);
  const [note, setNote] = useState('');
  const [bundle, setBundle] = useState<DailyMotivationBundle | null>(initialBundle || null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSaved, setIsSaved] = useState(Boolean(initialBundle?.savedFavourite));

  useEffect(() => {
    if (!open) {
      stopSpeakingMotivation();
      setIsSpeaking(false);
      return;
    }
    if (initialBundle) {
      setBundle(initialBundle);
      setSelectedMood(initialBundle.mood);
      setIsSaved(Boolean(initialBundle.savedFavourite));
      setStep('motivation');
    } else {
      setStep('mood');
    }
  }, [open, initialBundle]);

  if (!open) return null;

  const greeting = getTimeGreeting(db.profile.name, language);
  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const bgImage = bundle?.imagePath || MOTIVATION_IMAGES[0];

  const handleSelectMood = async (mood: MoodOption) => {
    setSelectedMood(mood);
    setIsGenerating(true);
    try {
      const generated = await generateAndSaveDailyMotivation({
        db,
        mood,
        optionalNote: note,
        language,
        forceRegenerate: Boolean(bundle),
      });
      setBundle(generated);
      setIsSaved(false);
      onMoodUpdated?.(generated);
      markMorningMotivationShownToday();
      setStep('motivation');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSkip = () => {
    markMorningMotivationShownToday();
    stopSpeakingMotivation();
    onClose();
  };

  const handleStartWorkout = () => {
    markMorningMotivationShownToday();
    markMotivationCompletedToday();
    stopSpeakingMotivation();
    onStartWorkout();
    onClose();
  };

  const handleSaveFavourite = async () => {
    if (!bundle) return;
    const nextSaved = !isSaved;
    setIsSaved(nextSaved);
    if (bundle.historyId) {
      await updateMotivationFeedback(bundle.historyId, {
        saved_favourite: nextSaved,
        user_feedback: nextSaved ? 'loved' : 'none',
      });
    }
    markMotivationCompletedToday();
    toast(nextSaved ? 'Motivation saved to favourites' : 'Removed from favourites', 'success');
  };

  const handleSpeak = () => {
    if (!bundle) return;
    if (isSpeaking) {
      stopSpeakingMotivation();
      setIsSpeaking(false);
      return;
    }
    const text = `${bundle.greeting}. ${bundle.slogan}. ${bundle.quote}. ${bundle.poem}. ${bundle.coachMessage}`;
    const ok = speakMotivationText(text, bundle.language);
    if (!ok) {
      toast('Voice reading is not supported on this browser.', 'warning');
      return;
    }
    setIsSpeaking(true);
    window.setTimeout(() => setIsSpeaking(false), 18_000);
  };

  const handleShare = async () => {
    if (!bundle) return;
    const result = await shareMotivationPosterOrText(bundle);
    if (result === 'shared') toast('Motivation shared!', 'success');
    else if (result === 'copied') toast('Quote copied to clipboard', 'success');
    else toast('Unable to share on this device.', 'warning');
  };

  const handleDownloadPoster = async () => {
    if (!bundle) return;
    const ok = await downloadMotivationPoster(bundle);
    if (ok) toast('Motivation poster saved as PNG', 'success');
    else toast('Could not generate poster image.', 'warning');
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0B0D10] text-white overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Morning Motivation"
    >
      {/* Full-screen cinematic local gym background */}
      <img
        src={bgImage}
        alt=""
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover opacity-55 transition-opacity duration-700"
      />
      <div className="fixed inset-0 bg-gradient-to-t from-[#0B0D10] via-[#0B0D10]/75 to-[#0B0D10]/60" />

      <div className="relative z-10 w-full max-w-2xl mx-auto px-3.5 sm:px-5 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] px-safe min-h-[100dvh] flex flex-col justify-between gap-5">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <MuscleManiaLogo size="sm" lightTextOnly />
            <p className="text-[11px] text-orange-300 font-semibold pl-0.5">{todayLabel}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex rounded-lg border border-white/20 bg-black/40 overflow-hidden">
              <button
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                  language === 'en' ? 'bg-orange-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                onClick={() => setLanguage('ne')}
                className={`px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                  language === 'ne' ? 'bg-orange-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                नेपाली
              </button>
            </div>
            <button
              onClick={handleSkip}
              aria-label="Skip to dashboard"
              className="min-h-[38px] min-w-[38px] rounded-xl border border-white/15 bg-black/35 flex items-center justify-center text-slate-300 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {step === 'mood' ? (
          /* STEP 1: MORNING MOOD CHECK-IN */
          <div className="my-auto space-y-6">
            <div className="space-y-2 text-center sm:text-left">
              <h1 className="font-display text-2xl min-[380px]:text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight text-white">
                {greeting}
              </h1>
              <p className="text-base sm:text-lg text-slate-200 font-medium">
                {language === 'ne'
                  ? 'आज तपाईंलाई कस्तो महसुस भइरहेको छ?'
                  : 'How are you feeling today?'}
              </p>
              <p className="text-xs text-slate-300/90">
                {language === 'ne'
                  ? 'तपाईंको मुडअनुसार व्यक्तिगत प्रेरणा र आजको मिशन तयार हुनेछ।'
                  : `Your goal: ${db.profile.primaryGoal.replace(/_/g, ' ')} · Stored privately on this device.`}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              {MORNING_MOOD_CARDS.map((card) => {
                const active = selectedMood === card.id;
                return (
                  <button
                    key={card.id}
                    disabled={isGenerating}
                    onClick={() => void handleSelectMood(card.id)}
                    className={`min-h-[82px] p-3 rounded-2xl border backdrop-blur-md text-center flex flex-col items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-60 ${
                      active
                        ? 'bg-orange-600/35 border-orange-400 text-white'
                        : 'bg-black/45 border-white/15 text-slate-100 hover:bg-white/15 hover:border-orange-400/60'
                    }`}
                  >
                    <span className="text-2xl leading-none" aria-hidden="true">
                      {card.emoji}
                    </span>
                    <span className="text-[11px] sm:text-xs font-bold leading-tight">
                      {language === 'ne' ? card.labelNe : card.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={200}
                placeholder={
                  language === 'ne'
                    ? 'ऐच्छिक नोट (जस्तै: अलि थकान छ, हल्का अभ्यास गर्न चाहन्छु)'
                    : 'Optional check-in note (saved privately on your phone)…'
                }
                className="w-full min-h-[44px] px-4 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-orange-500"
              />
              {isGenerating && (
                <p className="text-xs text-orange-300 font-semibold flex items-center justify-center gap-2 pt-1">
                  <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                  {language === 'ne'
                    ? 'तपाईंको लागि प्रेरणा तयार हुँदैछ…'
                    : 'Personalizing today’s motivation for your mood…'}
                </p>
              )}
            </div>

            <div className="flex justify-center">
              <button
                onClick={handleSkip}
                className="text-xs font-semibold text-slate-300 underline underline-offset-4 hover:text-white"
              >
                {language === 'ne' ? 'अहिले ड्यासबोर्डमा जानुहोस्' : 'Skip directly to dashboard'}
              </button>
            </div>
          </div>
        ) : (
          /* STEP 2: PERSONALIZED DAILY MOTIVATION EXPERIENCE */
          bundle && (
            <div className="my-auto space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-orange-300">
                  <span>{bundle.greeting}</span>
                  <span className="text-slate-300">
                    {bundle.source === 'gemini_ai' ? 'AI Personalized · Saved Locally' : 'Offline Local Engine'}
                  </span>
                </div>

                <p className="font-display text-xl min-[380px]:text-2xl sm:text-4xl font-extrabold tracking-tight text-orange-400 leading-[1.08]">
                  {bundle.slogan}
                </p>
              </div>

              <blockquote className="rounded-2xl bg-black/45 backdrop-blur-md border border-white/15 p-5 space-y-2.5">
                <p className="text-lg sm:text-2xl font-bold leading-snug text-white">
                  “{bundle.quote}”
                </p>
                <footer className="text-xs font-semibold text-orange-200">
                  — {bundle.author}
                </footer>
              </blockquote>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-black/40 backdrop-blur-md border border-white/12 p-4 space-y-1.5">
                  <p className="text-[11px] font-bold text-orange-300">{bundle.poemTitle}</p>
                  <p className="text-xs leading-relaxed text-slate-100 whitespace-pre-line">
                    {bundle.poem}
                  </p>
                </div>

                <div className="rounded-2xl bg-black/40 backdrop-blur-md border border-white/12 p-4 space-y-2">
                  <p className="text-[11px] font-bold text-emerald-300">
                    {language === 'ne' ? 'आजको मिशन 🔥' : "TODAY'S MISSION 🔥"}
                  </p>
                  <p className="text-xs leading-relaxed text-slate-100">{bundle.coachMessage}</p>
                  <p className="text-[11px] font-semibold text-orange-200 pt-1 border-t border-white/10">
                    {bundle.todayChallenge}
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <button
                  onClick={handleStartWorkout}
                  className="w-full min-h-[54px] px-6 rounded-2xl bg-orange-600 hover:bg-orange-500 text-white font-display text-base sm:text-lg font-extrabold tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-orange-950/50 transition-colors"
                >
                  <Flame className="w-5 h-5 fill-current" />
                  {language === 'ne' ? 'बलियो बनौं — कसरत सुरु गरौं' : "LET'S GET STRONGER"}
                </button>

                <div className="grid grid-cols-3 min-[400px]:grid-cols-5 gap-1.5 sm:gap-2">
                  <button
                    onClick={() => void handleSaveFavourite()}
                    className={`min-h-[44px] rounded-xl border text-[10px] sm:text-xs font-semibold flex flex-col items-center justify-center gap-0.5 transition-colors ${
                      isSaved
                        ? 'bg-rose-600/30 border-rose-400 text-rose-200'
                        : 'bg-black/45 border-white/15 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                    <span>{isSaved ? 'Saved' : 'Save'}</span>
                  </button>
                  <button
                    onClick={handleSpeak}
                    className="min-h-[44px] rounded-xl border border-white/15 bg-black/45 hover:bg-white/10 text-[10px] sm:text-xs font-semibold flex flex-col items-center justify-center gap-0.5 text-slate-200"
                  >
                    {isSpeaking ? <VolumeX className="w-4 h-4 text-orange-400" /> : <Volume2 className="w-4 h-4" />}
                    <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
                  </button>
                  <button
                    onClick={() => void handleShare()}
                    className="min-h-[44px] rounded-xl border border-white/15 bg-black/45 hover:bg-white/10 text-[10px] sm:text-xs font-semibold flex flex-col items-center justify-center gap-0.5 text-slate-200"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share</span>
                  </button>
                  <button
                    onClick={() => void handleDownloadPoster()}
                    className="min-h-[44px] rounded-xl border border-white/15 bg-black/45 hover:bg-white/10 text-[10px] sm:text-xs font-semibold flex flex-col items-center justify-center gap-0.5 text-slate-200"
                  >
                    <ImageDown className="w-4 h-4" />
                    <span>Poster</span>
                  </button>
                  <button
                    onClick={() => setStep('mood')}
                    className="min-h-[44px] rounded-xl border border-white/15 bg-black/45 hover:bg-white/10 text-[10px] sm:text-xs font-semibold flex flex-col items-center justify-center gap-0.5 text-slate-200"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Mood</span>
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1">
                  <span>{todayISO()} · {db.profile.primaryGoal.replace(/_/g, ' ')}</span>
                  <button onClick={handleSkip} className="underline underline-offset-4 hover:text-white">
                    Go to Dashboard
                  </button>
                </div>
              </div>
            </div>
          )
        )}

        <div className="h-1" />
      </div>
    </div>
  );
}
