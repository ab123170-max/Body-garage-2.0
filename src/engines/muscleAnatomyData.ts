import {
  AdaptiveProgramId,
  DatabaseState,
  Exercise,
  MuscleFatigueLog,
  SubMuscleId,
} from '../types/fitness';
import { EXERCISES, getExerciseById } from '../data/exercises';
import { computeSubMuscleRecoveryMap, getSubMusclesForExercise } from './muscleIntelligence';
import { roundToPlate } from './progression';

/* ============================================================================
 * 1. AUTHORITATIVE 18-MUSCLE ANATOMY METADATA
 * ============================================================================ */

export type AnatomyMuscleId =
  | 'upper_chest'
  | 'chest'
  | 'lower_chest'
  | 'front_deltoids'
  | 'side_deltoids'
  | 'rear_deltoids'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'trapezius'
  | 'lats'
  | 'lower_back'
  | 'abs'
  | 'obliques'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves';

export interface AnatomyMuscleSpec {
  id: AnatomyMuscleId;
  name: string;
  scientificName: string;
  view: 'front' | 'back' | 'both';
  subMuscleKey: SubMuscleId;
  functionText: string;
  recoveryWindowLabel: string;
  baseRecoveryHours: number;
  keyMovements: string[];
}

export const ANATOMY_MUSCLES: AnatomyMuscleSpec[] = [
  {
    id: 'upper_chest',
    name: 'Upper Chest',
    scientificName: 'Pectoralis Major (Clavicular Head)',
    view: 'front',
    subMuscleKey: 'Upper Chest',
    functionText: 'Raises and brings the upper arm forward and across the collarbone (incline pressing & flexion).',
    recoveryWindowLabel: '48–72 hours',
    baseRecoveryHours: 60,
    keyMovements: ['Incline pressing', 'Low-to-high flyes', 'Decline push-ups'],
  },
  {
    id: 'chest',
    name: 'Chest (Mid)',
    scientificName: 'Pectoralis Major (Sternal Head)',
    view: 'front',
    subMuscleKey: 'Middle Chest',
    functionText: 'Drives horizontal pushing and brings the arms together across the midline of the torso.',
    recoveryWindowLabel: '48–72 hours',
    baseRecoveryHours: 60,
    keyMovements: ['Flat bench press', 'Push-ups', 'Chest flyes'],
  },
  {
    id: 'lower_chest',
    name: 'Lower Chest',
    scientificName: 'Pectoralis Major (Costal Fibers)',
    view: 'front',
    subMuscleKey: 'Lower Chest',
    functionText: 'Pulls the upper arm downward and inward during dips and decline pressing patterns.',
    recoveryWindowLabel: '48–72 hours',
    baseRecoveryHours: 56,
    keyMovements: ['Chest dips', 'Decline press', 'High-to-low cable fly'],
  },
  {
    id: 'front_deltoids',
    name: 'Front Deltoids',
    scientificName: 'Anterior Deltoid',
    view: 'front',
    subMuscleKey: 'Front Deltoids',
    functionText: 'Lifts the arm straight forward and assists heavily during overhead and bench pressing.',
    recoveryWindowLabel: '24–48 hours',
    baseRecoveryHours: 40,
    keyMovements: ['Overhead press', 'Front raises', 'Bench press'],
  },
  {
    id: 'side_deltoids',
    name: 'Side Deltoids',
    scientificName: 'Lateral Deltoid',
    view: 'both',
    subMuscleKey: 'Side Deltoids',
    functionText: 'Abducts the arm outward to the side and creates visual shoulder width.',
    recoveryWindowLabel: '24–48 hours',
    baseRecoveryHours: 36,
    keyMovements: ['Lateral raises', 'Overhead press', 'Upright rows'],
  },
  {
    id: 'rear_deltoids',
    name: 'Rear Deltoids',
    scientificName: 'Posterior Deltoid',
    view: 'back',
    subMuscleKey: 'Rear Deltoids',
    functionText: 'Pulls the arm backward, stabilizes the shoulder joint, and supports healthy posture.',
    recoveryWindowLabel: '24–48 hours',
    baseRecoveryHours: 36,
    keyMovements: ['Face pulls', 'Rows', 'Reverse flyes'],
  },
  {
    id: 'biceps',
    name: 'Biceps',
    scientificName: 'Biceps Brachii & Brachialis',
    view: 'front',
    subMuscleKey: 'Biceps',
    functionText: 'Flexes the elbow and supinates (rotates) the forearm palm-up during curls and pulling.',
    recoveryWindowLabel: '24–48 hours',
    baseRecoveryHours: 36,
    keyMovements: ['Curls', 'Hammer curls', 'Chin-ups & rows'],
  },
  {
    id: 'triceps',
    name: 'Triceps',
    scientificName: 'Triceps Brachii',
    view: 'back',
    subMuscleKey: 'Triceps',
    functionText: 'Straightens (extends) the elbow joint and powers lockout strength in all presses and dips.',
    recoveryWindowLabel: '24–48 hours',
    baseRecoveryHours: 40,
    keyMovements: ['Pushdowns', 'Extensions', 'Presses & dips'],
  },
  {
    id: 'forearms',
    name: 'Forearms',
    scientificName: 'Brachioradialis & Wrist Flexors',
    view: 'both',
    subMuscleKey: 'Forearms',
    functionText: 'Provides grip strength, wrist stability, and neutral-grip elbow flexion (hammer curls).',
    recoveryWindowLabel: '24–48 hours',
    baseRecoveryHours: 32,
    keyMovements: ['Hammer curls', 'Farmer carries', 'Wrist curls & hangs'],
  },
  {
    id: 'trapezius',
    name: 'Trapezius',
    scientificName: 'Trapezius (Upper, Mid & Lower)',
    view: 'back',
    subMuscleKey: 'Traps',
    functionText: 'Elevates, retracts, and stabilizes the shoulder blades during rows, carries, and deadlifts.',
    recoveryWindowLabel: '48–72 hours',
    baseRecoveryHours: 48,
    keyMovements: ['Rows', 'Deadlifts', 'Farmer carries & face pulls'],
  },
  {
    id: 'lats',
    name: 'Latissimus Dorsi',
    scientificName: 'Latissimus Dorsi',
    view: 'back',
    subMuscleKey: 'Lats',
    functionText: 'Pulls the arms down and back toward the hips for back width and pulling strength.',
    recoveryWindowLabel: '48–72 hours',
    baseRecoveryHours: 58,
    keyMovements: ['Pull-ups', 'Lat pulldowns', 'Rows'],
  },
  {
    id: 'lower_back',
    name: 'Lower Back',
    scientificName: 'Erector Spinae',
    view: 'back',
    subMuscleKey: 'Lower Back',
    functionText: 'Extends and braces the spine against load during deadlifts, squats, and bent-over rows.',
    recoveryWindowLabel: '48–72 hours',
    baseRecoveryHours: 64,
    keyMovements: ['Deadlifts', 'Romanian deadlifts', 'Bent-over rows'],
  },
  {
    id: 'abs',
    name: 'Abdominals',
    scientificName: 'Rectus Abdominis',
    view: 'front',
    subMuscleKey: 'Abs',
    functionText: 'Flexes the spine and stabilizes the pelvis/ribcage under axial loading and holds.',
    recoveryWindowLabel: '24–48 hours',
    baseRecoveryHours: 34,
    keyMovements: ['Planks', 'Cable crunches', 'Leg raises'],
  },
  {
    id: 'obliques',
    name: 'Obliques',
    scientificName: 'Internal & External Obliques',
    view: 'front',
    subMuscleKey: 'Obliques',
    functionText: 'Controls trunk rotation, side bending, and anti-rotation stability on unilateral lifts.',
    recoveryWindowLabel: '24–48 hours',
    baseRecoveryHours: 34,
    keyMovements: ['Side planks', 'Carries', 'Single-arm rows & lunges'],
  },
  {
    id: 'quads',
    name: 'Quadriceps',
    scientificName: 'Quadriceps Femoris',
    view: 'front',
    subMuscleKey: 'Quadriceps',
    functionText: 'Extends the knee joint to stand, squat, lunge, jump, and decelerate smoothly.',
    recoveryWindowLabel: '48–72 hours',
    baseRecoveryHours: 64,
    keyMovements: ['Squats', 'Leg press', 'Lunges & leg extensions'],
  },
  {
    id: 'hamstrings',
    name: 'Hamstrings',
    scientificName: 'Biceps Femoris, Semitendinosus & Semimembranosus',
    view: 'back',
    subMuscleKey: 'Hamstrings',
    functionText: 'Bends the knee and extends the hip during deadlifts, sprinting, and athletic deceleration.',
    recoveryWindowLabel: '48–72 hours',
    baseRecoveryHours: 64,
    keyMovements: ['Romanian deadlifts', 'Deadlifts', 'Leg curls'],
  },
  {
    id: 'glutes',
    name: 'Glutes',
    scientificName: 'Gluteus Maximus & Medius',
    view: 'back',
    subMuscleKey: 'Glutes',
    functionText: 'Primary engine for hip extension, sprinting power, pelvic stability, and lifting strength.',
    recoveryWindowLabel: '48–72 hours',
    baseRecoveryHours: 60,
    keyMovements: ['Hip thrusts', 'Squats', 'Deadlifts & lunges'],
  },
  {
    id: 'calves',
    name: 'Calves',
    scientificName: 'Gastrocnemius & Soleus',
    view: 'back',
    subMuscleKey: 'Calves',
    functionText: 'Points the ankle downward (plantarflexion) for walking, running propulsion, and jumping.',
    recoveryWindowLabel: '24–48 hours',
    baseRecoveryHours: 38,
    keyMovements: ['Calf raises', 'Running', 'Jump rope & lunges'],
  },
];

export function getAnatomyMuscleById(id: AnatomyMuscleId): AnatomyMuscleSpec {
  return ANATOMY_MUSCLES.find((m) => m.id === id) || ANATOMY_MUSCLES[0];
}

export function getExercisesForMuscle(muscleId: AnatomyMuscleId): {
  primary: Exercise[];
  secondary: Exercise[];
} {
  const spec = getAnatomyMuscleById(muscleId);
  const primary: Exercise[] = [];
  const secondary: Exercise[] = [];
  for (const ex of EXERCISES) {
    const subs = getSubMusclesForExercise(ex);
    if (subs.primary.includes(spec.subMuscleKey) || (muscleId === 'forearms' && ex.id === 'db_hammer_curl')) {
      primary.push(ex);
    } else if (subs.secondary.includes(spec.subMuscleKey)) {
      secondary.push(ex);
    }
  }
  return { primary, secondary };
}

/* ============================================================================
 * 2. LIVE 4-ZONE MUSCLE RECOVERY INTELLIGENCE (GREEN / YELLOW / ORANGE / RED)
 * Never claims recovery % is a directly measured biological value!
 * ============================================================================ */

export type RecoveryZoneColor = 'GREEN' | 'YELLOW' | 'ORANGE' | 'RED';

export interface AnatomyMuscleRecoveryInfo {
  muscle: AnatomyMuscleSpec;
  recoveryPct: number; // 0-100 planning estimate
  zone: RecoveryZoneColor;
  statusLabel: string;
  lastTrainedDate: string | null;
  recommendedNextDate: string;
  hoursSinceTrained: number | null;
  setsLast7Days: number;
  latestFatigue10: number | null;
  latestSoreness10: number | null;
  painFlagged: boolean;
  explanation: string;
  recentLogs: { date: string; exerciseName: string; weightKg: number; sets: number; reps: number }[];
  alternativeSuggestions: Exercise[];
}

export function computeAnatomyRecoveryMap(db: DatabaseState): Record<AnatomyMuscleId, AnatomyMuscleRecoveryInfo> {
  const subMap = computeSubMuscleRecoveryMap(
    db.workoutSessions,
    db.exerciseFeedback,
    db.coreTrainerLogs,
    db.muscleSoreness
  );
  const now = Date.now();
  const sevenDaysMs = 7 * 86400_000;
  const result = {} as Record<AnatomyMuscleId, AnatomyMuscleRecoveryInfo>;

  // Gather latest sleep/hydration/nutrition signals across last 3 days
  const recentFatigueLogs = db.muscleFatigueLogs.filter((l) => now - new Date(l.timestamp).getTime() <= 72 * 3600_000);
  const poorSleepPenalty = recentFatigueLogs.some((l) => l.sleepQuality === 'poor') ? 8 : 0;
  const goodRecoveryBonus = recentFatigueLogs.some((l) => l.sleepQuality === 'good' && l.hydrationGood && l.nutritionGood) ? 5 : 0;
  const expBonus = db.profile.experience === 'advanced' ? 4 : db.profile.experience === 'beginner' ? -4 : 0;

  for (const spec of ANATOMY_MUSCLES) {
    const sub = subMap[spec.subMuscleKey];
    const muscleLogs = db.muscleFatigueLogs
      .filter((l) => l.muscleId === spec.id)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    const latestLog: MuscleFatigueLog | undefined = muscleLogs[0];
    const recentLogValid = latestLog && now - new Date(latestLog.timestamp).getTime() <= sevenDaysMs;

    let pct = sub ? sub.recoveryScore : 100;
    let painFlagged = Boolean(sub?.painFlagged);

    if (recentLogValid && latestLog) {
      const hoursSinceLog = (now - new Date(latestLog.timestamp).getTime()) / 3600_000;
      const decayFactor = Math.max(0.15, 1 - hoursSinceLog / 96);
      // Fatigue weighs more heavily than soreness (do NOT confuse soreness with damage!)
      pct -= Math.round((latestLog.fatigueRating - 3) * 4.5 * decayFactor);
      if (latestLog.sorenessRating >= 8) pct -= Math.round(14 * decayFactor);
      else if (latestLog.sorenessRating >= 6) pct -= Math.round(7 * decayFactor);
      if (latestLog.performanceTrend === 'lower') pct -= Math.round(8 * decayFactor);
      if (latestLog.painReported) painFlagged = true;
    }

    pct += goodRecoveryBonus - poorSleepPenalty + expBonus;
    if (painFlagged) pct = Math.min(pct, 25);
    pct = Math.max(5, Math.min(100, Math.round(pct)));

    // 4-Zone Mapping: GREEN / YELLOW / ORANGE / RED
    let zone: RecoveryZoneColor = 'GREEN';
    let statusLabel = 'Ready for Normal Training';
    let hoursUntilReady = 0;

    if (painFlagged || pct < 30 || (recentLogValid && latestLog && latestLog.fatigueRating >= 9)) {
      zone = 'RED';
      statusLabel = painFlagged ? 'Pain Reported — Stop Loading' : 'Severe Fatigue — Rest Needed';
      hoursUntilReady = 48;
    } else if (pct < 55) {
      zone = 'ORANGE';
      statusLabel = 'Significant Fatigue';
      hoursUntilReady = 36;
    } else if (pct < 80) {
      zone = 'YELLOW';
      statusLabel = 'Recovering — Adjust Intensity';
      hoursUntilReady = 18;
    }

    const nextDateObj = new Date(now + hoursUntilReady * 3600_000);
    const recommendedNextDate =
      hoursUntilReady === 0
        ? 'Today'
        : `${nextDateObj.getFullYear()}-${String(nextDateObj.getMonth() + 1).padStart(2, '0')}-${String(nextDateObj.getDate()).padStart(2, '0')}`;

    // Build real training history for this muscle
    const associated = getExercisesForMuscle(spec.id);
    const targetIds = new Set([...associated.primary, ...associated.secondary].map((e) => e.id));
    const recentLogs: AnatomyMuscleRecoveryInfo['recentLogs'] = [];
    for (const ws of db.workoutSessions.slice(0, 12)) {
      for (const logged of ws.exercises) {
        if (!targetIds.has(logged.exerciseId)) continue;
        const done = logged.sets.filter((s) => s.completed && !s.isWarmup);
        if (done.length === 0) continue;
        const exMeta = getExerciseById(logged.exerciseId);
        const topW = Math.max(...done.map((s) => s.weightKg || 0));
        const avgR = Math.round(done.reduce((sum, s) => sum + s.reps, 0) / done.length);
        recentLogs.push({
          date: ws.finishedAt.slice(0, 10),
          exerciseName: exMeta?.name || logged.exerciseId,
          weightKg: topW,
          sets: done.length,
          reps: avgR,
        });
      }
    }

    const explanation = painFlagged
      ? 'Pain or discomfort was reported for this area. Pause aggravating movements and seek qualified medical assessment if symptoms persist.'
      : zone === 'ORANGE'
      ? `Significant estimated fatigue (${pct}%). Choose lighter technique work, rest, or train a GREEN muscle group today.`
      : zone === 'YELLOW'
      ? `Still recovering (${pct}% estimate). Keep intensity moderate with 2–3 reps in reserve. Soreness alone does not equal injury or failed growth.`
      : `Estimated ready for normal training (${pct}%). Planning estimate based on logged sessions & recovery window (${spec.recoveryWindowLabel}) — not a direct biological measurement.`;

    // Suggest exercises for DIFFERENT fresh muscles if fatigued
    const altSuggestions =
      zone === 'ORANGE' || zone === 'RED'
        ? EXERCISES.filter((ex) => {
            const eSub = getSubMusclesForExercise(ex);
            const primarySub = eSub.primary[0];
            return primarySub && !eSub.primary.includes(spec.subMuscleKey) && (subMap[primarySub]?.recoveryScore ?? 100) >= 80;
          }).slice(0, 3)
        : associated.primary.slice(0, 3);

    result[spec.id] = {
      muscle: spec,
      recoveryPct: pct,
      zone,
      statusLabel,
      lastTrainedDate: sub?.lastTrainedAt ? sub.lastTrainedAt.slice(0, 10) : null,
      recommendedNextDate,
      hoursSinceTrained: sub?.hoursSinceTrained ?? null,
      setsLast7Days: sub?.setsLast7Days ?? 0,
      latestFatigue10: recentLogValid && latestLog ? latestLog.fatigueRating : null,
      latestSoreness10: recentLogValid && latestLog ? latestLog.sorenessRating : null,
      painFlagged,
      explanation,
      recentLogs: recentLogs.slice(0, 6),
      alternativeSuggestions: altSuggestions,
    };
  }

  return result;
}

/* ============================================================================
 * 3. EXERCISE IMPACT VISUALIZER METADATA
 * ============================================================================ */

export type MovementCategory =
  | 'All'
  | 'Curls'
  | 'Presses'
  | 'Pulls'
  | 'Pushes'
  | 'Squats'
  | 'Lunges'
  | 'Deadlifts'
  | 'Extensions'
  | 'Rows'
  | 'Raises';

export interface ExerciseImpactInfo {
  category: Exclude<MovementCategory, 'All'>;
  movementPattern: string;
  trainingPurpose: string;
  primaryDetailed: string;
  secondaryDetailed: string;
  endingPosition: string;
}

export function getExerciseImpactInfo(ex: Exercise): ExerciseImpactInfo {
  const name = ex.name.toLowerCase();
  if (ex.id === 'db_hammer_curl' || name.includes('hammer curl')) {
    return {
      category: 'Curls',
      movementPattern: 'Elbow flexion (neutral grip)',
      trainingPurpose: 'Arm thickness, brachialis & forearm development',
      primaryDetailed: 'Brachialis and brachioradialis',
      secondaryDetailed: 'Biceps brachii',
      endingPosition: 'Dumbbells lifted smoothly near shoulders with thumbs pointing up and elbows pinned beside ribs.',
    };
  }
  if (name.includes('curl') && !name.includes('leg curl')) {
    return {
      category: 'Curls',
      movementPattern: 'Elbow flexion (supinated grip)',
      trainingPurpose: 'Bicep peak & arm hypertrophy',
      primaryDetailed: 'Biceps brachii',
      secondaryDetailed: 'Brachialis, brachioradialis & wrist flexors',
      endingPosition: 'Forearms fully curled with palms facing shoulders and controlled peak squeeze — no torso swing.',
    };
  }
  if (name.includes('deadlift') || name.includes('rdl')) {
    return {
      category: 'Deadlifts',
      movementPattern: 'Hip hinge (posterior chain)',
      trainingPurpose: 'Total-body strength, hamstrings, glutes & back resilience',
      primaryDetailed: 'Hamstrings, glutes & erector spinae',
      secondaryDetailed: 'Lats, traps, forearms & core',
      endingPosition: 'Tall lockout with hips driven through, neutral spine, and shoulders stacked over mid-foot.',
    };
  }
  if (name.includes('lunge') || name.includes('split squat')) {
    return {
      category: 'Lunges',
      movementPattern: 'Unilateral knee & hip extension',
      trainingPurpose: 'Single-leg strength, balance & hip stability',
      primaryDetailed: 'Quadriceps & glutes',
      secondaryDetailed: 'Hamstrings, calves & obliques',
      endingPosition: 'Back knee hovers just above floor while driving strongly up through the front mid-foot to standing.',
    };
  }
  if (name.includes('squat') || name.includes('leg press')) {
    return {
      category: 'Squats',
      movementPattern: 'Bilateral knee & hip flexion/extension',
      trainingPurpose: 'Lower-body strength, leg mass & athletic drive',
      primaryDetailed: 'Quadriceps & glutes',
      secondaryDetailed: 'Adductors, hamstrings, lower back & abs',
      endingPosition: 'Thighs parallel or below (pain-free depth) returning smoothly to tall hip-and-knee lockout.',
    };
  }
  if (name.includes('row')) {
    return {
      category: 'Rows',
      movementPattern: 'Horizontal pulling & scapular retraction',
      trainingPurpose: 'Back thickness, posture & pulling balance',
      primaryDetailed: 'Lats, rhomboids & mid-trapezius',
      secondaryDetailed: 'Rear deltoids, biceps & forearms',
      endingPosition: 'Elbows pulled smoothly past ribs while squeezing shoulder blades together for 1 second.',
    };
  }
  if (name.includes('pull-up') || name.includes('pulldown')) {
    return {
      category: 'Pulls',
      movementPattern: 'Vertical pulling & shoulder adduction',
      trainingPurpose: 'Lat width, upper-back strength & grip capacity',
      primaryDetailed: 'Latissimus dorsi',
      secondaryDetailed: 'Biceps, rear deltoids, traps & forearms',
      endingPosition: 'Chest tall with bar/chin pulled cleanly to collarbone level and shoulder blades depressed.',
    };
  }
  if (name.includes('lateral raise') || name.includes('face pull') || name.includes('calf raise') || name.includes('leg raise')) {
    return {
      category: 'Raises',
      movementPattern: ex.primaryMuscle === 'Calves' ? 'Ankle plantarflexion' : ex.primaryMuscle === 'Abs' ? 'Hip/spine flexion' : 'Shoulder abduction / external rotation',
      trainingPurpose: ex.primaryMuscle === 'Shoulders' ? 'Shoulder width & joint stability' : `${ex.primaryMuscle} strength & control`,
      primaryDetailed: getSubMusclesForExercise(ex).primary.join(', '),
      secondaryDetailed: getSubMusclesForExercise(ex).secondary.join(', ') || 'Core stabilizers',
      endingPosition: 'Controlled peak height with 1-second pause and zero momentum before lowering slowly.',
    };
  }
  if (name.includes('extension') || name.includes('pushdown') || name.includes('skull') || name.includes('leg curl')) {
    return {
      category: 'Extensions',
      movementPattern: ex.primaryMuscle === 'Triceps' ? 'Elbow extension' : ex.primaryMuscle === 'Quadriceps' ? 'Knee extension' : 'Knee flexion',
      trainingPurpose: `${ex.primaryMuscle} isolation & joint balance`,
      primaryDetailed: getSubMusclesForExercise(ex).primary.join(', '),
      secondaryDetailed: getSubMusclesForExercise(ex).secondary.join(', ') || 'Stabilizers',
      endingPosition: 'Full controlled lockout/peak contraction while keeping upper arms or hips anchored.',
    };
  }
  if (name.includes('push-up') || name.includes('dip')) {
    return {
      category: 'Pushes',
      movementPattern: 'Closed-chain horizontal/vertical push',
      trainingPurpose: 'Upper-body pushing strength, chest & triceps endurance',
      primaryDetailed: 'Chest, front deltoids & triceps',
      secondaryDetailed: 'Core & scapular stabilizers',
      endingPosition: 'Arms smoothly extended with stacked shoulders and braced midline (no sagging hips).',
    };
  }
  return {
    category: 'Presses',
    movementPattern: name.includes('overhead') || name.includes('shoulder') ? 'Vertical overhead press' : 'Horizontal pressing',
    trainingPurpose: 'Upper-body pressing strength & muscle development',
    primaryDetailed: getSubMusclesForExercise(ex).primary.join(', '),
    secondaryDetailed: getSubMusclesForExercise(ex).secondary.join(', ') || 'Core stabilizers',
    endingPosition: 'Weight pressed smoothly to soft lockout directly over target joint stack with ribs braced down.',
  };
}

/* ============================================================================
 * 4. SMART 5-STEP WEIGHT & REP CALIBRATION ENGINE
 * ============================================================================ */

export interface SmartWeightRecommendation {
  recommendedWeightKg: number;
  sets: number;
  repRange: string;
  restSec: number;
  restReason: string;
  targetEffort: string;
  warmupCue: string;
  progressionStrategy: string[];
  basis: string;
  safetyNote?: string;
}

export function suggestRestForExercise(ex: Exercise, programId: AdaptiveProgramId): { restSec: number; reason: string } {
  const isHeavyStrength = programId === 'strength' && ['Barbell', 'Machine'].includes(ex.equipment) && ex.defaultReps.includes('5');
  const isEndurance = ['fat_loss', 'nepal_army', 'nepal_police', 'calisthenics'].includes(programId);

  if (isHeavyStrength) {
    return { restSec: 180, reason: 'Heavy strength work (2–4 min) restores ATP-PC energy and protects lifting form.' };
  }
  if (isEndurance || ex.equipment === 'Cardio') {
    return { restSec: 60, reason: 'Endurance work (30–90 sec) builds muscular stamina and aerobic recovery.' };
  }
  return { restSec: ex.defaultSets >= 4 ? 120 : 90, reason: 'Muscle-building sets (1–3 min) balance fatigue recovery and training tension.' };
}

export function calculateCalibratedWeight(params: {
  exercise: Exercise;
  db: DatabaseState;
  calibrationOutcome?: 'too_easy' | 'manageable' | 'very_difficult';
  completedAllReps?: boolean;
  painReported?: boolean;
}): SmartWeightRecommendation {
  const { exercise, db, calibrationOutcome, completedAllReps = true, painReported = false } = params;
  const programId = db.adaptiveAssessment.programId;
  const bw = Math.max(40, db.profile.currentWeightKg);
  const exp = db.profile.experience;
  const { restSec, reason: restReason } = suggestRestForExercise(exercise, programId);

  if (exercise.equipment === 'Bodyweight' || exercise.equipment === 'Cardio' || exercise.equipment === 'Mobility' || exercise.equipment === 'Stretching') {
    return {
      recommendedWeightKg: 0,
      sets: exp === 'beginner' ? 2 : 3,
      repRange: exercise.defaultReps,
      restSec,
      restReason,
      targetEffort: 'Stop with 2 clean reps in reserve',
      warmupCue: 'Start with 5 minutes of light joint circles and 1 easy rehearsal set.',
      progressionStrategy: [
        'Session 1: Master full controlled range of motion',
        'Session 2–3: Add +1 to +2 clean repetitions per set',
        'Session 4: Slow the lowering phase (3 seconds down)',
        'Session 5: Move to a harder variation or light added resistance once effortless',
      ],
      basis: 'Bodyweight movement — focus on tempo & clean reps first.',
      safetyNote: painReported ? 'Pain reported: pause this exercise and switch to a pain-free alternative.' : undefined,
    };
  }

  // Pull previous actual best weight from recorded sessions / feedback
  const lastFb = db.exerciseFeedback.find((f) => f.exerciseId === exercise.id);
  const prevWsWeight = db.workoutSessions
    .flatMap((s) => s.exercises)
    .filter((e) => e.exerciseId === exercise.id)
    .flatMap((e) => e.sets.filter((st) => st.completed && !st.isWarmup))
    .reduce((max, st) => Math.max(max, st.weightKg || 0), 0);

  const stepFor = (equip: Exercise['equipment'], refKg = 0): number => {
    if (equip === 'Barbell') return 2.5;
    if (equip === 'Dumbbell' && refKg < 20) return 1;
    if (equip === 'Dumbbell') return 2;
    return 2.5;
  };

  let baseKg = lastFb?.actualWeightKg || prevWsWeight || 0;
  let basis = '';

  if (baseKg > 0) {
    basis = `Derived from your recorded ${baseKg} kg history`;
  } else {
    // Conservative beginner-safe baseline by movement type & body weight
    const expMult = exp === 'advanced' ? 1.15 : exp === 'intermediate' ? 0.9 : 0.65;
    if (exercise.name.toLowerCase().includes('curl') || exercise.name.toLowerCase().includes('lateral raise')) {
      baseKg = roundToPlate(Math.max(2.5, bw * 0.08 * expMult), 1);
    } else if (exercise.primaryMuscle === 'Chest' || exercise.primaryMuscle === 'Shoulders') {
      const raw = exercise.equipment === 'Barbell' ? Math.max(20, bw * 0.45 * expMult) : Math.max(5, bw * 0.16 * expMult);
      baseKg = roundToPlate(raw, stepFor(exercise.equipment, raw));
    } else if (exercise.primaryMuscle === 'Quadriceps' || exercise.primaryMuscle === 'Hamstrings' || exercise.primaryMuscle === 'Glutes') {
      const raw = exercise.equipment === 'Barbell' ? Math.max(20, bw * 0.65 * expMult) : Math.max(7.5, bw * 0.22 * expMult);
      baseKg = roundToPlate(raw, stepFor(exercise.equipment, raw));
    } else {
      const raw = exercise.equipment === 'Barbell' ? Math.max(20, bw * 0.4 * expMult) : Math.max(5, bw * 0.14 * expMult);
      baseKg = roundToPlate(raw, stepFor(exercise.equipment, raw));
    }
    basis = `Conservative ${exp} calibration estimate (no prior log recorded yet)`;
  }

  let recommended = baseKg;
  let targetEffort = 'RPE 7–8 (2 clean reps left in the tank)';
  let safetyNote: string | undefined;

  if (painReported) {
    recommended = roundToPlate(Math.max(2, baseKg * 0.7), stepFor(exercise.equipment, baseKg * 0.7));
    targetEffort = 'STOP loading if pain persists';
    safetyNote = 'Pain reported during calibration — do NOT push heavier. Reduce load sharply, check form, or select a pain-free alternative.';
  } else if (calibrationOutcome === 'too_easy' && completedAllReps) {
    const bump = baseKg >= 20 ? 2.5 : 1;
    recommended = roundToPlate(baseKg + bump, stepFor(exercise.equipment, baseKg));
    basis += ` → increased by +${bump} kg because calibration felt too easy`;
  } else if (calibrationOutcome === 'very_difficult' || !completedAllReps) {
    recommended = roundToPlate(Math.max(2, baseKg * 0.85), stepFor(exercise.equipment, baseKg * 0.85));
    targetEffort = 'RPE 7 (prioritize crisp form over weight)';
    basis += ' → lowered ~15% so you can complete clean controlled reps';
  }

  const nextBump = recommended >= 20 ? 2.5 : 1;
  const sets = exp === 'beginner' ? 3 : programId === 'strength' ? 4 : 3;
  const repRange = programId === 'strength' ? '5-8' : programId === 'fat_loss' ? '10-15' : '10-12';
  const [minR, maxR] = repRange.split('-').map(Number);

  return {
    recommendedWeightKg: Math.max(2, recommended),
    sets,
    repRange,
    restSec,
    restReason,
    targetEffort,
    warmupCue: `Perform 1 light warm-up set at ~50% (${roundToPlate(Math.max(2, recommended * 0.5), stepFor(exercise.equipment, recommended * 0.5))} kg) for 8–10 smooth reps before working sets.`,
    progressionStrategy: [
      `Session 1: ${recommended} kg × ${minR} reps (clean controlled tempo)`,
      `Session 2: ${recommended} kg × ${minR + 1} reps`,
      `Session 3: ${recommended} kg × ${maxR} reps`,
      `Session 4: Confirm ${recommended} kg × ${maxR} reps with solid form & good recovery`,
      `Session 5: Try ${roundToPlate(recommended + nextBump, stepFor(exercise.equipment, recommended))} kg × ${minR} reps (only if pain-free & clean)`,
    ],
    basis,
    safetyNote,
  };
}
