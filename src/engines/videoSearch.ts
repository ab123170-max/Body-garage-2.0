export type VideoFilterId =
  | 'all'
  | 'beginner'
  | 'intermediate'
  | 'advanced'
  | 'home'
  | 'gym'
  | 'no_equipment'
  | 'hypertrophy'
  | 'fat_loss'
  | 'rehab';

export interface VideoFilterOption {
  id: VideoFilterId;
  label: string;
  queryHint: string;
}

export const VIDEO_FILTER_OPTIONS: VideoFilterOption[] = [
  { id: 'all', label: 'All', queryHint: '' },
  { id: 'beginner', label: 'Beginner', queryHint: 'beginner friendly tutorial' },
  { id: 'intermediate', label: 'Intermediate', queryHint: 'intermediate proper form guide' },
  { id: 'advanced', label: 'Advanced', queryHint: 'advanced strict technique' },
  { id: 'home', label: 'Home workout', queryHint: 'at home workout form' },
  { id: 'gym', label: 'Gym workout', queryHint: 'gym setup proper form' },
  { id: 'no_equipment', label: 'Equipment-free', queryHint: 'no equipment bodyweight' },
  { id: 'hypertrophy', label: 'Muscle-building', queryHint: 'muscle building hypertrophy form cues' },
  { id: 'fat_loss', label: 'Fat-loss', queryHint: 'fat loss conditioning form' },
  { id: 'rehab', label: 'Rehab-friendly', queryHint: 'physiotherapist safe rehab form' },
];

export interface VideoSearchTarget {
  exerciseId?: string;
  exerciseName: string;
  muscleGroup?: string;
  equipment?: string;
  variation?: string;
  difficulty?: string;
  category?: string;
}

export interface VideoSearchResult {
  youtubeId: string;
  title: string;
  channelTitle: string;
  url: string;
  thumbnailUrl?: string;
  durationSec?: number;
  durationLabel?: string;
  source: 'admin_verified' | 'youtube_api' | 'gemini_grounded';
  isTrustedChannel: boolean;
  accuracyScore: number;
}

export interface VideoSearchResponse {
  query: string;
  sourceUsed: 'admin_verified' | 'youtube_api' | 'gemini_grounded' | 'fallback_only';
  fallbackSearchUrl: string;
  videos: VideoSearchResult[];
  summary?: string;
  cached: boolean;
}

const CACHE_KEY = 'musclemania_video_cache_v1';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_CACHE_ENTRIES = 60;

interface CacheEntry {
  expiresAt: number;
  data: VideoSearchResponse;
}

export function isValidYouTubeId(id?: string): id is string {
  return Boolean(id && /^[a-zA-Z0-9_-]{11}$/.test(id));
}

export function isSafeHttpUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractYouTubeIdFromInput(input?: string): string | undefined {
  if (!input) return undefined;
  const trimmed = input.trim();
  if (isValidYouTubeId(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.slice(1).split('/')[0];
      return isValidYouTubeId(id) ? id : undefined;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = u.searchParams.get('v');
      if (isValidYouTubeId(v || undefined)) return v!;
      const parts = u.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && isValidYouTubeId(parts[1])) {
        return parts[1];
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function findVideoOverride(
  overrides: Record<string, { youtubeId: string; title: string; channelTitle?: string; variation?: string }> | undefined,
  exerciseId?: string,
  exerciseName?: string
): VideoSearchResult | null {
  if (!overrides) return null;
  const candidates = [
    exerciseId,
    exerciseName?.trim().toLowerCase(),
    exerciseName?.trim(),
  ].filter((k): k is string => Boolean(k));
  for (const key of candidates) {
    const hit = overrides[key];
    if (hit && isValidYouTubeId(hit.youtubeId)) {
      return {
        youtubeId: hit.youtubeId,
        title: hit.title || `${exerciseName || 'Exercise'} Verified Form Guide`,
        channelTitle: hit.channelTitle || 'Admin Verified Mapping',
        url: `https://www.youtube.com/watch?v=${hit.youtubeId}`,
        source: 'admin_verified',
        isTrustedChannel: true,
        accuracyScore: 999,
      };
    }
  }
  return null;
}

export function formatVideoTime(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec <= 0) return '0:00';
  const rounded = Math.floor(totalSec);
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function buildAutoVideoQuery(target: VideoSearchTarget, filter: VideoFilterId = 'all'): string {
  const name = target.exerciseName.trim();
  const variation = target.variation?.trim();
  const baseLabel =
    variation && variation.toLowerCase() !== name.toLowerCase()
      ? `${name} (${variation})`
      : name;

  const filterOption = VIDEO_FILTER_OPTIONS.find((f) => f.id === filter);
  const filterCue = filterOption?.queryHint || (target.difficulty ? `${target.difficulty} tutorial` : 'proper tutorial');

  const details: string[] = ['correct form', filterCue, 'common mistakes'];
  if (target.equipment && !/bodyweight|none/i.test(target.equipment) && filter !== 'no_equipment') {
    details.push(target.equipment.toLowerCase());
  }
  if (target.category) {
    details.push(target.category.toLowerCase());
  }

  return `How to perform a proper ${baseLabel}, ${details.join(', ')}.`;
}

export function buildFallbackYouTubeUrl(query: string): string {
  const clean = query
    .replace(/^how to perform a proper\s+/i, '')
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${clean} proper form tutorial`)}`;
}

function makeCacheKey(target: VideoSearchTarget, filter: VideoFilterId): string {
  return [
    target.exerciseName.trim().toLowerCase(),
    (target.variation || '').trim().toLowerCase(),
    (target.equipment || '').trim().toLowerCase(),
    (target.difficulty || '').trim().toLowerCase(),
    filter,
  ].join('|');
}

function readCache(): Record<string, CacheEntry> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CacheEntry>;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

function writeCache(map: Record<string, CacheEntry>): void {
  try {
    const now = Date.now();
    const freshEntries = Object.entries(map)
      .filter(([, entry]) => entry && entry.expiresAt > now)
      .sort((a, b) => b[1].expiresAt - a[1].expiresAt)
      .slice(0, MAX_CACHE_ENTRIES);
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(freshEntries)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export async function searchExerciseVideos(
  target: VideoSearchTarget & { exerciseId?: string },
  filter: VideoFilterId = 'all',
  forceRefresh = false,
  overrides?: Record<string, { youtubeId: string; title: string; channelTitle?: string; variation?: string }>
): Promise<VideoSearchResponse> {
  const query = buildAutoVideoQuery(target, filter);
  const fallbackSearchUrl = buildFallbackYouTubeUrl(
    [target.exerciseName, target.variation, filter !== 'all' ? VIDEO_FILTER_OPTIONS.find((f) => f.id === filter)?.label : '']
      .filter(Boolean)
      .join(' ')
  );

  // Always check verified admin mapping first (unless user explicitly requested a different variation filter)
  const adminMatch = filter === 'all' ? findVideoOverride(overrides, target.exerciseId, target.exerciseName) : null;
  if (adminMatch && !forceRefresh) {
    return {
      query,
      sourceUsed: 'admin_verified',
      fallbackSearchUrl,
      videos: [adminMatch],
      summary: 'Showing the verified video mapping configured for this exercise.',
      cached: true,
    };
  }

  const key = makeCacheKey(target, filter);
  if (!forceRefresh) {
    const cache = readCache();
    const hit = cache[key];
    if (hit && hit.expiresAt > Date.now() && Array.isArray(hit.data.videos)) {
      return {
        ...hit.data,
        cached: true,
      };
    }
  }

  try {
    const res = await fetch('/api/videos/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        exerciseName: target.exerciseName,
        muscleGroup: target.muscleGroup,
        equipment: target.equipment,
        variation: target.variation,
        difficulty: target.difficulty,
        filter: filter === 'all' ? undefined : filter,
      }),
    });

    if (!res.ok) {
      return {
        query,
        sourceUsed: 'fallback_only',
        fallbackSearchUrl,
        videos: [],
        cached: false,
      };
    }

    const payload = (await res.json()) as Partial<VideoSearchResponse>;
    const sanitizedVideos: VideoSearchResult[] = Array.isArray(payload.videos)
      ? payload.videos
          .filter((v): v is VideoSearchResult => Boolean(v && isValidYouTubeId(v.youtubeId) && isSafeHttpUrl(v.url)))
          .map((v) => ({
            ...v,
            thumbnailUrl: v.thumbnailUrl && isSafeHttpUrl(v.thumbnailUrl) ? v.thumbnailUrl : undefined,
            title: String(v.title || `${target.exerciseName} Form Guide`),
            channelTitle: String(v.channelTitle || 'YouTube'),
          }))
      : [];

    const response: VideoSearchResponse = {
      query: typeof payload.query === 'string' && payload.query.trim() ? payload.query : query,
      sourceUsed:
        payload.sourceUsed === 'youtube_api' || payload.sourceUsed === 'gemini_grounded'
          ? payload.sourceUsed
          : 'fallback_only',
      fallbackSearchUrl: isSafeHttpUrl(payload.fallbackSearchUrl)
        ? payload.fallbackSearchUrl!
        : fallbackSearchUrl,
      videos: sanitizedVideos,
      summary: typeof payload.summary === 'string' ? payload.summary : undefined,
      cached: Boolean(payload.cached),
    };

    // Only persist valid responses that returned videos (or explicit non-error YouTube API responses)
    if (sanitizedVideos.length > 0) {
      const cache = readCache();
      cache[key] = {
        expiresAt: Date.now() + CACHE_TTL_MS,
        data: response,
      };
      writeCache(cache);
    }

    return response;
  } catch {
    return {
      query,
      sourceUsed: 'fallback_only',
      fallbackSearchUrl,
      videos: [],
      cached: false,
    };
  }
}
