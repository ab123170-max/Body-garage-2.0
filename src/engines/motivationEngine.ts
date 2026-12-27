import { DatabaseState } from '../types/fitness';
import {
  DailyMoodRow,
  MoodOption,
  MotivationCategory,
  MotivationHistoryRow,
  MotivationSource,
  MotivationalContentRow,
} from '../types/localDb';
import {
  MORNING_MOOD_CARDS,
  MOTIVATION_IMAGES,
  POWER_SLOGANS_EN,
  POWER_SLOGANS_NE,
  SEED_MOTIVATIONAL_CONTENT,
} from '../data/motivationalContent';
import {
  getMotivationHistory,
  saveMotivationHistoryEntry,
  upsertDailyMood,
} from '../storage/localDb';
import { todayISO } from './science';
import { calculateCurrentStreak } from './analytics';

export interface DailyMotivationBundle {
  historyId: string | null;
  moodId: string | null;
  dateISO: string;
  language: 'en' | 'ne';
  mood: MoodOption;
  category: MotivationCategory;
  source: MotivationSource;
  greeting: string;
  quote: string;
  author: string;
  slogan: string;
  poemTitle: string;
  poem: string;
  coachMessage: string;
  todayChallenge: string;
  imagePath: string;
  contentId: string | null;
  progressSummary: string;
  savedFavourite: boolean;
}

const MORNING_SHOWN_KEY = 'bg_morning_motivation_shown_date_v1';
const MOTIVATION_STREAK_KEY = 'bg_motivation_completed_dates_v1';

/** Deterministically hashes a string to a non-negative integer for stable daily rotation. */
function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Maps a user's fitness goal to their primary motivation category. */
export function goalToMotivationCategory(goal: string): MotivationCategory {
  const g = (goal || '').toLowerCase();
  if (g.includes('fat') || g.includes('shred') || g.includes('loss')) return 'fat_loss';
  if (g.includes('army') || g.includes('police') || g.includes('prep')) return 'army_police';
  if (g.includes('aesthetic')) return 'aesthetic';
  if (g.includes('hypertrophy') || g.includes('muscle') || g.includes('body')) return 'bodybuilding';
  if (g.includes('calisthenics') || g.includes('endurance') || g.includes('athletic')) return 'athlete';
  if (g.includes('strength')) return 'mental_strength';
  return 'discipline';
}

export function getTimeGreeting(name: string, language: 'en' | 'ne' = 'en'): string {
  const hour = new Date().getHours();
  const safeName = (name || 'Champion').trim() || 'Champion';
  if (language === 'ne') {
    if (hour < 12) return `शुभ प्रभात, ${safeName}! 🌅`;
    if (hour < 17) return `शुभ दिउँसो, ${safeName}! 💪`;
    return `शुभ सन्ध्या, ${safeName}! 🔥`;
  }
  if (hour < 12) return `GOOD MORNING, ${safeName.toUpperCase()}! 🌅`;
  if (hour < 17) return `GOOD AFTERNOON, ${safeName.toUpperCase()}! 💪`;
  return `GOOD EVENING, ${safeName.toUpperCase()}! 🔥`;
}

export function getDailyImage(dateISO = todayISO(), offset = 0): string {
  const idx = (hashString(dateISO) + offset) % MOTIVATION_IMAGES.length;
  return MOTIVATION_IMAGES[idx];
}

export function hasShownMorningMotivationToday(): boolean {
  try {
    return localStorage.getItem(MORNING_SHOWN_KEY) === todayISO();
  } catch {
    return false;
  }
}

export function markMorningMotivationShownToday(): void {
  try {
    localStorage.setItem(MORNING_SHOWN_KEY, todayISO());
  } catch {
    // ignore storage errors
  }
}

export function getMotivationCompletedDates(): string[] {
  try {
    const raw = localStorage.getItem(MOTIVATION_STREAK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markMotivationCompletedToday(): { dates: string[]; streak: number } {
  const today = todayISO();
  const dates = Array.from(new Set([...getMotivationCompletedDates(), today])).sort().slice(-120);
  try {
    localStorage.setItem(MOTIVATION_STREAK_KEY, JSON.stringify(dates));
  } catch {
    // ignore
  }
  return { dates, streak: computeMotivationStreak(dates) };
}

export function computeMotivationStreak(dates = getMotivationCompletedDates()): number {
  if (dates.length === 0) return 0;
  const set = new Set(dates);
  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 365; i++) {
    const iso = cursor.toISOString().slice(0, 10);
    if (set.has(iso)) {
      streak++;
    } else if (i === 0) {
      // Allow checking from yesterday if not yet marked today
    } else {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function buildProgressSummary(db: DatabaseState, language: 'en' | 'ne' = 'en'): string {
  const totalWorkouts = db.workoutSessions.length;
  const streak = calculateCurrentStreak(db.workoutSessions, db.activityRecords);
  const diff = Number((db.profile.targetWeightKg - db.profile.currentWeightKg).toFixed(1));
  const goalLabel = db.profile.primaryGoal.replace(/_/g, ' ');

  if (language === 'ne') {
    if (totalWorkouts === 0) {
      return `लक्ष्य: ${goalLabel} · आज पहिलो कसरत सुरु गरेर यात्रा आरम्भ गरौं।`;
    }
    return `कुल कसरत: ${totalWorkouts} · लगातार स्ट्रिक: ${streak} दिन · लक्ष्य वजन: ${db.profile.targetWeightKg} kg (${diff >= 0 ? `+${diff}` : diff} kg बाँकी)।`;
  }

  if (totalWorkouts === 0) {
    return `Goal: ${goalLabel}. Log your very first workout today to start your Muscle Mania streak.`;
  }
  const weightNote =
    Math.abs(diff) < 0.3
      ? 'right at your target weight'
      : `${Math.abs(diff)} kg ${diff > 0 ? 'to gain' : 'to lose'} toward ${db.profile.targetWeightKg} kg`;
  return `${totalWorkouts} workout${totalWorkouts === 1 ? '' : 's'} logged · ${streak}-day streak · ${weightNote}.`;
}

function buildOfflineChallenge(mood: MoodOption, language: 'en' | 'ne'): string {
  const challenges: Record<string, { en: string; ne: string }> = {
    motivated: {
      en: 'Add 1 clean, controlled rep to your first working set today and log your weight accurately.',
      ne: 'आजको पहिलो सेटमा १ अतिरिक्त सफा रेप थप्नुहोस् र वजन सही रूपमा लग गर्नुहोस्।',
    },
    confident: {
      en: 'Beat your previous rep or tempo target on one main compound exercise with strict form.',
      ne: 'आज एउटा मुख्य अभ्यासमा पुरानो रेकर्ड सफा फर्ममा तोड्नुहोस्।',
    },
    happy: {
      en: 'Complete your planned warm-up, main session, and drink 1 extra glass of water after finishing.',
      ne: 'आफ्नो वार्म-अप र कसरत पूरा गरेर १ गिलास अतिरिक्त पानी पिउनुहोस्।',
    },
    tired: {
      en: 'Show up for 15 minutes of lighter movement or mobility—consistency without burning out.',
      ne: 'आज १५ मिनेट हल्का कसरत वा स्ट्रेचिङ गर्नुहोस्—थकान नबढाई निरन्तरता राख्नुहोस्।',
    },
    sore: {
      en: 'Do 10 minutes of gentle stretching, hydrate well, and target 8 hours of sleep tonight.',
      ne: '१० मिनेट हल्का स्ट्रेचिङ, पर्याप्त पानी र ८ घण्टा निद्राको लक्ष्य राख्नुहोस्।',
    },
    sad: {
      en: 'Just walk for 10 minutes or complete 2 gentle sets. Give yourself credit for every small win today.',
      ne: 'केवल १० मिनेट हिँड्नुहोस् वा २ हल्का सेट गर्नुहोस्। आजको सानो प्रयासलाई पनि सम्मान गर्नुहोस्।',
    },
    frustrated: {
      en: 'Focus purely on slow, clean breathing during your warm-up—one rep at a time, no rushing.',
      ne: 'वार्म-अपमा शान्त सास फेर्दै एक-एक रेपमा ध्यान दिनुहोस्।',
    },
    stressed: {
      en: 'Finish 3 slow sets with 4-second exhales between sets to reset your mind and body.',
      ne: 'सेटहरू बीच ४ सेकेन्ड लामो सास छोड्दै ३ शान्त सेट पूरा गर्नुहोस्।',
    },
    lazy: {
      en: 'Put on your shoes and commit to just 10 minutes. You can decide after the warm-up if you want more.',
      ne: 'जुत्ता लगाउनुहोस् र केवल १० मिनेट सुरु गर्नुहोस्। बाँकी निर्णय वार्म-अप पछि लिनुहोस्।',
    },
    need_inspiration: {
      en: 'Complete your first two exercises and save today’s reflection note in your private mood journal.',
      ne: 'पहिलेका २ अभ्यास पूरा गरेर आजको भावना डायरीमा सेभ गर्नुहोस्।',
    },
  };
  const item = challenges[mood] || challenges.motivated;
  return language === 'ne' ? item.ne : item.en;
}

/**
 * Selects non-repeating motivational content from the offline seed bank based on category,
 * mood, language, and previously shown IDs in local `motivation_history`.
 */
export function selectLocalMotivationBundle(params: {
  db: DatabaseState;
  mood: MoodOption;
  category?: MotivationCategory;
  language?: 'en' | 'ne';
  recentHistory?: MotivationHistoryRow[];
  offsetSeed?: number;
}): DailyMotivationBundle {
  const {
    db,
    mood,
    language = 'en',
    recentHistory = [],
    offsetSeed = 0,
  } = params;
  const dateISO = todayISO();
  const category = params.category || goalToMotivationCategory(db.profile.primaryGoal);
  const recentIds = new Set(recentHistory.slice(0, 10).map((h) => h.content_id).filter(Boolean));
  const seed = hashString(`${dateISO}-${mood}-${category}-${offsetSeed}`);

  const allQuotes = SEED_MOTIVATIONAL_CONTENT.filter((c) => c.content_type === 'quote');
  const categoryQuotes = allQuotes.filter((c) => c.category === category);
  const freshQuotes = (categoryQuotes.length > 0 ? categoryQuotes : allQuotes).filter(
    (q) => !recentIds.has(q.id)
  );
  const quotePool = freshQuotes.length > 0 ? freshQuotes : allQuotes;
  const chosenQuote = quotePool[seed % quotePool.length];

  const poems = SEED_MOTIVATIONAL_CONTENT.filter(
    (c) => c.content_type === 'poem' && c.language === language
  );
  const chosenPoem =
    poems[seed % Math.max(1, poems.length)] ||
    SEED_MOTIVATIONAL_CONTENT.find((c) => c.content_type === 'poem')!;

  const sloganPool = language === 'ne' ? POWER_SLOGANS_NE : POWER_SLOGANS_EN;
  const chosenSlogan = sloganPool[(seed + 3) % sloganPool.length];

  const moodMeta = MORNING_MOOD_CARDS.find((m) => m.id === mood) || MORNING_MOOD_CARDS[0];
  const progressSummary = buildProgressSummary(db, language);
  const coachLead = language === 'ne' ? moodMeta.coachHintNe : moodMeta.coachHint;
  const coachMessage = `${coachLead} ${progressSummary}`;

  return {
    historyId: null,
    moodId: null,
    dateISO,
    language,
    mood,
    category,
    source: 'offline_template',
    greeting: getTimeGreeting(db.profile.name, language),
    quote: chosenQuote.quote,
    author: chosenQuote.author || 'Muscle Mania Coach',
    slogan: chosenSlogan,
    poemTitle: chosenPoem.title,
    poem: chosenPoem.poem,
    coachMessage,
    todayChallenge: buildOfflineChallenge(mood, language),
    imagePath: getDailyImage(dateISO, offsetSeed + (category === 'army_police' ? 1 : 0)),
    contentId: chosenQuote.id,
    progressSummary,
    savedFavourite: false,
  };
}

/**
 * Generates personalized motivation using Gemini AI when online and available,
 * then persists mood + motivation entry directly into local IndexedDB tables.
 * Seamlessly falls back to offline local content when internet or AI is unavailable.
 */
export async function generateAndSaveDailyMotivation(params: {
  db: DatabaseState;
  mood: MoodOption;
  energyLevel?: number;
  motivationLevel?: number;
  optionalNote?: string;
  category?: MotivationCategory;
  language?: 'en' | 'ne';
  forceRegenerate?: boolean;
}): Promise<DailyMotivationBundle> {
  const {
    db,
    mood,
    language = 'en',
    category = goalToMotivationCategory(db.profile.primaryGoal),
  } = params;
  const moodMeta = MORNING_MOOD_CARDS.find((m) => m.id === mood) || MORNING_MOOD_CARDS[0];
  const moodRow: DailyMoodRow | null = await upsertDailyMood({
    selectedMood: mood,
    energyLevel: params.energyLevel ?? moodMeta.defaultEnergy,
    motivationLevel: params.motivationLevel ?? moodMeta.defaultMotivation,
    optionalNote: params.optionalNote,
  });

  const recentHistory = await getMotivationHistory(15);
  const offlineBundle = selectLocalMotivationBundle({
    db,
    mood,
    category,
    language,
    recentHistory,
    offsetSeed: params.forceRegenerate ? Math.floor(Math.random() * 100) : 0,
  });

  let finalBundle: DailyMotivationBundle = {
    ...offlineBundle,
    moodId: moodRow?.id || `mood_${todayISO()}`,
  };

  // Optional online Gemini personalization (strictly falls back to offline local bundle)
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 9000);
      const streak = calculateCurrentStreak(db.workoutSessions, db.activityRecords);
      const res = await fetch('/api/motivation/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          mode: 'morning',
          mood,
          category,
          language,
          athleteName: db.profile.name,
          fitnessGoal: db.profile.primaryGoal,
          currentWeightKg: db.profile.currentWeightKg,
          targetWeightKg: db.profile.targetWeightKg,
          totalWorkouts: db.workoutSessions.length,
          streakDays: streak,
          previousMessages: recentHistory.slice(0, 4).map((h) => h.generated_message.slice(0, 120)),
        }),
      });
      window.clearTimeout(timeout);

      if (res.ok) {
        const data = (await res.json()) as {
          quote?: string;
          author?: string;
          slogan?: string;
          poemTitle?: string;
          poem?: string;
          coachMessage?: string;
          todayChallenge?: string;
        };
        if (data?.coachMessage && data?.quote) {
          finalBundle = {
            ...finalBundle,
            source: 'gemini_ai',
            quote: data.quote,
            author: data.author || 'Muscle Mania AI Coach',
            slogan: data.slogan || finalBundle.slogan,
            poemTitle: data.poemTitle || finalBundle.poemTitle,
            poem: data.poem || finalBundle.poem,
            coachMessage: data.coachMessage,
            todayChallenge: data.todayChallenge || finalBundle.todayChallenge,
          };
        }
      }
    } catch {
      // Offline / Gemini unavailable — keep offlineBundle cleanly
    }
  }

  const savedEntry = await saveMotivationHistoryEntry({
    mood_id: finalBundle.moodId || `mood_${todayISO()}`,
    content_id: finalBundle.source === 'gemini_ai' ? null : finalBundle.contentId,
    generated_message: `${finalBundle.slogan} — ${finalBundle.quote} ${finalBundle.coachMessage}`.slice(0, 900),
    user_feedback: 'none',
    saved_favourite: false,
    source: finalBundle.source,
  });

  finalBundle.historyId = savedEntry?.id || null;
  return finalBundle;
}

/** Reads motivational text aloud via the browser/WebView Speech Synthesis API. */
export function speakMotivationText(text: string, language: 'en' | 'ne' = 'en'): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = language === 'ne' ? 'ne-NP' : 'en-US';
    utter.rate = 0.96;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeakingMotivation(): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

/**
 * Generates a downloadable/shareable high-resolution PNG Motivational Poster/Wallpaper
 * featuring the local gym background, quote, slogan, author, and Muscle Mania branding.
 */
export async function renderMotivationPosterCanvas(bundle: DailyMotivationBundle): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Base dark gradient background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0B0D10');
  bg.addColorStop(1, '#14171D');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Attempt to draw local gym background image
  await new Promise<void>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const scale = Math.max(W / img.width, H / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = bundle.imagePath;
  });

  // Dramatic scrim for crisp text legibility
  const scrim = ctx.createLinearGradient(0, 0, 0, H);
  scrim.addColorStop(0, 'rgba(11,13,16,0.62)');
  scrim.addColorStop(0.45, 'rgba(11,13,16,0.52)');
  scrim.addColorStop(1, 'rgba(11,13,16,0.92)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, W, H);

  // Top accent bar & branding
  ctx.fillStyle = '#EA580C';
  ctx.fillRect(72, 76, 84, 8);
  ctx.fillStyle = '#F2F4F7';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('MUSCLE MANIA', 72, 134);
  ctx.fillStyle = '#FDBA74';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(bundle.dateISO, W - 220, 134);

  // Helper to wrap text cleanly
  const drawWrapped = (text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines = 6): number => {
    const words = text.split(/\s+/);
    let line = '';
    let curY = y;
    let lines = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, curY);
        line = words[i];
        curY += lineHeight;
        lines++;
        if (lines >= maxLines - 1) break;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x, curY);
      curY += lineHeight;
    }
    return curY;
  };

  // Main slogan pill-free uppercase headline
  ctx.fillStyle = '#FB923C';
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  let y = drawWrapped(bundle.slogan.toUpperCase(), 72, 540, W - 144, 56, 3);

  // Main quote
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 48px Georgia, serif';
  y = drawWrapped(`“${bundle.quote}”`, 72, Math.max(y + 40, 680), W - 144, 62, 6);

  // Author
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(`— ${bundle.author}`, 72, y + 24);

  // Footer
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('DISCIPLINE OVER MOTIVATION · DAILY LOCAL-FIRST TRAINING', 72, H - 72);

  return new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

export async function downloadMotivationPoster(bundle: DailyMotivationBundle): Promise<boolean> {
  const blob = await renderMotivationPosterCanvas(bundle);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `body-garage-motivation-${bundle.dateISO}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}

export async function shareMotivationPosterOrText(bundle: DailyMotivationBundle): Promise<'shared' | 'copied' | 'failed'> {
  const text = `${bundle.slogan}\n\n"${bundle.quote}" — ${bundle.author}\n\nMuscle Mania Daily Motivation`;
  try {
    if (typeof navigator !== 'undefined' && navigator.share) {
      const blob = await renderMotivationPosterCanvas(bundle);
      if (blob && typeof File !== 'undefined') {
        const file = new File([blob], `muscle-mania-${bundle.dateISO}.png`, { type: 'image/png' });
        if ((navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }).canShare?.({ files: [file] })) {
          await navigator.share({ title: 'Muscle Mania Motivation', text, files: [file] });
          return 'shared';
        }
      }
      await navigator.share({ title: 'Muscle Mania Motivation', text });
      return 'shared';
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    // fallback copy attempt below
  }
  return 'failed';
}
