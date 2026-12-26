import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Flame,
  Gauge,
  MapPin,
  Navigation,
  Pause,
  Play,
  Plus,
  Square,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { RunningSession } from '../../types/fitness';
import { estimateExerciseCalories, haversineDistanceKm } from '../../engines/calorieEngine';
import { formatDuration, formatPace, todayISO } from '../../engines/science';
import { EmptyState, MetaRow } from '../ui/Primitives';

interface GpsSample {
  lat: number;
  lon: number;
  ts: number;
  speedMs?: number | null;
}

export function RunningPerformanceTracker() {
  const { db, saveRunningSession, deleteRunningSession, toast } = useApp();

  const [tracking, setTracking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [distanceKm, setDistanceKm] = useState(0);
  const [maxSpeedKmh, setMaxSpeedKmh] = useState(0);
  const [gpsPointsCount, setGpsPointsCount] = useState(0);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'active' | 'unsupported' | 'denied'>('idle');
  const lastSampleRef = useRef<GpsSample | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const pausedRef = useRef<boolean>(false);

  // Manual entry state
  const [showManual, setShowManual] = useState(false);
  const [manualDate, setManualDate] = useState(todayISO());
  const [manualKm, setManualKm] = useState('3.0');
  const [manualMin, setManualMin] = useState('18');
  const [manualNote, setManualNote] = useState('');
  const [dupWarning, setDupWarning] = useState<RunningSession | null>(null);

  const gpsSupported = typeof navigator !== 'undefined' && 'geolocation' in navigator;

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // Elapsed timer during live GPS run
  useEffect(() => {
    if (!tracking || paused) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [tracking, paused]);

  const stopGpsWatch = () => {
    if (watchIdRef.current !== null && gpsSupported) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopGpsWatch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startGpsRun = () => {
    if (!gpsSupported) {
      setGpsStatus('unsupported');
      toast('GPS is not supported on this device — use manual entry instead', 'warning');
      setShowManual(true);
      return;
    }
    setTracking(true);
    setPaused(false);
    pausedRef.current = false;
    setStartedAt(new Date().toISOString());
    setElapsedSec(0);
    setDistanceKm(0);
    setMaxSpeedKmh(0);
    setGpsPointsCount(0);
    lastSampleRef.current = null;
    setGpsStatus('active');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        if (pausedRef.current) {
          lastSampleRef.current = null;
          return;
        }
        const { latitude, longitude, speed, accuracy } = pos.coords;
        if (accuracy && accuracy > 60) return; // Filter coarse cellular jumps
        const now = pos.timestamp || Date.now();
        const sample: GpsSample = { lat: latitude, lon: longitude, ts: now, speedMs: speed };
        setGpsPointsCount((c) => c + 1);

        if (lastSampleRef.current) {
          const prev = lastSampleRef.current;
          const dtSec = (now - prev.ts) / 1000;
          const segKm = haversineDistanceKm(prev.lat, prev.lon, latitude, longitude);
          // Filter GPS jitter (< 2m) and impossible spikes (> 13 m/s)
          if (segKm >= 0.002 && dtSec > 0 && (segKm * 1000) / dtSec <= 13) {
            setDistanceKm((d) => Number((d + segKm).toFixed(4)));
            const instKmh =
              speed && speed > 0
                ? speed * 3.6
                : (segKm / (dtSec / 3600));
            if (instKmh <= 45) {
              setMaxSpeedKmh((m) => Math.max(m, Number(instKmh.toFixed(1))));
            }
          }
        }
        lastSampleRef.current = sample;
      },
      () => {
        setGpsStatus('denied');
        toast('Location permission denied — you can still log your run manually', 'warning');
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );
  };

  const finishGpsRun = () => {
    stopGpsWatch();
    const finishedAt = new Date().toISOString();
    const safeKm = Number(Math.max(0, distanceKm).toFixed(2));
    if (safeKm < 0.05 && elapsedSec < 30) {
      setTracking(false);
      setPaused(false);
      setGpsStatus('idle');
      toast('Run too short to record', 'warning');
      return;
    }
    const durSec = Math.max(10, elapsedSec);
    const avgSpeedKmh = Number(((safeKm / (durSec / 3600)) || 0).toFixed(1));
    const paceMinPerKm = safeKm > 0.05 ? Number((durSec / 60 / safeKm).toFixed(2)) : 0;
    const est = estimateExerciseCalories({
      exerciseOrId: 'running',
      bodyWeightKg: db.profile.currentWeightKg,
      durationMinutes: durSec / 60,
      distanceKm: safeKm > 0.05 ? safeKm : undefined,
    });

    const result = saveRunningSession({
      date: todayISO(),
      startedAt: startedAt || finishedAt,
      finishedAt,
      durationSec: durSec,
      distanceKm: safeKm,
      avgSpeedKmh,
      maxSpeedKmh: Math.max(avgSpeedKmh, maxSpeedKmh),
      paceMinPerKm,
      caloriesBurned: est.calories,
      confidence: est.confidence,
      source: 'gps',
      gpsPointsCount,
    });

    if (!result.saved && result.duplicateOf) {
      toast('Skipped duplicate run — already recorded for this distance & time', 'warning');
    }
    setTracking(false);
    setPaused(false);
    setGpsStatus('idle');
  };

  const submitManualRun = (forceDuplicate = false) => {
    const km = Math.max(0.1, Number(manualKm) || 0);
    const min = Math.max(1, Number(manualMin) || 0);
    const durSec = Math.round(min * 60);
    const avgSpeedKmh = Number((km / (min / 60)).toFixed(1));
    const paceMinPerKm = Number((min / km).toFixed(2));
    const est = estimateExerciseCalories({
      exerciseOrId: 'running',
      bodyWeightKg: db.profile.currentWeightKg,
      durationMinutes: min,
      distanceKm: km,
    });

    const res = saveRunningSession(
      {
        date: manualDate,
        startedAt: new Date(`${manualDate}T07:00:00`).toISOString(),
        finishedAt: new Date().toISOString(),
        durationSec: durSec,
        distanceKm: Number(km.toFixed(2)),
        avgSpeedKmh,
        maxSpeedKmh: avgSpeedKmh,
        paceMinPerKm,
        caloriesBurned: est.calories,
        confidence: est.confidence,
        source: 'manual',
        note: manualNote.trim() || undefined,
      },
      forceDuplicate
    );

    if (!res.saved && res.duplicateOf) {
      setDupWarning(res.duplicateOf);
      return;
    }
    setDupWarning(null);
    setManualNote('');
    setShowManual(false);
  };

  const stats = useMemo(() => {
    const totalKm = db.runningSessions.reduce((s, r) => s + r.distanceKm, 0);
    const longestKm = db.runningSessions.reduce((m, r) => Math.max(m, r.distanceKm), 0);
    const topSpeed = db.runningSessions.reduce((m, r) => Math.max(m, r.maxSpeedKmh), 0);
    const bestPace = db.runningSessions
      .filter((r) => r.distanceKm >= 0.5 && r.paceMinPerKm > 0)
      .reduce((m, r) => (r.paceMinPerKm < m ? r.paceMinPerKm : m), Infinity);
    return {
      totalKm: Number(totalKm.toFixed(2)),
      longestKm: Number(longestKm.toFixed(2)),
      topSpeed: Number(topSpeed.toFixed(1)),
      bestPaceLabel:
        bestPace < Infinity
          ? `${Math.floor(bestPace)}:${String(Math.round((bestPace % 1) * 60)).padStart(2, '0')} /km`
          : '—',
    };
  }, [db.runningSessions]);

  const liveAvgSpeed = elapsedSec > 0 ? Number((distanceKm / (elapsedSec / 3600)).toFixed(1)) : 0;
  const liveCal = estimateExerciseCalories({
    exerciseOrId: 'running',
    bodyWeightKg: db.profile.currentWeightKg,
    durationMinutes: elapsedSec / 60,
    distanceKm: distanceKm > 0.05 ? distanceKm : undefined,
  });

  return (
    <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
            <Navigation className="w-4 h-4 text-orange-500" /> Running Performance Tracker
          </h3>
          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
            GPS distance tracking where supported plus manual entry with automatic duplicate protection so calories are never double-counted.
          </p>
        </div>
        {!tracking && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={startGpsRun}
              className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Play className="w-4 h-4 fill-current" /> Start GPS Run
            </button>
            <button
              onClick={() => {
                setShowManual((v) => !v);
                setDupWarning(null);
              }}
              className="min-h-[44px] px-3.5 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center gap-1.5 hover:border-orange-500/45"
            >
              <Plus className="w-4 h-4 text-orange-500" /> Log Run Manually
            </button>
          </div>
        )}
      </div>

      {/* Live GPS Session Panel */}
      {tracking && (
        <div className="rounded-2xl bg-orange-600/8 border border-orange-500/40 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
              <MapPin className="w-4 h-4" />
              {gpsStatus === 'active'
                ? `GPS Active (${gpsPointsCount} fixes)`
                : gpsStatus === 'denied'
                ? 'GPS Denied — Timer Only'
                : 'Tracking…'}
            </span>
            <span className="font-mono-num text-[#5A6270] dark:text-[#C5CBD6]">
              Est. ~{liveCal.calories} kcal ({liveCal.confidence})
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-xl bg-white dark:bg-[#13161B] p-3">
              <p className="text-[10px] text-[#5A6270]">Duration</p>
              <p className="font-mono-num text-xl font-extrabold text-[#111318] dark:text-white">
                {formatDuration(elapsedSec)}
              </p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#13161B] p-3">
              <p className="text-[10px] text-[#5A6270]">Distance</p>
              <p className="font-mono-num text-xl font-extrabold text-orange-600 dark:text-orange-400">
                {distanceKm.toFixed(2)} km
              </p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#13161B] p-3">
              <p className="text-[10px] text-[#5A6270]">Avg / Max km/h</p>
              <p className="font-mono-num text-base font-bold text-[#111318] dark:text-white">
                {liveAvgSpeed} / {Math.max(liveAvgSpeed, maxSpeedKmh)}
              </p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#13161B] p-3">
              <p className="text-[10px] text-[#5A6270]">Pace</p>
              <p className="font-mono-num text-base font-bold text-[#111318] dark:text-white">
                {formatPace(elapsedSec, distanceKm)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setPaused((p) => !p)}
              className="min-h-[44px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-white dark:bg-[#13161B] text-xs font-bold flex items-center gap-1.5"
            >
              {paused ? <Play className="w-4 h-4 text-emerald-500" /> : <Pause className="w-4 h-4 text-orange-500" />}
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button
              onClick={finishGpsRun}
              className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5 fill-current" /> Finish &amp; Save Run
            </button>
          </div>
        </div>
      )}

      {/* Manual Run Form */}
      {showManual && !tracking && (
        <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-3 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Date
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Distance (km)
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={manualKm}
                onChange={(e) => setManualKm(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Duration (min)
              <input
                type="number"
                step="1"
                min="1"
                value={manualMin}
                onChange={(e) => setManualMin(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num font-bold text-[#111318] dark:text-white"
              />
            </label>
            <label className="space-y-1 text-[#5A6270] dark:text-[#949BA6]">
              Note (optional)
              <input
                type="text"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="Road / Army trial..."
                className="w-full min-h-[42px] px-2.5 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-white"
              />
            </label>
          </div>

          {dupWarning && (
            <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 p-3 text-amber-900 dark:text-amber-200 space-y-2">
              <p className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                Possible duplicate detected! You already logged a {dupWarning.source.toUpperCase()} run of{' '}
                {dupWarning.distanceKm.toFixed(2)} km on {dupWarning.date}. Saving again may double-count calories.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setDupWarning(null)}
                  className="min-h-[38px] px-3 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] font-semibold"
                >
                  Cancel (Recommended)
                </button>
                <button
                  onClick={() => submitManualRun(true)}
                  className="min-h-[38px] px-3 rounded-lg bg-amber-600 text-white font-semibold"
                >
                  Save as Separate Run
                </button>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              onClick={() => setShowManual(false)}
              className="min-h-[42px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] font-semibold"
            >
              Close
            </button>
            <button
              onClick={() => submitManualRun(false)}
              className="min-h-[42px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold"
            >
              Save Run
            </button>
          </div>
        </div>
      )}

      {/* Personal Running Records Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
          <p className="text-[#5A6270] dark:text-[#949BA6]">Total Distance</p>
          <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white">
            {stats.totalKm} km
          </p>
        </div>
        <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
          <p className="text-[#5A6270] dark:text-[#949BA6]">Longest Run</p>
          <p className="font-mono-num text-lg font-extrabold text-orange-600 dark:text-orange-400">
            {stats.longestKm} km
          </p>
        </div>
        <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
          <p className="text-[#5A6270] dark:text-[#949BA6]">Best Pace</p>
          <p className="font-mono-num text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
            {stats.bestPaceLabel}
          </p>
        </div>
        <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] p-3">
          <p className="text-[#5A6270] dark:text-[#949BA6]">Top Speed</p>
          <p className="font-mono-num text-lg font-extrabold text-[#111318] dark:text-white flex items-center gap-1">
            <Gauge className="w-4 h-4 text-orange-500" /> {stats.topSpeed} km/h
          </p>
        </div>
      </div>

      {/* History List */}
      {db.runningSessions.length > 0 ? (
        <div className="divide-y divide-[#E2E5EA] dark:divide-[#222730] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] max-h-72 overflow-y-auto">
          {db.runningSessions.slice(0, 20).map((run) => (
            <div key={run.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0 space-y-0.5">
                <p className="font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                  <span>{run.distanceKm.toFixed(2)} km</span>
                  <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#F5F6F8] dark:bg-[#1A1E26] text-[#5A6270]">
                    {run.source}
                  </span>
                  {run.isPR && (
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                      <Trophy className="w-3 h-3" /> PR
                    </span>
                  )}
                </p>
                <MetaRow
                  items={[
                    run.date,
                    formatDuration(run.durationSec),
                    `${run.avgSpeedKmh} km/h avg`,
                    formatPace(run.durationSec, run.distanceKm),
                  ]}
                />
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono-num font-bold text-orange-600 dark:text-orange-400 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" /> ~{run.caloriesBurned}
                </span>
                <button
                  aria-label="Delete run"
                  onClick={() => deleteRunningSession(run.id)}
                  className="p-2 text-[#949BA6] hover:text-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No running sessions logged yet"
          description="Start a live GPS run or log a run manually to track pace, speed, distance PRs, and body-weight calorie estimates."
        />
      )}
    </section>
  );
}
