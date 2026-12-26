import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  SkipForward,
  Video,
} from 'lucide-react';
import {
  VIDEO_FILTER_OPTIONS,
  VideoFilterId,
  VideoSearchResponse,
  VideoSearchResult,
  VideoSearchTarget,
  buildAutoVideoQuery,
  formatVideoTime,
  isSafeHttpUrl,
  isValidYouTubeId,
  searchExerciseVideos,
} from '../engines/videoSearch';
import { EXERCISES, getExerciseById } from '../data/exercises';
import { buildBeginnerCoachingProfile } from '../engines/beginnerCoachingEngine';
import { BeginnerCoachingGuide } from './BeginnerCoachingGuide';
import { ModalSheet } from './ui/Primitives';
import { MentorMarkdown } from './MentorMarkdown';
import { useApp } from '../context/AppContext';

// Official YouTube IFrame Player API types (subset we use)
interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setPlaybackRate: (suggestedRate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  loadVideoById: (videoId: string) => void;
  destroy: () => void;
}

interface YTPlayerEvent {
  target: YTPlayer;
  data: number;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      host?: string;
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: YTPlayerEvent) => void;
        onStateChange?: (event: YTPlayerEvent) => void;
        onError?: (event: YTPlayerEvent) => void;
      };
    }
  ) => YTPlayer;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    const timeoutId = window.setTimeout(() => {
      ytApiPromise = null;
      reject(new Error('YouTube player script timed out.'));
    }, 10000);

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      previousReady?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        ytApiPromise = null;
        reject(new Error('YouTube player API did not initialize.'));
      }
    };

    const existing = document.querySelector('script[data-yt-iframe-api="true"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.dataset.ytIframeApi = 'true';
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame API.'));
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.5, 2] as const;

function getYouTubeErrorMessage(code: number): string {
  switch (code) {
    case 2:
      return 'This video link is invalid or malformed.';
    case 5:
      return 'This video cannot be played in the embedded HTML5 player.';
    case 100:
      return 'This video has been removed or marked private.';
    case 101:
    case 150:
      return 'The channel owner restricts embedding this video outside YouTube.';
    default:
      return 'Unable to load this demonstration video right now.';
  }
}

export interface ExerciseVideoModalProps {
  open: boolean;
  onClose: () => void;
  target: VideoSearchTarget | null;
  exerciseId?: string;
  initialFilter?: VideoFilterId;
  autoPlayFirst?: boolean;
  title?: string;
}

export function ExerciseVideoModal({
  open,
  onClose,
  target,
  exerciseId,
  initialFilter = 'all',
  autoPlayFirst = true,
  title,
}: ExerciseVideoModalProps) {
  const { db } = useApp();
  const [filter, setFilter] = useState<VideoFilterId>(initialFilter);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VideoSearchResponse | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showTechniqueGuide, setShowTechniqueGuide] = useState(false);

  const matchedExercise = useMemo(() => {
    const id = exerciseId || target?.exerciseId;
    if (id) {
      const byId = getExerciseById(id);
      if (byId) return byId;
    }
    if (!target?.exerciseName) return undefined;
    const norm = target.exerciseName.trim().toLowerCase();
    return (
      EXERCISES.find((ex) => ex.name.toLowerCase() === norm) ||
      EXERCISES.find((ex) => ex.name.toLowerCase().includes(norm) || norm.includes(ex.name.toLowerCase()))
    );
  }, [exerciseId, target?.exerciseId, target?.exerciseName]);

  const coachingPreview = useMemo(
    () => (matchedExercise ? buildBeginnerCoachingProfile(matchedExercise) : null),
    [matchedExercise]
  );

  // Embedded player state
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerMountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const [playerReady, setPlayerReady] = useState(false);
  const [playerLoading, setPlayerLoading] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const videos = useMemo(() => result?.videos || [], [result]);
  const activeVideo: VideoSearchResult | null = videos[activeIndex] || null;
  const activeQuery = useMemo(
    () => (target ? buildAutoVideoQuery(target, filter) : ''),
    [target, filter]
  );

  // Sync filter when opening a new exercise
  useEffect(() => {
    if (open) {
      setFilter(initialFilter);
      setActiveIndex(0);
      setPlayerError(null);
      setCurrentTime(0);
      setDuration(0);
      setIsPlaying(false);
      setPlaybackRate(db.sopProgress.beginnerMode ? 0.75 : 1);
      setShowTechniqueGuide(db.sopProgress.beginnerMode);
    }
  }, [open, target?.exerciseName, target?.variation, initialFilter, db.sopProgress.beginnerMode]);

  const runSearch = useCallback(
    async (selectedFilter: VideoFilterId, forceRefresh = false) => {
      if (!target) return;
      setLoading(true);
      setPlayerError(null);
      const data = await searchExerciseVideos(target, selectedFilter, forceRefresh, db.videoOverrides);
      setResult(data);
      setActiveIndex(0);
      setLoading(false);
    },
    [target, db.videoOverrides]
  );

  // Auto-search whenever modal opens or filter changes
  useEffect(() => {
    if (!open || !target) return;
    void runSearch(filter, false);
  }, [open, target, filter, runSearch]);

  // Destroy player safely
  const destroyPlayer = useCallback(() => {
    if (playerRef.current) {
      try {
        playerRef.current.destroy();
      } catch {
        // Ignore teardown errors
      }
      playerRef.current = null;
    }
    setPlayerReady(false);
    setIsPlaying(false);
  }, []);

  // Initialize official YouTube IFrame Player API when active video changes
  useEffect(() => {
    if (!open || !activeVideo || !isValidYouTubeId(activeVideo.youtubeId)) {
      destroyPlayer();
      return;
    }

    let cancelled = false;
    setPlayerError(null);
    setPlayerLoading(true);
    setCurrentTime(0);
    setDuration(activeVideo.durationSec || 0);
    setIsPlaying(false);

    const mountNode = playerMountRef.current;
    if (!mountNode) return;

    // Clear previous inner iframe node before mounting fresh YT.Player
    destroyPlayer();
    mountNode.innerHTML = '';
    const innerTarget = document.createElement('div');
    innerTarget.className = 'w-full h-full';
    mountNode.appendChild(innerTarget);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled) return;
        const player = new YT.Player(innerTarget, {
          host: 'https://www.youtube-nocookie.com',
          videoId: activeVideo.youtubeId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: autoPlayFirst ? 1 : 0,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              playerRef.current = ev.target;
              setPlayerReady(true);
              setPlayerLoading(false);
              try {
                ev.target.setPlaybackRate(playbackRate);
                const d = ev.target.getDuration();
                if (d > 0) setDuration(d);
              } catch {
                // Ignore initial readout failure
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
              if (ev.data === 1) {
                setIsPlaying(true);
                setPlayerLoading(false);
                try {
                  const d = ev.target.getDuration();
                  if (d > 0) setDuration(d);
                } catch {
                  // ignore
                }
              } else if (ev.data === 2 || ev.data === 0) {
                setIsPlaying(false);
                setPlayerLoading(false);
              } else if (ev.data === 3) {
                setPlayerLoading(true);
              }
            },
            onError: (ev) => {
              if (cancelled) return;
              setPlayerLoading(false);
              setIsPlaying(false);
              setPlayerError(getYouTubeErrorMessage(ev.data));
            },
          },
        });
        playerRef.current = player;
      })
      .catch(() => {
        if (cancelled) return;
        setPlayerLoading(false);
        setPlayerError('Could not load the embedded YouTube player. Open the video directly on YouTube below.');
      });

    return () => {
      cancelled = true;
      destroyPlayer();
    };
    // We intentionally only re-mount when video ID or modal open changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeVideo?.youtubeId, autoPlayFirst, destroyPlayer]);

  // Poll real current time & duration while video is playing
  useEffect(() => {
    if (!open || !playerReady || !isPlaying) return;
    const interval = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      try {
        setCurrentTime(p.getCurrentTime() || 0);
        const d = p.getDuration();
        if (d > 0) setDuration(d);
      } catch {
        // ignore transient errors
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [open, playerReady, isPlaying]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleTogglePlay = () => {
    const p = playerRef.current;
    if (!p || !playerReady) return;
    try {
      if (isPlaying) p.pauseVideo();
      else p.playVideo();
    } catch {
      // ignore
    }
  };

  const handleReplay = () => {
    const p = playerRef.current;
    if (!p || !playerReady) return;
    try {
      p.seekTo(0, true);
      p.playVideo();
      setCurrentTime(0);
    } catch {
      // ignore
    }
  };

  const handleSeek = (sec: number) => {
    const p = playerRef.current;
    setCurrentTime(sec);
    if (!p || !playerReady) return;
    try {
      p.seekTo(sec, true);
    } catch {
      // ignore
    }
  };

  const handleSetSpeed = (rate: number) => {
    setPlaybackRate(rate);
    const p = playerRef.current;
    if (!p || !playerReady) return;
    try {
      p.setPlaybackRate(rate);
    } catch {
      // ignore
    }
  };

  const handleToggleFullscreen = async () => {
    const el = playerContainerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // Fallback safely if fullscreen is blocked inside iframe
    }
  };

  const handleNextVideo = () => {
    if (videos.length <= 1) return;
    setActiveIndex((idx) => (idx + 1) % videos.length);
  };

  const safeFallbackUrl = isSafeHttpUrl(result?.fallbackSearchUrl)
    ? result!.fallbackSearchUrl
    : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${target?.exerciseName || 'exercise'} proper form`)}`;

  return (
    <ModalSheet
      open={open && Boolean(target)}
      onClose={() => {
        destroyPlayer();
        onClose();
      }}
      title={title || (target ? `${target.exerciseName} — Video Demonstrations` : 'Video Demonstrations')}
      subtitle={
        target
          ? [target.muscleGroup, target.equipment, target.difficulty].filter(Boolean).join(' · ')
          : undefined
      }
      maxWidth="max-w-4xl"
    >
      {target && (
        <div className="space-y-4 text-sm">
          {/* Short pre-exercise explanation shown BEFORE watching/starting */}
          {coachingPreview && (
            <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/30 px-3.5 py-2.5 space-y-1 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Before You Start · {target.exerciseName}
              </p>
              <p className="text-[#111318] dark:text-[#E5E9F0] leading-relaxed">
                {coachingPreview.introduction}
              </p>
              <p className="text-[11px] text-[#5A6270] dark:text-[#C5CBD6]">
                <strong className="text-sky-700 dark:text-sky-300">Breathing:</strong> {coachingPreview.breathingSimple} · Tap{' '}
                <strong>Slow 0.5×</strong> or <strong>Replay</strong> below the video to study slowly.
              </p>
            </div>
          )}

          {/* Auto-matched query bar */}
          <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                Auto-matched exact query
              </p>
              <p className="text-xs text-[#111318] dark:text-[#E5E9F0] truncate">
                {result?.query || activeQuery}
              </p>
            </div>
            <button
              onClick={() => void runSearch(filter, true)}
              disabled={loading}
              aria-label="Refresh video results"
              className="min-h-[36px] min-w-[36px] px-2.5 rounded-lg border border-[#E2E5EA] dark:border-[#2B323E] bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] hover:text-orange-500 flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>

          {/* 9 Smart Search Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {VIDEO_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setFilter(opt.id)}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  filter === opt.id
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#262C36] hover:border-orange-500/45'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* BUILT-IN OFFICIAL YOUTUBE PLAYER */}
          {loading ? (
            <div className="aspect-video w-full rounded-2xl bg-[#0E1116] border border-[#222730] flex flex-col items-center justify-center gap-2.5 text-white">
              <Loader2 className="w-7 h-7 animate-spin text-orange-500" />
              <p className="text-xs font-medium text-slate-300">
                Finding exact {target.exerciseName} form demonstrations...
              </p>
            </div>
          ) : activeVideo ? (
            <div className="space-y-3">
              <div
                ref={playerContainerRef}
                className="rounded-2xl overflow-hidden bg-black border border-[#222730]"
              >
                <div className="relative aspect-video w-full bg-black">
                  <div ref={playerMountRef} className="w-full h-full" />

                  {playerLoading && !playerError && (
                    <div className="pointer-events-none absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-2 text-white">
                      <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
                      <span className="text-xs">Loading official YouTube player...</span>
                    </div>
                  )}

                  {playerError && (
                    <div className="absolute inset-0 bg-[#0E1116] p-6 flex flex-col items-center justify-center text-center gap-3 text-white">
                      <AlertTriangle className="w-8 h-8 text-amber-400" />
                      <p className="text-sm font-semibold max-w-md">{playerError}</p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {videos.length > 1 && (
                          <button
                            onClick={handleNextVideo}
                            className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5"
                          >
                            <SkipForward className="w-3.5 h-3.5" /> Try Next Video
                          </button>
                        )}
                        <a
                          href={activeVideo.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-4 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Open on YouTube
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {/* Integrated Player Controls Bar */}
                <div className="bg-[#11141A] text-white px-3.5 py-2.5 space-y-2 border-t border-[#222730]">
                  {/* Seek progress slider */}
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-num text-[11px] text-slate-300 w-10 text-right shrink-0">
                      {formatVideoTime(currentTime)}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, duration)}
                      step={1}
                      value={Math.min(currentTime, Math.max(1, duration))}
                      onChange={(e) => handleSeek(Number(e.target.value))}
                      aria-label="Seek video position"
                      className="flex-1 accent-orange-500 h-1.5 cursor-pointer"
                    />
                    <span className="font-mono-num text-[11px] text-slate-400 w-10 shrink-0">
                      {duration > 0 ? formatVideoTime(duration) : activeVideo.durationLabel || '--:--'}
                    </span>
                  </div>

                  {/* Playback actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={handleTogglePlay}
                        disabled={!playerReady}
                        aria-label={isPlaying ? 'Pause video' : 'Play video'}
                        className="min-h-[36px] px-3 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5"
                      >
                        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                        {isPlaying ? 'Pause' : 'Play'}
                      </button>
                      <button
                        onClick={handleReplay}
                        disabled={!playerReady}
                        aria-label="Replay video from start"
                        className="min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-semibold flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Replay</span>
                      </button>
                      {videos.length > 1 && (
                        <button
                          onClick={handleNextVideo}
                          className="min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1"
                        >
                          <SkipForward className="w-3.5 h-3.5" />
                          <span>Next</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <div className="inline-flex items-center rounded-lg bg-white/8 p-0.5">
                        {SPEED_OPTIONS.map((rate) => (
                          <button
                            key={rate}
                            onClick={() => handleSetSpeed(rate)}
                            title={rate <= 0.75 ? `Slow motion (${rate}×)` : `Playback speed ${rate}×`}
                            className={`min-h-[28px] px-2 rounded-md font-mono-num text-[11px] font-semibold transition-colors ${
                              playbackRate === rate
                                ? 'bg-orange-600 text-white'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {rate === 0.5 ? 'Slow 0.5×' : `${rate}×`}
                          </button>
                        ))}
                      </div>
                      <button
                        onClick={() => void handleToggleFullscreen()}
                        aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                      >
                        {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Active video metadata */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-2 border-b border-[#E2E5EA] dark:border-[#262C36]">
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-[#111318] dark:text-white leading-snug">
                    {activeVideo.title}
                  </h4>
                  <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span>{activeVideo.channelTitle}</span>
                    {activeVideo.isTrustedChannel && (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Trusted trainer
                      </span>
                    )}
                    {activeVideo.durationLabel && (
                      <span className="font-mono-num">· {activeVideo.durationLabel}</span>
                    )}
                  </p>
                </div>
                <a
                  href={activeVideo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1 shrink-0 whitespace-nowrap"
                >
                  Open on YouTube <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ) : (
            /* Honest empty/fallback state — zero fake videos or thumbnails */
            <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-6 text-center space-y-3">
              <Video className="w-8 h-8 mx-auto text-[#5A6270] dark:text-[#949BA6]" />
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-[#111318] dark:text-white">
                  No embeddable video returned for this filter
                </h4>
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6] max-w-md mx-auto leading-relaxed">
                  Try another filter above, tap Refresh, or open the exact-match YouTube search directly to watch verified trainer demonstrations.
                </p>
              </div>
              <a
                href={safeFallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold"
              >
                <Search className="w-3.5 h-3.5" /> Search "{target.exerciseName}" on YouTube
              </a>
            </div>
          )}

          {/* Coaching summary when provided by Gemini grounding */}
          {result?.summary && (
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5">
              <MentorMarkdown text={result.summary} />
            </div>
          )}

          {/* Collapsible 10-Point Technique Guide & Practice Mode */}
          {matchedExercise && coachingPreview && (
            <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] overflow-hidden">
              <button
                onClick={() => setShowTechniqueGuide((v) => !v)}
                className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-2 text-left text-xs font-bold text-[#111318] dark:text-white"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-4 h-4 text-orange-500 shrink-0" />
                  <span className="truncate">
                    Technique Guide &amp; Practice Mode (10-Point Beginner Coaching)
                  </span>
                </span>
                {showTechniqueGuide ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
              </button>
              {!showTechniqueGuide && (
                <div className="px-4 pb-3 text-[11px] text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">
                  <strong>Quick cue:</strong> {coachingPreview.breathingSimple}
                </div>
              )}
              {showTechniqueGuide && (
                <div className="px-3.5 pb-4 pt-1 border-t border-[#E2E5EA] dark:border-[#262C36]">
                  <BeginnerCoachingGuide
                    exercise={matchedExercise}
                    beginnerMode={db.sopProgress.beginnerMode}
                    voiceEnabled={db.settings.voiceEnabled}
                    onReadyToStart={() => setShowTechniqueGuide(false)}
                    compact
                  />
                </div>
              )}
            </div>
          )}

          {/* Related Exercise Videos list */}
          {videos.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#5A6270] dark:text-[#949BA6]">
                  Related Exercise Videos ({videos.length})
                </h4>
                <a
                  href={safeFallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
                >
                  More on YouTube <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="divide-y divide-[#E2E5EA] dark:divide-[#222730] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] overflow-hidden">
                {videos.map((v, idx) => {
                  const isCurrent = idx === activeIndex;
                  return (
                    <button
                      key={`${v.youtubeId}_${idx}`}
                      onClick={() => setActiveIndex(idx)}
                      className={`w-full text-left p-3 flex items-center gap-3 transition-colors ${
                        isCurrent
                          ? 'bg-orange-600/10'
                          : 'bg-white dark:bg-[#13161B] hover:bg-slate-50 dark:hover:bg-[#191D24]'
                      }`}
                    >
                      {/* Real YouTube thumbnail ONLY when provided by YouTube Data API */}
                      {v.thumbnailUrl ? (
                        <img
                          src={v.thumbnailUrl}
                          alt={v.title}
                          loading="lazy"
                          className="w-24 h-14 rounded-lg object-cover shrink-0 bg-black"
                        />
                      ) : (
                        <div
                          className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                            isCurrent
                              ? 'bg-orange-600 text-white'
                              : 'bg-[#EBECEF] dark:bg-[#1E232B] text-[#5A6270] dark:text-[#949BA6]'
                          }`}
                        >
                          <Play className="w-4 h-4 fill-current" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-semibold leading-snug line-clamp-2 ${
                            isCurrent
                              ? 'text-orange-700 dark:text-orange-300'
                              : 'text-[#111318] dark:text-white'
                          }`}
                        >
                          {v.title}
                        </p>
                        <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5 flex flex-wrap items-center gap-1">
                          <span className="truncate">{v.channelTitle}</span>
                          {v.isTrustedChannel && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">· Trusted</span>
                          )}
                          {v.durationLabel && <span className="font-mono-num">· {v.durationLabel}</span>}
                        </p>
                      </div>

                      {isCurrent && (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 shrink-0">
                          Playing
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Always-visible safe YouTube search link */}
          {videos.length === 0 && !loading && (
            <div className="text-center pt-1">
              <a
                href={safeFallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:text-orange-500 inline-flex items-center gap-1"
              >
                Open direct YouTube search <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>
      )}
    </ModalSheet>
  );
}

export interface InlineVideoTriggerBarProps {
  onWatch: () => void;
  onSearchMore: () => void;
  compact?: boolean;
}

export function InlineVideoTriggerBar({ onWatch, onSearchMore, compact = false }: InlineVideoTriggerBarProps) {
  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 ${compact ? 'gap-2' : 'gap-2.5'}`}>
      <button
        onClick={onWatch}
        className={`${
          compact ? 'min-h-[40px] text-xs' : 'min-h-[44px] text-xs'
        } px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap`}
      >
        <Play className="w-3.5 h-3.5 fill-current" /> Watch Demonstration Video
      </button>
      <button
        onClick={onSearchMore}
        className={`${
          compact ? 'min-h-[40px] text-xs' : 'min-h-[44px] text-xs'
        } px-4 rounded-xl border border-orange-500/40 bg-orange-600/8 hover:bg-orange-600/16 text-orange-700 dark:text-orange-300 font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap`}
      >
        <Search className="w-3.5 h-3.5" /> Search More Videos
      </button>
    </div>
  );
}
