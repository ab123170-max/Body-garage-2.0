import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';

interface CameraPoseMonitorProps {
  exerciseName: string;
  onDetectedRepsChange: (reps: number, postureNotes: string[]) => void;
  onConfirmReps: (reps: number, postureNotes: string[]) => void;
}

/**
 * Opt-in, 100% on-device camera movement-cycle estimator.
 *
 * PRIVACY & HONESTY GUARANTEES:
 * - Never activates automatically or secretly. Requires explicit consent + permission click.
 * - Zero footage is uploaded, recorded, or stored. Frames are processed purely in RAM on an 80x60 canvas.
 * - Uses frame-difference vertical centroid oscillation (NOT a clinical 3D pose model) to estimate
 *   movement cycles, shallow/incomplete reps, and lateral sway. Detected reps always require user confirmation.
 */
export function CameraPoseMonitor({
  exerciseName,
  onDetectedRepsChange,
  onConfirmReps,
}: CameraPoseMonitorProps) {
  const [consentChecked, setConsentChecked] = useState(false);
  const [active, setActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [candidateReps, setCandidateReps] = useState(0);
  const [shallowWarnings, setShallowWarnings] = useState(0);
  const [swayWarnings, setSwayWarnings] = useState(0);
  const [motionEnergy, setMotionEnergy] = useState(0);
  const [postureCue, setPostureCue] = useState('Stand centered in frame with full upper/lower body visible.');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const prevGrayRef = useRef<Uint8Array | null>(null);
  const lastFrameMsRef = useRef(0);
  const phaseRef = useRef<'rest' | 'moving'>('rest');
  const cyclePeakEnergyRef = useRef(0);
  const cycleStartMsRef = useRef(0);
  const baselineXRef = useRef<number | null>(null);
  const postureNotesRef = useRef<Set<string>>(new Set());
  const repCountRef = useRef(0);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    prevGrayRef.current = null;
    setActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const processLoop = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    const now = performance.now();
    // Battery-friendly ~8 FPS processing
    if (now - lastFrameMsRef.current >= 120 && video.readyState >= 2) {
      lastFrameMsRef.current = now;
      const w = 80;
      const h = 60;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, w, h);
        const img = ctx.getImageData(0, 0, w, h).data;
        const gray = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) {
          const p = i * 4;
          gray[i] = (img[p] * 0.299 + img[p + 1] * 0.587 + img[p + 2] * 0.114) | 0;
        }

        const prev = prevGrayRef.current;
        if (prev) {
          let activePixels = 0;
          let sumX = 0;
          let sumY = 0;
          let energySum = 0;
          const DIFF_THRESH = 22;

          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const idx = y * w + x;
              const d = Math.abs(gray[idx] - prev[idx]);
              if (d >= DIFF_THRESH) {
                activePixels += 1;
                sumX += x;
                sumY += y;
                energySum += d;
              }
            }
          }

          const energyPct = Math.min(100, Math.round((energySum / (w * h * 45)) * 100));
          setMotionEnergy(energyPct);

          if (activePixels > 45) {
            const cx = sumX / activePixels;
            if (baselineXRef.current === null) {
              baselineXRef.current = cx;
            } else {
              baselineXRef.current = baselineXRef.current * 0.96 + cx * 0.04;
            }
            const swayPx = Math.abs(cx - baselineXRef.current);
            if (swayPx > 14) {
              const note = 'Lateral sway detected — brace your core and stay stacked.';
              setPostureCue(note);
              setSwayWarnings((c) => c + 1);
              postureNotesRef.current.add(note);
            }
          }

          const START_THRESH = 14;
          const END_THRESH = 7;

          if (phaseRef.current === 'rest' && energyPct >= START_THRESH) {
            phaseRef.current = 'moving';
            cyclePeakEnergyRef.current = energyPct;
            cycleStartMsRef.current = now;
          } else if (phaseRef.current === 'moving') {
            cyclePeakEnergyRef.current = Math.max(cyclePeakEnergyRef.current, energyPct);
            if (energyPct <= END_THRESH) {
              phaseRef.current = 'rest';
              const cycleMs = now - cycleStartMsRef.current;
              if (cycleMs >= 750 && cyclePeakEnergyRef.current >= 22) {
                repCountRef.current += 1;
                setCandidateReps(repCountRef.current);
                setPostureCue(`Good controlled cycle (${(cycleMs / 1000).toFixed(1)}s). Keep moving smoothly.`);
                onDetectedRepsChange(repCountRef.current, Array.from(postureNotesRef.current));
              } else if (cycleMs >= 350 && cyclePeakEnergyRef.current < 22) {
                const note = 'Possible shallow/incomplete rep — aim for full controlled range of motion.';
                setPostureCue(note);
                setShallowWarnings((c) => c + 1);
                postureNotesRef.current.add(note);
              }
            }
          }
        }
        prevGrayRef.current = gray;
      }
    }

    rafRef.current = window.requestAnimationFrame(processLoop);
  }, [onDetectedRepsChange]);

  const startCamera = async () => {
    setErrorMsg(null);
    if (!consentChecked) {
      setErrorMsg('Please confirm the on-device camera consent box first.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Camera access is not supported in this browser. Use Manual or Motion Sensor mode.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      prevGrayRef.current = null;
      baselineXRef.current = null;
      phaseRef.current = 'rest';
      setActive(true);
      rafRef.current = window.requestAnimationFrame(processLoop);
    } catch {
      setErrorMsg('Camera permission denied or unavailable. Manual tracking continues normally.');
      stopCamera();
    }
  };

  const resetCounts = () => {
    repCountRef.current = 0;
    postureNotesRef.current.clear();
    setCandidateReps(0);
    setShallowWarnings(0);
    setSwayWarnings(0);
    setPostureCue('Counts cleared. Move steadily inside the frame.');
    onDetectedRepsChange(0, []);
  };

  return (
    <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#161A22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#111318] dark:text-white">
              Optional Camera Motion Monitor (On-Device Only)
            </p>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] leading-relaxed mt-0.5">
              Zero video is uploaded or saved. Uses lightweight local movement-cycle analysis for{' '}
              <strong>{exerciseName}</strong> (not a clinical 3D pose model) — always confirm estimated reps.
            </p>
          </div>
        </div>
        {active && (
          <button
            onClick={stopCamera}
            className="min-h-[34px] px-3 rounded-lg bg-red-600 text-white text-[11px] font-bold flex items-center gap-1 shrink-0"
          >
            <CameraOff className="w-3.5 h-3.5" /> Stop
          </button>
        )}
      </div>

      {!active ? (
        <div className="space-y-2.5">
          <label className="flex items-start gap-2 text-[11px] text-[#111318] dark:text-[#E5E9F0] cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="accent-orange-600 mt-0.5"
            />
            <span>
              I give permission to open my camera strictly for on-device movement estimation during this set.
              Nothing is recorded or uploaded.
            </span>
          </label>
          <button
            onClick={startCamera}
            className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold flex items-center gap-1.5"
          >
            <Camera className="w-4 h-4" /> Request Camera Permission & Start
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3]">
              <video
                ref={videoRef}
                muted
                playsInline
                className="w-full h-full object-cover scale-x-[-1]"
              />
              <canvas ref={canvasRef} width={80} height={60} className="hidden" />
              <div className="absolute bottom-2 left-2 right-2 bg-black/70 text-white text-[10px] px-2 py-1 rounded-lg flex items-center justify-between">
                <span>On-Device · Not Recording</span>
                <span className="font-mono-num">Motion {motionEnergy}%</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-white dark:bg-[#111419] p-2 border border-[#E2E5EA] dark:border-[#222730]">
                  <p className="text-[10px] text-[#5A6270]">Est. Reps</p>
                  <p className="font-mono-num text-xl font-extrabold text-amber-600 dark:text-amber-400">
                    {candidateReps}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#111419] p-2 border border-[#E2E5EA] dark:border-[#222730]">
                  <p className="text-[10px] text-[#5A6270]">Shallow</p>
                  <p className="font-mono-num text-lg font-bold text-[#111318] dark:text-white">
                    {shallowWarnings}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#111419] p-2 border border-[#E2E5EA] dark:border-[#222730]">
                  <p className="text-[10px] text-[#5A6270]">Sway</p>
                  <p className="font-mono-num text-lg font-bold text-[#111318] dark:text-white">
                    {swayWarnings}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-[#111318] dark:text-[#E5E9F0] bg-white dark:bg-[#111419] rounded-xl p-2.5 border border-[#E2E5EA] dark:border-[#222730]">
                {postureCue}
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => onConfirmReps(candidateReps, Array.from(postureNotesRef.current))}
                  disabled={candidateReps <= 0}
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold flex items-center justify-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Confirm {candidateReps} Reps
                </button>
                <button
                  onClick={resetCounts}
                  className="min-h-[38px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] font-semibold flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          {errorMsg}
        </p>
      )}
    </div>
  );
}
