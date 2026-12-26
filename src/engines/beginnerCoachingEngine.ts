import { Exercise } from '../types/fitness';

export interface MistakeFixPair {
  mistake: string;
  howToAvoid: string;
}

export interface BeginnerCoachingProfile {
  exerciseId: string;
  exerciseName: string;
  introduction: string;
  startingPosition: string;
  steps: string[];
  breathing: string;
  breathingSimple: string;
  techniqueSummary: string;
  plainTempoGuide: string;
  postureCues: string[];
  mistakes: MistakeFixPair[];
  safetyNotes: string[];
  beginnerModification: {
    title: string;
    howTo: string;
  };
  advancedVariation: {
    title: string;
    howTo: string;
  };
  muscleActivation: {
    primary: string;
    secondary: string[];
    plainNote: string;
  };
  startingWeightAdvice: string;
  beginnerRestSec: number;
  techniqueReminder: string;
  practiceSteps: {
    title: string;
    instruction: string;
    breathingCue: string;
    durationSec: number;
  }[];
}

const MUSCLE_PLAIN_DESC: Record<string, string> = {
  Chest: 'your chest muscles (for pushing and hugging motions)',
  Back: 'your upper and middle back muscles (for pulling and good posture)',
  Shoulders: 'your shoulder muscles (for lifting and stabilizing your arms)',
  Biceps: 'the front of your upper arms (for bending your elbows)',
  Triceps: 'the back of your upper arms (for straightening your elbows)',
  Forearms: 'your forearms and grip muscles',
  Abs: 'your stomach and core muscles (to protect your spine and stay steady)',
  Quadriceps: 'the front of your thighs (for standing up, walking, and stairs)',
  Hamstrings: 'the back of your thighs (for bending knees and hinging at the hips)',
  Glutes: 'your glute/hip muscles (for power, posture, and knee support)',
  Calves: 'the lower back of your legs (for ankle strength and pushing off)',
  'Full Body': 'several large muscle groups together across your body',
};

function describeTempoPlainly(tempo: string): string {
  const parts = tempo.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) {
    return 'Move slowly and smoothly on every repetition—take about 2–3 seconds lowering and 1–2 seconds lifting.';
  }
  const [down, bottomPause, up, topPause] = parts;
  const phrases: string[] = [];
  phrases.push(`Lower slowly for ${down || 2} ${down === 1 ? 'second' : 'seconds'}`);
  if (bottomPause > 0) phrases.push(`pause softly for ${bottomPause} ${bottomPause === 1 ? 'second' : 'seconds'}`);
  phrases.push(`lift smoothly for ${up || 1} ${up === 1 ? 'second' : 'seconds'}`);
  if (topPause > 0) phrases.push(`hold the squeeze for ${topPause} ${topPause === 1 ? 'second' : 'seconds'}`);
  return `${phrases.join(', ')}.`;
}

function buildAvoidTip(mistake: string): string {
  const m = mistake.toLowerCase();
  if (m.includes('momentum') || m.includes('swing')) {
    return 'Use a lighter weight and slow down—if your body rocks, pause for 1 second before each rep.';
  }
  if (m.includes('elbow') && m.includes('flare')) {
    return 'Tuck your elbows comfortably at a gentle ~45° angle instead of straight out to the sides.';
  }
  if (m.includes('arch') || m.includes('lower back') || m.includes('round')) {
    return 'Tighten your stomach gently as if bracing for a cough, keep ribs down, and reduce the weight if needed.';
  }
  if (m.includes('bounce') || m.includes('slam')) {
    return 'Come to a calm, silent stop at the bottom before smoothly starting the upward lift.';
  }
  if (m.includes('neck') || m.includes('chin') || m.includes('head')) {
    return 'Keep your eyes relaxed on one steady spot and let the working muscle do the lifting—not your neck.';
  }
  if (m.includes('depth') || m.includes('short') || m.includes('cut')) {
    return 'Move through the full comfortable range where your posture stays steady—don’t rush half-reps.';
  }
  if (m.includes('shrug')) {
    return 'Relax your shoulders down away from your ears before you begin each repetition.';
  }
  if (m.includes('hip')) {
    return 'Keep your hips level and steady with your stomach lightly braced throughout the movement.';
  }
  if (m.includes('wrist')) {
    return 'Keep your knuckles stacked straight over your wrists without bending them sharply backward.';
  }
  if (m.includes('fast') || m.includes('rush')) {
    return 'Count slowly in your head—slow reps build safer technique and better strength than fast ones.';
  }
  return 'Lighten the weight, watch the demonstration slowly once more, and focus on smooth control.';
}

function getBeginnerModification(ex: Exercise): { title: string; howTo: string } {
  const id = ex.id.toLowerCase();
  const n = ex.name.toLowerCase();
  if (id.includes('pushup') || n.includes('push-up')) {
    return {
      title: 'Wall or Incline Push-Ups (Hands on Bench/Table)',
      howTo: 'Place your hands higher on a sturdy wall, counter, or bench. This reduces how much body weight you lift while teaching the exact same straight-body form.',
    };
  }
  if (id.includes('pullup') || id.includes('chin_up') || n.includes('pull-up') || n.includes('chin-up')) {
    return {
      title: 'Resistance Band Assisted Pull-Up or Lat Pulldown',
      howTo: 'Loop a resistance band under one knee/foot to help lift your body, or use a seated cable pulldown machine with light weight to master the pulling motion first.',
    };
  }
  if (id.includes('dip')) {
    return {
      title: 'Bench-Assisted Dip or Light Pushdown',
      howTo: 'Keep your feet planted closer to you on the floor to take pressure off your shoulders, or practice elbow extensions with a light cable/band.',
    };
  }
  if (id.includes('squat') && ex.equipment === 'Barbell') {
    return {
      title: 'Chair / Box Bodyweight Squat',
      howTo: 'Stand in front of a sturdy chair, slowly sit back until you lightly tap the seat, then stand up smoothly—no barbell needed until balance feels rock-solid.',
    };
  }
  if (id.includes('deadlift') || id.includes('rdl')) {
    return {
      title: 'Bodyweight Hip Hinge Practice',
      howTo: 'Hold your hands lightly across your chest or against your thighs, push your hips straight back with a flat back, then stand tall. Add very light dumbbells only after it feels natural.',
    };
  }
  if (id.includes('lunge') || id.includes('bulgarian')) {
    return {
      title: 'Split Squat Holding a Wall or Chair',
      howTo: 'Keep one hand lightly on a wall for balance and perform a shorter, controlled dip downward before stepping up—skip extra weights at first.',
    };
  }
  if (id.includes('plank')) {
    return {
      title: 'Knee Plank or Elevated Forearm Plank',
      howTo: 'Rest your knees gently on a folded mat (or forearms on a sturdy bench) while keeping your stomach softly tightened for 15–25 seconds.',
    };
  }
  if (id.includes('sit_up') || id.includes('crunch')) {
    return {
      title: 'Half Crunch (Hands on Thighs)',
      howTo: 'Slide your hands gently up toward your knees just enough to lift your shoulder blades off the mat—zero neck pulling needed.',
    };
  }
  if (id.includes('mountain_climber')) {
    return {
      title: 'Slow Standing or Incline March',
      howTo: 'Place hands on a sturdy bench or wall and slowly bring one knee toward your chest at a calm pace while breathing steadily.',
    };
  }
  if (ex.equipment === 'Barbell') {
    return {
      title: 'Light Dumbbell or Empty Practice Bar',
      howTo: 'Start with a pair of light dumbbells (2–5 kg) or just the empty bar so you can learn the exact movement path comfortably with zero strain.',
    };
  }
  if (ex.equipment === 'Dumbbell' || ex.equipment === 'Cable' || ex.equipment === 'Machine') {
    return {
      title: 'Lightest Weight + Shorter Pause Reps',
      howTo: 'Pick a very light setting where the first 8 reps feel smooth and easy. Focus on posture and calm breathing before adding any resistance.',
    };
  }
  return {
    title: 'Slower Tempo & Fewer Repetitions',
    howTo: 'Cut repetitions in half (e.g., 5–8 smooth reps), rest comfortably between sets, and stop while you still feel strong and balanced.',
  };
}

function getAdvancedVariation(ex: Exercise): { title: string; howTo: string } {
  const id = ex.id.toLowerCase();
  if (id.includes('pushup')) {
    return {
      title: 'Decline or Slow 3-Second Pause Push-Ups',
      howTo: 'Raise your feet slightly on a low step or pause 2 seconds with your chest just above the floor before pressing up cleanly.',
    };
  }
  if (id.includes('pullup') || id.includes('chin_up')) {
    return {
      title: 'Paused or Lightly Weighted Reps',
      howTo: 'Hold your chin steadily over the bar for 1 second at the top, or add a small 2.5–5 kg weight belt once 10 strict reps feel easy.',
    };
  }
  if (id.includes('plank')) {
    return {
      title: 'Extended Hold or Single-Leg Plank',
      howTo: 'Slowly lift one foot 5 cm off the floor while keeping your hips completely level, or progress toward clean 60–90 second holds.',
    };
  }
  if (ex.equipment === 'Bodyweight') {
    return {
      title: 'Slow Tempo + Extra Pause Variation',
      howTo: 'Lower for a full 4 seconds and hold the hardest point for 2 seconds before completing each repetition—no rushing.',
    };
  }
  return {
    title: '3-Second Slow Lowering + Small Weight Step',
    howTo: 'Once you hit the top of the rep range cleanly with zero form slip across two workouts, slow down the lowering phase or add the smallest weight jump (+1 to 2.5 kg).',
  };
}

export function getBeginnerRestRecommendation(baseRestSec: number): number {
  return Math.max(90, Math.min(180, baseRestSec + 30));
}

export function getBeginnerStartingWeightAdvice(ex: Exercise): string {
  if (ex.equipment === 'Bodyweight' || ex.equipment === 'Mobility' || ex.equipment === 'Stretching') {
    return 'Bodyweight only (or use an easier wall/bench angle). Learn smooth movement first.';
  }
  if (ex.equipment === 'Resistance Band') {
    return 'Start with the lightest band tension—you should be able to finish every rep calmly without snapping.';
  }
  if (ex.equipment === 'Barbell') {
    return 'Start with light dumbbells (2–5 kg) or just the empty bar until every rep looks smooth and pain-free.';
  }
  if (ex.equipment === 'Dumbbell') {
    return 'Start with light dumbbells (2–6 kg per hand depending on muscle size). Leave 3–4 easy reps left in the tank.';
  }
  if (ex.equipment === 'Cardio') {
    return 'Start at a conversational pace where you can still speak in short sentences comfortably.';
  }
  return 'Pick one of the lightest weight-stack settings first—increase slowly only once every rep feels steady and controlled.';
}

const JARGON_REPLACEMENTS: [RegExp, string][] = [
  [/\bscapul(ae|a|ar)\b/gi, 'shoulder blades'],
  [/\bretracted\b/gi, 'pulled gently back'],
  [/\bprotracted\b/gi, 'pushed gently forward'],
  [/\blumbar\b/gi, 'lower back'],
  [/\bthoracic\b/gi, 'upper back'],
  [/\bsupinated\b/gi, 'palms-up'],
  [/\bpronated\b/gi, 'palms-down'],
  [/\banterior\b/gi, 'front'],
  [/\bposterior chain\b/gi, 'back-of-body muscles'],
  [/\bposterior\b/gi, 'back'],
  [/\bvalgus\b/gi, 'caving inward'],
  [/\bkyphosis\b/gi, 'rounded upper back'],
  [/\blordosis\b/gi, 'over-arched lower back'],
  [/\beccentric\b/gi, 'lowering part'],
  [/\bconcentric\b/gi, 'lifting part'],
  [/\bisometric\b/gi, 'steady hold'],
  [/\bhypertrophy\b/gi, 'muscle-building'],
  [/\bquadriceps\b/gi, 'front thighs'],
  [/\bbrachialis\b/gi, 'deep upper arm'],
  [/\bbrachioradialis\b/gi, 'forearm'],
  [/\bdeltoids?\b/gi, 'shoulders'],
  [/\bpectoralis major\b/gi, 'chest'],
  [/\blatissimus dorsi\b/gi, 'upper back sides'],
  [/\bgastrocnemius\b/gi, 'upper calves'],
  [/\bsoleus\b/gi, 'lower calves'],
  [/\bgluteus maximus\b/gi, 'glutes'],
  [/\berector spinae\b/gi, 'lower back'],
  [/\btrapezius\b/gi, 'upper shoulders'],
  [/\bunilateral\b/gi, 'one side at a time'],
  [/\bbilateral\b/gi, 'both sides together'],
  [/\bcompound\b/gi, 'multi-muscle'],
  [/\bisolation\b/gi, 'single-muscle'],
  [/\b1RM\b/g, 'max lift'],
  [/\bRIR\b/g, 'reps left in reserve'],
  [/\bRPE\b/g, 'effort level'],
  [/\bROM\b/g, 'range of motion'],
];

function simplifyFitnessTerms(text: string): string {
  let out = text;
  for (const [pattern, replacement] of JARGON_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function buildBeginnerCoachingProfile(ex: Exercise): BeginnerCoachingProfile {
  const primaryPlain = MUSCLE_PLAIN_DESC[ex.primaryMuscle] || ex.primaryMuscle.toLowerCase();
  const secondaryList = ex.secondaryMuscles || [];
  const plainTempo = describeTempoPlainly(ex.tempo);

  const introduction = simplifyFitnessTerms(
    `This exercise trains ${primaryPlain}${
      secondaryList.length > 0 ? `, with extra help from your ${secondaryList.join(' and ').toLowerCase()}` : ''
    }. It uses ${ex.equipment.toLowerCase()} resistance and helps you build safe, practical strength step by step.`
  );

  const breathingSimple = simplifyFitnessTerms(
    ex.breathing.includes('Inhale') || ex.breathing.includes('Exhale')
      ? `${ex.breathing} Never hold your breath—keep breathing calmly on every repetition.`
      : `Breathe in during the easier lowering phase, breathe out during the effort phase, and never hold your breath.`
  );

  const mistakes: MistakeFixPair[] = ex.commonMistakes.map((mistake) => ({
    mistake: simplifyFitnessTerms(mistake),
    howToAvoid: simplifyFitnessTerms(buildAvoidTip(mistake)),
  }));

  const safetyNotes = [
    ...ex.safetyInstructions.map(simplifyFitnessTerms),
    'Always start with 1 light practice set before your real working sets.',
    'Stop right away if you feel sharp pain, pinching, numbness, or dizziness.',
  ];

  const cleanStartingPosition = simplifyFitnessTerms(ex.startingPosition);
  const cleanSteps = ex.execution.map(simplifyFitnessTerms);

  const practiceSteps = [
    {
      title: 'Step 1: Get Ready (Setup)',
      instruction: cleanStartingPosition,
      breathingCue: 'Take 2 calm breaths and relax your shoulders down.',
      durationSec: 15,
    },
    {
      title: 'Step 2: Try 1 Slow Practice Rep',
      instruction: cleanSteps[0] || 'Move slowly through the first part of the exercise with zero or very light weight.',
      breathingCue: 'Breathe gently as you start the motion.',
      durationSec: 15,
    },
    {
      title: 'Step 3: Check Posture & Return Slowly',
      instruction: cleanSteps[cleanSteps.length - 1] || 'Lower back down softly to your starting spot under control.',
      breathingCue: 'Never rush or hold your breath—keep movement smooth.',
      durationSec: 15,
    },
    {
      title: 'Step 4: Confidence Check',
      instruction: `Does ${simplifyFitnessTerms(ex.name)} feel comfortable and pain-free? If yes, you are ready to begin Set 1. If not, switch to the easier Beginner Option.`,
      breathingCue: 'Take one slow deep breath before starting.',
      durationSec: 10,
    },
  ];

  const beginnerMod = getBeginnerModification(ex);
  const advancedVar = getAdvancedVariation(ex);

  return {
    exerciseId: ex.id,
    exerciseName: ex.name,
    introduction,
    startingPosition: cleanStartingPosition,
    steps: cleanSteps,
    breathing: simplifyFitnessTerms(ex.breathing),
    breathingSimple,
    techniqueSummary: simplifyFitnessTerms(
      ex.hypertrophyFocusNote || 'Keep your joints stacked, your stomach gently braced, and every repetition smooth.'
    ),
    plainTempoGuide: plainTempo,
    postureCues: [
      'Keep your shoulders relaxed down away from your ears.',
      'Move slowly on the way down—control builds confidence faster than speed.',
      'Stay balanced from your feet (or bench contact) all the way through the rep.',
    ],
    mistakes,
    safetyNotes,
    beginnerModification: {
      title: simplifyFitnessTerms(beginnerMod.title),
      howTo: simplifyFitnessTerms(beginnerMod.howTo),
    },
    advancedVariation: {
      title: simplifyFitnessTerms(advancedVar.title),
      howTo: simplifyFitnessTerms(advancedVar.howTo),
    },
    muscleActivation: {
      primary: simplifyFitnessTerms(ex.primaryMuscle),
      secondary: secondaryList.map(simplifyFitnessTerms),
      plainNote: simplifyFitnessTerms(
        `You should feel the main effort in your ${ex.primaryMuscle.toLowerCase()}${
          secondaryList.length > 0 ? ` with gentle support from your ${secondaryList.join(' and ').toLowerCase()}` : ''
        }—not sharp discomfort in your joints or neck.`
      ),
    },
    startingWeightAdvice: getBeginnerStartingWeightAdvice(ex),
    beginnerRestSec: getBeginnerRestRecommendation(ex.defaultRestSec),
    techniqueReminder: cleanSteps[0] || 'Keep every rep slow, calm, and controlled.',
    practiceSteps,
  };
}

