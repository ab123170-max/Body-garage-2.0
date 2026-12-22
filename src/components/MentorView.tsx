import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  MessageSquare,
  Send,
  Trash2,
  Video,
  Volume2,
  ClipboardCheck,
  Utensils,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildAthleteContextSummary } from '../engines/mentorContext';
import { speakCue } from '../engines/audio';
import { GroundedLink, GroundedVideoList, MentorMarkdown } from './MentorMarkdown';

export type MentorMode = 'coach' | 'plan_review' | 'video_finder' | 'nutrition_advice' | 'form_check';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  videos?: GroundedLink[];
  sources?: GroundedLink[];
  timestamp: string;
}

const CHAT_STORAGE_KEY = 'musclemania_mentor_chat_v1';

function loadSavedChat(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-30) : [];
  } catch {
    return [];
  }
}

const MODES: { id: MentorMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'coach', label: 'Mentor Chat', icon: MessageSquare },
  { id: 'plan_review', label: 'Supervise Plan', icon: ClipboardCheck },
  { id: 'video_finder', label: 'Find Videos', icon: Video },
  { id: 'nutrition_advice', label: 'Nutrition', icon: Utensils },
];

const QUICK_PROMPTS: Record<MentorMode, string[]> = {
  coach: [
    'How do I break a bench press hypertrophy plateau?',
    'Best rep tempo and RIR for maximizing muscle growth?',
    'Give me a focused warm-up routine before heavy squats.',
  ],
  plan_review: [
    'Audit my current workout split, weekly muscle volume, and recovery.',
    'Should I take a deload week right now based on my logged sessions?',
    'Which muscle groups look under-trained this week?',
  ],
  video_finder: [
    'Best YouTube form tutorials for Incline Dumbbell Press',
    'Find proper Romanian Deadlift (RDL) form guide videos',
    'Show me thoracic & hip mobility warm-up videos before lifting',
  ],
  nutrition_advice: [
    'Check my calories, protein, and hydration today against my goal.',
    'High-protein budget meals to hit my daily macro target',
    'Best pre-workout and post-workout meal timing for hypertrophy',
  ],
  form_check: [
    'Give me quick safety cues and common mistakes for this exercise.',
    'Find a short YouTube tutorial showing strict form for this movement.',
    'What is a joint-friendly alternative if I feel discomfort?',
  ],
};

export function MentorPanel({
  initialMode = 'coach',
  initialPrompt,
  extraContext,
  compact = false,
}: {
  initialMode?: MentorMode;
  initialPrompt?: string;
  extraContext?: { activeExerciseName?: string; painReported?: boolean; sessionVolumeKg?: number };
  compact?: boolean;
}) {
  const { db } = useApp();
  const [mode, setMode] = useState<MentorMode>(initialMode);
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadSavedChat());
  const [input, setInput] = useState('');
  const [shareContext, setShareContext] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const autoSentRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore quota error
    }
  }, [messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (textOverride?: string, modeOverride?: MentorMode) => {
    const query = (textOverride ?? input).trim();
    if (!query || loading) return;

    const targetMode = modeOverride ?? mode;
    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: `m_u_${Date.now()}`,
      role: 'user',
      text: query,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const userContext = shareContext ? buildAthleteContextSummary(db, extraContext) : '';
      const res = await fetch('/api/mentor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: targetMode,
          userContext,
          messages: nextHistory.slice(-10).map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        videos?: GroundedLink[];
        sources?: GroundedLink[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const assistantMsg: ChatMessage = {
        id: `m_a_${Date.now()}`,
        role: 'assistant',
        text: data.reply || 'No response received.',
        videos: Array.isArray(data.videos) ? data.videos : [],
        sources: Array.isArray(data.sources) ? data.sources : [],
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Coach Gemini right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPrompt && !autoSentRef.current) {
      autoSentRef.current = true;
      sendMessage(initialPrompt, initialMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  const clearHistory = () => {
    setMessages([]);
    setErrorMsg(null);
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  return (
    <div className={`flex flex-col ${compact ? 'h-[68vh]' : 'min-h-[calc(100vh-180px)]'} gap-4`}>
      {/* Mode bar + context toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730]">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setMode(m.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                    : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-xs">
          <label className="flex items-center gap-2 cursor-pointer text-[#5A6270] dark:text-[#949BA6]">
            <input
              type="checkbox"
              checked={shareContext}
              onChange={(e) => setShareContext(e.target.checked)}
              className="w-4 h-4 accent-orange-600"
            />
            <span>Share live stats</span>
          </label>
          {messages.length > 0 && (
            <button
              onClick={clearHistory}
              className="text-xs text-[#5A6270] dark:text-[#949BA6] hover:text-red-500 flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>
      </div>

      {/* Live exercise banner when supervising trainer */}
      {extraContext?.activeExerciseName && (
        <div className="rounded-xl bg-orange-600/10 border border-orange-500/30 px-3.5 py-2.5 text-xs text-[#111318] dark:text-orange-100">
          Supervising live exercise: <strong>{extraContext.activeExerciseName}</strong>
          {extraContext.painReported && <span className="text-red-500 font-semibold"> · Pain flagged</span>}
        </div>
      )}

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="py-6 space-y-5">
            <div className="text-center max-w-md mx-auto">
              <h3 className="text-base font-bold text-[#111318] dark:text-white">Coach Gemini — Mentor & Supervisor</h3>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-1 leading-relaxed">
                Ask for hypertrophy technique guidance, training split audits, deload advice, nutrition feedback, or verified YouTube form tutorial videos.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-2xl mx-auto">
              {(QUICK_PROMPTS[mode] || QUICK_PROMPTS.coach).map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => sendMessage(prompt)}
                  className="text-left p-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-[#F9FAFB] dark:bg-[#171B22] hover:border-orange-500/50 text-xs font-medium text-[#111318] dark:text-[#E5E9F0] leading-snug transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 ${
                  msg.role === 'user'
                    ? 'bg-orange-600 text-white text-xs sm:text-[13px]'
                    : 'bg-[#F5F6F8] dark:bg-[#181C23] border border-[#E2E5EA] dark:border-[#262C36]'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                      <span className="font-semibold text-orange-600 dark:text-orange-400">Coach Gemini</span>
                      <button
                        onClick={() => speakCue(msg.text.replace(/[*#]/g, ''), true)}
                        aria-label="Read advice aloud"
                        className="hover:text-[#111318] dark:hover:text-white flex items-center gap-1"
                      >
                        <Volume2 className="w-3.5 h-3.5" /> Listen
                      </button>
                    </div>
                    <MentorMarkdown text={msg.text} />
                    <GroundedVideoList videos={msg.videos || []} sources={msg.sources || []} />
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-[#5A6270] dark:text-[#949BA6] py-2">
            <span className="w-4 h-4 rounded-full border-2 border-orange-500 border-t-transparent animate-spin" />
            <span>Coach Gemini is reviewing your stats and searching verified tutorials...</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Coach Gemini for advice, form videos, or plan review..."
          disabled={loading}
          className="flex-1 min-h-[48px] px-4 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-sm text-[#111318] dark:text-white placeholder:text-[#7A8290] focus:outline-none focus:border-orange-500"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message to Coach Gemini"
          className="min-h-[48px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-45 text-white text-sm font-semibold flex items-center gap-2 transition-colors shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </div>
  );
}
