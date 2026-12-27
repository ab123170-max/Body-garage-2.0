import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { Readable } from 'stream';
import type { ReadableStream as WebReadableStream } from 'stream/web';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Initialize shared server-side Gemini client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_FLASH_MODELS = new Set(['gemini-helium', 'gemini-3.5-flash-lite']);
const ENV_MODEL = (process.env.GEMINI_MODEL || '').trim();
const MODEL_NAME = ALLOWED_FLASH_MODELS.has(ENV_MODEL) ? ENV_MODEL : 'gemini-helium';

// Lightweight per-IP sliding-window rate limiter for AI endpoints
const RATE_BUCKETS = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQ = 20;

function checkRateLimit(req: Request, res: Response): boolean {
  const ip = (req.ip || req.socket.remoteAddress || 'local').toString();
  const now = Date.now();
  const bucket = (RATE_BUCKETS.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (bucket.length >= RATE_LIMIT_MAX_REQ) {
    res.status(429).json({
      error: 'Too many Gemini requests. Please wait a minute before trying again.',
      code: 'RATE_LIMITED',
    });
    return false;
  }
  bucket.push(now);
  RATE_BUCKETS.set(ip, bucket);
  if (RATE_BUCKETS.size > 500) {
    const oldest = RATE_BUCKETS.keys().next().value;
    if (oldest) RATE_BUCKETS.delete(oldest);
  }
  return true;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label = 'Request'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s. Please try again.`) as Error & {
        status?: number;
      };
      err.status = 504;
      reject(err);
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function callWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2, timeoutMs = 25_000): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await withTimeout(fn(), timeoutMs, 'Gemini request');
    } catch (err) {
      lastErr = err;
      const status = typeof (err as { status?: number })?.status === 'number' ? (err as { status: number }).status : 0;
      const retryable = status === 429 || status === 500 || status === 503 || status === 504;
      if (!retryable || attempt === maxAttempts - 1) throw err;
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

function safeParseJson<T>(raw?: string): T | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const match = trimmed.match(/```json\s*([\s\S]*?)\s*```/) || trimmed.match(/(\{[\s\S]*\})/);
    if (!match) return null;
    try {
      return JSON.parse(match[1]) as T;
    } catch {
      return null;
    }
  }
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface CitationItem {
  url: string;
  title: string;
  isVideo: boolean;
  youtubeId?: string;
}

interface VideoSearchResult {
  youtubeId: string;
  title: string;
  channelTitle: string;
  url: string;
  thumbnailUrl?: string;
  durationSec?: number;
  durationLabel?: string;
  source: 'youtube_api' | 'gemini_grounded';
  isTrustedChannel: boolean;
  accuracyScore: number;
}

interface CachedVideoPayload {
  expiresAt: number;
  query: string;
  sourceUsed: 'youtube_api' | 'gemini_grounded' | 'fallback_only';
  fallbackSearchUrl: string;
  videos: VideoSearchResult[];
  summary?: string;
}

const VIDEO_CACHE = new Map<string, CachedVideoPayload>();
const VIDEO_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

const TRUSTED_CHANNELS = [
  'squat university',
  'jeff nippard',
  'renaissance periodization',
  'athlean-x',
  'athleanx',
  'jeremy ethier',
  'calisthenicmovement',
  'calisthenics movement',
  'fitnessfaqs',
  'alan thrall',
  'hybrid calisthenics',
  'bob & brad',
  'bob and brad',
  'e3 rehab',
  'prehab',
  'physiotutors',
  'yoga with adriene',
  'sean nalewanyj',
  'buff dudes',
  'scott herman',
  'scothermanfitness',
  'barbell medicine',
  'stronger by science',
  'running',
  'chari hawkins',
  'sage canaday',
  'askdoctorjo',
  'nhs',
  'mayo clinic',
  'red delta project',
  'tom merrick',
  'movementbydavid',
];

function parseIsoDurationToSec(iso?: string): number | undefined {
  if (!iso) return undefined;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return undefined;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  return h * 3600 + m * 60 + s;
}

function formatSecDuration(total?: number): string | undefined {
  if (!total || total <= 0) return undefined;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function isTrustedFitnessChannel(channelTitle: string): boolean {
  const lower = channelTitle.toLowerCase();
  return TRUSTED_CHANNELS.some((name) => lower.includes(name));
}

function scoreVideoMatch(
  title: string,
  channelTitle: string,
  exerciseName: string,
  variation: string
): number {
  const t = title.toLowerCase();
  const targetTokens = `${exerciseName} ${variation}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'with', 'how', 'proper', 'standard'].includes(w));

  let score = 0;
  for (const tok of targetTokens) {
    if (t.includes(tok)) score += 18;
  }

  // Strong exact-phrase boost
  if (exerciseName && t.includes(exerciseName.toLowerCase())) score += 35;
  if (variation && t.includes(variation.toLowerCase())) score += 25;

  // Tutorial / form quality signals
  if (/(how to|proper form|tutorial|technique|demonstration|mistakes|form guide)/i.test(t)) score += 18;
  if (isTrustedFitnessChannel(channelTitle)) score += 24;

  // Penalize likely wrong variation mismatches (e.g. searching "Standard Plank" shouldn't return "Side Plank")
  const normEx = `${exerciseName} ${variation}`.toLowerCase();
  const variationConflictPairs: [string, string][] = [
    ['side', 'standard'],
    ['diamond', 'wide'],
    ['incline', 'decline'],
    ['knee', 'decline'],
    ['reverse', 'bicycle'],
    ['bulgarian', 'sumo'],
    ['goblet', 'bulgarian'],
    ['chair', 'bulgarian'],
    ['assisted', 'weighted'],
  ];
  for (const [a, b] of variationConflictPairs) {
    if (normEx.includes(a) && !normEx.includes(b) && t.includes(b) && !t.includes(a)) {
      score -= 35;
    }
    if (normEx.includes(b) && !normEx.includes(a) && t.includes(a) && !t.includes(b)) {
      score -= 35;
    }
  }

  // Penalize unrelated clickbait/compilations
  if (/(reaction|meme|funny|fail|prank|music mix|full movie)/i.test(t)) score -= 60;

  return score;
}

const FILTER_MODIFIERS: Record<string, string> = {
  beginner: 'beginner friendly tutorial',
  intermediate: 'intermediate proper form guide',
  advanced: 'advanced strict technique',
  home: 'at home workout form',
  gym: 'gym setup proper form',
  no_equipment: 'no equipment bodyweight',
  hypertrophy: 'muscle building hypertrophy form cues',
  fat_loss: 'fat loss cardio conditioning form',
  rehab: 'physiotherapist safe rehab form',
};

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractYouTubeId(rawUrl: string): string | undefined {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : undefined;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed') && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
        return parts[1];
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function extractGroundedLinks(steps: unknown): CitationItem[] {
  const seen = new Set<string>();
  const items: CitationItem[] = [];

  if (!Array.isArray(steps)) return items;
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as { type?: string; content?: unknown[] };
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (!block || typeof block !== 'object') continue;
      const b = block as { type?: string; annotations?: unknown[] };
      if (b.type !== 'text' || !Array.isArray(b.annotations)) continue;
      for (const ann of b.annotations) {
        if (!ann || typeof ann !== 'object') continue;
        const a = ann as { type?: string; url?: string; title?: string };
        if (a.type === 'url_citation' && typeof a.url === 'string' && isSafeHttpUrl(a.url)) {
          if (seen.has(a.url)) continue;
          seen.add(a.url);
          const ytId = extractYouTubeId(a.url);
          const hostLower = a.url.toLowerCase();
          const isVideo = Boolean(ytId) || hostLower.includes('youtube.com/watch') || hostLower.includes('youtu.be/');
          items.push({
            url: a.url,
            title: (typeof a.title === 'string' && a.title.trim()) || (isVideo ? 'Video Tutorial' : 'Reference Guide'),
            isVideo,
            youtubeId: ytId,
          });
        }
      }
    }
  }
  return items;
}

function buildMentorSystemInstruction(mode: string, userContext?: string): string {
  const modeGuidance: Record<string, string> = {
    coach:
      'Act as an encouraging, direct, evidence-based personal trainer, bodybuilding coach, and hypertrophy mentor. Give actionable, structured advice tailored to the user.',
    plan_review:
      'Act as a strict but supportive training supervisor. Audit the athlete’s current split, training frequency, weekly muscle volume, protein intake, streaks, pain/recovery flags, and deload needs. Spot gaps and propose concrete adjustments.',
    video_finder:
      'Act as a technique specialist. Use Google Search to locate real, high-quality YouTube form tutorial videos from reputable coaches (e.g., Jeff Nippard, Renaissance Periodization, Squat University, Alan Thrall, Athlean-X, Jeremy Ethier). Explain the 3–4 most critical form cues concisely.',
    nutrition_advice:
      'Act as a sports nutrition coach focused on muscle retention, hypertrophy, protein distribution, fiber, hydration, and realistic meal choices matching the athlete’s diet preference.',
    form_check:
      'Act as a live gym floor mentor supervising the current exercise. Give concise, immediate form cues, breathing rhythm, warm-up reminders, and safety tips. If pain is reported, prioritize reducing load or swapping exercises safely.',
  };

  const base = [
    'You are Coach Gemini inside the Muscle Mania fitness & bodybuilding app.',
    modeGuidance[mode] || modeGuidance.coach,
    'Safety rules: Never diagnose medical conditions or injuries. If the user reports sharp pain, dizziness, or injury, advise stopping the aggravating movement, reducing load, and consulting a qualified healthcare professional.',
    'When recommending exercises, techniques, or stretching/mobility routines, proactively use Google Search to include real, verified YouTube video links when helpful.',
    'Never invent fake URLs. Only cite links returned by search grounding.',
    'Formatting rules: Keep answers crisp, scannable, and mobile-friendly with short headings and concise bullet points (aim for under 300 words unless asked for a detailed plan). Avoid fluff and motivational clichés.',
  ];

  if (userContext && userContext.trim()) {
    base.push(`\nAthlete Context (local app data shared by user):\n${userContext.slice(0, 2200)}`);
  }

  return base.join('\n');
}

function handleApiError(res: Response, err: unknown) {
  const status =
    typeof (err as { status?: number })?.status === 'number'
      ? (err as { status: number }).status
      : 500;
  const msg = err instanceof Error ? err.message : 'Unexpected server error.';

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Gemini API key is not configured yet. Please check Settings > Secrets.',
    });
    return;
  }
  if (status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    res.status(403).json({
      error: 'Unable to authenticate with Gemini. Please verify your API key in Settings > Secrets.',
    });
    return;
  }
  if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    res.status(429).json({
      error: 'Rate limit reached for Coach Gemini. Please wait a moment and try again.',
    });
    return;
  }
  res.status(status >= 400 && status < 600 ? status : 500).json({
    error: msg,
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      model: MODEL_NAME,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      rateLimitPerMinute: RATE_LIMIT_MAX_REQ,
      endpoints: [
        '/api/health',
        '/api/gemini-trainer/ping',
        '/api/gemini-trainer/plan',
        '/api/gemini-trainer/report',
        '/api/gemini-trainer/exercise-coach',
        '/api/gemini-trainer/nutrition',
        '/api/adaptive/coach',
        '/api/mentor/chat',
        '/api/mentor/videos',
        '/api/videos/search',
        '/api/releases/latest',
        '/api/releases/apk',
        '/api/motivation/generate',
        '/api/transformation/analyze',
      ],
    });
  });

  // Live Gemini connectivity test endpoint (measures actual upstream response time)
  app.post('/api/gemini-trainer/ping', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        ok: false,
        code: 'KEY_MISSING',
        model: MODEL_NAME,
        error: 'Gemini API key is not configured yet. Please check Settings > Secrets.',
      });
      return;
    }
    const startedAt = Date.now();
    try {
      const interaction = await callWithRetry(
        () =>
          ai.interactions.create({
            model: MODEL_NAME,
            input: 'Reply with the single word: OK',
            generation_config: { thinking_level: 'minimal' },
            store: false,
          }),
        1,
        12_000
      );
      const latencyMs = Date.now() - startedAt;
      res.json({
        ok: true,
        model: MODEL_NAME,
        latencyMs,
        reply: (interaction.output_text || '').trim().slice(0, 32),
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Structured JSON Nutrition Adjustment Advisor (safe floors + Nepali budget staples)
  app.post('/api/gemini-trainer/nutrition', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Please check Settings > Secrets.',
        code: 'KEY_MISSING',
      });
      return;
    }

    const body = (req.body || {}) as {
      athleteProfile?: unknown;
      targets?: unknown;
      recentIntakeSummary?: unknown;
      dietPreference?: unknown;
      budgetTier?: unknown;
    };

    const profileJson = JSON.stringify(body.athleteProfile || {}).slice(0, 1200);
    const targetsJson = JSON.stringify(body.targets || {}).slice(0, 600);
    const intakeJson = JSON.stringify(body.recentIntakeSummary || {}).slice(0, 1600);
    const dietPref = typeof body.dietPreference === 'string' ? body.dietPreference.slice(0, 40) : 'balanced';
    const budgetTier = typeof body.budgetTier === 'string' ? body.budgetTier.slice(0, 30) : 'moderate';

    try {
      const interaction = await callWithRetry(() =>
        ai.interactions.create({
          model: MODEL_NAME,
          input: [
            'Analyze this athlete’s nutrition targets and recorded intake, then suggest safe, realistic meal adjustments.',
            `Diet preference: ${dietPref} · Budget tier: ${budgetTier}`,
            `Athlete Profile: ${profileJson}`,
            `Estimated Targets: ${targetsJson}`,
            `Recent Recorded Intake: ${intakeJson}`,
            'Rules:',
            '- NEVER recommend extreme calorie deficits (minimum 1500 kcal male / 1200 kcal female, max ~25% deficit) or unsafe water overconsumption.',
            '- Include affordable everyday foods (including Nepali staples like dal, bhat, tarkari, chana, rajma, soya chunks/bhatmas, roti, eggs, fruit where appropriate for the diet preference).',
            '- Do NOT fabricate logged intake; note when logs are missing or sparse.',
          ].join('\n'),
          system_instruction:
            'You are a practical sports nutrition coach inside Muscle Mania. Return strictly valid JSON matching the requested schema. Prioritize sustainability, protein distribution, fiber, and safe hydration.',
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                summary: { type: 'string' },
                calorieAdjustmentNote: { type: 'string' },
                proteinGuidance: { type: 'string' },
                hydrationGuidance: { type: 'string' },
                suggestedMeals: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      slot: { type: 'string' },
                      meal: { type: 'string' },
                      why: { type: 'string' },
                    },
                    required: ['slot', 'meal', 'why'],
                  },
                },
                safetyNote: { type: 'string' },
              },
              required: ['summary', 'calorieAdjustmentNote', 'proteinGuidance', 'hydrationGuidance', 'suggestedMeals', 'safetyNote'],
            },
          },
          store: false,
        })
      );

      const parsed = safeParseJson<{
        summary: string;
        calorieAdjustmentNote: string;
        proteinGuidance: string;
        hydrationGuidance: string;
        suggestedMeals: { slot: string; meal: string; why: string }[];
        safetyNote: string;
      }>(interaction.output_text);

      if (!parsed) {
        res.status(502).json({ error: 'Gemini returned an unexpected nutrition format. Please try again.', code: 'INVALID_JSON' });
        return;
      }

      res.json({
        model: MODEL_NAME,
        generatedAt: new Date().toISOString(),
        advice: {
          summary: String(parsed.summary || '').slice(0, 450),
          calorieAdjustmentNote: String(parsed.calorieAdjustmentNote || '').slice(0, 350),
          proteinGuidance: String(parsed.proteinGuidance || '').slice(0, 350),
          hydrationGuidance: String(parsed.hydrationGuidance || '').slice(0, 300),
          suggestedMeals: Array.isArray(parsed.suggestedMeals)
            ? parsed.suggestedMeals.slice(0, 6).map((m) => ({
                slot: String(m.slot || 'Meal').slice(0, 30),
                meal: String(m.meal || '').slice(0, 180),
                why: String(m.why || '').slice(0, 200),
              }))
            : [],
          safetyNote: String(parsed.safetyNote || '').slice(0, 280),
        },
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Mentor coaching & supervision chat with Google Search video grounding
  app.post('/api/mentor/chat', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Please check Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      messages?: unknown;
      mode?: unknown;
      userContext?: unknown;
    };

    const mode = typeof body.mode === 'string' ? body.mode : 'coach';
    const userContext = typeof body.userContext === 'string' ? body.userContext : '';
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];

    const sanitized: IncomingMessage[] = rawMessages
      .filter((m): m is { role: string; text: string } => {
        return (
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as { role?: string }).role === 'user' || (m as { role?: string }).role === 'assistant') &&
          typeof (m as { text?: string }).text === 'string' &&
          (m as { text: string }).text.trim().length > 0
        );
      })
      .slice(-12)
      .map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        text: m.text.trim().slice(0, 1500),
      }));

    if (sanitized.length === 0 || sanitized[sanitized.length - 1].role !== 'user') {
      res.status(400).json({ error: 'Please enter a message for Coach Gemini.' });
      return;
    }

    try {
      // Build stateless multi-turn transcript prompt
      const historyLines =
        sanitized.length > 1
          ? [
              'Recent conversation:',
              ...sanitized.slice(0, -1).map((m) => `${m.role === 'user' ? 'Athlete' : 'Coach Gemini'}: ${m.text}`),
              '',
            ].join('\n')
          : '';
      const latestPrompt = sanitized[sanitized.length - 1].text;
      const combinedInput = historyLines ? `${historyLines}Athlete's latest message: ${latestPrompt}` : latestPrompt;

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: combinedInput,
        system_instruction: buildMentorSystemInstruction(mode, userContext),
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const reply = interaction.output_text?.trim() || 'I could not generate advice for that request. Please try rephrasing.';
      const links = extractGroundedLinks(interaction.steps);
      const videos = links.filter((l) => l.isVideo).slice(0, 6);
      const sources = links.filter((l) => !l.isVideo).slice(0, 6);

      res.json({ reply, videos, sources });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Dedicated exercise / topic video tutorial finder using Google Search grounding
  app.post('/api/mentor/videos', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Please check Settings > Secrets.',
      });
      return;
    }

    const body = req.body as { topic?: unknown; muscle?: unknown; equipment?: unknown };
    const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 120) : '';
    const muscle = typeof body.muscle === 'string' ? body.muscle.trim().slice(0, 60) : '';
    const equipment = typeof body.equipment === 'string' ? body.equipment.trim().slice(0, 60) : '';

    if (!topic) {
      res.status(400).json({ error: 'Exercise or topic name is required.' });
      return;
    }

    try {
      const prompt = [
        `Search YouTube for the best proper-form tutorial videos for "${topic}"${muscle ? ` targeting ${muscle}` : ''}${equipment ? ` using ${equipment}` : ''}.`,
        'Return a brief coaching summary (3 concise bullet points covering setup, execution cue, and common mistake to avoid) citing the real tutorial videos found.',
      ].join(' ');

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: prompt,
        system_instruction:
          'You are Coach Gemini, a bodybuilding technique mentor. Use Google Search to locate real YouTube tutorial videos from reputable strength and hypertrophy coaches. Keep the summary concise and do not fabricate URLs.',
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const summary = interaction.output_text?.trim() || '';
      const links = extractGroundedLinks(interaction.steps);
      const videos = links.filter((l) => l.isVideo).slice(0, 6);
      const sources = links.filter((l) => !l.isVideo).slice(0, 4);

      res.json({ summary, videos, sources });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Smart exact-match workout video search (YouTube Data API v3 -> Gemini grounded -> YouTube search fallback)
  app.post('/api/videos/search', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    const body = req.body as {
      exerciseName?: unknown;
      muscleGroup?: unknown;
      equipment?: unknown;
      variation?: unknown;
      difficulty?: unknown;
      filter?: unknown;
    };

    const exerciseName = typeof body.exerciseName === 'string' ? body.exerciseName.trim().slice(0, 120) : '';
    const muscleGroup = typeof body.muscleGroup === 'string' ? body.muscleGroup.trim().slice(0, 60) : '';
    const equipment = typeof body.equipment === 'string' ? body.equipment.trim().slice(0, 60) : '';
    const variation = typeof body.variation === 'string' ? body.variation.trim().slice(0, 80) : '';
    const difficulty = typeof body.difficulty === 'string' ? body.difficulty.trim().slice(0, 30) : 'beginner';
    const filter = typeof body.filter === 'string' ? body.filter.trim().slice(0, 30) : '';

    if (!exerciseName) {
      res.status(400).json({ error: 'Exercise name is required.' });
      return;
    }

    const filterClause = filter && FILTER_MODIFIERS[filter] ? FILTER_MODIFIERS[filter] : '';
    const displaySubject =
      variation && !exerciseName.toLowerCase().includes(variation.toLowerCase())
        ? `${exerciseName} ${variation}`
        : exerciseName;

    const query = [
      `How to perform a proper ${displaySubject}`,
      equipment && equipment.toLowerCase() !== 'none' ? equipment : '',
      filterClause || `${difficulty} tutorial`,
      'correct form common mistakes',
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    const fallbackSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    const cacheKey = `${displaySubject.toLowerCase()}|${equipment.toLowerCase()}|${difficulty.toLowerCase()}|${filter.toLowerCase()}`;

    const cached = VIDEO_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({
        query: cached.query,
        sourceUsed: cached.sourceUsed,
        fallbackSearchUrl: cached.fallbackSearchUrl,
        videos: cached.videos,
        summary: cached.summary,
        cached: true,
      });
      return;
    }

    const saveCache = (payload: Omit<CachedVideoPayload, 'expiresAt'>) => {
      if (VIDEO_CACHE.size >= 200) {
        const oldestKey = VIDEO_CACHE.keys().next().value;
        if (oldestKey) VIDEO_CACHE.delete(oldestKey);
      }
      VIDEO_CACHE.set(cacheKey, { ...payload, expiresAt: Date.now() + VIDEO_CACHE_TTL_MS });
    };

    // 1. Primary: Official YouTube Data API v3 when YOUTUBE_API_KEY is configured
    const ytKey = process.env.YOUTUBE_API_KEY?.trim();
    if (ytKey) {
      try {
        const searchParams = new URLSearchParams({
          part: 'snippet',
          q: query,
          type: 'video',
          videoEmbeddable: 'true',
          safeSearch: 'strict',
          relevanceLanguage: 'en',
          maxResults: '10',
          key: ytKey,
        });
        const ytRes = await fetch(`https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`, {
          signal: AbortSignal.timeout(8000),
        });
        if (ytRes.ok) {
          const ytData = (await ytRes.json()) as {
            items?: {
              id?: { videoId?: string };
              snippet?: {
                title?: string;
                channelTitle?: string;
                thumbnails?: { medium?: { url?: string }; high?: { url?: string } };
              };
            }[];
          };
          const rawItems = (ytData.items || []).filter(
            (it) => it.id?.videoId && /^[a-zA-Z0-9_-]{11}$/.test(it.id.videoId)
          );
          const ids = rawItems.map((it) => it.id!.videoId!).join(',');

          const detailsMap = new Map<string, { durationSec?: number; embeddable: boolean }>();
          if (ids) {
            const detParams = new URLSearchParams({
              part: 'contentDetails,status',
              id: ids,
              key: ytKey,
            });
            const detRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?${detParams.toString()}`, {
              signal: AbortSignal.timeout(8000),
            });
            if (detRes.ok) {
              const detJson = (await detRes.json()) as {
                items?: {
                  id?: string;
                  contentDetails?: { duration?: string };
                  status?: { embeddable?: boolean; privacyStatus?: string };
                }[];
              };
              for (const d of detJson.items || []) {
                if (!d.id) continue;
                detailsMap.set(d.id, {
                  durationSec: parseIsoDurationToSec(d.contentDetails?.duration),
                  embeddable: d.status?.embeddable !== false && d.status?.privacyStatus !== 'private',
                });
              }
            }
          }

          const ranked: VideoSearchResult[] = rawItems
            .map((it): VideoSearchResult | null => {
              const vidId = it.id!.videoId!;
              const det = detailsMap.get(vidId);
              if (det && !det.embeddable) return null;
              const title = it.snippet?.title || `${displaySubject} Tutorial`;
              const channelTitle = it.snippet?.channelTitle || 'Fitness Trainer';
              const thumb = it.snippet?.thumbnails?.medium?.url || it.snippet?.thumbnails?.high?.url;
              return {
                youtubeId: vidId,
                title,
                channelTitle,
                url: `https://www.youtube.com/watch?v=${vidId}`,
                ...(thumb && isSafeHttpUrl(thumb) ? { thumbnailUrl: thumb } : {}),
                ...(det?.durationSec ? { durationSec: det.durationSec } : {}),
                ...(det?.durationSec ? { durationLabel: formatSecDuration(det.durationSec) } : {}),
                source: 'youtube_api',
                isTrustedChannel: isTrustedFitnessChannel(channelTitle),
                accuracyScore: scoreVideoMatch(title, channelTitle, exerciseName, variation),
              };
            })
            .filter((v): v is VideoSearchResult => v !== null && v.accuracyScore > -10)
            .sort((a, b) => b.accuracyScore - a.accuracyScore)
            .slice(0, 6);

          if (ranked.length > 0) {
            const payload: Omit<CachedVideoPayload, 'expiresAt'> = {
              query,
              sourceUsed: 'youtube_api',
              fallbackSearchUrl,
              videos: ranked,
            };
            saveCache(payload);
            res.json({ ...payload, cached: false });
            return;
          }
        }
      } catch {
        // Fall through cleanly to Gemini grounded search
      }
    }

    // 2. Secondary: Server-side Gemini Google Search Grounding (real YouTube URLs only, zero fabrication)
    if (process.env.GEMINI_API_KEY) {
      try {
        const prompt = [
          `Find exact YouTube demonstration and proper-form tutorial videos specifically for "${displaySubject}"`,
          muscleGroup ? `(target muscle: ${muscleGroup})` : '',
          equipment ? `(equipment: ${equipment})` : '',
          filterClause ? `(filter: ${filterClause})` : `(level: ${difficulty})`,
          'Prioritize certified fitness trainers, physiotherapists, and reputable channels (e.g., Squat University, Jeff Nippard, Calisthenicmovement, Renaissance Periodization, Athlean-X, FitnessFAQs, Bob & Brad, Alan Thrall).',
          'Do NOT return a different exercise variation as the primary result.',
          'Provide 2 concise bullet points summarizing key posture/form cues to check while watching.',
        ]
          .filter(Boolean)
          .join(' ');

        const interaction = await ai.interactions.create({
          model: MODEL_NAME,
          input: prompt,
          system_instruction:
            'You are a biomechanics video curator. Use Google Search to find real, verified YouTube video links for the exact requested exercise variation. Never invent or guess video IDs or URLs.',
          tools: [{ type: 'google_search' }],
          store: false,
        });

        const summary = interaction.output_text?.trim() || '';
        const links = extractGroundedLinks(interaction.steps);
        const videos: VideoSearchResult[] = links
          .filter((l) => l.isVideo && l.youtubeId && /^[a-zA-Z0-9_-]{11}$/.test(l.youtubeId))
          .map((l) => ({
            youtubeId: l.youtubeId!,
            title: l.title,
            channelTitle: 'YouTube Fitness Tutorial',
            url: `https://www.youtube.com/watch?v=${l.youtubeId!}`,
            source: 'gemini_grounded' as const,
            isTrustedChannel: isTrustedFitnessChannel(l.title),
            accuracyScore: scoreVideoMatch(l.title, l.title, exerciseName, variation),
          }))
          .filter((v) => v.accuracyScore > -20)
          .sort((a, b) => b.accuracyScore - a.accuracyScore)
          .slice(0, 6);

        const payload: Omit<CachedVideoPayload, 'expiresAt'> = {
          query,
          sourceUsed: videos.length > 0 ? 'gemini_grounded' : 'fallback_only',
          fallbackSearchUrl,
          videos,
          summary,
        };
        saveCache(payload);
        res.json({ ...payload, cached: false });
        return;
      } catch {
        // Fall through cleanly to fallback search link
      }
    }

    // 3. Always-safe fallback: accurate YouTube search link (never fake videos/thumbnails)
    res.json({
      query,
      sourceUsed: 'fallback_only',
      fallbackSearchUrl,
      videos: [],
      summary: '',
      cached: false,
    });
  });

  // Structured JSON Workout Plan Generator (GEMINI TRAINER)
  app.post('/api/gemini-trainer/plan', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Please check Settings > Secrets.',
        code: 'KEY_MISSING',
      });
      return;
    }

    const body = (req.body || {}) as {
      athleteProfile?: unknown;
      catalog?: unknown;
      recoverySummary?: unknown;
      recentHistory?: unknown;
      missedSessions?: unknown;
      userGoalNote?: unknown;
    };

    const rawCatalog = Array.isArray(body.catalog) ? body.catalog : [];
    const allowedIds = new Set<string>();
    const compactCatalog = rawCatalog
      .slice(0, 60)
      .filter((item): item is { id: string; name: string; primaryMuscle: string; equipment: string; difficulty: string } => {
        return Boolean(item) && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string';
      })
      .map((item) => {
        allowedIds.add(item.id);
        return {
          id: String(item.id).slice(0, 60),
          name: String(item.name || '').slice(0, 80),
          primaryMuscle: String(item.primaryMuscle || '').slice(0, 40),
          equipment: String(item.equipment || '').slice(0, 40),
          difficulty: String(item.difficulty || 'beginner').slice(0, 20),
        };
      });

    if (compactCatalog.length === 0) {
      res.status(400).json({ error: 'Exercise catalog is required to generate a safe plan.' });
      return;
    }

    const athleteProfileJson = JSON.stringify(body.athleteProfile || {}).slice(0, 1500);
    const recoveryJson = JSON.stringify(body.recoverySummary || []).slice(0, 2200);
    const historyJson = JSON.stringify(body.recentHistory || []).slice(0, 3200);
    const missedJson = JSON.stringify(body.missedSessions || []).slice(0, 800);
    const goalNote = typeof body.userGoalNote === 'string' ? body.userGoalNote.trim().slice(0, 300) : '';

    try {
      const prompt = [
        'Generate today’s personalized adaptive workout recommendation using ONLY the exercise IDs from the provided Exercise Catalog.',
        `Athlete Anonymized Profile: ${athleteProfileJson}`,
        `Muscle Recovery Estimates (not medical measurements): ${recoveryJson}`,
        `Recent Recorded Exercise Performance: ${historyJson}`,
        `Missed Sessions Context: ${missedJson}`,
        goalNote ? `Trainee Request: ${goalNote}` : '',
        `Exercise Catalog: ${JSON.stringify(compactCatalog)}`,
        'Rules:',
        '- Return 4 to 6 balanced exercises ordered compounds first, then accessories/core.',
        '- Choose realistic starting weights based ONLY on recorded history or conservative beginner baselines (0 for bodyweight).',
        '- Never increase weight when painReported is true, techniqueClean is false, or recovery is poor/NEEDS RECOVERY.',
        '- NEVER increase workout intensity or volume simply to burn more calories.',
        '- Explain WHY each exercise and weight was chosen in concise plain English.',
        '- Include warm-up steps, cooldown steps, and rescheduleAdvice if missed sessions exist.',
        '- Never invent official Army or Police pass standards.',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await callWithRetry(() =>
        ai.interactions.create({
          model: MODEL_NAME,
          input: prompt,
          system_instruction:
            'You are GEMINI TRAINER, an evidence-based, safety-first personal fitness trainer inside Muscle Mania. Return strictly valid JSON matching the requested schema. Never diagnose medical issues or advise training through sharp pain.',
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string', description: 'Short session title, e.g. Upper Push & Lats.' },
                focusLabel: { type: 'string', description: 'Target muscle focus label.' },
                estimatedMinutes: { type: 'integer', description: 'Estimated session duration in minutes.' },
                coachRationale: { type: 'string', description: 'Why these muscles and intensity fit today.' },
                isSignificantChange: { type: 'boolean', description: 'True if volume, split, or intensity shifts substantially from recent routine.' },
                rescheduleAdvice: { type: 'string', description: 'How to handle any missed sessions safely, or empty string.' },
                warmup: { type: 'array', items: { type: 'string' }, description: '2 to 4 concise warm-up cues.' },
                cooldown: { type: 'array', items: { type: 'string' }, description: '2 to 3 concise cooldown/mobility cues.' },
                safetyNotice: { type: 'string', description: 'Safety guidance if fatigue/pain exists, else empty string.' },
                exercises: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      exerciseId: { type: 'string', description: 'Exact ID from provided Exercise Catalog.' },
                      sets: { type: 'integer' },
                      repRange: { type: 'string', description: 'e.g. 8-12' },
                      recommendedWeightKg: { type: 'number', description: '0 for bodyweight.' },
                      restSec: { type: 'integer' },
                      progressionStatus: {
                        type: 'string',
                        enum: ['increase_weight', 'increase_reps', 'hold', 'deload', 'baseline'],
                      },
                      reason: { type: 'string', description: 'Concise evidence-based reason.' },
                      alternativeId: { type: 'string', description: 'Optional alternative exercise ID from catalog.' },
                    },
                    required: ['exerciseId', 'sets', 'repRange', 'recommendedWeightKg', 'restSec', 'progressionStatus', 'reason'],
                  },
                },
              },
              required: ['title', 'focusLabel', 'estimatedMinutes', 'coachRationale', 'isSignificantChange', 'warmup', 'cooldown', 'exercises'],
            },
          },
          store: false,
        })
      );

      const parsed = safeParseJson<{
        title: string;
        focusLabel: string;
        estimatedMinutes: number;
        coachRationale: string;
        isSignificantChange: boolean;
        rescheduleAdvice?: string;
        warmup: string[];
        cooldown: string[];
        safetyNotice?: string;
        exercises: {
          exerciseId: string;
          sets: number;
          repRange: string;
          recommendedWeightKg: number;
          restSec: number;
          progressionStatus: 'increase_weight' | 'increase_reps' | 'hold' | 'deload' | 'baseline';
          reason: string;
          alternativeId?: string;
        }[];
      }>(interaction.output_text);

      if (!parsed || !Array.isArray(parsed.exercises)) {
        res.status(502).json({
          error: 'Gemini returned an unexpected format. Please try again.',
          code: 'INVALID_JSON',
        });
        return;
      }

      // Strictly filter to known catalog exercise IDs and clamp safe ranges
      const validExercises = parsed.exercises
        .filter((e) => e && allowedIds.has(e.exerciseId))
        .slice(0, 8)
        .map((e) => ({
          exerciseId: e.exerciseId,
          sets: Math.min(6, Math.max(1, Math.round(Number(e.sets) || 3))),
          repRange: typeof e.repRange === 'string' && /^\d+\s*-\s*\d+$/.test(e.repRange.trim())
            ? e.repRange.replace(/\s+/g, '')
            : '8-12',
          recommendedWeightKg: Math.max(0, Math.min(400, Math.round((Number(e.recommendedWeightKg) || 0) * 2) / 2)),
          restSec: Math.min(300, Math.max(30, Math.round(Number(e.restSec) || 90))),
          progressionStatus: ['increase_weight', 'increase_reps', 'hold', 'deload', 'baseline'].includes(e.progressionStatus)
            ? e.progressionStatus
            : 'baseline',
          reason: String(e.reason || '').slice(0, 260),
          alternativeId: e.alternativeId && allowedIds.has(e.alternativeId) ? e.alternativeId : undefined,
        }));

      if (validExercises.length === 0) {
        res.status(502).json({
          error: 'Gemini did not match any available catalog exercises. Please try again.',
          code: 'NO_VALID_EXERCISES',
        });
        return;
      }

      res.json({
        model: MODEL_NAME,
        generatedAt: new Date().toISOString(),
        recommendation: {
          title: String(parsed.title || 'Gemini Adaptive Session').slice(0, 90),
          focusLabel: String(parsed.focusLabel || 'Full Body Balance').slice(0, 80),
          estimatedMinutes: Math.min(120, Math.max(15, Math.round(Number(parsed.estimatedMinutes) || 45))),
          coachRationale: String(parsed.coachRationale || '').slice(0, 600),
          isSignificantChange: Boolean(parsed.isSignificantChange),
          rescheduleAdvice: typeof parsed.rescheduleAdvice === 'string' ? parsed.rescheduleAdvice.slice(0, 300) : '',
          warmup: Array.isArray(parsed.warmup) ? parsed.warmup.slice(0, 5).map((s) => String(s).slice(0, 140)) : [],
          cooldown: Array.isArray(parsed.cooldown) ? parsed.cooldown.slice(0, 4).map((s) => String(s).slice(0, 140)) : [],
          safetyNotice: typeof parsed.safetyNotice === 'string' ? parsed.safetyNotice.slice(0, 300) : '',
          exercises: validExercises,
        },
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Exercise-Wise AI Progression Coach (GEMINI TRAINER)
  app.post('/api/gemini-trainer/exercise-coach', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Please check Settings > Secrets.',
        code: 'KEY_MISSING',
      });
      return;
    }

    const body = (req.body || {}) as {
      exerciseName?: string;
      primaryMuscles?: unknown;
      secondaryMuscles?: unknown;
      weeklyReport?: {
        painReportedRecently?: boolean;
        techniqueUncleanRecently?: boolean;
        recoveryStatus?: string;
        currentWeekTopWeightKg?: number;
        safetyHoldActive?: boolean;
      };
      strengthSummary?: unknown;
      sizeSummary?: unknown;
      photosCount?: number;
    };

    const exerciseName = String(body.exerciseName || 'Exercise').slice(0, 100);
    const primaryList = Array.isArray(body.primaryMuscles)
      ? body.primaryMuscles.slice(0, 8).map((s) => String(s).slice(0, 60))
      : [];
    const secondaryList = Array.isArray(body.secondaryMuscles)
      ? body.secondaryMuscles.slice(0, 8).map((s) => String(s).slice(0, 60))
      : [];
    const weekly = body.weeklyReport || {};
    const mustHold = Boolean(
      weekly.safetyHoldActive ||
        weekly.painReportedRecently ||
        weekly.techniqueUncleanRecently ||
        weekly.recoveryStatus === 'NEEDS RECOVERY'
    );
    const safeCurrentLoad = Number(weekly.currentWeekTopWeightKg) || 0;
    const strengthJson = JSON.stringify(body.strengthSummary || {}).slice(0, 1200);
    const sizeJson = JSON.stringify(body.sizeSummary || {}).slice(0, 800);
    const photosCount = Math.max(0, Math.min(500, Math.round(Number(body.photosCount) || 0)));

    try {
      const interaction = await callWithRetry(() =>
        ai.interactions.create({
          model: MODEL_NAME,
          input: [
            `Analyze real recorded progression for "${exerciseName}".`,
            `Primary muscles: ${primaryList.join(', ') || 'General'}. Secondary muscles: ${secondaryList.join(', ') || 'None'}.`,
            `Strength summary (measured weight/volume, formula e1RM): ${strengthJson}`,
            `Muscle size tape measurements (completely independent of weight lifted): ${sizeJson}`,
            `Logged progress photos count: ${photosCount}`,
            `Safety hold required: ${mustHold ? 'YES — DO NOT recommend increasing weight' : 'NO'}. Recovery status: ${String(weekly.recoveryStatus || 'READY').slice(0, 30)}.`,
            'Scientific rules: Never fabricate activation percentages, never assume muscle growth from lifted weight alone, clearly distinguish actual measured data from AI estimates, never claim curls only create shape or presses only create size.',
          ].join('\n'),
          system_instruction:
            'You are Muscle Mania Exercise-Wise AI Coach. Return strictly valid JSON matching the schema. When safety hold is YES, progressionAction must be hold, deload, or technique_focus and nextWeightKg must not exceed currentWeekTopWeightKg.',
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                summary: { type: 'string' },
                actualChangesObserved: { type: 'string' },
                developingMusclesNote: { type: 'string' },
                nextWeightKg: { type: 'number' },
                nextReps: { type: 'string' },
                nextSets: { type: 'integer' },
                progressionAction: {
                  type: 'string',
                  enum: ['increase_weight', 'increase_reps', 'hold', 'deload', 'technique_focus'],
                },
                recoveryAdjustment: { type: 'string' },
                techniqueReminders: { type: 'array', items: { type: 'string' } },
                distinctionNote: { type: 'string' },
              },
              required: [
                'summary',
                'actualChangesObserved',
                'developingMusclesNote',
                'nextWeightKg',
                'nextReps',
                'nextSets',
                'progressionAction',
                'recoveryAdjustment',
                'techniqueReminders',
                'distinctionNote',
              ],
            },
          },
          store: false,
        })
      );

      const parsed = safeParseJson<{
        summary: string;
        actualChangesObserved: string;
        developingMusclesNote: string;
        nextWeightKg: number;
        nextReps: string;
        nextSets: number;
        progressionAction: 'increase_weight' | 'increase_reps' | 'hold' | 'deload' | 'technique_focus';
        recoveryAdjustment: string;
        techniqueReminders: string[];
        distinctionNote: string;
      }>(interaction.output_text);

      if (!parsed) {
        res.status(502).json({
          error: 'Gemini returned an unexpected coach format. Please try again.',
          code: 'INVALID_JSON',
        });
        return;
      }

      // Server-side safety enforcement: NEVER allow weight increase during safety hold
      const rawNextWeight = Number(parsed.nextWeightKg);
      const safeWeight = Number.isFinite(rawNextWeight) ? Math.max(0, Math.min(500, rawNextWeight)) : safeCurrentLoad;
      const enforcedWeight = mustHold && safeWeight > safeCurrentLoad ? safeCurrentLoad : safeWeight;
      const enforcedAction =
        mustHold && parsed.progressionAction === 'increase_weight' ? 'hold' : parsed.progressionAction;

      res.json({
        recommendation: {
          source: 'gemini',
          model: MODEL_NAME,
          generatedAt: new Date().toISOString(),
          summary: String(parsed.summary || '').slice(0, 420),
          actualChangesObserved: String(parsed.actualChangesObserved || '').slice(0, 420),
          developingMusclesNote: String(parsed.developingMusclesNote || '').slice(0, 420),
          nextWeightKg: Math.round(enforcedWeight * 2) / 2,
          nextReps: String(parsed.nextReps || '8-12').slice(0, 20),
          nextSets: Math.max(1, Math.min(10, Math.round(Number(parsed.nextSets) || 3))),
          progressionAction: enforcedAction,
          recoveryAdjustment: String(parsed.recoveryAdjustment || '').slice(0, 320),
          techniqueReminders: Array.isArray(parsed.techniqueReminders)
            ? parsed.techniqueReminders.slice(0, 4).map((s) => String(s).slice(0, 180))
            : [],
          distinctionNote: String(
            parsed.distinctionNote ||
              'Actual logged sets and tape measurements are separate from AI coaching estimates.'
          ).slice(0, 320),
        },
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Structured JSON Personal Training Report Analyzer (GEMINI TRAINER)
  app.post('/api/gemini-trainer/report', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Please check Settings > Secrets.',
        code: 'KEY_MISSING',
      });
      return;
    }

    const body = (req.body || {}) as {
      metricsSummary?: unknown;
      athleteProfile?: unknown;
    };

    const metricsJson = JSON.stringify(body.metricsSummary || {}).slice(0, 4500);
    const profileJson = JSON.stringify(body.athleteProfile || {}).slice(0, 1000);

    try {
      const interaction = await callWithRetry(() =>
        ai.interactions.create({
          model: MODEL_NAME,
          input: [
            'Analyze these REAL recorded fitness metrics and produce an honest, actionable personal training report.',
            'If data is sparse or zero workouts are recorded, explicitly state that instead of inventing trends or progress.',
            `Athlete Anonymized Profile: ${profileJson}`,
            `Recorded Metrics: ${metricsJson}`,
          ].join('\n'),
          system_instruction:
            'You are GEMINI TRAINER, an objective sports-science analyst inside Muscle Mania. Return strictly valid JSON matching the schema. Never fabricate progress, PRs, or medical diagnoses.',
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                dailySummary: { type: 'string' },
                weeklySummary: { type: 'string' },
                monthlySummary: { type: 'string' },
                strengthDevelopment: { type: 'string' },
                bodyWeightTrend: { type: 'string' },
                consistencyAssessment: { type: 'string' },
                recommendedImprovements: { type: 'array', items: { type: 'string' } },
                safetyAndRecoveryNotes: { type: 'string' },
              },
              required: [
                'dailySummary',
                'weeklySummary',
                'monthlySummary',
                'strengthDevelopment',
                'bodyWeightTrend',
                'consistencyAssessment',
                'recommendedImprovements',
                'safetyAndRecoveryNotes',
              ],
            },
          },
          store: false,
        })
      );

      const parsed = safeParseJson<{
        dailySummary: string;
        weeklySummary: string;
        monthlySummary: string;
        strengthDevelopment: string;
        bodyWeightTrend: string;
        consistencyAssessment: string;
        recommendedImprovements: string[];
        safetyAndRecoveryNotes: string;
      }>(interaction.output_text);

      if (!parsed) {
        res.status(502).json({
          error: 'Gemini returned an unexpected report format. Please try again.',
          code: 'INVALID_JSON',
        });
        return;
      }

      res.json({
        model: MODEL_NAME,
        generatedAt: new Date().toISOString(),
        report: {
          dailySummary: String(parsed.dailySummary || '').slice(0, 400),
          weeklySummary: String(parsed.weeklySummary || '').slice(0, 500),
          monthlySummary: String(parsed.monthlySummary || '').slice(0, 500),
          strengthDevelopment: String(parsed.strengthDevelopment || '').slice(0, 450),
          bodyWeightTrend: String(parsed.bodyWeightTrend || '').slice(0, 350),
          consistencyAssessment: String(parsed.consistencyAssessment || '').slice(0, 350),
          recommendedImprovements: Array.isArray(parsed.recommendedImprovements)
            ? parsed.recommendedImprovements.slice(0, 5).map((s) => String(s).slice(0, 220))
            : [],
          safetyAndRecoveryNotes: String(parsed.safetyAndRecoveryNotes || '').slice(0, 400),
        },
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Body Garage AI Adaptive Personal Trainer coaching route (honest errors + configurable model)
  app.post('/api/adaptive/coach', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;

    const body = (req.body || {}) as {
      question?: string;
      contextSummary?: string;
      conversationHistory?: unknown;
    };
    const question = typeof body.question === 'string' ? body.question.trim().slice(0, 1200) : '';
    const contextSummary = typeof body.contextSummary === 'string' ? body.contextSummary.slice(0, 4500) : '';
    const rawHistory = Array.isArray(body.conversationHistory) ? body.conversationHistory : [];

    if (!question) {
      res.status(400).json({ error: 'Question is required.', fallback: true });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        fallback: true,
        code: 'KEY_MISSING',
        error: 'Gemini API key is not configured yet. Please check Settings > Secrets.',
      });
      return;
    }

    const historyLines = rawHistory
      .slice(-8)
      .filter((m): m is { role: string; text: string } => Boolean(m) && typeof m === 'object' && typeof (m as { text?: unknown }).text === 'string')
      .map((m) => `${m.role === 'user' ? 'Trainee' : 'GEMINI TRAINER'}: ${m.text.trim().slice(0, 600)}`)
      .join('\n');

    try {
      const interaction = await callWithRetry(() =>
        ai.interactions.create({
          model: MODEL_NAME,
          input: [
            `Recorded Trainee Context (anonymized):\n${contextSummary}`,
            historyLines ? `Recent Chat:\n${historyLines}` : '',
            `Trainee Question:\n${question}`,
          ]
            .filter(Boolean)
            .join('\n\n'),
          system_instruction:
            'You are GEMINI TRAINER inside Muscle Mania — an evidence-based, safety-first personal trainer, progression manager, and fitness monitor. ' +
            'Rules: (1) ONLY reference facts present in the provided Recorded Trainee Context. NEVER pretend to learn from unrecorded workouts, measurements, or history. If data is sparse, explicitly state so. ' +
            '(2) Prioritize safety: NEVER recommend training through sharp pain, increasing workout intensity simply to burn more calories, or increasing load when pain, poor recovery, or sloppy form is logged. ' +
            '(3) Recommend exact starting weights from previous successful logs when asked (e.g., if previous weight was 5 kg, start at 5 kg). If user cannot complete target reps, advise maintaining weight and reducing reps with controlled form. ' +
            '(4) For Nepal Army / Nepal Police prep, NEVER invent official pass/fail recruitment standards. ' +
            '(5) Keep responses concise, encouraging, practical, and scannable with short bullet points (under 240 words).',
          generation_config: { thinking_level: 'low' },
          store: false,
        })
      );

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ fallback: true, error: 'Gemini returned an empty response.' });
        return;
      }

      res.json({
        reply,
        model: MODEL_NAME,
        source: 'gemini',
        fallback: false,
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // =========================================================================
  // CENTRALIZED OFFICIAL RELEASE SYSTEM (GitHub Releases + local manifest)
  // =========================================================================
  const OFFICIAL_GITHUB_REPO = process.env.GITHUB_RELEASE_REPO || 'ab123170-max/Body-garage-2.0';
  const OFFICIAL_APK_ASSET = 'BodyGarage-latest.apk';
  const OFFICIAL_RELEASE_PAGE = `https://github.com/${OFFICIAL_GITHUB_REPO}/releases/latest`;
  const OFFICIAL_APK_URL = `https://github.com/${OFFICIAL_GITHUB_REPO}/releases/latest/download/${OFFICIAL_APK_ASSET}`;
  const ALLOWED_APK_HOSTS = new Set([
    'github.com',
    'objects.githubusercontent.com',
    'release-assets.githubusercontent.com',
  ]);
  const RELEASE_CACHE_TTL_MS = 60_000;
  let releaseCache: { expiresAt: number; payload: Record<string, unknown> } | null = null;

  function readLocalManifest(): Record<string, unknown> {
    const candidates = [
      path.resolve(__dirname, 'public/version.json'),
      path.resolve(__dirname, 'dist/version.json'),
    ];
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        try {
          return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
        } catch {
          // try next candidate
        }
      }
    }
    return {
      appName: 'Muscle Mania',
      appId: 'com.bodygarage.app',
      version: '2.1.0',
      androidVersionCode: 210,
      schemaVersion: 11,
      releasedAt: new Date().toISOString(),
      apkDownloadUrl: OFFICIAL_APK_URL,
      releasePageUrl: OFFICIAL_RELEASE_PAGE,
      verified: false,
      releaseNotes: [],
    };
  }

  function isAllowedReleaseUrl(rawUrl: string): boolean {
    try {
      const u = new URL(rawUrl);
      return u.protocol === 'https:' && ALLOWED_APK_HOSTS.has(u.hostname.toLowerCase());
    } catch {
      return false;
    }
  }

  async function resolveLatestReleasePayload(): Promise<Record<string, unknown>> {
    if (releaseCache && releaseCache.expiresAt > Date.now()) {
      return releaseCache.payload;
    }

    const localManifest = readLocalManifest();
    const ghHeaders: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'body-garage-release-sync',
    };
    const ghToken = process.env.GITHUB_TOKEN?.trim();
    if (ghToken) {
      ghHeaders.Authorization = `Bearer ${ghToken}`;
    }

    try {
      const apiUrl = `https://api.github.com/repos/${OFFICIAL_GITHUB_REPO}/releases/latest`;
      const ghRes = await fetch(apiUrl, { headers: ghHeaders, signal: AbortSignal.timeout(6000) });
      if (ghRes.ok) {
        const rel = (await ghRes.json()) as {
          draft?: boolean;
          prerelease?: boolean;
          tag_name?: string;
          published_at?: string;
          html_url?: string;
          body?: string;
          assets?: { name?: string; browser_download_url?: string; size?: number }[];
        };

        if (!rel.draft && !rel.prerelease && Array.isArray(rel.assets)) {
          const apkAsset =
            rel.assets.find((a) => a.name === OFFICIAL_APK_ASSET) ||
            rel.assets.find((a) => typeof a.name === 'string' && a.name.endsWith('.apk'));
          const metaAsset = rel.assets.find((a) => a.name === 'latest-release.json');
          const shaAsset = rel.assets.find((a) => a.name === `${OFFICIAL_APK_ASSET}.sha256`);

          let remoteMeta: Record<string, unknown> | null = null;
          if (metaAsset?.browser_download_url && isAllowedReleaseUrl(metaAsset.browser_download_url)) {
            const metaRes = await fetch(metaAsset.browser_download_url, {
              signal: AbortSignal.timeout(5000),
            }).catch(() => null);
            if (metaRes?.ok) {
              remoteMeta = (await metaRes.json().catch(() => null)) as Record<string, unknown> | null;
            }
          }

          let sha256 = typeof remoteMeta?.apkSha256 === 'string' ? remoteMeta.apkSha256 : '';
          if (!sha256 && shaAsset?.browser_download_url && isAllowedReleaseUrl(shaAsset.browser_download_url)) {
            const shaRes = await fetch(shaAsset.browser_download_url, {
              signal: AbortSignal.timeout(5000),
            }).catch(() => null);
            if (shaRes?.ok) {
              const shaText = (await shaRes.text()).trim();
              const match = shaText.match(/\b([a-fA-F0-9]{64})\b/);
              if (match) sha256 = match[1].toLowerCase();
            }
          }

          const cleanTag = String(rel.tag_name || '').replace(/^v/i, '').trim();
          const apkUrl =
            apkAsset?.browser_download_url && isAllowedReleaseUrl(apkAsset.browser_download_url)
              ? apkAsset.browser_download_url
              : OFFICIAL_APK_URL;

          const notesFromMeta = Array.isArray(remoteMeta?.releaseNotes) ? remoteMeta!.releaseNotes : null;
          const payload: Record<string, unknown> = {
            ...localManifest,
            ...(remoteMeta || {}),
            appName: 'Muscle Mania',
            appTitle: 'MUSCLE MANIA',
            tagline: 'Train Hard. Build Muscle. Transform Yourself.',
            appId: 'com.bodygarage.app',
            version: typeof remoteMeta?.version === 'string' ? remoteMeta.version : cleanTag || localManifest.version,
            releasedAt:
              (typeof remoteMeta?.releasedAt === 'string' && remoteMeta.releasedAt) ||
              rel.published_at ||
              localManifest.releasedAt,
            apkAssetName: apkAsset?.name || OFFICIAL_APK_ASSET,
            apkDownloadUrl: apkUrl,
            apkChecksumUrl: `${OFFICIAL_APK_URL}.sha256`,
            releasePageUrl: rel.html_url || OFFICIAL_RELEASE_PAGE,
            apkSha256: sha256,
            apkSizeBytes: Number(apkAsset?.size || remoteMeta?.apkSizeBytes || 0),
            verified: Boolean(apkAsset),
            source: 'github_release',
            releaseNotes: notesFromMeta || localManifest.releaseNotes || [],
          };

          releaseCache = { expiresAt: Date.now() + RELEASE_CACHE_TTL_MS, payload };
          return payload;
        }
      }
    } catch {
      // Fall through cleanly to local manifest without inventing fake release data
    }

    const fallbackPayload: Record<string, unknown> = {
      ...localManifest,
      appId: 'com.bodygarage.app',
      apkDownloadUrl: OFFICIAL_APK_URL,
      apkChecksumUrl: `${OFFICIAL_APK_URL}.sha256`,
      releasePageUrl: OFFICIAL_RELEASE_PAGE,
      source: 'local_manifest',
      verified: Boolean(localManifest.verified && localManifest.apkSha256),
    };
    releaseCache = { expiresAt: Date.now() + 30_000, payload: fallbackPayload };
    return fallbackPayload;
  }

  app.get('/api/releases/latest', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    const payload = await resolveLatestReleasePayload();
    res.json(payload);
  });

  app.get('/api/releases/apk', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    const payload = await resolveLatestReleasePayload();
    const apkUrl = typeof payload.apkDownloadUrl === 'string' ? payload.apkDownloadUrl : '';

    if (!payload.verified || !apkUrl || !isAllowedReleaseUrl(apkUrl)) {
      res.status(404).json({
        error: 'No verified APK release is published yet on GitHub Releases. Run the official release workflow first.',
        releasePageUrl: OFFICIAL_RELEASE_PAGE,
      });
      return;
    }

    try {
      const upstream = await fetch(apkUrl, {
        redirect: 'follow',
        headers: { 'User-Agent': 'body-garage-apk-updater' },
        signal: AbortSignal.timeout(45_000),
      });

      if (!upstream.ok || !upstream.body) {
        res.status(502).json({
          error: `Unable to fetch verified APK from GitHub Releases (HTTP ${upstream.status}).`,
        });
        return;
      }

      if (upstream.url && !isAllowedReleaseUrl(upstream.url)) {
        res.status(403).json({
          error: 'Blocked unexpected redirect outside official GitHub release hosts.',
        });
        return;
      }

      const contentLen = upstream.headers.get('content-length');
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${OFFICIAL_APK_ASSET}"`);
      if (contentLen) res.setHeader('Content-Length', contentLen);
      if (typeof payload.apkSha256 === 'string' && payload.apkSha256) {
        res.setHeader('X-BodyGarage-SHA256', payload.apkSha256);
      }

      Readable.fromWeb(upstream.body as unknown as WebReadableStream).pipe(res);
    } catch {
      res.status(502).json({
        error: 'Failed to stream the verified APK from GitHub Releases. Please try again.',
      });
    }
  });

  // Optional AI Daily Mood Motivation & Accountability Delay Reminder (stateless, store: false)
  app.post('/api/motivation/generate', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Using offline local motivation.',
        code: 'KEY_MISSING',
      });
      return;
    }

    const body = (req.body || {}) as {
      mode?: unknown;
      mood?: unknown;
      category?: unknown;
      language?: unknown;
      athleteName?: unknown;
      fitnessGoal?: unknown;
      currentWeightKg?: unknown;
      targetWeightKg?: unknown;
      totalWorkouts?: unknown;
      streakDays?: unknown;
      delayStage?: unknown;
      delayMinutes?: unknown;
      previousMessages?: unknown;
    };

    const mode = body.mode === 'delay_reminder' ? 'delay_reminder' : 'morning';
    const mood = typeof body.mood === 'string' ? body.mood.slice(0, 32) : 'motivated';
    const category = typeof body.category === 'string' ? body.category.slice(0, 32) : 'discipline';
    const language = body.language === 'ne' ? 'Nepali (नेपाली script)' : 'English';
    const athleteName = typeof body.athleteName === 'string' ? body.athleteName.trim().slice(0, 40) : 'Champion';
    const fitnessGoal = typeof body.fitnessGoal === 'string' ? body.fitnessGoal.replace(/_/g, ' ').slice(0, 40) : 'fitness';
    const currentWeightKg = Number.isFinite(Number(body.currentWeightKg)) ? Number(body.currentWeightKg) : 0;
    const targetWeightKg = Number.isFinite(Number(body.targetWeightKg)) ? Number(body.targetWeightKg) : 0;
    const totalWorkouts = Math.max(0, Math.round(Number(body.totalWorkouts) || 0));
    const streakDays = Math.max(0, Math.round(Number(body.streakDays) || 0));
    const delayStage = typeof body.delayStage === 'string' ? body.delayStage.slice(0, 24) : 'first_delay';
    const delayMinutes = Math.max(0, Math.round(Number(body.delayMinutes) || 0));
    const previousMessages = Array.isArray(body.previousMessages)
      ? body.previousMessages.slice(0, 4).map((m) => String(m).slice(0, 140))
      : [];

    try {
      const prompt =
        mode === 'delay_reminder'
          ? [
              `Write ONE short, supportive, non-shaming workout reminder in ${language} for ${athleteName}.`,
              `Mood today: ${mood}. Goal: ${fitnessGoal}. Delay stage: ${delayStage} (${delayMinutes} min late).`,
              previousMessages.length > 0 ? `Do NOT repeat these recent messages: ${JSON.stringify(previousMessages)}` : '',
              'Tone rules: Build discipline gently. NEVER use guilt, shame, or aggression. If mood is tired/sore/sad, encourage lighter movement or recovery. Under 32 words.',
            ]
              .filter(Boolean)
              .join('\n')
          : [
              `Create a personalized daily morning gym motivation package in ${language} for ${athleteName}.`,
              `Selected mood: ${mood}. Category: ${category}. Goal: ${fitnessGoal}.`,
              `Progress: ${totalWorkouts} workouts logged, ${streakDays}-day streak, weight ${currentWeightKg} kg -> target ${targetWeightKg} kg.`,
              previousMessages.length > 0 ? `Avoid repeating: ${JSON.stringify(previousMessages)}` : '',
              'Tone rules: Match the mood warmly (lazy = 10-min action start, tired = gentle/recovery-aware, sad = compassionate, frustrated = reassuring, confident = performance challenge, motivated = high-energy). Never shame or invent fake achievements.',
              'Include: quote (1-2 sentences), author (e.g. "Muscle Mania Coach" if original), slogan (3-6 bold words), poemTitle, poem (4 short uplifting lines), coachMessage (2-3 crisp sentences tied to real progress), and todayChallenge (one achievable action).',
            ]
              .filter(Boolean)
              .join('\n');

      const interaction = await callWithRetry(() =>
        ai.interactions.create({
          model: MODEL_NAME,
          input: prompt,
          system_instruction:
            'You are the supportive Muscle Mania Daily Motivation & Accountability Coach. Respond strictly with valid JSON matching the requested schema. Zero guilt, zero shaming, zero medical diagnosis.',
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema:
              mode === 'delay_reminder'
                ? {
                    type: 'object',
                    properties: {
                      coachMessage: { type: 'string' },
                    },
                    required: ['coachMessage'],
                  }
                : {
                    type: 'object',
                    properties: {
                      quote: { type: 'string' },
                      author: { type: 'string' },
                      slogan: { type: 'string' },
                      poemTitle: { type: 'string' },
                      poem: { type: 'string' },
                      coachMessage: { type: 'string' },
                      todayChallenge: { type: 'string' },
                    },
                    required: ['quote', 'author', 'slogan', 'poemTitle', 'poem', 'coachMessage', 'todayChallenge'],
                  },
          },
          store: false,
        })
      );

      const parsed = safeParseJson<Record<string, string>>(interaction.output_text);
      if (!parsed || !parsed.coachMessage) {
        res.status(502).json({ error: 'Unexpected motivation response format.', code: 'INVALID_JSON' });
        return;
      }

      res.json({
        model: MODEL_NAME,
        generatedAt: new Date().toISOString(),
        quote: String(parsed.quote || '').slice(0, 260),
        author: String(parsed.author || 'Muscle Mania Coach').slice(0, 80),
        slogan: String(parsed.slogan || '').slice(0, 80),
        poemTitle: String(parsed.poemTitle || '').slice(0, 80),
        poem: String(parsed.poem || '').slice(0, 420),
        coachMessage: String(parsed.coachMessage || '').slice(0, 480),
        todayChallenge: String(parsed.todayChallenge || '').slice(0, 220),
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // AI Automatic Body Transformation Planner Verification, Weekly Review & Safe Adjustments
  app.post('/api/transformation/analyze', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Using offline local transformation analysis.',
        code: 'KEY_MISSING',
      });
      return;
    }

    const body = (req.body || {}) as {
      mode?: unknown;
      assessment?: Record<string, unknown>;
      calculations?: Record<string, unknown>;
      weeklyMetrics?: Record<string, unknown>;
      healthLimitations?: unknown;
    };

    const mode =
      body.mode === 'verify' || body.mode === 'weekly_review' || body.mode === 'adjust_plan'
        ? body.mode
        : 'weekly_review';

    const assessment = body.assessment && typeof body.assessment === 'object' ? body.assessment : {};
    const calc = body.calculations && typeof body.calculations === 'object' ? body.calculations : {};
    const metrics = body.weeklyMetrics && typeof body.weeklyMetrics === 'object' ? body.weeklyMetrics : {};

    const gender = String(assessment.gender || 'other');
    const safeFloor = gender === 'male' ? 1500 : gender === 'female' ? 1200 : 1350;
    const rawDailyCal = Number(calc.dailyCalorieTarget) || safeFloor;
    const clampedTargetCal = Math.max(safeFloor, Math.round(rawDailyCal));
    const currentW = Number(assessment.currentWeightKg) || 0;
    const targetW = Number(assessment.targetWeightKg) || 0;
    const weightChangeKg = metrics.weightChangeKg === null || metrics.weightChangeKg === undefined ? null : Number(metrics.weightChangeKg);
    const isTempStall =
      currentW > targetW &&
      weightChangeKg !== null &&
      Number.isFinite(weightChangeKg) &&
      weightChangeKg >= -0.15 &&
      weightChangeKg <= 0.2;

    try {
      const prompt = [
        `Mode: ${mode}`,
        `Assessment (local device data): ${JSON.stringify(assessment).slice(0, 1200)}`,
        `Calculations (safe floor ${safeFloor} kcal/day): ${JSON.stringify({ ...calc, dailyCalorieTarget: clampedTargetCal }).slice(0, 1000)}`,
        `Weekly Recorded Metrics: ${JSON.stringify(metrics).slice(0, 1200)}`,
        '',
        mode === 'verify'
          ? 'Perform a safety check ("Is This Plan Right for Me?") reviewing calorie deficit safety, workout suitability, nutrition adequacy (including affordable Nepali staples like dal, bhat, tarkari, soya chunks/bhatmas, chana, rajma, roti), recovery, timeline realism, and sustainability. Output rating GREEN, YELLOW, or RED.'
          : 'Analyze the last 7 days honestly and answer all 5 questions: (1) Is the plan working? (2) Is weight loss too slow/fast? (3) Does calorie target need adjustment? (4) Does workout intensity need adjustment? (5) Is recovery sufficient?',
        'STRICT SAFETY RULES:',
        `- NEVER recommend daily calories below ${safeFloor} kcal/day or extreme crash deficits.`,
        '- NEVER cut calories solely because of a temporary 1-week weight stall — evaluate water fluctuations, sodium, adherence, sleep, and logging accuracy first.',
        '- NEVER tell the user to restart their entire program after a missed workout; shift the schedule smoothly.',
        '- NEVER promise or guarantee exact completion dates — always frame timelines as estimates.',
        '- NEVER fabricate missing weigh-ins, food logs, or fake progress.',
      ].join('\n');

      const interaction = await callWithRetry(() =>
        ai.interactions.create({
          model: MODEL_NAME,
          input: prompt,
          system_instruction:
            'You are the Muscle Mania Automatic Body Transformation Coach. Respond strictly with valid JSON matching the requested schema. Evidence-based, compassionate, safety-first, zero guilt, zero medical diagnosis.',
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                rating: { type: 'string', enum: ['GREEN', 'YELLOW', 'RED'] },
                headline: { type: 'string' },
                summary: { type: 'string' },
                reasons: { type: 'array', items: { type: 'string' } },
                answers: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      question: { type: 'string' },
                      answer: { type: 'string' },
                      status: { type: 'string', enum: ['good', 'watch', 'action'] },
                    },
                    required: ['question', 'answer', 'status'],
                  },
                },
                recommendedCaloriesKcal: { type: 'integer' },
                nepaliMealTip: { type: 'string' },
                safetyNote: { type: 'string' },
              },
              required: ['rating', 'headline', 'summary', 'reasons', 'answers', 'recommendedCaloriesKcal', 'safetyNote'],
            },
          },
          store: false,
        })
      );

      const parsed = safeParseJson<{
        rating: 'GREEN' | 'YELLOW' | 'RED';
        headline: string;
        summary: string;
        reasons: string[];
        answers: { question: string; answer: string; status: 'good' | 'watch' | 'action' }[];
        recommendedCaloriesKcal: number;
        nepaliMealTip?: string;
        safetyNote: string;
      }>(interaction.output_text);

      if (!parsed || !parsed.summary) {
        res.status(502).json({ error: 'Unexpected transformation analysis format.', code: 'INVALID_JSON' });
        return;
      }

      // Server-side safety enforcement: never return unsafe calorie floor or auto-cut on a temporary stall
      let safeRecommendedCalories = Math.max(safeFloor, Math.min(4500, Math.round(Number(parsed.recommendedCaloriesKcal) || clampedTargetCal)));
      if (isTempStall && safeRecommendedCalories < clampedTargetCal) {
        safeRecommendedCalories = clampedTargetCal;
      }

      const safeRating =
        parsed.rating === 'RED' || parsed.rating === 'YELLOW' || parsed.rating === 'GREEN' ? parsed.rating : 'YELLOW';

      res.json({
        model: MODEL_NAME,
        generatedAt: new Date().toISOString(),
        mode,
        rating: safeRating,
        headline: String(parsed.headline || 'AI Transformation Review').slice(0, 120),
        summary: String(parsed.summary || '').slice(0, 700),
        reasons: Array.isArray(parsed.reasons) ? parsed.reasons.slice(0, 6).map((r) => String(r).slice(0, 240)) : [],
        answers: Array.isArray(parsed.answers)
          ? parsed.answers.slice(0, 5).map((a) => ({
              question: String(a.question || '').slice(0, 100),
              answer: String(a.answer || '').slice(0, 320),
              status: a.status === 'good' || a.status === 'action' ? a.status : 'watch',
            }))
          : [],
        recommendedCaloriesKcal: safeRecommendedCalories,
        nepaliMealTip: typeof parsed.nepaliMealTip === 'string' ? parsed.nepaliMealTip.slice(0, 260) : '',
        safetyNote: String(parsed.safetyNote || 'Timelines are estimates, not guarantees. Adjust gently with real progress.').slice(0, 280),
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Explicit JSON 404 for unknown API routes (never return SPA HTML)
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  // Vite middleware in dev, static serving in production
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(
        express.static(distPath, {
          setHeaders(res, filePath) {
            if (filePath.endsWith('index.html') || filePath.endsWith('version.json')) {
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
              res.setHeader('Pragma', 'no-cache');
            } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            }
          },
        })
      );
      app.get('*', (_req: Request, res: Response) => {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Muscle Mania server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
