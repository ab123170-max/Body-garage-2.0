import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  Camera,
  CheckCircle2,
  Pause,
  Play,
  Square,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateBMI,
  calculateNavyBodyFat,
  estimateBodyFatPct,
  estimateCardioCalories,
  formatDistance,
  formatDuration,
  formatPace,
  formatWeight,
  inputToKg,
  shortDateLabel,
  todayISO,
  weightValue,
} from '../engines/science';
import {
  determineTransformationStage,
  evaluateAchievements,
  getDailyVolumeSeries,
  getStrengthProgressionSeries,
  getWeeklyMuscleFrequency,
} from '../engines/analytics';
import { CardioModality } from '../types/fitness';
import { EXERCISES } from '../data/exercises';
import { EmptyState, MetaRow } from '../components/ui/Primitives';
import { IndividualMuscleDashboard } from '../components/bodygarage/IndividualMuscleDashboard';
import { WorkoutMemoryPanel } from '../components/memory/WorkoutMemoryPanel';
import { UnifiedWeeklyReportCard } from '../components/progress/UnifiedWeeklyReportCard';

type ProgressTab = 'transformation' | 'memory' | 'muscles' | 'cardio' | 'analytics' | 'achievements';

export function ProgressView() {
  const {
    db,
    addWeightRecord,
    deleteWeightRecord,
    addBodyMeasurement,
    addProgressPhoto,
    deleteProgressPhoto,
    addActivityRecord,
    deleteActivityRecord,
    toast,
  } = useApp();

  const [tab, setTab] = useState<ProgressTab>('transformation');

  // Transformation forms
  const [weightInput, setWeightInput] = useState(weightValue(db.profile.currentWeightKg, db.settings.units));
  const [weightNote, setWeightNote] = useState('');
  const [waist, setWaist] = useState('');
  const [chest, setChest] = useState('');
  const [arms, setArms] = useState('');
  const [thighs, setThighs] = useState('');
  const [calves, setCalves] = useState('');
  const [forearms, setForearms] = useState('');
  const [shoulders, setShoulders] = useState('');
  const [glutes, setGlutes] = useState('');
  const [hips, setHips] = useState('');
  const [neck, setNeck] = useState('');
  const [photoPose, setPhotoPose] = useState<'Front' | 'Back' | 'Side'>('Front');

  // Cardio live tracker
  const [cardioModality, setCardioModality] = useState<CardioModality>('Running');
  const [cardioRunning, setCardioRunning] = useState(false);
  const [cardioPaused, setCardioPaused] = useState(false);
  const [cardioElapsed, setCardioElapsed] = useState(0);
  const [cardioDistInput, setCardioDistInput] = useState('3.0');
  const [manualDurationMin, setManualDurationMin] = useState('30');
  const [manualDistanceKm, setManualDistanceKm] = useState('3.5');
  const [manualSteps, setManualSteps] = useState('4500');

  // Analytics exercise selector
  const [selectedExId, setSelectedExId] = useState('bb_bench_press');

  useEffect(() => {
    if (!cardioRunning || cardioPaused) return;
    const t = setInterval(() => setCardioElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [cardioRunning, cardioPaused]);

  useEffect(() => {
    const valid: ProgressTab[] = ['transformation', 'memory', 'muscles', 'cardio', 'analytics', 'achievements'];
    const applyRequested = () => {
      try {
        const req = sessionStorage.getItem('mm_open_progress_tab') as ProgressTab | null;
        if (req && valid.includes(req)) {
          sessionStorage.removeItem('mm_open_progress_tab');
          setTab(req);
        }
      } catch {
        // ignore
      }
    };
    applyRequested();
    window.addEventListener('mm:progress-tab', applyRequested);
    return () => window.removeEventListener('mm:progress-tab', applyRequested);
  }, []);

  const transformation = useMemo(
    () => determineTransformationStage(db.profile, db.workoutSessions, db.weightRecords),
    [db.profile, db.workoutSessions, db.weightRecords]
  );

  const bmi = calculateBMI(db.profile.currentWeightKg, db.profile.heightCm);
  const latestMeas = db.bodyMeasurements[db.bodyMeasurements.length - 1];
  const navyBF =
    latestMeas?.waistCm && latestMeas?.neckCm
      ? calculateNavyBodyFat(db.profile.gender, db.profile.heightCm, latestMeas.waistCm, latestMeas.neckCm, latestMeas.hipsCm)
      : null;
  const estBF = navyBF ?? estimateBodyFatPct(bmi.value, db.profile.age, db.profile.gender);

  const volumeSeries = useMemo(() => getDailyVolumeSeries(db.workoutSessions, 14), [db.workoutSessions]);
  const muscleFreq = useMemo(() => getWeeklyMuscleFrequency(db.workoutSessions, 7), [db.workoutSessions]);
  const strengthSeries = useMemo(
    () => getStrengthProgressionSeries(db.workoutSessions, selectedExId),
    [db.workoutSessions, selectedExId]
  );
  const { list: achievements, level, xp, nextLevelXp } = useMemo(
    () => evaluateAchievements(db.workoutSessions, db.foodLogs, db.activityRecords, db.weightRecords),
    [db.workoutSessions, db.foodLogs, db.activityRecords, db.weightRecords]
  );

  const handleSaveWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const kg = inputToKg(Number(weightInput) || 0, db.settings.units);
    if (kg <= 20) return;
    addWeightRecord({
      date: todayISO(),
      weightKg: Number(kg.toFixed(2)),
      bodyFatEstimatePct: estBF,
      note: weightNote.trim() || undefined,
    });
    setWeightNote('');
  };

  const handleSaveMeasurements = (e: React.FormEvent) => {
    e.preventDefault();
    addBodyMeasurement({
      date: todayISO(),
      waistCm: waist ? Number(waist) : undefined,
      chestCm: chest ? Number(chest) : undefined,
      armsCm: arms ? Number(arms) : undefined,
      forearmsCm: forearms ? Number(forearms) : undefined,
      thighsCm: thighs ? Number(thighs) : undefined,
      calvesCm: calves ? Number(calves) : undefined,
      glutesCm: glutes ? Number(glutes) : undefined,
      shouldersCm: shoulders ? Number(shoulders) : undefined,
      hipsCm: hips ? Number(hips) : undefined,
      neckCm: neck ? Number(neck) : undefined,
    });
    setWaist('');
    setChest('');
    setArms('');
    setForearms('');
    setThighs('');
    setCalves('');
    setGlutes('');
    setShoulders('');
    setHips('');
    setNeck('');
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 540;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.72);
        addProgressPhoto({ date: todayISO(), pose: photoPose, dataUrl: compressed });
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleStopAndSaveCardio = () => {
    if (cardioElapsed < 10) {
      toast('Record at least 10 seconds to save an activity.', 'warning');
      setCardioRunning(false);
      setCardioElapsed(0);
      return;
    }
    const dist = Math.max(0, Number(cardioDistInput) || 0);
    const estCals = estimateCardioCalories(cardioModality, cardioElapsed, db.profile.currentWeightKg, dist);
    const hours = cardioElapsed / 3600;
    addActivityRecord({
      date: todayISO(),
      modality: cardioModality,
      durationSec: cardioElapsed,
      distanceKm: dist,
      steps: cardioModality === 'Walking' || cardioModality === 'Running' ? Math.round(dist * 1300) : undefined,
      estimatedCalories: estCals,
      avgPaceMinPerKm: dist > 0.05 ? cardioElapsed / 60 / dist : undefined,
      avgSpeedKmh: hours > 0 && dist > 0 ? Number((dist / hours).toFixed(1)) : undefined,
      source: 'timer',
    });
    setCardioRunning(false);
    setCardioPaused(false);
    setCardioElapsed(0);
  };

  const handleManualCardio = (e: React.FormEvent) => {
    e.preventDefault();
    const durationSec = Math.max(60, (Number(manualDurationMin) || 0) * 60);
    const dist = Math.max(0, Number(manualDistanceKm) || 0);
    const steps = Number(manualSteps) || 0;
    const estCals = estimateCardioCalories(cardioModality, durationSec, db.profile.currentWeightKg, dist);
    addActivityRecord({
      date: todayISO(),
      modality: cardioModality,
      durationSec,
      distanceKm: dist,
      steps: steps > 0 ? steps : undefined,
      estimatedCalories: estCals,
      avgPaceMinPerKm: dist > 0.05 ? durationSec / 60 / dist : undefined,
      avgSpeedKmh: dist > 0 ? Number((dist / (durationSec / 3600)).toFixed(1)) : undefined,
      source: 'manual',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111318] dark:text-white">
            Progress, Cardio & Analytics
          </h1>
          <p className="text-sm text-[#5A6270] dark:text-[#949BA6] mt-1">
            Body transformation stages, manual/timed cardio, real-data charts, and achievements.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730]">
          {(
            [
              { id: 'transformation', label: 'Transformation' },
              { id: 'memory', label: 'Memory & Calendar' },
              { id: 'muscles', label: 'Muscle Lab' },
              { id: 'cardio', label: 'Cardio' },
              { id: 'analytics', label: 'Analytics' },
              { id: 'achievements', label: 'Badges' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                  : 'text-[#5A6270] dark:text-[#949BA6]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: BODY TRANSFORMATION */}
      {tab === 'transformation' && (
        <div className="space-y-6">
          {/* 6 Transformation Stages */}
          <section className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#111318] dark:text-white">
                  Current Stage: {transformation.stage}
                </h2>
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                  Sustainable progress focuses on consistent execution rather than unrealistic deadlines.
                </p>
              </div>
              <span className="font-mono-num text-xs text-orange-600 dark:text-orange-400 font-semibold">
                Stage {transformation.stageIndex + 1} / {transformation.stages.length}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {transformation.stages.map((st, idx) => {
                const isCurrent = idx === transformation.stageIndex;
                return (
                  <div
                    key={st.name}
                    className={`rounded-xl p-3.5 border text-xs ${
                      isCurrent
                        ? 'bg-orange-600/10 border-orange-500/40 text-[#111318] dark:text-white'
                        : 'bg-[#F9FAFB] dark:bg-[#171B22] border-[#E2E5EA] dark:border-[#222730] text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    <p className="font-bold">
                      {idx + 1}. {st.name}
                    </p>
                    <p className="mt-1 leading-relaxed opacity-90">{st.summary}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Weight & Measurement Loggers */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 space-y-5">
              <form
                onSubmit={handleSaveWeight}
                className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#111318] dark:text-white">Log Body Weight</h3>
                  <span className="font-mono-num text-xs text-[#5A6270] dark:text-[#949BA6]">
                    Est. BF: {estBF}% {navyBF ? '(Navy)' : '(BMI formula)'}
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.1"
                    value={weightInput}
                    onChange={(e) => setWeightInput(Number(e.target.value))}
                    aria-label="Weight"
                    className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-sm font-semibold"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold"
                  >
                    Save ({db.settings.units === 'imperial' ? 'lb' : 'kg'})
                  </button>
                </div>
                <input
                  type="text"
                  value={weightNote}
                  onChange={(e) => setWeightNote(e.target.value)}
                  placeholder="Optional note (e.g., morning fasted)"
                  className="w-full min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
                />
              </form>

              <form
                onSubmit={handleSaveMeasurements}
                className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-[#111318] dark:text-white">Tape Measurements (cm)</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <input type="number" step="0.5" placeholder="Waist" value={waist} onChange={(e) => setWaist(e.target.value)} className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                  <input type="number" step="0.5" placeholder="Chest" value={chest} onChange={(e) => setChest(e.target.value)} className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                  <input type="number" step="0.5" placeholder="Arms" value={arms} onChange={(e) => setArms(e.target.value)} className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                  <input type="number" step="0.5" placeholder="Forearms" value={forearms} onChange={(e) => setForearms(e.target.value)} className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                  <input type="number" step="0.5" placeholder="Shoulders" value={shoulders} onChange={(e) => setShoulders(e.target.value)} className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                  <input type="number" step="0.5" placeholder="Thighs" value={thighs} onChange={(e) => setThighs(e.target.value)} className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                  <input type="number" step="0.5" placeholder="Calves" value={calves} onChange={(e) => setCalves(e.target.value)} className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                  <input type="number" step="0.5" placeholder="Glutes" value={glutes} onChange={(e) => setGlutes(e.target.value)} className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                  <input type="number" step="0.5" placeholder="Hips" value={hips} onChange={(e) => setHips(e.target.value)} className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                  <input type="number" step="0.5" placeholder="Neck" value={neck} onChange={(e) => setNeck(e.target.value)} className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                </div>
                <button type="submit" className="w-full min-h-[40px] rounded-xl bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] text-xs font-semibold">
                  Save Measurements
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 space-y-5">
              <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5">
                <h3 className="text-sm font-bold text-[#111318] dark:text-white">Weight Trend</h3>
                {db.weightRecords.length === 0 ? (
                  <p className="text-xs text-[#5A6270] dark:text-[#949BA6] py-8 text-center">
                    Log your first body weight check-in on the left to plot your transformation trend.
                  </p>
                ) : (
                  <>
                    <div className="h-52 mt-3">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={db.weightRecords.map((w) => ({
                            date: shortDateLabel(w.date),
                            weight: weightValue(w.weightKg, db.settings.units),
                          }))}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,155,166,0.2)" vertical={false} />
                          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                          <YAxis domain={['dataMin - 2', 'dataMax + 2']} tick={{ fontSize: 11, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                          <Tooltip contentStyle={{ backgroundColor: '#13161B', borderColor: '#262C36', borderRadius: 12, fontSize: 12, color: '#fff' }} />
                          <Area type="monotone" dataKey="weight" stroke="#F97316" fill="#F97316" fillOpacity={0.18} strokeWidth={2.5} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-3 divide-y divide-[#E2E5EA] dark:divide-[#1E232B] max-h-40 overflow-y-auto">
                      {db.weightRecords.slice().reverse().map((w) => (
                        <div key={w.id} className="py-2 flex items-center justify-between text-xs">
                          <MetaRow items={[w.date, w.note]} />
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-bold">{formatWeight(w.weightKg, db.settings.units)}</span>
                            <button onClick={() => deleteWeightRecord(w.id)} aria-label="Delete weight entry" className="text-[#5A6270] hover:text-red-500">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Local Progress Photos */}
              <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#111318] dark:text-white">Private Progress Photos</h3>
                    <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Stored offline on your device only. Never uploaded.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={photoPose}
                      onChange={(e) => setPhotoPose(e.target.value as 'Front' | 'Back' | 'Side')}
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
                    >
                      <option value="Front">Front</option>
                      <option value="Back">Back</option>
                      <option value="Side">Side</option>
                    </select>
                    <label className="min-h-[36px] px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                      <Camera className="w-3.5 h-3.5" /> Add Photo
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                  </div>
                </div>
                {db.progressPhotos.length === 0 ? (
                  <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">No check-in photos added yet.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {db.progressPhotos.map((ph) => (
                      <div key={ph.id} className="relative rounded-xl overflow-hidden border border-[#E2E5EA] dark:border-[#262C36]">
                        <img src={ph.dataUrl} alt={`${ph.pose} ${ph.date}`} className="w-full h-32 object-cover" />
                        <div className="p-2 flex items-center justify-between text-[10px]">
                          <span className="font-mono-num">{ph.pose} · {ph.date.slice(5)}</span>
                          <button onClick={() => deleteProgressPhoto(ph.id)} aria-label="Delete photo" className="text-red-500">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CARDIO & ACTIVITY TRACKER */}
      {tab === 'cardio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#111318] dark:text-white">Live Cardio Session Timer</h2>
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                  Manual distance & MET-based calorie estimation (no background GPS required).
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['Walking', 'Running', 'Treadmill', 'Cycling', 'Steps'] as CardioModality[]).map((mod) => (
                  <button
                    key={mod}
                    onClick={() => setCardioModality(mod)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border ${
                      cardioModality === mod
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
                    }`}
                  >
                    {mod}
                  </button>
                ))}
              </div>

              <div className="py-5 text-center rounded-xl bg-[#F5F6F8] dark:bg-[#0F1216] border border-[#E2E5EA] dark:border-[#222730]">
                <p className="font-mono-num text-3xl sm:text-5xl font-extrabold text-[#111318] dark:text-white">
                  {formatDuration(cardioElapsed)}
                </p>
                <MetaRow
                  className="justify-center mt-2"
                  items={[
                    cardioModality,
                    `Pace ${formatPace(cardioElapsed, Number(cardioDistInput) || 0)}`,
                    `Est. ${estimateCardioCalories(cardioModality, cardioElapsed, db.profile.currentWeightKg, Number(cardioDistInput) || 0)} kcal`,
                  ]}
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs flex items-center gap-2 flex-1">
                  <span className="text-[#5A6270] dark:text-[#949BA6] whitespace-nowrap">Est. km:</span>
                  <input
                    type="number"
                    step="0.1"
                    value={cardioDistInput}
                    onChange={(e) => setCardioDistInput(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num text-xs"
                  />
                </label>
              </div>

              <div className="flex gap-2">
                {!cardioRunning ? (
                  <button
                    onClick={() => {
                      setCardioRunning(true);
                      setCardioPaused(false);
                    }}
                    className="flex-1 min-h-[44px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-current" /> Start Session
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => setCardioPaused((p) => !p)}
                      className="flex-1 min-h-[44px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-sm font-semibold flex items-center justify-center gap-2"
                    >
                      {cardioPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                      {cardioPaused ? 'Resume' : 'Pause'}
                    </button>
                    <button
                      onClick={handleStopAndSaveCardio}
                      className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2"
                    >
                      <Square className="w-4 h-4 fill-current" /> Stop & Save
                    </button>
                  </>
                )}
              </div>
            </div>

            <form
              onSubmit={handleManualCardio}
              className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-[#111318] dark:text-white">Manual Entry ({cardioModality})</h3>
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-[#5A6270] dark:text-[#949BA6]">Minutes</span>
                  <input type="number" value={manualDurationMin} onChange={(e) => setManualDurationMin(e.target.value)} className="w-full min-h-[38px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#5A6270] dark:text-[#949BA6]">Distance (km)</span>
                  <input type="number" step="0.1" value={manualDistanceKm} onChange={(e) => setManualDistanceKm(e.target.value)} className="w-full min-h-[38px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#5A6270] dark:text-[#949BA6]">Steps</span>
                  <input type="number" value={manualSteps} onChange={(e) => setManualSteps(e.target.value)} className="w-full min-h-[38px] px-2.5 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] font-mono-num" />
                </label>
              </div>
              <button type="submit" className="w-full min-h-[40px] rounded-xl bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] text-xs font-semibold">
                Save Manual Activity
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5">
            <h3 className="text-sm font-bold text-[#111318] dark:text-white mb-3">Activity Log</h3>
            {db.activityRecords.length === 0 ? (
              <EmptyState
                title="No cardio sessions yet"
                description="Start the live session timer or add a manual walk, run, treadmill, or cycling log."
              />
            ) : (
              <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
                {db.activityRecords.map((a) => (
                  <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#111318] dark:text-white">{a.modality}</p>
                      <MetaRow
                        items={[
                          a.date,
                          formatDuration(a.durationSec),
                          formatDistance(a.distanceKm, db.settings.units),
                          a.avgSpeedKmh ? `${a.avgSpeedKmh} km/h` : undefined,
                          a.steps ? `${a.steps.toLocaleString()} steps` : undefined,
                        ]}
                      />
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num text-xs font-bold text-orange-600 dark:text-orange-400">
                        {a.estimatedCalories} kcal
                      </span>
                      <button onClick={() => deleteActivityRecord(a.id)} aria-label="Delete activity" className="text-[#5A6270] hover:text-red-500">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ANALYTICS CHARTS */}
      {tab === 'analytics' && (
        <div className="space-y-5">
          <UnifiedWeeklyReportCard />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5">
            <h3 className="text-sm font-bold text-[#111318] dark:text-white">14-Day Training Volume (kg)</h3>
            {db.workoutSessions.length === 0 ? (
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] py-12 text-center">Complete workouts to view volume trends.</p>
            ) : (
              <div className="h-60 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={volumeSeries.map((v) => ({ ...v, label: shortDateLabel(v.date) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,155,166,0.2)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#13161B', borderColor: '#262C36', borderRadius: 12, fontSize: 12, color: '#fff' }} />
                    <Bar dataKey="volumeKg" name="Volume (kg)" fill="#F97316" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5">
            <h3 className="text-sm font-bold text-[#111318] dark:text-white">Weekly Sets per Muscle Group</h3>
            <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Optimal hypertrophy range is typically 10–20 effective sets/week.</p>
            {db.workoutSessions.length === 0 ? (
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] py-10 text-center">Log workouts to see muscle stimulus balance.</p>
            ) : (
              <div className="h-60 mt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={muscleFreq} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,155,166,0.15)" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="muscle" width={78} tick={{ fontSize: 10, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#13161B', borderColor: '#262C36', borderRadius: 12, fontSize: 12, color: '#fff' }} />
                    <Bar dataKey="sets" name="Sets" fill="#16A34A" radius={[0, 5, 5, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#111318] dark:text-white">Strength Progression (Estimated 1RM)</h3>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Calculated via Epley formula: weight × (1 + reps / 30)</p>
              </div>
              <select
                value={selectedExId}
                onChange={(e) => setSelectedExId(e.target.value)}
                className="min-h-[38px] px-3 rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] border border-[#E2E5EA] dark:border-[#262C36] text-xs"
              >
                {EXERCISES.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>
            {strengthSeries.length === 0 ? (
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] py-12 text-center">
                No sets logged for this exercise yet. Complete it in the Interactive Trainer to plot strength progression.
              </p>
            ) : (
              <div className="h-60 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={strengthSeries.map((s) => ({ ...s, label: shortDateLabel(s.date) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,155,166,0.2)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#949BA6' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#13161B', borderColor: '#262C36', borderRadius: 12, fontSize: 12, color: '#fff' }} />
                    <Line type="monotone" dataKey="est1RM" name="Est. 1RM (kg)" stroke="#F97316" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* TAB 4: ACHIEVEMENTS & GAMIFICATION */}
      {tab === 'achievements' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-orange-600/15 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#111318] dark:text-white">Athlete Level {level}</h2>
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
                  {achievements.filter((a) => a.unlocked).length} of {achievements.length} milestones unlocked
                </p>
              </div>
            </div>
            <div className="w-full sm:w-64 space-y-1.5">
              <div className="flex justify-between text-xs font-mono-num">
                <span>{xp} XP</span>
                <span className="text-[#5A6270]">{nextLevelXp} XP</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-200 dark:bg-[#222730] overflow-hidden">
                <div className="h-full bg-orange-600 rounded-full" style={{ width: `${((xp % 500) / 500) * 100}%` }} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {achievements.map((a) => (
              <div
                key={a.id}
                className={`rounded-2xl p-5 border space-y-2.5 ${
                  a.unlocked
                    ? 'bg-white dark:bg-[#13161B] border-emerald-500/40'
                    : 'bg-white/60 dark:bg-[#111419] border-[#E2E5EA] dark:border-[#222730] opacity-85'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">{a.category}</p>
                    <h3 className="text-sm font-bold text-[#111318] dark:text-white">{a.title}</h3>
                  </div>
                  {a.unlocked && <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />}
                </div>
                <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">{a.description}</p>
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-[11px] font-mono-num">
                    <span>{a.unlocked ? 'Unlocked' : 'In progress'}</span>
                    <span>
                      {a.progress.toLocaleString()} / {a.target.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#222730] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${a.unlocked ? 'bg-emerald-500' : 'bg-orange-600'}`}
                      style={{ width: `${Math.min(100, (a.progress / Math.max(1, a.target)) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: INDIVIDUAL MUSCLE LAB & PROGRESSIVE VISUALIZATION */}
      {tab === 'muscles' && <IndividualMuscleDashboard />}

      {/* TAB: PERMANENT WORKOUT MEMORY, CALENDAR & MUSCLE PROGRESSION */}
      {tab === 'memory' && <WorkoutMemoryPanel />}
    </div>
  );
}
