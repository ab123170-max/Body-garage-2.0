import {
  AdaptiveDailyWorkout,
  DatabaseState,
  EquipmentType,
  Exercise,
  SopStageId,
  SopStageStatus,
} from '../types/fitness';
import { ADAPTIVE_PROGRAMS } from './adaptiveEngine';
import { getExerciseById } from '../data/exercises';
import { ANATOMY_MUSCLES, RecoveryZoneColor, computeAnatomyRecoveryMap } from './muscleAnatomyData';
import { getTempoForExerciseWithDb } from './tempoEngine';
import { todayISO } from './science';

export type SopDeepLinkTab =
  | 'today'
  | 'tempo'
  | 'anatomy'
  | 'calories'
  | 'gemini'
  | 'schedule'
  | 'assessment'
  | 'reports'
  | 'coach';

export const SOP_STAGE_ORDER: SopStageId[] = [
  'welcome',
  'profile',
  'assessment',
  'goals',
  'program',
  'equipment',
  'schedule',
  'diet_recovery',
  'first_workout',
  'daily_execution',
  'weekly_evaluation',
];

export interface SopStageDefinition {
  id: SopStageId;
  order: number;
  title: string;
  shortTitle: string;
  summary: string;
  instructions: string;
  whyImportant: string;
  actionItems: string[];
  aiNote: string;
  visualExample: string;
  canSkip: boolean;
  skipWarning?: string;
  recommendedTab: SopDeepLinkTab;
  recommendedActionLabel: string;
  detectedComplete: boolean;
  showExerciseDemo?: boolean;
  demoExerciseId?: string;
}

export interface DailySopStepDef {
  step: number;
  title: string;
  whatToDo: string;
  whyItMatters: string;
  aiTip: string;
  targetTab?: SopDeepLinkTab;
  actionLabel?: string;
  autoCompleted: boolean;
}

export interface GymGlossaryItem {
  term: string;
  simpleDefinition: string;
  example: string;
}

export interface EquipmentGuideItem {
  equipment: EquipmentType;
  howToSetUp: string;
  safetyRule: string;
  beginnerTip: string;
}

export interface DifficultyReadinessReport {
  decision: 'increase' | 'hold' | 'decrease' | 'pause';
  headline: string;
  reason: string;
}

export const GYM_GLOSSARY: GymGlossaryItem[] = [
  {
    term: 'Set',
    simpleDefinition: 'One continuous group of repetitions performed before taking a rest break.',
    example: 'Doing 10 squats, then resting 90 seconds, counts as 1 set.',
  },
  {
    term: 'Rep (Repetition)',
    simpleDefinition: 'One complete cycle of lifting and lowering a weight back to where you started.',
    example: 'Curling a dumbbell up smoothly and lowering it down = 1 rep.',
  },
  {
    term: 'Tempo (e.g., 2-1-3-0)',
    simpleDefinition: 'Four-number movement speed code: Lift – Hold – Lower – Reset (in seconds).',
    example: 'Hammer Curl 2-1-3-0: 2s lift, 1s squeeze at top, 3s slow lower, 0s pause at bottom.',
  },
  {
    term: 'Rest Period',
    simpleDefinition: 'Recovery time between sets so your muscles and breathing reset before the next set.',
    example: 'Heavy strength: 2–4 min · Muscle-building: 1–3 min · Endurance: 30–90 sec.',
  },
  {
    term: 'RIR (Reps In Reserve)',
    simpleDefinition: 'How many clean repetitions you could still perform before your form breaks down.',
    example: 'RIR 2 means stop when you still have about 2 good reps left in the tank.',
  },
  {
    term: 'Progressive Overload',
    simpleDefinition: 'Gradually making training slightly harder only after your current reps are clean and pain-free.',
    example: 'Adding +1 rep per set before increasing weight by the smallest plate increment.',
  },
  {
    term: 'Warm-Up Set',
    simpleDefinition: 'An easy rehearsal set using light weight (~50%) to oil joints and practice the path.',
    example: 'Before lifting 10 kg curls, do 8–10 smooth reps with 5 kg.',
  },
  {
    term: 'Compound vs. Isolation',
    simpleDefinition: 'Compound moves use multiple joints and muscles; isolation targets mainly one muscle.',
    example: 'Squat & Bench Press are compound; Bicep Curl & Lateral Raise are isolation.',
  },
  {
    term: 'Deload / Recovery Adjustment',
    simpleDefinition: 'Temporarily lowering weight or volume when fatigue is high so your body rebuilds stronger.',
    example: 'Switching to light technique work when a muscle shows ORANGE on the Recovery Map.',
  },
];

export const EQUIPMENT_GUIDES: EquipmentGuideItem[] = [
  {
    equipment: 'Dumbbell',
    howToSetUp: 'Pick a conservative pair from the rack, plant both feet flat, and brace your midsection before moving.',
    safetyRule: 'Keep wrists neutral and never drop dumbbells carelessly near other people or your toes.',
    beginnerTip: 'Start light enough to control a 3-second lowering phase with zero swinging.',
  },
  {
    equipment: 'Barbell',
    howToSetUp: 'Always secure weight collars/clips on both ends and set rack hooks around upper-chest height.',
    safetyRule: 'Use safety pins or a spotter on heavy presses/squats; keep the bar path balanced over mid-foot.',
    beginnerTip: 'Practice the movement first with the empty bar or a light dowel until motion feels smooth.',
  },
  {
    equipment: 'Cable',
    howToSetUp: 'Adjust the pulley height pin carefully, lock the attachment carabiner, and double-check the weight stack pin.',
    safetyRule: 'Let the stack return quietly under control instead of slamming plates between reps.',
    beginnerTip: 'Step slightly back so there is gentle tension before starting your first rep.',
  },
  {
    equipment: 'Machine',
    howToSetUp: 'Adjust seat height so the pivot/handle lines up comfortably with the working joint (chest, knee, or shoulder).',
    safetyRule: 'Check that the weight selector pin is pushed all the way in before pressing or pulling.',
    beginnerTip: 'Machines stabilize the path for you, making them ideal for learning safe muscle control on day one.',
  },
  {
    equipment: 'Bodyweight',
    howToSetUp: 'Clear a flat non-slip floor space or sturdy mat with enough room to extend arms and legs.',
    safetyRule: 'Maintain a braced core and neutral spine; elevate hands (wall/bench) if full floor push-ups break form.',
    beginnerTip: 'Bodyweight reps build real strength — use slow, clean tempo before adding extra resistance.',
  },
  {
    equipment: 'Cardio',
    howToSetUp: 'Start machines at slow walking speed, attach the treadmill safety clip, and step on carefully.',
    safetyRule: 'Gradually ramp speed and include a 3–5 minute easy cool-down walk after brisk intervals.',
    beginnerTip: 'Use a steady conversation-pace effort on early sessions to build base stamina safely.',
  },
];

export function evaluateDifficultyReadiness(db: DatabaseState): DifficultyReadinessReport {
  const recMap = computeAnatomyRecoveryMap(db);
  const redCount = ANATOMY_MUSCLES.filter((m) => recMap[m.id].zone === 'RED').length;
  const orangeCount = ANATOMY_MUSCLES.filter((m) => recMap[m.id].zone === 'ORANGE').length;
  const recentFb = db.exerciseFeedback.slice(0, 3);
  const anyPain = recentFb.some((f) => f.painReported) || redCount > 0;
  const anySloppy = recentFb.some((f) => !f.techniqueClean);
  const recentTempoLoss = db.tempoLogs.slice(0, 3).some((t) => t.controlLostReported);

  if (anyPain) {
    return {
      decision: 'pause',
      headline: 'Pause Heavy Loading on Flagged Areas',
      reason: 'Pain or RED recovery status was recorded. Do not increase weight — switch to fresh muscles or gentle pain-free mobility.',
    };
  }
  if (anySloppy || recentTempoLoss) {
    return {
      decision: 'decrease',
      headline: 'Hold or Lower Load Slightly for Control',
      reason: 'Technique breakdown or loss of tempo control was flagged. Lower weight ~10–15% until every rep is crisp and steady.',
    };
  }
  if (orangeCount >= 3) {
    return {
      decision: 'hold',
      headline: 'Maintain Current Weights (Moderate Fatigue)',
      reason: `${orangeCount} muscle groups show ORANGE fatigue. Consolidate current reps and focus on sleep, water, and protein before progressing.`,
    };
  }
  if (recentFb.length >= 2 && recentFb.every((f) => f.difficultyRating <= 2 && f.techniqueClean)) {
    return {
      decision: 'increase',
      headline: 'Earned Small Progression Available',
      reason: 'Recent sets were clean, pain-free, and manageable. Add +1 rep per set or the smallest safe weight increment next session.',
    };
  }
  return {
    decision: 'hold',
    headline: 'Build Clean Consistency First',
    reason: 'Keep collecting honest rep, tempo, and fatigue feedback. I never increase difficulty without verified form and recovery.',
  };
}

export function buildSopJourney(db: DatabaseState): SopStageDefinition[] {
  const prog = ADAPTIVE_PROGRAMS[db.adaptiveAssessment.programId] || ADAPTIVE_PROGRAMS.muscle_building;
  const exp = db.profile.experience;
  const equip = db.adaptiveAssessment.availableEquipment;
  const equipSummary = equip.length > 0 ? equip.join(', ') : 'Bodyweight only';
  const todayPlan = db.adaptiveSchedule.find((d) => d.date === todayISO()) || db.adaptiveSchedule[0];
  const readiness = evaluateDifficultyReadiness(db);
  const isBeginner = exp === 'beginner' || db.sopProgress.beginnerMode;
  const firstDemoExId =
    todayPlan?.exercises[0]?.exerciseId || (equip.includes('Dumbbell') ? 'db_hammer_curl' : 'pushup_weighted');

  return [
    {
      id: 'welcome',
      order: 1,
      title: 'Welcome & Orientation',
      shortTitle: 'Welcome',
      summary: 'Learn how Muscle Mania guides every decision so you never have to guess in the gym.',
      instructions:
        'Review how the four pillars work together: your Profile & Assessment set your starting point, Muscle Intelligence shows what is recovered, Rep Tempo guides your exact speed, and Daily Check-Ins keep progress safe.',
      whyImportant: 'Knowing the full workflow removes confusion and prevents random workouts or early overtraining.',
      actionItems: [
        'Turn Beginner Mode on if you are new to gym equipment or terminology.',
        'Enable Audio Cues if you want spoken guidance during workouts.',
        'Confirm you understand: sharp pain always means stop and modify.',
      ],
      aiNote: isBeginner
        ? 'Beginner Mode is active — I will explain gym terms, equipment setup, and tempo step by step.'
        : `Tailored for ${exp} training on ${prog.name}. You can enable Beginner Mode anytime for extra explanations.`,
      visualExample: 'Journey path: Setup → Safe First Workout → Daily Execution SOP → Weekly Review.',
      canSkip: false,
      recommendedTab: 'today',
      recommendedActionLabel: 'Preview Today’s Plan',
      detectedComplete: db.sopProgress.stageStatuses.welcome === 'completed',
    },
    {
      id: 'profile',
      order: 2,
      title: 'Personal Profile Setup',
      shortTitle: 'Profile',
      summary: 'Enter your age, height, weight, target weight, and experience level.',
      instructions:
        'Open the Assessment tab and confirm your personal measurements. Muscle Mania uses these strictly on your device to calculate conservative starting loads and realistic calorie baselines.',
      whyImportant: 'A 55 kg beginner and a 90 kg advanced lifter need very different starting weights and recovery expectations.',
      actionItems: [
        `Check age (${db.profile.age}), height (${db.profile.heightCm} cm), and weight (${db.profile.currentWeightKg} kg).`,
        `Verify experience level (currently: ${exp}).`,
        'Save changes so every downstream calculator updates automatically.',
      ],
      aiNote: `Current profile baseline: ${db.profile.currentWeightKg} kg, ${db.profile.heightCm} cm, ${exp} experience.`,
      visualExample: 'Profile feeds → Smart Weight Selector · Calorie Engine · Tempo Defaults.',
      canSkip: false,
      recommendedTab: 'assessment',
      recommendedActionLabel: 'Open Profile & Assessment',
      detectedComplete: db.profile.currentWeightKg > 0 && db.profile.heightCm > 0 && db.adaptiveAssessment.completed,
    },
    {
      id: 'assessment',
      order: 3,
      title: 'Fitness & Safety Assessment',
      shortTitle: 'Assessment',
      summary: 'Record current strength baselines and any joint pain or movement limitations.',
      instructions:
        'Fill in approximate push-ups, pull-ups, plank hold, and mark any sensitive joints (shoulder, knee, lower back, wrist, elbow, ankle). Leave unknown lifts at 0 — I will use safe estimates.',
      whyImportant: 'Flagging limitations lets Muscle Mania swap unsafe exercises automatically before your first session.',
      actionItems: [
        'Enter honest current abilities (no need to max out).',
        `Check limitations (currently flagged: ${db.adaptiveAssessment.limitations.length || 'none'}).`,
        'Save the 10-point assessment.',
      ],
      aiNote:
        db.adaptiveAssessment.limitations.length > 0
          ? `Safety filter active for: ${db.adaptiveAssessment.limitations.join(', ')}. Aggravating lifts will be swapped.`
          : 'No joint limitations flagged. Stop any movement immediately if discomfort appears.',
      visualExample: 'Flag "shoulder" → Overhead barbell press automatically offers safer joint-friendly alternatives.',
      canSkip: false,
      recommendedTab: 'assessment',
      recommendedActionLabel: 'Complete Assessment',
      detectedComplete: db.adaptiveAssessment.completed,
    },
    {
      id: 'goals',
      order: 4,
      title: 'Goal Selection',
      shortTitle: 'Goals',
      summary: 'Choose what you are training toward so sets, reps, rest, and tempo align.',
      instructions:
        'Pick your main training objective inside Assessment — such as Muscle Building, Fat Loss, Strength, Aesthetic Physique, Army/Police Prep, Calisthenics, or General Fitness.',
      whyImportant: 'Your goal decides rep ranges, rest times (30–90s endurance vs 2–4 min heavy strength), and movement speed.',
      actionItems: [
        `Confirm primary program goal (current: ${prog.name}).`,
        'Review realistic weekly expectations without chasing extreme crash plans.',
      ],
      aiNote: `Goal set to ${prog.name}: ${prog.tagline}.`,
      visualExample: 'Strength → crisp lifts & 2–4 min rest · Hypertrophy → controlled lowering & 1–3 min rest.',
      canSkip: false,
      recommendedTab: 'assessment',
      recommendedActionLabel: 'Review Goals',
      detectedComplete: Boolean(db.adaptiveAssessment.programId),
    },
    {
      id: 'program',
      order: 5,
      title: 'Training Program Selection',
      shortTitle: 'Program',
      summary: 'Let Muscle Mania build your adaptive multi-day training split automatically.',
      instructions:
        'Verify your assigned weekly split under the 7-Day Schedule tab. Compound movements come first while you are fresh, followed by targeted accessories and core.',
      whyImportant: 'Structured sequencing prevents overlapping fatigued muscles on consecutive days.',
      actionItems: [
        'Inspect each day’s focus label and exercise order.',
        'Use "Recalculate Plan" if you change your goal or training days.',
      ],
      aiNote: `${db.adaptiveSchedule.length} adaptive days currently scheduled on ${prog.name}.`,
      visualExample: 'Order: Warm-up → Compound Lifts → Isolation Accessories → Core / Cool-down.',
      canSkip: true,
      skipWarning: 'Skipping works, but reviewing your split ensures you know which muscles train each day.',
      recommendedTab: 'schedule',
      recommendedActionLabel: 'Open 7-Day Schedule',
      detectedComplete: db.adaptiveSchedule.length > 0,
    },
    {
      id: 'equipment',
      order: 6,
      title: 'Equipment Selection',
      shortTitle: 'Equipment',
      summary: 'Tell Muscle Mania exactly what gear you have access to right now.',
      instructions:
        'Toggle every available equipment type in Assessment or Quick Equipment on Today’s Plan. Training at home with only bodyweight or dumbbells? Uncheck machines and barbells.',
      whyImportant: 'You will never be assigned a machine or barbell exercise you cannot physically perform.',
      actionItems: [
        `Confirm active equipment: ${equipSummary}.`,
        'In Beginner Mode, read the setup & safety note for each tool you use.',
      ],
      aiNote: `Filtering ${equip.length} equipment types automatically across exercises and smart swaps.`,
      visualExample: 'Uncheck "Barbell" → Workouts instantly switch to Dumbbell / Bodyweight equivalents.',
      canSkip: false,
      recommendedTab: 'assessment',
      recommendedActionLabel: 'Configure Equipment',
      detectedComplete: equip.length > 0,
    },
    {
      id: 'schedule',
      order: 7,
      title: 'Workout Schedule Setup',
      shortTitle: 'Schedule',
      summary: 'Set realistic weekly training days and session duration.',
      instructions:
        'Choose how many days per week (2–6) and how many minutes per session fit your real life. Consistency beats burning out on a schedule you cannot keep.',
      whyImportant: 'Built-in rest days allow muscle repair, strength adaptation, and sustainable habit building.',
      actionItems: [
        `Confirm frequency: ${db.adaptiveAssessment.daysPerWeek} days/week, ~${db.adaptiveAssessment.minutesPerSession} min/session.`,
        'Plan which days are rest or light walking recovery days.',
      ],
      aiNote: isBeginner
        ? 'For beginners, 3–4 full-body or upper/lower days per week provides plenty of stimulus with solid recovery.'
        : `Scheduled for ${db.adaptiveAssessment.daysPerWeek} sessions/week with automated recovery checks.`,
      visualExample: 'Example 4-day rhythm: Train · Train · Rest · Train · Train · Rest · Walk.',
      canSkip: false,
      recommendedTab: 'schedule',
      recommendedActionLabel: 'Review Weekly Schedule',
      detectedComplete: db.adaptiveAssessment.daysPerWeek >= 2 && db.adaptiveSchedule.length > 0,
    },
    {
      id: 'diet_recovery',
      order: 8,
      title: 'Diet, Hydration & Recovery Setup',
      shortTitle: 'Diet & Recovery',
      summary: 'Align calories, protein, water, sleep, and soreness tracking.',
      instructions:
        'Visit Calories & Performance to inspect your BMR/TDEE energy estimate and check Muscle Intelligence to learn the 4-zone recovery map (GREEN / YELLOW / ORANGE / RED).',
      whyImportant: 'Muscles adapt during rest, sleep, and fueling — never increase lifting intensity solely to burn extra calories.',
      actionItems: [
        'Check your daily calorie and protein targets.',
        'Aim for steady hydration and 7–9 hours of sleep.',
        'Remember: soreness does not equal injury or required muscle growth.',
      ],
      aiNote: `${db.muscleFatigueLogs.length} muscle fatigue check-ins and ${db.foodLogs.length} food logs currently recorded.`,
      visualExample: 'GREEN = Ready · YELLOW = Adjust intensity · ORANGE = High fatigue · RED = Stop loading.',
      canSkip: true,
      skipWarning: 'You can safely skip this now and revisit Calories & Recovery once you finish your first workout.',
      recommendedTab: 'calories',
      recommendedActionLabel: 'Open Calories & Recovery',
      detectedComplete: db.foodLogs.length > 0 || db.waterLogs.length > 0 || db.muscleFatigueLogs.length > 0,
    },
    {
      id: 'first_workout',
      order: 9,
      title: 'First Workout Tutorial',
      shortTitle: 'First Tutorial',
      summary: 'Practice one guided exercise with animation, target muscles, tempo, and safe weight calibration.',
      instructions:
        'Watch the movement animation below, check your starting position, practice 1 light warm-up rehearsal set, and run the Rep Tempo Coach so every rep stays controlled.',
      whyImportant: 'Mastering one clean rehearsal removes gym anxiety and protects joints before adding heavier weight.',
      actionItems: [
        'Watch the animated demo and note the primary muscles.',
        'Calibrate a comfortable starting weight where form stays crisp.',
        'Practice 2–3 smooth reps following the 4-phase tempo timer.',
      ],
      aiNote: 'Never swing weights to match a timer. Pause anytime if you lose control or feel discomfort.',
      visualExample: 'Hammer Curl example: 2s Lift → 1s Hold → 3s Slow Lower → 0s Reset.',
      canSkip: true,
      skipWarning: 'Recommended for beginners — experienced lifters can skip straight to daily execution.',
      recommendedTab: 'tempo',
      recommendedActionLabel: 'Launch Rep Tempo Coach',
      detectedComplete: db.calibrationRecords.length > 0 || db.tempoLogs.length > 0 || db.workoutSessions.length > 0,
      showExerciseDemo: true,
      demoExerciseId: firstDemoExId,
    },
    {
      id: 'daily_execution',
      order: 10,
      title: 'Daily Workout Execution SOP',
      shortTitle: 'Daily SOP',
      summary: 'Follow the repeatable 14-step checklist every time you train.',
      instructions:
        'Switch to the "Daily Workout SOP" view inside this hub to check off warm-up, exercise review, weight/sets/reps/tempo check, logging, rest timer, cool-down, and honest post-workout feedback.',
      whyImportant: 'Repeatable habits make workouts faster, safer, and give Muscle Mania accurate data to coach you.',
      actionItems: [
        'Follow all 14 steps during your workout today.',
        'Log actual weights, reps, difficulty, and any pain honestly.',
      ],
      aiNote: readiness.headline + ' — ' + readiness.reason,
      visualExample: 'Check Plan → Warm-up → Learn/Tempo → Sets & Rest → Cool-down → Honest Feedback.',
      canSkip: false,
      recommendedTab: 'today',
      recommendedActionLabel: 'Open Today’s Workout',
      detectedComplete: db.workoutSessions.some((s) => s.finishedAt.slice(0, 10) === todayISO()),
    },
    {
      id: 'weekly_evaluation',
      order: 11,
      title: 'Weekly Progress Evaluation',
      shortTitle: 'Weekly Review',
      summary: 'Review real consistency, volume, recovery, tempo pacing, and next week’s plan.',
      instructions:
        'Open Reports & Recovery to inspect your completed sessions, strength trends, recovery zones, and AI recommendations for holding, increasing, or deloading difficulty.',
      whyImportant: 'Weekly reflection turns random gym visits into measurable, sustainable long-term progress.',
      actionItems: [
        'Compare actual completed sessions against your weekly target.',
        'Check any YELLOW/ORANGE/RED muscles before scheduling next week.',
        `Current AI difficulty verdict: ${readiness.decision.toUpperCase()} (${readiness.headline}).`,
      ],
      aiNote: `${db.workoutSessions.length} total workouts logged · ${db.tempoLogs.length} tempo sets · ${db.muscleFatigueLogs.length} recovery check-ins.`,
      visualExample: 'Review → Celebrate consistency → Adjust next week safely → Repeat independently.',
      canSkip: true,
      skipWarning: 'Check back here at the end of each training week.',
      recommendedTab: 'reports',
      recommendedActionLabel: 'Open Reports & Recovery',
      detectedComplete: db.workoutSessions.length >= 2 && db.exerciseFeedback.length >= 1,
    },
  ];
}

export function buildDailyWorkoutSop(db: DatabaseState): {
  todayDate: string;
  workout: AdaptiveDailyWorkout | undefined;
  primaryExercise: Exercise | undefined;
  steps: DailySopStepDef[];
  completedCount: number;
  readiness: DifficultyReadinessReport;
} {
  const todayDate = todayISO();
  const workout = db.adaptiveSchedule.find((d) => d.date === todayDate) || db.adaptiveSchedule[0];
  const firstRx = workout?.exercises.find((e) => !e.completed && !e.skipped) || workout?.exercises[0];
  const primaryExercise = firstRx ? getExerciseById(firstRx.exerciseId) : undefined;
  const tempoSpec = primaryExercise ? getTempoForExerciseWithDb(primaryExercise, db).spec : undefined;
  const readiness = evaluateDifficultyReadiness(db);
  const manualChecks = db.sopProgress.dailyChecklistByDate[todayDate] || {};
  const loggedToday = db.workoutSessions.some((s) => s.finishedAt.slice(0, 10) === todayDate);
  const feedbackToday = db.exerciseFeedback.some((f) => f.date === todayDate);
  const tempoToday = db.tempoLogs.some((t) => t.date === todayDate);

  const steps: DailySopStepDef[] = [
    {
      step: 1,
      title: 'Check today’s workout',
      whatToDo: workout
        ? workout.isRecoveryDay
          ? `Today is a scheduled Recovery Day (${workout.title}). Focus on walking, hydration, and sleep.`
          : `Open "${workout.title}" (${workout.exercises.length} exercises, ~${workout.estimatedMinutes} min).`
        : 'Open Assessment to generate today’s adaptive workout plan.',
      whyItMatters: 'Verifying your session before touching equipment keeps you focused and avoids guesswork.',
      aiTip: workout?.focusLabel || 'Follow the generated schedule for balanced muscle spacing.',
      targetTab: 'today',
      actionLabel: 'View Plan',
      autoCompleted: Boolean(manualChecks[1]),
    },
    {
      step: 2,
      title: 'Read workout objectives',
      whatToDo: workout?.coachBriefing || 'Note whether today emphasizes compound strength, hypertrophy control, endurance, or recovery.',
      whyItMatters: 'Knowing why each session exists helps you pick the right effort level.',
      aiTip: `Readiness verdict: ${readiness.headline}.`,
      targetTab: 'today',
      actionLabel: 'Read Briefing',
      autoCompleted: Boolean(manualChecks[2]),
    },
    {
      step: 3,
      title: 'Complete warm-up',
      whatToDo: 'Spend 5–8 minutes on light cardio, arm/hip circles, and 1 easy rehearsal set at ~50% weight.',
      whyItMatters: 'Prepares joints, nervous system, and coordination so working sets feel smooth and safe.',
      aiTip: 'Never jump straight into your heaviest working set with cold muscles.',
      autoCompleted: Boolean(manualChecks[3]),
    },
    {
      step: 4,
      title: 'Learn the exercise',
      whatToDo: primaryExercise
        ? `Preview "${primaryExercise.name}" — read starting position, ending position, and common mistakes.`
        : 'Open Muscle Intelligence → Exercise Impact to preview any exercise before lifting.',
      whyItMatters: 'Good movement mechanics protect joints and put tension on the intended muscle.',
      aiTip: primaryExercise?.startingPosition || 'Watch the animated stick-figure or demonstration video first.',
      targetTab: 'anatomy',
      actionLabel: 'Impact Guide',
      autoCompleted: Boolean(manualChecks[4]),
    },
    {
      step: 5,
      title: 'Check target muscles',
      whatToDo: firstRx
        ? `Primary focus: ${firstRx.primaryMuscle}. Verify the muscle shows GREEN or manageable YELLOW on the Live Recovery Map.`
        : 'Inspect the Live Recovery Map for any YELLOW, ORANGE, or RED muscle zones.',
      whyItMatters: 'Avoids hammering severely fatigued or pain-flagged areas.',
      aiTip: 'Soreness alone does not equal injury — sharp pain always means stop loading.',
      targetTab: 'anatomy',
      actionLabel: 'Recovery Map',
      autoCompleted: Boolean(manualChecks[5]),
    },
    {
      step: 6,
      title: 'Review suggested weight',
      whatToDo: firstRx
        ? `Start at ${firstRx.recommendedWeightKg > 0 ? `${firstRx.recommendedWeightKg} kg` : 'Bodyweight'} (${firstRx.startingWeightBasis}).`
        : 'Use the 5-step Smart Weight Selector to calibrate a conservative starting load.',
      whyItMatters: 'Starting conservatively prevents ego-lifting and gives clean feedback for future sessions.',
      aiTip: 'Lower weight by 10–15% anytime you cannot control the lowering phase smoothly.',
      targetTab: 'anatomy',
      actionLabel: 'Calibrate',
      autoCompleted: Boolean(manualChecks[6]),
    },
    {
      step: 7,
      title: 'Review sets and reps',
      whatToDo: firstRx
        ? `Target: ${firstRx.sets} sets × ${firstRx.repRange} clean reps (leave ~${firstRx.targetRir} reps in reserve).`
        : 'Review your prescribed sets, rep range, and target effort before beginning.',
      whyItMatters: 'Stopping with 1–2 controlled reps left keeps technique sharp and speeds recovery.',
      aiTip: firstRx?.nextTargetLabel ? `Next target: ${firstRx.nextTargetLabel}.` : 'Quality reps beat rushed reps.',
      targetTab: 'today',
      actionLabel: 'Check Sets',
      autoCompleted: Boolean(manualChecks[7]),
    },
    {
      step: 8,
      title: 'Follow movement tempo',
      whatToDo: tempoSpec
        ? `Use tempo ${tempoSpec.notation} (${tempoSpec.concentricSec}s lift · ${tempoSpec.topPauseSec}s hold · ${tempoSpec.eccentricSec}s lower · ${tempoSpec.bottomPauseSec}s reset).`
        : 'Open the Rep Tempo Coach to follow four-phase movement speed guidance.',
      whyItMatters: 'Controls momentum, protects tendons, and teaches you exactly how fast to move.',
      aiTip: tempoSpec?.safetyCue || 'Never swing weights just to keep up with the timer.',
      targetTab: 'tempo',
      actionLabel: 'Tempo Coach',
      autoCompleted: Boolean(manualChecks[8] || tempoToday),
    },
    {
      step: 9,
      title: 'Start exercise',
      whatToDo: 'Tap START WORKOUT on Today’s Plan for guided timers, animations, and crash-proof auto-save.',
      whyItMatters: 'Stay focused on one set at a time while Muscle Mania tracks elapsed time and calories.',
      aiTip: 'Pause or swap any exercise immediately if equipment is busy or joints feel irritated.',
      targetTab: 'today',
      actionLabel: 'Start Session',
      autoCompleted: Boolean(manualChecks[9] || db.activeWorkoutDraft || loggedToday),
    },
    {
      step: 10,
      title: 'Record completed sets',
      whatToDo: 'Log your actual weight lifted and clean reps completed after each set — never guess later.',
      whyItMatters: 'Honest logging powers accurate progressive overload and weekly volume charts.',
      aiTip: 'Muscle Mania never increases your load automatically when form breaks down.',
      targetTab: 'today',
      actionLabel: 'Log Sets',
      autoCompleted: Boolean(manualChecks[10] || loggedToday),
    },
    {
      step: 11,
      title: 'Follow rest timer',
      whatToDo: firstRx
        ? `Rest ${firstRx.restSec}s between sets so breathing and muscle power recover properly.`
        : 'Use the built-in rest timer (Heavy: 2–4 min · Hypertrophy: 1–3 min · Endurance: 30–90s).',
      whyItMatters: 'Resting too little kills rep quality; resting too long wastes session time.',
      aiTip: 'Sip water and breathe slowly during your rest break.',
      autoCompleted: Boolean(manualChecks[11]),
    },
    {
      step: 12,
      title: 'Move to the next exercise',
      whatToDo: 'Once all working sets are logged, advance sequentially from compounds to accessories and core.',
      whyItMatters: 'Completing the planned order maximizes energy when lifting heavier early movements.',
      aiTip: 'Use the Replace button if a machine is occupied.',
      autoCompleted: Boolean(manualChecks[12] || loggedToday),
    },
    {
      step: 13,
      title: 'Complete cool-down',
      whatToDo: 'Walk slowly for 3–5 minutes and do light comfortable stretching for the muscles trained today.',
      whyItMatters: 'Brings heart rate down smoothly and helps shift your body into recovery mode.',
      aiTip: 'Avoid bouncing or pushing stretches into sharp pain.',
      autoCompleted: Boolean(manualChecks[13]),
    },
    {
      step: 14,
      title: 'Submit workout feedback',
      whatToDo: 'Record difficulty, technique quality, any pain flag, and update Muscle Fatigue Check-In if sore or tired.',
      whyItMatters: 'Closes the AI feedback loop so tomorrow’s plan adapts to how your body actually responded.',
      aiTip: 'Honest feedback prevents overtraining better than any guess.',
      targetTab: 'anatomy',
      actionLabel: 'Log Fatigue',
      autoCompleted: Boolean(manualChecks[14] || feedbackToday),
    },
  ];

  const completedCount = steps.filter((s) => s.autoCompleted).length;
  return { todayDate, workout, primaryExercise, steps, completedCount, readiness };
}

export interface SopDashboardSummary {
  totalStages: number;
  completedStages: number;
  skippedStages: number;
  remainingStages: number;
  journeyPct: number;
  currentStageTitle: string;
  dailyCompleted: number;
  dailyTotal: number;
  dailyPct: number;
  sessionsThisWeek: number;
  targetSessionsWeek: number;
  consistencyPct: number;
  zoneCounts: Record<RecoveryZoneColor, number>;
  achievements: string[];
  readiness: DifficultyReadinessReport;
}

export function computeSopDashboard(db: DatabaseState): SopDashboardSummary {
  const journey = buildSopJourney(db);
  const statuses = db.sopProgress.stageStatuses;
  const completedStages = journey.filter((s) => statuses[s.id] === 'completed').length;
  const skippedStages = journey.filter((s) => statuses[s.id] === 'skipped').length;
  const remainingStages = journey.length - completedStages - skippedStages;
  const currentDef = journey.find((s) => s.id === db.sopProgress.currentStageId) || journey[0];

  const daily = buildDailyWorkoutSop(db);
  const weekAgoMs = Date.now() - 7 * 86400_000;
  const sessionsThisWeek = db.workoutSessions.filter((s) => new Date(s.finishedAt).getTime() >= weekAgoMs).length;
  const targetSessionsWeek = Math.max(1, db.adaptiveAssessment.daysPerWeek);
  const consistencyPct = Math.min(100, Math.round((sessionsThisWeek / targetSessionsWeek) * 100));

  const recMap = computeAnatomyRecoveryMap(db);
  const zoneCounts: Record<RecoveryZoneColor, number> = { GREEN: 0, YELLOW: 0, ORANGE: 0, RED: 0 };
  for (const m of ANATOMY_MUSCLES) {
    zoneCounts[recMap[m.id].zone] += 1;
  }

  const achievements: string[] = [];
  if (db.adaptiveAssessment.completed) achievements.push('Completed 10-Point Fitness & Safety Assessment');
  if (db.calibrationRecords.length > 0) achievements.push(`${db.calibrationRecords.length} Smart Weight Calibration${db.calibrationRecords.length === 1 ? '' : 's'} saved`);
  if (db.tempoLogs.length > 0) achievements.push(`${db.tempoLogs.length} Tempo-Guided Set${db.tempoLogs.length === 1 ? '' : 's'} completed`);
  if (sessionsThisWeek > 0) achievements.push(`${sessionsThisWeek} workout${sessionsThisWeek === 1 ? '' : 's'} finished in the last 7 days`);
  if (db.muscleFatigueLogs.length > 0) achievements.push(`${db.muscleFatigueLogs.length} recovery check-in${db.muscleFatigueLogs.length === 1 ? '' : 's'} logged`);
  if (completedStages >= 5) achievements.push(`${completedStages}/11 Guided SOP stages completed`);

  return {
    totalStages: journey.length,
    completedStages,
    skippedStages,
    remainingStages,
    journeyPct: Math.round((completedStages / journey.length) * 100),
    currentStageTitle: currentDef.title,
    dailyCompleted: daily.completedCount,
    dailyTotal: daily.steps.length,
    dailyPct: Math.round((daily.completedCount / daily.steps.length) * 100),
    sessionsThisWeek,
    targetSessionsWeek,
    consistencyPct,
    zoneCounts,
    achievements,
    readiness: daily.readiness,
  };
}

export function getNextStageId(current: SopStageId): SopStageId | null {
  const idx = SOP_STAGE_ORDER.indexOf(current);
  return idx >= 0 && idx < SOP_STAGE_ORDER.length - 1 ? SOP_STAGE_ORDER[idx + 1] : null;
}

export function getPrevStageId(current: SopStageId): SopStageId | null {
  const idx = SOP_STAGE_ORDER.indexOf(current);
  return idx > 0 ? SOP_STAGE_ORDER[idx - 1] : null;
}

export function getDefaultStageStatuses(): Record<SopStageId, SopStageStatus> {
  return {
    welcome: 'pending',
    profile: 'pending',
    assessment: 'pending',
    goals: 'pending',
    program: 'pending',
    equipment: 'pending',
    schedule: 'pending',
    diet_recovery: 'pending',
    first_workout: 'pending',
    daily_execution: 'pending',
    weekly_evaluation: 'pending',
  };
}
