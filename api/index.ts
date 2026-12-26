import { GoogleGenAI } from '@google/genai';

export const runtime = 'nodejs';

const MODEL = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });
const windows = new Map<string, number[]>();

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
  });
}
function safeParse<T>(raw?: string): T | null {
  if (!raw) return null;
  const s = raw.trim();
  try { return JSON.parse(s) as T; } catch {
    const m = s.match(/```json\s*([\s\S]*?)\s*```/) || s.match(/(\{[\s\S]*\})/);
    if (!m) return null;
    try { return JSON.parse(m[1]) as T; } catch { return null; }
  }
}
function limited(key: string) {
  const now = Date.now();
  const recent = (windows.get(key) || []).filter(t => now - t < 60_000);
  if (recent.length >= 20) return false;
  recent.push(now);
  windows.set(key, recent);
  return true;
}
function errorMessage(err: unknown) {
  const e = err as { status?: number; message?: string };
  const msg = String(e?.message || 'Gemini request failed.');
  if (e?.status === 429 || /RESOURCE_EXHAUSTED|rate.?limit/i.test(msg))
    return { status: 429, body: { error: 'Gemini rate limit reached. Wait a moment and retry.', code: 'RATE_LIMITED' } };
  if (e?.status === 403 || /PERMISSION_DENIED|API_KEY_INVALID|invalid api key/i.test(msg))
    return { status: 403, body: { error: 'Gemini rejected the API key or this model is not enabled. Check the key and model in Vercel.', code: 'AUTH_OR_MODEL' } };
  return { status: 502, body: { error: msg.slice(0, 400), code: 'GEMINI_UPSTREAM_ERROR' } };
}
async function generate(input: string, system_instruction: string, options: Record<string, unknown> = {}) {
  if (!process.env.GEMINI_API_KEY) throw Object.assign(new Error('GEMINI_API_KEY is missing in Vercel environment variables.'), { status: 503 });
  return ai.interactions.create({
    model: MODEL,
    input,
    system_instruction,
    generation_config: { thinking_level: 'low' },
    store: false,
    ...options,
  } as never);
}
const mentorInstruction = (mode: string, context: string) => [
  'You are Coach Gemini inside Body Garage 2.0, an evidence-based fitness coach.',
  'Give clear, beginner-friendly, practical advice. Use short headings and bullets.',
  'Never invent workout logs or claim to have observed form. Do not diagnose injuries.',
  'If sharp pain, dizziness, chest pain or unusual breathlessness occurs, tell the user to stop and seek appropriate medical help.',
  'Do not recommend training through pain or unsafe rapid weight loss.',
  'Mode: ' + mode,
  context ? 'Anonymized athlete context supplied by the app:\n' + context.slice(0, 4500) : '',
].filter(Boolean).join('\n');

async function handle(request: Request) {
  const url = new URL(request.url);
  const route = (url.searchParams.get('route') || url.pathname.replace(/^\/api\/?/, '')).replace(/^\/+|\/+$/g, '');
  if (request.method === 'GET' && route === 'health') {
    return json({ ok: true, model: MODEL, geminiConfigured: Boolean(process.env.GEMINI_API_KEY), backend: 'vercel-function', endpoints: ['health','gemini-trainer/ping','gemini-trainer/plan','gemini-trainer/report','gemini-trainer/nutrition','adaptive/coach','mentor/chat','mentor/videos','motivation/generate'] });
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!limited(ip)) return json({ error: 'Too many AI requests. Wait one minute and retry.', code: 'RATE_LIMITED' }, 429);
  if (!process.env.GEMINI_API_KEY) return json({ error: 'GEMINI_API_KEY is missing in Vercel > Project Settings > Environment Variables.', code: 'KEY_MISSING' }, 503);

  const body = await request.json().catch(() => ({})) as Record<string, any>;
  try {
    if (route === 'gemini-trainer/ping') {
      const started = Date.now();
      const out = await generate('Reply with the single word OK.', 'You are a connection test. Reply only OK.');
      return json({ ok: true, model: MODEL, latencyMs: Date.now() - started, reply: (out.output_text || '').trim().slice(0, 32) });
    }

    if (route === 'adaptive/coach') {
      const question = String(body.question || '').trim().slice(0, 1200);
      if (!question) return json({ error: 'Question is required.' }, 400);
      const history = Array.isArray(body.conversationHistory) ? body.conversationHistory.slice(-8).map((m: any) => String(m?.role || 'user') + ': ' + String(m?.text || '').slice(0, 600)).join('\n') : '';
      const out = await generate(['Athlete context (use only these recorded facts):', String(body.contextSummary || '').slice(0, 4500), history, 'Athlete question: ' + question].filter(Boolean).join('\n\n'), 'You are GEMINI TRAINER, a safety-first personal trainer. Never invent data. If history is missing, say so. Recommend progressive overload only when form, recovery and pain status allow. If target reps cannot be completed, keep the weight and reduce reps. Keep under 240 words.');
      const reply = (out.output_text || '').trim();
      if (!reply) return json({ error: 'Gemini returned an empty response.', code: 'EMPTY_RESPONSE' }, 502);
      return json({ reply, model: MODEL, source: 'gemini', fallback: false });
    }

    if (route === 'mentor/chat' || route === 'mentor/videos') {
      const mode = route === 'mentor/videos' ? 'video_finder' : String(body.mode || 'coach');
      const messages = Array.isArray(body.messages) ? body.messages.slice(-12).map((m: any) => (m.role === 'assistant' ? 'Coach' : 'Athlete') + ': ' + String(m.text || '').slice(0, 1400)).join('\n') : '';
      const prompt = route === 'mentor/videos'
        ? 'Find real exercise tutorial references for: ' + String(body.topic || '').slice(0, 120) + '. Target muscle: ' + String(body.muscle || '') + '. Equipment: ' + String(body.equipment || '') + '. Explain 3 key beginner form cues. Never invent video URLs.'
        : messages;
      if (!prompt.trim()) return json({ error: 'Please enter a message for Coach Gemini.' }, 400);
      const out = await generate(prompt, mentorInstruction(mode, String(body.userContext || '')), { tools: mode === 'video_finder' ? [{ type: 'google_search' }] : [] });
      const reply = (out.output_text || '').trim();
      const links: any[] = [];
      for (const step of (out.steps || []) as any[]) {
        for (const block of (step?.content || []) as any[]) {
          for (const ann of (block?.annotations || []) as any[]) {
            if (ann?.type === 'url_citation' && typeof ann.url === 'string' && /^https?:\/\//.test(ann.url)) {
              links.push({ url: ann.url, title: String(ann.title || 'Reference').slice(0, 120), isVideo: /youtube\.com|youtu\.be/i.test(ann.url) });
            }
          }
        }
      }
      const unique = Array.from(new Map(links.map(x => [x.url, x])).values());
      return json({ reply: reply || 'I could not generate a response. Please try again.', summary: reply, videos: unique.filter(x => x.isVideo).slice(0, 6), sources: unique.filter(x => !x.isVideo).slice(0, 6) });
    }

    if (route === 'gemini-trainer/plan') {
      const catalog = Array.isArray(body.catalog) ? body.catalog.slice(0, 180) : [];
      if (!catalog.length) return json({ error: 'Exercise catalog is missing. Please reopen the app and try again.', code: 'CATALOG_MISSING' }, 400);
      const allowed = new Set(catalog.map((e: any) => String(e.id)));
      const prompt = [
        'Create a safe, personalized workout plan as JSON only.',
        'Athlete profile: ' + JSON.stringify(body.athleteProfile || {}).slice(0, 1500),
        'Available exercise catalog (use exact IDs only): ' + JSON.stringify(catalog).slice(0, 14000),
        'Recovery: ' + JSON.stringify(body.recoverySummary || []).slice(0, 2500),
        'Recent training: ' + JSON.stringify(body.recentHistory || []).slice(0, 3000),
        'Missed sessions: ' + JSON.stringify(body.missedSessions || []).slice(0, 1500),
        'Goal note: ' + String(body.userGoalNote || '').slice(0, 500),
        'Return JSON with title, focusLabel, estimatedMinutes, coachRationale, isSignificantChange, rescheduleAdvice, warmup[], cooldown[], safetyNotice, exercises[]. Each exercise: exerciseId, sets, repRange, recommendedWeightKg, restSec, progressionStatus (increase_weight|increase_reps|hold|deload|baseline), reason, alternativeId.',
        'Use 3-6 exercises, 1-4 working sets per exercise for beginners. Never increase load if pain, poor recovery or poor technique is indicated. Choose only from catalog.',
      ].join('\n');
      const out = await generate(prompt, 'You are a certified evidence-based strength coach. Return valid JSON only. Do not invent exercise IDs. Prioritize safety and recovery.', { response_format: { type: 'text', mime_type: 'application/json' } });
      const p = safeParse<any>(out.output_text);
      if (!p || !Array.isArray(p.exercises)) return json({ error: 'Gemini returned an invalid workout plan. Retry once.', code: 'INVALID_JSON' }, 502);
      const exercises = p.exercises.filter((e: any) => allowed.has(String(e.exerciseId))).slice(0, 8).map((e: any) => ({
        exerciseId: String(e.exerciseId), sets: Math.min(6, Math.max(1, Math.round(Number(e.sets) || 3))),
        repRange: /^\d+\s*-\s*\d+$/.test(String(e.repRange || '')) ? String(e.repRange).replace(/\s/g, '') : '8-12',
        recommendedWeightKg: Math.max(0, Math.min(300, Number(e.recommendedWeightKg) || 0)),
        restSec: Math.min(300, Math.max(30, Math.round(Number(e.restSec) || 90))),
        progressionStatus: ['increase_weight','increase_reps','hold','deload','baseline'].includes(e.progressionStatus) ? e.progressionStatus : 'baseline',
        reason: String(e.reason || '').slice(0, 240),
        ...(allowed.has(String(e.alternativeId)) ? { alternativeId: String(e.alternativeId) } : {}),
      }));
      if (!exercises.length) return json({ error: 'Gemini did not select valid exercises from the app catalog.', code: 'NO_VALID_EXERCISES' }, 502);
      return json({ model: MODEL, generatedAt: new Date().toISOString(), recommendation: {
        title: String(p.title || 'Gemini Workout').slice(0, 90), focusLabel: String(p.focusLabel || 'Full Body').slice(0, 80),
        estimatedMinutes: Math.min(120, Math.max(15, Number(p.estimatedMinutes) || 45)), coachRationale: String(p.coachRationale || '').slice(0, 600),
        isSignificantChange: Boolean(p.isSignificantChange), rescheduleAdvice: String(p.rescheduleAdvice || '').slice(0, 300),
        warmup: Array.isArray(p.warmup) ? p.warmup.slice(0, 5).map((x: any) => String(x).slice(0, 140)) : [],
        cooldown: Array.isArray(p.cooldown) ? p.cooldown.slice(0, 4).map((x: any) => String(x).slice(0, 140)) : [],
        safetyNotice: String(p.safetyNotice || '').slice(0, 300), exercises,
      }});
    }

    if (route === 'gemini-trainer/report') {
      const out = await generate('Analyze only these recorded fitness metrics. State clearly when data is sparse; never invent progress. Athlete profile: ' + JSON.stringify(body.athleteProfile || {}).slice(0, 1000) + '\nMetrics: ' + JSON.stringify(body.metricsSummary || {}).slice(0, 4500) + '\nReturn JSON with dailySummary, weeklySummary, monthlySummary, strengthDevelopment, bodyWeightTrend, consistencyAssessment, recommendedImprovements (array), safetyAndRecoveryNotes.', 'You are an objective sports-science analyst. Return valid JSON only.', { response_format: { type: 'text', mime_type: 'application/json' } });
      const p = safeParse<any>(out.output_text);
      if (!p) return json({ error: 'Gemini returned an invalid fitness report.', code: 'INVALID_JSON' }, 502);
      return json({ model: MODEL, generatedAt: new Date().toISOString(), report: {
        dailySummary: String(p.dailySummary || '').slice(0, 400), weeklySummary: String(p.weeklySummary || '').slice(0, 500),
        monthlySummary: String(p.monthlySummary || '').slice(0, 500), strengthDevelopment: String(p.strengthDevelopment || '').slice(0, 450),
        bodyWeightTrend: String(p.bodyWeightTrend || '').slice(0, 350), consistencyAssessment: String(p.consistencyAssessment || '').slice(0, 350),
        recommendedImprovements: Array.isArray(p.recommendedImprovements) ? p.recommendedImprovements.slice(0, 5).map((x: any) => String(x).slice(0, 220)) : [],
        safetyAndRecoveryNotes: String(p.safetyAndRecoveryNotes || '').slice(0, 400),
      }});
    }

    if (route === 'gemini-trainer/nutrition') {
      const out = await generate('Suggest safe practical nutrition adjustments. Profile: ' + JSON.stringify(body.athleteProfile || {}).slice(0, 1200) + '\nTargets: ' + JSON.stringify(body.targets || {}).slice(0, 700) + '\nRecent intake: ' + JSON.stringify(body.recentIntakeSummary || {}).slice(0, 1600) + '\nDiet: ' + String(body.dietPreference || 'balanced') + '. Budget: ' + String(body.budgetTier || 'moderate') + '. Use affordable Nepali foods where suitable. Do not invent logged intake or recommend extreme deficits. Return JSON: summary, calorieAdjustmentNote, proteinGuidance, hydrationGuidance, suggestedMeals[{slot,meal,why}], safetyNote.', 'You are a practical sports nutrition coach. Return valid JSON only.', { response_format: { type: 'text', mime_type: 'application/json' } });
      const p = safeParse<any>(out.output_text);
      if (!p) return json({ error: 'Gemini returned an invalid nutrition response.', code: 'INVALID_JSON' }, 502);
      return json({ model: MODEL, generatedAt: new Date().toISOString(), advice: {
        summary: String(p.summary || '').slice(0, 450), calorieAdjustmentNote: String(p.calorieAdjustmentNote || '').slice(0, 350),
        proteinGuidance: String(p.proteinGuidance || '').slice(0, 350), hydrationGuidance: String(p.hydrationGuidance || '').slice(0, 300),
        suggestedMeals: Array.isArray(p.suggestedMeals) ? p.suggestedMeals.slice(0, 6) : [], safetyNote: String(p.safetyNote || '').slice(0, 280),
      }});
    }

    if (route === 'motivation/generate') {
      const lang = body.language === 'ne' ? 'Nepali' : 'English';
      const prompt = 'Write a personalized ' + (body.mode === 'delay_reminder' ? 'short, kind workout delay reminder' : 'morning fitness motivation package') + ' in ' + lang + '. Mood: ' + String(body.mood || 'motivated') + '. Goal: ' + String(body.fitnessGoal || 'fitness') + '. Progress provided: ' + JSON.stringify({ totalWorkouts: body.totalWorkouts, streakDays: body.streakDays, currentWeightKg: body.currentWeightKg, targetWeightKg: body.targetWeightKg }) + '. Never shame or invent achievements. Return JSON with coachMessage, quote, author, slogan, poemTitle, poem, todayChallenge.';
      const out = await generate(prompt, 'You are the supportive Body Garage daily motivation coach. Return valid JSON only.', { response_format: { type: 'text', mime_type: 'application/json' } });
      const p = safeParse<any>(out.output_text);
      if (!p) return json({ error: 'Gemini returned an invalid motivation response.', code: 'INVALID_JSON' }, 502);
      return json({ model: MODEL, generatedAt: new Date().toISOString(), ...p });
    }

    return json({ error: 'API endpoint not found.', code: 'NOT_FOUND', route }, 404);
  } catch (err) {
    const e = errorMessage(err);
    return json(e.body, e.status);
  }
}

export default { fetch: handle };
