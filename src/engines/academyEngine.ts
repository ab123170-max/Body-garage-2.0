import {
  CareerSelectionProfile,
  MockTestEventResult,
  MockTestResult,
  PrepDurationWeeks,
  RunningRecord,
  StandardDistanceM,
} from '../types/fitness';
import { AcademyDayTemplate, AcademyProgramSpec } from '../data/academyData';
import { todayISO } from './science';

export const STANDARD_DISTANCES_M: StandardDistanceM[] = [
  100, 200, 400, 800, 1500, 1600, 2400, 3000, 5000,
];

export const PREP_DURATION_OPTIONS: PrepDurationWeeks[] = [4, 8, 12, 16, 24];

export function formatDistanceLabel(m: number): string {
  if (m >= 1000) {
    const km = m / 1000;
    return Number.isInteger(km) ? `${km} km` : `${km.toFixed(1)} km`;
  }
  return `${m} m`;
}

export function calculateRunMetrics(distanceM: number, durationSec: number): {
  avgSpeedKmh: number;
  paceMinPerKm: number;
  speedMs: number;
} {
  if (distanceM <= 0 || durationSec <= 0) {
    return { avgSpeedKmh: 0, paceMinPerKm: 0, speedMs: 0 };
  }
  const distanceKm = distanceM / 1000;
  const durationHours = durationSec / 3600;
  const durationMin = durationSec / 60;
  const avgSpeedKmh = Math.round((distanceKm / durationHours) * 100) / 100;
  const paceMinPerKm = Math.round((durationMin / distanceKm) * 100) / 100;
  const speedMs = Math.round((distanceM / durationSec) * 100) / 100;
  return { avgSpeedKmh, paceMinPerKm, speedMs };
}

export function formatPace(paceMinPerKm: number): string {
  if (!paceMinPerKm || !Number.isFinite(paceMinPerKm)) return '—';
  const mins = Math.floor(paceMinPerKm);
  const secs = Math.round((paceMinPerKm - mins) * 60);
  if (secs === 60) return `${mins + 1}:00 /km`;
  return `${mins}:${secs.toString().padStart(2, '0')} /km`;
}

export interface DistancePRSummary {
  distanceM: StandardDistanceM;
  bestSec: number;
  latestSec: number;
  count: number;
  bestPace: string;
  improvementSec: number; // positive means faster than first attempt
}

export function computeRunningPRs(records: RunningRecord[]): DistancePRSummary[] {
  const summaries: DistancePRSummary[] = [];
  STANDARD_DISTANCES_M.forEach((dist) => {
    const group = records
      .filter((r) => r.distanceM === dist && r.durationSec > 0)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (group.length === 0) return;
    const bestRec = group.reduce((best, cur) => (cur.durationSec < best.durationSec ? cur : best));
    const first = group[0];
    const latest = group[group.length - 1];
    summaries.push({
      distanceM: dist,
      bestSec: bestRec.durationSec,
      latestSec: latest.durationSec,
      count: group.length,
      bestPace: formatPace(bestRec.paceMinPerKm),
      improvementSec: first.durationSec - latest.durationSec,
    });
  });
  return summaries;
}

export function getWeeklyRunImprovement(records: RunningRecord[]): {
  runsThisWeek: number;
  distanceThisWeekM: number;
  distanceLastWeekM: number;
  volumeChangePct: number;
} {
  const now = Date.now();
  const dayMs = 86400000;
  const startThisWeek = now - 7 * dayMs;
  const startLastWeek = now - 14 * dayMs;

  let runsThisWeek = 0;
  let distanceThisWeekM = 0;
  let distanceLastWeekM = 0;

  records.forEach((r) => {
    const t = new Date(r.date + 'T12:00:00').getTime();
    if (t >= startThisWeek) {
      runsThisWeek += 1;
      distanceThisWeekM += r.distanceM;
    } else if (t >= startLastWeek) {
      distanceLastWeekM += r.distanceM;
    }
  });

  const volumeChangePct =
    distanceLastWeekM > 0
      ? Math.round(((distanceThisWeekM - distanceLastWeekM) / distanceLastWeekM) * 100)
      : 0;

  return { runsThisWeek, distanceThisWeekM, distanceLastWeekM, volumeChangePct };
}

export function getRecommendedIntervals(distanceM: StandardDistanceM, ability: CareerSelectionProfile['runningAbility']): {
  title: string;
  sets: string;
  effort: string;
  rest: string;
}[] {
  const mult = ability === 'beginner' ? 0.75 : ability === 'developing' ? 1 : ability === 'solid' ? 1.15 : 1.3;
  const reps = (base: number) => Math.max(2, Math.round(base * mult));

  if (distanceM <= 200) {
    return [
      { title: 'Acceleration Build-Ups', sets: `${reps(4)} × ${distanceM}m`, effort: '85–90% fast & relaxed', rest: '2.5 min walk' },
      { title: 'Flying Strides', sets: `${reps(3)} × 60m`, effort: 'Smooth tall posture', rest: '2 min walk' },
    ];
  }
  if (distanceM <= 800) {
    return [
      { title: 'Controlled Speed Repeats', sets: `${reps(4)} × ${distanceM}m`, effort: 'RPE 7–8 steady strong', rest: '90–120s easy jog/walk' },
      { title: 'Split Recovery Run', sets: '1 × 15 min easy', effort: 'Conversational recovery', rest: 'Continuous' },
    ];
  }
  return [
    { title: 'Threshold Cruise Intervals', sets: `${reps(3)} × ${Math.min(800, Math.round(distanceM / 3 / 100) * 100)}m`, effort: 'Comfortably hard (RPE 7)', rest: '2 min easy jog' },
    { title: 'Aerobic Base Run', sets: `1 × ${formatDistanceLabel(distanceM)}`, effort: 'Easy steady cadence', rest: 'Continuous' },
  ];
}

export interface AdaptiveWeekPlan {
  weekNumber: number;
  totalWeeks: PrepDurationWeeks;
  phaseLabel: 'Base Foundation' | 'Progressive Build' | 'Peak Conditioning' | 'Deload / Recovery' | 'Taper & Practice Test';
  volumeMultiplier: number;
  safetyNote: string;
  days: (AcademyDayTemplate & { dayKey: string; scaledHint: string })[];
}

export function generateAdaptiveWeekPlan(
  program: AcademyProgramSpec,
  weekNumber: number,
  profile: CareerSelectionProfile
): AdaptiveWeekPlan {
  const totalWeeks = profile.prepWeeks;
  const clampedWeek = Math.max(1, Math.min(totalWeeks, weekNumber));
  const progress = clampedWeek / totalWeeks;

  const isDeloadWeek = totalWeeks >= 8 && clampedWeek % 4 === 0 && clampedWeek < totalWeeks;
  const isTaperWeek = clampedWeek === totalWeeks;

  let phaseLabel: AdaptiveWeekPlan['phaseLabel'] = 'Base Foundation';
  let volumeMultiplier = 0.85;
  let safetyNote = 'Focus on clean movement mechanics, gradual running cadence, and zero missed warm-ups.';

  if (isTaperWeek) {
    phaseLabel = 'Taper & Practice Test';
    volumeMultiplier = 0.7;
    safetyNote = 'Reduced fatigue week — schedule one practice mock selection test mid-week and prioritize sleep.';
  } else if (isDeloadWeek) {
    phaseLabel = 'Deload / Recovery';
    volumeMultiplier = 0.7;
    safetyNote = 'Planned recovery week to let joints, tendons, and nervous system adapt safely before building again.';
  } else if (progress <= 0.35) {
    phaseLabel = 'Base Foundation';
    volumeMultiplier = 0.85;
    safetyNote = 'Keep running effort conversational (~75%). Avoid maximum-effort sets daily.';
  } else if (progress <= 0.75) {
    phaseLabel = 'Progressive Build';
    volumeMultiplier = 1.0 + (progress - 0.35) * 0.25;
    safetyNote = 'Gradually progress total weekly volume by no more than ~10% per week.';
  } else {
    phaseLabel = 'Peak Conditioning';
    volumeMultiplier = 1.15;
    safetyNote = 'Maintain sharp technique under fatigue and include strict cool-down stretching after every session.';
  }

  const abilityFactor =
    profile.runningAbility === 'beginner'
      ? 0.75
      : profile.runningAbility === 'developing'
      ? 0.9
      : profile.runningAbility === 'solid'
      ? 1.05
      : 1.15;

  const finalScale = Math.round(volumeMultiplier * abilityFactor * 100) / 100;
  const scaledPush = Math.max(5, Math.round(profile.pushupCapacity * 0.65 * finalScale));
  const scaledSit = Math.max(8, Math.round(profile.situpCapacity * 0.65 * finalScale));
  const scaledPull = Math.max(1, Math.round(profile.pullupCapacity * 0.7 * finalScale));
  const scaledPlank = Math.max(15, Math.round(profile.plankDurationSec * 0.75 * finalScale));

  const injuryCaution = profile.injuryLimitations.trim()
    ? ` Injury note (${profile.injuryLimitations.trim()}): substitute impact drills with low-impact work and stop if painful.`
    : '';

  const days = program.weekTemplate.map((day) => {
    const dayKey = `${program.id}_w${clampedWeek}_d${day.dayNumber}`;
    let scaledHint = day.isRecovery
      ? 'Recovery priority — light mobility only.'
      : `Suggested working sets: ~${scaledPush} push-ups · ~${scaledSit} sit-ups · ~${scaledPull} pull-ups/negatives · ${scaledPlank}s plank`;

    if (day.dayNumber === 6 && isTaperWeek) {
      scaledHint = 'Optional full Mock Selection Test (practice simulation only).';
    }

    return {
      ...day,
      dayKey,
      scaledHint,
    };
  });

  return {
    weekNumber: clampedWeek,
    totalWeeks,
    phaseLabel,
    volumeMultiplier: finalScale,
    safetyNote: safetyNote + injuryCaution,
    days,
  };
}

export function evaluateMockTest(
  careerId: string,
  careerName: string,
  events: Omit<MockTestEventResult, 'passedPractice'>[],
  note?: string
): Omit<MockTestResult, 'id' | 'timestamp'> {
  const evaluated: MockTestEventResult[] = events.map((ev) => {
    const passedPractice =
      ev.userValue > 0 &&
      (ev.lowerIsBetter ? ev.userValue <= ev.targetValue : ev.userValue >= ev.targetValue);
    return { ...ev, passedPractice };
  });

  const passedCount = evaluated.filter((e) => e.passedPractice).length;
  const totalCount = evaluated.length;
  const readinessPct = totalCount > 0 ? Math.round((passedCount / totalCount) * 100) : 0;
  const weakAreas = evaluated.filter((e) => !e.passedPractice).map((e) => e.label);

  let nextRecommendation = 'Maintain current balanced schedule with proper recovery and retest in 2–4 weeks.';
  if (weakAreas.some((w) => w.toLowerCase().includes('run') || w.toLowerCase().includes('sprint'))) {
    nextRecommendation = 'Prioritize 2 easy aerobic runs + 1 controlled interval session per week, building distance gradually.';
  } else if (weakAreas.some((w) => w.toLowerCase().includes('pull'))) {
    nextRecommendation = 'Run the Chin-Up Trainer progression ladder (Scapular Pulls → Negatives → Assisted → Full) 3×/week.';
  } else if (weakAreas.some((w) => w.toLowerCase().includes('push') || w.toLowerCase().includes('sit') || w.toLowerCase().includes('plank'))) {
    nextRecommendation = 'Use the Push-Up, Sit-Up, and Plank Trainers with crisp form and progressive daily volume targets.';
  }

  return {
    careerId,
    careerName,
    date: todayISO(),
    events: evaluated,
    passedCount,
    totalCount,
    readinessPct,
    weakAreas,
    nextRecommendation,
    note,
  };
}

export function isSafeHttpUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
