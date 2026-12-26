import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Info,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Video,
  Wind,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getExerciseById } from '../data/exercises';
import { buildBeginnerCoachingProfile } from '../engines/beginnerCoachingEngine';
import { BeginnerCoachingGuide } from './BeginnerCoachingGuide';
import {
  VideoFilterId,
  VideoSearchResponse,
  buildFallbackYouTubeUrl,
  isValidYouTubeId,
  searchExerciseVideos,
} from '../engines/videoSearch';

interface InlineTrainerVideoProps {
  exerciseId: string;
  exerciseName: string;
  muscleGroup?: string;
  equipment?: string;
  difficulty?: string;
}

const INLINE_FILTERS: { id: VideoFilterId; label: string }[] = [
  { id: 'all', label: 'Form Guide' },
  { id: 'beginner', label: 'Beginner' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'rehab', label: 'Safe / Rehab' },
];

/**
 * Fitness Blender-inspired inline YouTube trainer demonstration player.
 * Prioritizes verified admin mappings first, then YouTube API / Gemini grounded results.
 * Never displays fake video thumbnails or unrelated filler videos.
 */
export function InlineTrainerVideo({
  exerciseId,
  exerciseName,
  muscleGroup,
  equipment,
  difficulty,
}: InlineTrainerVideoProps) {
  const { db } = useApp();
  const [filter, setFilter] = useState<VideoFilterId>('all');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<VideoSearchResponse | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [coachPanel, setCoachPanel] = useState<'none' | 'guide' | 'practice' | 'replay'>('none');

  const exerciseMeta = useMemo(() => getExerciseById(exerciseId), [exerciseId]);
  const coachingProfile = useMemo(
    () => (exerciseMeta ? buildBeginnerCoachingProfile(exerciseMeta) : null),
    [exerciseMeta]
  );

  const loadVideos = useCallback(
    async (selectedFilter: VideoFilterId, forceRefresh = false) => {
      setLoading(true);
      try {
        const res = await searchExerciseVideos(
          { exerciseId, exerciseName, muscleGroup, equipment, difficulty },
          selectedFilter,
          forceRefresh,
          db.videoOverrides
        );
        setResponse(res);
        setActiveIdx(0);
      } finally {
        setLoading(false);
      }
    },
    [exerciseId, exerciseName, muscleGroup, equipment, difficulty, db.videoOverrides]
  );

  useEffect(() => {
    setFilter('all');
    setCoachPanel('none');
    void loadVideos('all', false);
  }, [exerciseId, loadVideos]);

  const activeVideo = response?.videos[activeIdx];
  const fallbackUrl =
    response?.fallbackSearchUrl ||
    buildFallbackYouTubeUrl(`${exerciseName} ${equipment || ''} proper form`);

  return (
    <div className="space-y-2.5">
      {/* Short pre-exercise explanation shown before starting */}
      {coachingProfile && (
        <div className="rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] p-3 space-y-1.5 text-[11px]">
          <p className="font-bold text-orange-600 dark:text-orange-400 uppercase tracking-wider text-[10px] flex items-center gap-1">
            <Info className="w-3 h-3" /> Before You Start
          </p>
          <p className="text-[#111318] dark:text-[#E5E9F0] leading-relaxed">
            {coachingProfile.introduction}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#5A6270] dark:text-[#949BA6]">
            <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-300 font-medium">
              <Wind className="w-3 h-3 shrink-0" />
              {coachingProfile.breathingSimple}
            </span>
            <span className="text-[10px]">
              Tip: Use playback speed <strong>0.5× or 0.75×</strong> in the player to watch slowly.
            </span>
          </div>
        </div>
      )}

      {/* Variation filter strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {INLINE_FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => {
                setFilter(f.id);
                void loadVideos(f.id, false);
              }}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                filter === f.id
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#262C36]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => void loadVideos(filter, true)}
          disabled={loading}
          title="Refresh video match"
          className="min-h-[30px] px-2 rounded-lg border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1 hover:text-orange-500 disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* Video Player Viewport */}
      <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#0E1116] border border-[#E2E5EA] dark:border-[#262C36] flex items-center justify-center">
        {loading ? (
          <div className="flex flex-col items-center gap-2 text-white/80 text-xs p-4 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
            <span>Finding exact demonstration for {exerciseName}…</span>
          </div>
        ) : activeVideo && isValidYouTubeId(activeVideo.youtubeId) ? (
          <iframe
            key={activeVideo.youtubeId}
            src={`https://www.youtube-nocookie.com/embed/${activeVideo.youtubeId}?rel=0&modestbranding=1&playsinline=1`}
            title={activeVideo.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        ) : (
          <div className="p-5 text-center space-y-2.5 text-xs text-white/85 max-w-sm">
            <Video className="w-8 h-8 mx-auto text-orange-500 opacity-90" />
            <p className="font-semibold">
              No embedded demonstration loaded right now.
            </p>
            <p className="text-[11px] text-white/65">
              Connect to the internet or map a verified YouTube video in Settings → Video Mappings.
            </p>
            <a
              href={fallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold items-center gap-1.5"
            >
              Search {exerciseName} on YouTube <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>

      {/* Video Metadata & Alternate Picks */}
      {activeVideo && !loading && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-[#111318] dark:text-white truncate">
                {activeVideo.title}
              </p>
              <p className="text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1.5">
                <span className="truncate">{activeVideo.channelTitle}</span>
                {activeVideo.source === 'admin_verified' ? (
                  <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-bold">
                    <ShieldCheck className="w-3 h-3" /> Verified Mapping
                  </span>
                ) : activeVideo.isTrustedChannel ? (
                  <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-3 h-3" /> Trusted Coach
                  </span>
                ) : null}
              </p>
            </div>
            <a
              href={activeVideo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-orange-600 dark:text-orange-400 font-semibold inline-flex items-center gap-1 shrink-0 hover:underline"
            >
              Open <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {response && response.videos.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {response.videos.slice(0, 4).map((v, idx) => (
                <button
                  key={`${v.youtubeId}_${idx}`}
                  onClick={() => setActiveIdx(idx)}
                  className={`px-2.5 py-1.5 rounded-lg text-[10px] font-semibold border whitespace-nowrap shrink-0 ${
                    idx === activeIdx
                      ? 'bg-orange-600/12 border-orange-500 text-orange-700 dark:text-orange-300'
                      : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                  }`}
                >
                  Video {idx + 1}: {v.durationLabel || (v.isTrustedChannel ? 'Coach' : 'Guide')}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Beginner Coaching Toggle Bar beneath Video */}
      {exerciseMeta && coachingProfile && (
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={() => setCoachPanel((p) => (p === 'guide' ? 'none' : 'guide'))}
              className={`min-h-[34px] px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                coachPanel === 'guide'
                  ? 'bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] border-transparent'
                  : 'bg-white dark:bg-[#13161B] text-[#111318] dark:text-white border-[#E2E5EA] dark:border-[#262C36]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">10-Point Guide</span>
            </button>
            <button
              onClick={() => setCoachPanel((p) => (p === 'practice' ? 'none' : 'practice'))}
              className={`min-h-[34px] px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                coachPanel === 'practice'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
              }`}
            >
              <Play className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Practice Mode</span>
            </button>
            <button
              onClick={() => setCoachPanel((p) => (p === 'replay' ? 'none' : 'replay'))}
              className={`min-h-[34px] px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                coachPanel === 'replay'
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#262C36]'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Replay Tips</span>
            </button>
          </div>

          {coachPanel === 'replay' && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-[11px] text-[#111318] dark:text-amber-100 space-y-1.5">
              <p className="font-bold text-amber-800 dark:text-amber-300">
                How to Study This Exercise Slowly
              </p>
              <ul className="list-disc list-inside space-y-1 leading-relaxed">
                <li>Use <strong>Settings → Playback speed → 0.5× or 0.75×</strong> inside the video, or open the full-screen player below for one-tap <strong>Slow 0.5×</strong> &amp; <strong>Replay</strong> buttons.</li>
                <li>Watch posture first: {coachingProfile.postureCues[0] || 'Keep your spine steady and shoulders relaxed.'}</li>
                <li>Try <strong>Practice Mode</strong> with no weight before starting Set 1.</li>
              </ul>
            </div>
          )}

          {(coachPanel === 'guide' || coachPanel === 'practice') && (
            <div className="pt-1">
              <BeginnerCoachingGuide
                exercise={exerciseMeta}
                beginnerMode={db.sopProgress.beginnerMode}
                defaultPracticeOpen={coachPanel === 'practice'}
                voiceEnabled={db.settings.voiceEnabled}
                onReadyToStart={() => setCoachPanel('none')}
                compact
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

