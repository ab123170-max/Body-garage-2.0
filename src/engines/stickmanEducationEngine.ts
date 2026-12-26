import { AnimationArchetype, Exercise } from '../types/fitness';
import { getExerciseById } from '../data/exercises';

export type CameraAngle = 'side' | 'front' | 'back';
export type RepPhaseKey = 'start' | 'eccentric' | 'hold' | 'concentric' | 'finish';
export type MistakeKind =
  | 'hip_sag'
  | 'lumbar_round'
  | 'elbow_flare'
  | 'knee_cave'
  | 'momentum_swing'
  | 'neck_crane'
  | 'partial_rom'
  | 'shoulder_shrug';

export interface BreathCue {
  action: 'Inhale' | 'Exhale' | 'Brace' | 'Steady';
  instruction: string;
}

export interface ExerciseMistakeProfile {
  kind: MistakeKind;
  title: string;
  whatGoesWrong: string;
  howToFix: string;
}

export interface ExerciseVariationInfo {
  level: 'beginner' | 'intermediate' | 'advanced';
  label: string;
  exerciseId?: string;
  cue: string;
}

export interface StickmanEducationProfile {
  animationType: AnimationArchetype;
  defaultCamera: CameraAngle;
  availableCameras: CameraAngle[];
  primaryJointLabel: string; // e.g., "Knee Angle", "Elbow Angle", "Hip Hinge"
  targetAngleRange: [number, number]; // e.g., [90, 175]
  breathByPhase: Record<RepPhaseKey, BreathCue>;
  subtitleByPhase: Record<RepPhaseKey, string>;
  mistakes: ExerciseMistakeProfile[];
  beginnerBriefing: {
    setup: string;
    movement: string;
    breathing: string;
    safety: string;
  };
  variations: ExerciseVariationInfo[];
  contractionCue: string;
  relaxationCue: string;
}

const ARCHETYPE_DEFAULTS: Record<string, Omit<StickmanEducationProfile, 'animationType' | 'variations'>> = {
  press_bench: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front', 'back'],
    primaryJointLabel: 'Elbow Angle',
    targetAngleRange: [82, 172],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Inhale deeply & retract shoulder blades' },
      eccentric: { action: 'Brace', instruction: 'Hold brace while lowering bar smoothly' },
      hold: { action: 'Brace', instruction: 'Pause 1s lightly over mid-chest' },
      concentric: { action: 'Exhale', instruction: 'Exhale smoothly as you press upward' },
      finish: { action: 'Inhale', instruction: 'Reset breath over shoulders before next rep' },
    },
    subtitleByPhase: {
      start: 'Set eyes beneath bar. Pin shoulder blades back and plant both feet flat.',
      eccentric: 'Lower with control toward mid-chest, elbows tucked about 45 degrees.',
      hold: 'Brief controlled pause — keep tension in chest, never bounce off ribs.',
      concentric: 'Drive evenly upward until arms reach a strong soft lockout.',
      finish: 'Stay stable on the bench and inhale before your next repetition.',
    },
    mistakes: [
      { kind: 'elbow_flare', title: 'Flared Elbows (90°)', whatGoesWrong: 'Elbows push straight out to the sides, loading the front shoulder joints.', howToFix: 'Tuck elbows to ~45–60° relative to your ribs for safer pressing.' },
      { kind: 'partial_rom', title: 'Bouncing / Half Reps', whatGoesWrong: 'Dropping quickly or stopping high reduces chest muscle stretch.', howToFix: 'Use a smooth 2–3 second descent and pause briefly at chest depth.' },
    ],
    beginnerBriefing: { setup: 'Lie flat with feet planted, slight natural lower-back arch, thumbs wrapped around the bar.', movement: 'Lower to mid-chest over 2–3 seconds, pause, then press evenly upward.', breathing: 'Inhale at top, brace down, exhale past the sticking point.', safety: 'Use safety pins, dumbbells, or a spotter on heavier sets.' },
    contractionCue: 'Pecs shorten hard pushing arms upward',
    relaxationCue: 'Controlled pec stretch as bar descends',
  },
  press_incline: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front', 'back'],
    primaryJointLabel: 'Elbow Angle',
    targetAngleRange: [80, 170],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Inhale tall against the 30° pad' },
      eccentric: { action: 'Inhale', instruction: 'Inhale slowly as elbows lower under wrists' },
      hold: { action: 'Brace', instruction: 'Hold loaded stretch across upper chest' },
      concentric: { action: 'Exhale', instruction: 'Exhale firmly pressing upward' },
      finish: { action: 'Inhale', instruction: 'Control top squeeze without clanking weights' },
    },
    subtitleByPhase: {
      start: 'Bench at 30°. Keep shoulder blades pinched cleanly into the backrest.',
      eccentric: 'Lower smoothly toward the upper chest shelf with elbows ~45°.',
      hold: 'Feel the upper-chest stretch without letting shoulders roll forward.',
      concentric: 'Press smoothly upward and slightly inward above the collarbones.',
      finish: 'Steady breath at the top — keep ribs down and feet grounded.',
    },
    mistakes: [
      { kind: 'elbow_flare', title: 'Flared Elbows & Shrugged Shoulders', whatGoesWrong: 'Shifts tension into front delts and pinches the shoulder capsule.', howToFix: 'Pin shoulders down away from ears and tuck elbows modestly.' },
      { kind: 'partial_rom', title: 'Cutting Bottom Depth', whatGoesWrong: 'Stopping halfway skips the most productive upper-chest stretch.', howToFix: 'Lower calmly until weights sit alongside the upper chest.' },
    ],
    beginnerBriefing: { setup: 'Set bench to ~30° (not steep 45°+), plant feet firmly on the floor.', movement: 'Press straight up above upper chest and lower steadily.', breathing: 'Inhale on the descent, exhale pressing upward.', safety: 'Lower dumbbells to your thighs before standing up.' },
    contractionCue: 'Upper chest drives handles together',
    relaxationCue: 'Deep clavicular chest stretch at bottom',
  },
  press_overhead: {
    defaultCamera: 'front',
    availableCameras: ['front', 'side', 'back'],
    primaryJointLabel: 'Shoulder / Elbow',
    targetAngleRange: [80, 176],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Inhale, squeeze glutes & brace ribs down' },
      eccentric: { action: 'Inhale', instruction: 'Inhale controlling down to chin/ear height' },
      hold: { action: 'Brace', instruction: 'Stay stacked tall over midfoot' },
      concentric: { action: 'Exhale', instruction: 'Exhale driving vertically overhead' },
      finish: { action: 'Inhale', instruction: 'Stack biceps beside ears, reset breath' },
    },
    subtitleByPhase: {
      start: 'Elbows slightly forward of wrists, glutes squeezed, core tight.',
      eccentric: 'Lower smoothly back to shoulder height with vertical forearms.',
      hold: 'Keep lower back neutral — never arch backward to cheat.',
      concentric: 'Press straight overhead until arms stack cleanly above shoulders.',
      finish: 'Brief pause at lockout with head neutral before lowering.',
    },
    mistakes: [
      { kind: 'lumbar_round', title: 'Arching Lower Back', whatGoesWrong: 'Leaning back turns an overhead press into a painful spine arch.', howToFix: 'Squeeze glutes and pull front ribs gently down toward pelvis.' },
      { kind: 'shoulder_shrug', title: 'Shrugging Ears Up', whatGoesWrong: 'Upper traps hijack the press and reduce shoulder control.', howToFix: 'Keep shoulders packed smoothly until near lockout.' },
    ],
    beginnerBriefing: { setup: 'Hold weight at front shoulders, feet hip-width, abs braced.', movement: 'Press straight up so weight finishes stacked over midfoot.', breathing: 'Brace at bottom, exhale near top lockout.', safety: 'Lighten weight immediately if lower back arches.' },
    contractionCue: 'Front & side delts elevate arms overhead',
    relaxationCue: 'Controlled deltoid lowering to rack',
  },
  fly_chest: {
    defaultCamera: 'front',
    availableCameras: ['front', 'side', 'back'],
    primaryJointLabel: 'Shoulder Arc',
    targetAngleRange: [20, 130],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Inhale deeply as arms open wide' },
      eccentric: { action: 'Inhale', instruction: 'Keep soft elbow bend during wide stretch' },
      hold: { action: 'Brace', instruction: 'Stop gently at comfortable chest stretch' },
      concentric: { action: 'Exhale', instruction: 'Exhale sweeping arms together in an arc' },
      finish: { action: 'Exhale', instruction: 'Squeeze inner chest for 1 full second' },
    },
    subtitleByPhase: {
      start: 'Proud chest, staggered stance, soft bend locked in both elbows.',
      eccentric: 'Open arms wide like hugging a large tree — keep elbows fixed.',
      hold: 'Feel crisp stretch across the chest without shoulder pinching.',
      concentric: 'Sweep hands smoothly together in front of your sternum.',
      finish: 'Pause 1 second in the peak chest squeeze before opening again.',
    },
    mistakes: [
      { kind: 'elbow_flare', title: 'Turning Fly Into a Press', whatGoesWrong: 'Bending elbows deeply removes chest arc tension.', howToFix: 'Keep a gentle constant bend in elbows from start to finish.' },
      { kind: 'momentum_swing', title: 'Swinging Torso Forward', whatGoesWrong: 'Using bodyweight momentum steals work from the chest.', howToFix: 'Lighten the load and keep your ribs steady.' },
    ],
    beginnerBriefing: { setup: 'Set pulleys near chest height or lie flat with light dumbbells.', movement: 'Open wide in a curved arc and bring hands cleanly together.', breathing: 'Inhale opening wide, exhale squeezing together.', safety: 'Never drop past shoulder-joint comfort.' },
    contractionCue: 'Pecs shorten pulling upper arms together',
    relaxationCue: 'Wide chest fibers lengthen under control',
  },
  lateral_raise: {
    defaultCamera: 'front',
    availableCameras: ['front', 'side', 'back'],
    primaryJointLabel: 'Shoulder Elevation',
    targetAngleRange: [12, 92],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Stand tall, soften elbows & inhale' },
      eccentric: { action: 'Inhale', instruction: 'Resist gravity slowly for 2–3 seconds' },
      hold: { action: 'Brace', instruction: 'Pause smoothly right at shoulder height' },
      concentric: { action: 'Exhale', instruction: 'Exhale sweeping elbows outward' },
      finish: { action: 'Inhale', instruction: 'Keep slight tension beside hips' },
    },
    subtitleByPhase: {
      start: 'Hold light dumbbells at sides with soft elbows and calm traps.',
      eccentric: 'Lower slowly over 3 full seconds — control beats heavy weight.',
      hold: 'Stop level with shoulders to protect shoulder joint space.',
      concentric: 'Lead out gently with elbows slightly forward in scapular plane.',
      finish: 'Reset quietly without swinging hips before the next rep.',
    },
    mistakes: [
      { kind: 'momentum_swing', title: 'Swinging With Hips', whatGoesWrong: 'Heaving momentum takes tension off the side deltoids.', howToFix: 'Pick lighter weights and keep hips completely still.' },
      { kind: 'shoulder_shrug', title: 'Shrugging Traps Up', whatGoesWrong: 'Shrugging lifts the neck muscles instead of side delts.', howToFix: 'Push shoulders gently down away from your ears.' },
    ],
    beginnerBriefing: { setup: 'Stand tall holding light dumbbells; soft bend in elbows.', movement: 'Sweep arms outward to shoulder height, then lower slowly.', breathing: 'Exhale lifting, inhale lowering steadily.', safety: 'Go light — strict form grows shoulder width safely.' },
    contractionCue: 'Lateral delts lift arms cleanly sideways',
    relaxationCue: 'Slow controlled eccentric tension back down',
  },
  curl_bicep: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front', 'back'],
    primaryJointLabel: 'Elbow Flexion',
    targetAngleRange: [40, 168],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Pin elbows gently beside your ribs' },
      eccentric: { action: 'Inhale', instruction: 'Inhale while lowering all the way down' },
      hold: { action: 'Exhale', instruction: 'Squeeze biceps tightly at the top' },
      concentric: { action: 'Exhale', instruction: 'Exhale curling smoothly upward' },
      finish: { action: 'Inhale', instruction: 'Soft arm extension without snapping elbow' },
    },
    subtitleByPhase: {
      start: 'Stand tall, shoulders relaxed back, upper arms vertical at your sides.',
      eccentric: 'Lower steadily over 2–3 seconds to full controlled arm stretch.',
      hold: 'Hold 1 crisp second at peak contraction without rolling shoulders.',
      concentric: 'Curl smoothly through the elbow only — keep hips motionless.',
      finish: 'Reset breath calmly with constant tension before curling again.',
    },
    mistakes: [
      { kind: 'momentum_swing', title: 'Back Swing / Hip Thrust', whatGoesWrong: 'Leaning backward uses lower back instead of biceps.', howToFix: 'Brace abs/glutes and lower the weight until elbows stay pinned.' },
      { kind: 'partial_rom', title: 'Half Curls', whatGoesWrong: 'Skipping the bottom extension leaves biceps growth behind.', howToFix: 'Lower smoothly until arms are nearly straight every rep.' },
    ],
    beginnerBriefing: { setup: 'Feet hip-width, elbows tucked lightly near ribs.', movement: 'Move ONLY your forearms upward and lower slowly.', breathing: 'Exhale curling up, inhale lowering down.', safety: 'Stop swinging to protect wrists and elbow tendons.' },
    contractionCue: 'Biceps & brachialis flex elbows tightly',
    relaxationCue: 'Full bicep lengthening on controlled descent',
  },
  extension_tricep: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front', 'back'],
    primaryJointLabel: 'Elbow Extension',
    targetAngleRange: [70, 174],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Lock elbows tight by ribs & inhale' },
      eccentric: { action: 'Inhale', instruction: 'Bend elbows slowly past 90 degrees' },
      hold: { action: 'Exhale', instruction: 'Squeeze back of arms at full extension' },
      concentric: { action: 'Exhale', instruction: 'Exhale pressing forearms smoothly down' },
      finish: { action: 'Inhale', instruction: 'Keep upper arms frozen in place' },
    },
    subtitleByPhase: {
      start: 'Stand tall with slight hinge; glue upper arms calmly beside your ribs.',
      eccentric: 'Return forearms slowly upward without letting elbows drift forward.',
      hold: 'Hold straight-arm squeeze along the back of both upper arms.',
      concentric: 'Extend cleanly through the elbow joint while flaring wrists gently.',
      finish: 'Pause briefly in stretch before driving down again.',
    },
    mistakes: [
      { kind: 'momentum_swing', title: 'Leaning Body Over Weight', whatGoesWrong: 'Uses chest & bodyweight to push down instead of triceps.', howToFix: 'Keep torso steady and use a lighter weight stack.' },
      { kind: 'elbow_flare', title: 'Drifting Elbows Wide', whatGoesWrong: 'Takes direct leverage off the triceps lateral/long heads.', howToFix: 'Pin elbows gently close to your ribs throughout.' },
    ],
    beginnerBriefing: { setup: 'Anchor upper arms steadily near ribs, soft knee bend.', movement: 'Straighten forearms smoothly downward, then return past 90°.', breathing: 'Exhale pressing straight, inhale bending back up.', safety: 'Control tempo smoothly to keep elbow joints healthy.' },
    contractionCue: 'All triceps heads tighten at lockout',
    relaxationCue: 'Triceps stretch as elbows flex past 90°',
  },
  pullup: {
    defaultCamera: 'back',
    availableCameras: ['back', 'front', 'side'],
    primaryJointLabel: 'Elbow / Lat Pull',
    targetAngleRange: [48, 172],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Start in calm active dead hang' },
      eccentric: { action: 'Inhale', instruction: 'Inhale lowering slowly to full stretch' },
      hold: { action: 'Brace', instruction: 'Hold chin clearly above bar for 1s' },
      concentric: { action: 'Exhale', instruction: 'Exhale driving elbows down to ribs' },
      finish: { action: 'Inhale', instruction: 'Full lat stretch before next pull' },
    },
    subtitleByPhase: {
      start: 'Grip bar outside shoulders, pull shoulder blades gently down first.',
      eccentric: 'Lower under full control all the way to straight arms.',
      hold: 'Chest proud toward bar — avoid craning chin upward.',
      concentric: 'Drive elbows downward toward hips rather than pulling with hands.',
      finish: 'Reset quietly from dead hang with zero swinging.',
    },
    mistakes: [
      { kind: 'momentum_swing', title: 'Swinging / Kipping Legs', whatGoesWrong: 'Uses hip swing momentum instead of back muscle strength.', howToFix: 'Keep abs lightly braced and legs steady beneath torso.' },
      { kind: 'partial_rom', title: 'Short Half-Reps', whatGoesWrong: 'Stopping halfway down skips peak lat stretch.', howToFix: 'Use a band or lat pulldown to hit full range cleanly.' },
    ],
    beginnerBriefing: { setup: 'Full grip on bar; use assistance band or lat pulldown if needed.', movement: 'Pull shoulder blades down, then drive elbows to your sides.', breathing: 'Exhale pulling up, inhale lowering down.', safety: 'Never yank rapidly into the bottom shoulder stretch.' },
    contractionCue: 'Lats & rhomboids pull torso smoothly up',
    relaxationCue: 'Deep full dead-hang lat stretch',
  },
  pulldown: {
    defaultCamera: 'back',
    availableCameras: ['back', 'front', 'side'],
    primaryJointLabel: 'Elbow / Lat Pull',
    targetAngleRange: [52, 170],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Lock thighs securely & lift chest' },
      eccentric: { action: 'Inhale', instruction: 'Let bar rise smoothly into overhead stretch' },
      hold: { action: 'Exhale', instruction: 'Squeeze lats tight at upper collarbone' },
      concentric: { action: 'Exhale', instruction: 'Exhale driving elbows down & back' },
      finish: { action: 'Inhale', instruction: 'Calm full stretch with ribs stacked' },
    },
    subtitleByPhase: {
      start: 'Slight ~15° lean back, proud chest, wide grip facing forward.',
      eccentric: 'Control bar slowly back up until shoulders lengthen fully.',
      hold: 'Pause at upper chest with shoulder blades pinched down.',
      concentric: 'Drive elbows down toward pockets — never pull behind the head.',
      finish: 'Reset quietly overhead without shrugging violently.',
    },
    mistakes: [
      { kind: 'momentum_swing', title: 'Excessive Backward Swing', whatGoesWrong: 'Turns pulldown into a low row using torso momentum.', howToFix: 'Keep torso angle locked around 15° throughout.' },
      { kind: 'neck_crane', title: 'Pulling Behind the Neck', whatGoesWrong: 'Places stressful torque across neck & shoulder capsules.', howToFix: 'Always pull cleanly to the front upper chest.' },
    ],
    beginnerBriefing: { setup: 'Snug knee pads, grip outside shoulder width.', movement: 'Pull bar to upper collarbone while driving elbows downward.', breathing: 'Exhale pulling down, inhale rising slowly.', safety: 'Never pull behind your head.' },
    contractionCue: 'Lats shorten pulling elbows downward',
    relaxationCue: 'Lats lengthen smoothly overhead',
  },
  row_bent: {
    defaultCamera: 'side',
    availableCameras: ['side', 'back', 'front'],
    primaryJointLabel: 'Torso / Elbow Angle',
    targetAngleRange: [45, 165],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Inhale, brace abs & flatten back' },
      eccentric: { action: 'Inhale', instruction: 'Extend arms smoothly into back stretch' },
      hold: { action: 'Exhale', instruction: 'Squeeze shoulder blades together for 1s' },
      concentric: { action: 'Exhale', instruction: 'Exhale driving elbows back past ribs' },
      finish: { action: 'Inhale', instruction: 'Maintain strong neutral spine angle' },
    },
    subtitleByPhase: {
      start: 'Hinge hips back with flat spine, neck neutral looking gently ahead.',
      eccentric: 'Lower slowly until shoulders open forward into a mid-back stretch.',
      hold: 'Hold 1 crisp second pulling elbows past ribs without shrugging.',
      concentric: 'Pull toward navel/lower ribs leading with elbows, not biceps.',
      finish: 'Keep spine steady — zero bouncing up and down.',
    },
    mistakes: [
      { kind: 'lumbar_round', title: 'Rounded Lower Back', whatGoesWrong: 'Places heavy shear force on lumbar spinal discs.', howToFix: 'Push hips back, lift chest, and lower weight immediately.' },
      { kind: 'momentum_swing', title: 'Standing Up / Jerking', whatGoesWrong: 'Uses hips instead of mid-back muscles to heave weight.', howToFix: 'Maintain a fixed torso angle or use chest-supported rows.' },
    ],
    beginnerBriefing: { setup: 'Soft knee bend, push hips back with a table-flat spine.', movement: 'Drive elbows back past ribs, squeeze, lower slowly.', breathing: 'Brace before pulling; exhale through contraction.', safety: 'Stop immediately if your lower back rounds.' },
    contractionCue: 'Rhomboids, traps & lats squeeze tightly',
    relaxationCue: 'Controlled scapular stretch as arms lower',
  },
  squat: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front', 'back'],
    primaryJointLabel: 'Knee / Hip Angle',
    targetAngleRange: [82, 174],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Big belly inhale & brace core 360°' },
      eccentric: { action: 'Brace', instruction: 'Sit hips down smoothly with flat heels' },
      hold: { action: 'Brace', instruction: 'Pause cleanly at comfortable depth' },
      concentric: { action: 'Exhale', instruction: 'Exhale driving evenly through midfoot' },
      finish: { action: 'Inhale', instruction: 'Stand tall & reset breath at top' },
    },
    subtitleByPhase: {
      start: 'Feet shoulder-width, toes turned out ~15–20°, chest proud.',
      eccentric: 'Break hips and knees together while keeping whole foot planted.',
      hold: 'Knees tracking cleanly over toes — neutral spine throughout.',
      concentric: 'Push the floor away evenly, chest and hips rising together.',
      finish: 'Squeeze glutes softly at top without hyperextending back.',
    },
    mistakes: [
      { kind: 'knee_cave', title: 'Knees Caving Inward (Valgus)', whatGoesWrong: 'Strains inner knees and reduces glute power.', howToFix: 'Gently press knees outward aligned with your middle toes.' },
      { kind: 'lumbar_round', title: 'Rounding Back / Heels Lifting', whatGoesWrong: 'Shifts stress off quads into lower back and knees.', howToFix: 'Stay within ankle mobility; try goblet or chair squats first.' },
    ],
    beginnerBriefing: { setup: 'Feet shoulder-width, weight centered evenly across heels & toes.', movement: 'Sit straight down between knees as if into a sturdy chair.', breathing: 'Inhale before descending, exhale driving back up.', safety: 'Keep heels flat; stop before painful depth or back rounding.' },
    contractionCue: 'Quads & glutes drive floor powerfully down',
    relaxationCue: 'Quads & glutes load cleanly on descent',
  },
  deadlift: {
    defaultCamera: 'side',
    availableCameras: ['side', 'back', 'front'],
    primaryJointLabel: 'Hip Hinge Angle',
    targetAngleRange: [72, 176],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Inhale deeply & pack lats down tight' },
      eccentric: { action: 'Brace', instruction: 'Push hips straight back, bar hugs legs' },
      hold: { action: 'Brace', instruction: 'Stop smoothly at peak hamstring stretch' },
      concentric: { action: 'Exhale', instruction: 'Drive hips forward to tall lockout' },
      finish: { action: 'Inhale', instruction: 'Stand tall — never lean far backward' },
    },
    subtitleByPhase: {
      start: 'Bar close over midfoot/thighs, flat back, shoulders packed down.',
      eccentric: 'Hinge hips straight back while sliding weight gently down legs.',
      hold: 'Pause right when hamstrings stretch deeply (back stays neutral).',
      concentric: 'Squeeze glutes smoothly forward to stand completely tall.',
      finish: 'Reset core brace before starting the next hinge rep.',
    },
    mistakes: [
      { kind: 'lumbar_round', title: 'Rounded Spine', whatGoesWrong: 'Unsafe lumbar load with high injury risk.', howToFix: 'Keep chest proud and stop descent the moment back starts rounding.' },
      { kind: 'neck_crane', title: 'Looking Straight Up', whatGoesWrong: 'Strains cervical spine out of neutral alignment.', howToFix: 'Keep chin gently tucked looking a few feet ahead on floor.' },
    ],
    beginnerBriefing: { setup: 'Stand hip-width, knees softly bent (~15°), spine completely flat.', movement: 'Push hips backward (not a squat), then stand up tall.', breathing: 'Inhale & brace before hinging; exhale standing tall.', safety: 'Weight must glide close to thighs/shins at all times.' },
    contractionCue: 'Glutes & hamstrings extend hips forward',
    relaxationCue: 'Hamstrings lengthen into deep loaded stretch',
  },
  lunge: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front', 'back'],
    primaryJointLabel: 'Front Knee Angle',
    targetAngleRange: [88, 172],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Stand tall hip-width (railroad tracks)' },
      eccentric: { action: 'Inhale', instruction: 'Lower back knee gently toward floor' },
      hold: { action: 'Brace', instruction: 'Pause softly above floor keeping balance' },
      concentric: { action: 'Exhale', instruction: 'Exhale driving up through front heel' },
      finish: { action: 'Inhale', instruction: 'Stabilize hips evenly before next step' },
    },
    subtitleByPhase: {
      start: 'Keep feet hip-width apart — never stand on a narrow tightrope.',
      eccentric: 'Lower straight downward until front thigh is comfortable/parallel.',
      hold: 'Front knee aligned over ankle/midfoot, torso upright and braced.',
      concentric: 'Drive strongly through front full foot back to standing.',
      finish: 'Reset balance smoothly and alternate evenly left and right.',
    },
    mistakes: [
      { kind: 'knee_cave', title: 'Front Knee Wobbling In', whatGoesWrong: 'Creates uneven knee joint stress and poor balance.', howToFix: 'Widen stance sideways slightly and track knee over toes.' },
      { kind: 'partial_rom', title: 'Slamming Rear Knee', whatGoesWrong: 'Banging knee onto floor risks patella discomfort.', howToFix: 'Control the bottom gently hovering 1–2 inches above floor.' },
    ],
    beginnerBriefing: { setup: 'Step into a wide split stance with feet on parallel tracks.', movement: 'Lower straight down, keep weight centered on front foot.', breathing: 'Inhale lowering, exhale driving back up.', safety: 'Hold a wall or bench if still building balance.' },
    contractionCue: 'Front quad & glute drive you upright',
    relaxationCue: 'Balanced eccentric stretch in hip & quad',
  },
  leg_press: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front'],
    primaryJointLabel: 'Knee Angle',
    targetAngleRange: [80, 170],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Glue tailbone firmly into seat pad' },
      eccentric: { action: 'Inhale', instruction: 'Lower sled slowly keeping hips flat' },
      hold: { action: 'Brace', instruction: 'Stop before lower back curls off pad' },
      concentric: { action: 'Exhale', instruction: 'Press through midfoot to soft lockout' },
      finish: { action: 'Inhale', instruction: 'Never violently snap knees straight' },
    },
    subtitleByPhase: {
      start: 'Feet shoulder-width on sled, hands holding side handles steadily.',
      eccentric: 'Bring knees smoothly toward chest with zero tailbone lift.',
      hold: 'Brief pause at bottom depth with full foot contact.',
      concentric: 'Drive evenly up leaving a tiny micro-bend at the top.',
      finish: 'Control breath steadily before unlocking the next rep.',
    },
    mistakes: [
      { kind: 'lumbar_round', title: 'Tailbone Peeling Off Pad', whatGoesWrong: 'Rounds lower back sharply under heavy sled load.', howToFix: 'Stop depth 1–2 inches higher so hips stay glued down.' },
      { kind: 'knee_cave', title: 'Locking / Caving Knees', whatGoesWrong: 'Aggressive hyperextension stresses knee joints.', howToFix: 'Always finish just shy of full knee snap.' },
    ],
    beginnerBriefing: { setup: 'Keep back & hips pinned flat into backrest and seat.', movement: 'Lower smoothly, press through entire foot without locking out.', breathing: 'Inhale lowering, exhale pressing sled away.', safety: 'Keep hands on side handles — never push your knees.' },
    contractionCue: 'Quads & glutes push sled upward',
    relaxationCue: 'Deep quad flexion lowering sled',
  },
  leg_extension: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front'],
    primaryJointLabel: 'Knee Extension',
    targetAngleRange: [88, 174],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Align knee directly with pivot axis' },
      eccentric: { action: 'Inhale', instruction: 'Lower stack slowly over 3 seconds' },
      hold: { action: 'Exhale', instruction: 'Squeeze quads strongly at top for 1s' },
      concentric: { action: 'Exhale', instruction: 'Extend shins smoothly upward' },
      finish: { action: 'Inhale', instruction: 'Keep hips pinned down in seat' },
    },
    subtitleByPhase: {
      start: 'Pad rests smoothly above ankles; grip side handles firmly.',
      eccentric: 'Control the descent smoothly without letting plates slam.',
      hold: 'Hold crisp top quad contraction for 1 full second.',
      concentric: 'Extend legs smoothly upward with steady force.',
      finish: 'Keep toes neutral and breathe calmly every rep.',
    },
    mistakes: [
      { kind: 'momentum_swing', title: 'Kicking / Swinging Hips', whatGoesWrong: 'Lifting hips off seat bypasses controlled quad isolation.', howToFix: 'Use moderate weight and pull hips firmly into seat.' },
    ],
    beginnerBriefing: { setup: 'Match knee crease to machine hinge dot; pad above ankles.', movement: 'Straighten legs smoothly, squeeze, lower over 3 seconds.', breathing: 'Exhale straightening, inhale lowering.', safety: 'Choose light smooth control if knees feel sensitive.' },
    contractionCue: 'Quads isolate & shorten at straight knee',
    relaxationCue: 'Quads control lowering back to 90°',
  },
  leg_curl: {
    defaultCamera: 'side',
    availableCameras: ['side', 'back'],
    primaryJointLabel: 'Knee Flexion',
    targetAngleRange: [55, 168],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Lock thigh pad snugly above knees' },
      eccentric: { action: 'Inhale', instruction: 'Extend slowly to full hamstring stretch' },
      hold: { action: 'Exhale', instruction: 'Squeeze heels tightly underneath seat' },
      concentric: { action: 'Exhale', instruction: 'Exhale curling ankle pad smoothly down' },
      finish: { action: 'Inhale', instruction: 'Avoid bouncing at bottom stretch' },
    },
    subtitleByPhase: {
      start: 'Align knees with machine pivot and sit tall with braced core.',
      eccentric: 'Let legs straighten smoothly feeling deep hamstring tension.',
      hold: 'Hold crisp 1-second contraction under the seat.',
      concentric: 'Curl smoothly through full range without lifting hips.',
      finish: 'Reset quietly with steady hamstring control.',
    },
    mistakes: [
      { kind: 'partial_rom', title: 'Short Bouncy Reps', whatGoesWrong: 'Skips the deep lengthened hamstring stimulus.', howToFix: 'Control all the way to full smooth extension each rep.' },
    ],
    beginnerBriefing: { setup: 'Adjust pad snug against thighs and ankle roller just above heels.', movement: 'Curl feet cleanly under seat, hold 1s, return slowly.', breathing: 'Exhale curling, inhale extending.', safety: 'Keep pelvis quiet against the seat pad.' },
    contractionCue: 'Hamstrings contract flexing knees under',
    relaxationCue: 'Full hamstring lengthening on extension',
  },
  hip_thrust: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front'],
    primaryJointLabel: 'Hip Extension',
    targetAngleRange: [92, 178],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Upper back steady on bench, chin tucked' },
      eccentric: { action: 'Inhale', instruction: 'Lower hips smoothly ~75–85% down' },
      hold: { action: 'Exhale', instruction: 'Squeeze glutes rock-hard at straight line' },
      concentric: { action: 'Exhale', instruction: 'Exhale driving up through both heels' },
      finish: { action: 'Inhale', instruction: 'Avoid overarching lower back at top' },
    },
    subtitleByPhase: {
      start: 'Shins vertical at top; padded bar settled snugly over hip crease.',
      eccentric: 'Lower with steady control without collapsing onto the floor.',
      hold: 'Hold 1–2s peak glute squeeze with ribs tucked gently down.',
      concentric: 'Drive heels evenly downward lifting pelvis into straight line.',
      finish: 'Keep eyes looking gently ahead across the top of your knees.',
    },
    mistakes: [
      { kind: 'lumbar_round', title: 'Overarching Lower Back', whatGoesWrong: 'Compresses lower spine instead of locking out glutes.', howToFix: 'Keep chin slightly tucked and squeeze glutes with neutral ribs.' },
    ],
    beginnerBriefing: { setup: 'Rest lower shoulder blades on bench, use a thick pad under bar.', movement: 'Lift hips until torso & thighs form a straight tabletop.', breathing: 'Exhale pressing hips up, inhale lowering.', safety: 'Never yank your neck backward.' },
    contractionCue: 'Glutes squeeze intensely at horizontal lockout',
    relaxationCue: 'Glutes lengthen smoothly lowering pelvis',
  },
  calf_raise: {
    defaultCamera: 'back',
    availableCameras: ['back', 'side', 'front'],
    primaryJointLabel: 'Ankle Angle',
    targetAngleRange: [72, 128],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Pause 2s in deep heel stretch' },
      eccentric: { action: 'Inhale', instruction: 'Lower heels slowly past platform edge' },
      hold: { action: 'Exhale', instruction: 'Squeeze tall onto big toes for 1s' },
      concentric: { action: 'Exhale', instruction: 'Drive powerfully straight upward' },
      finish: { action: 'Inhale', instruction: 'Eliminate bouncy Achilles momentum' },
    },
    subtitleByPhase: {
      start: 'Balls of feet planted securely; knees straight but softly unlocked.',
      eccentric: 'Lower heels deeply for a calm 2-second stretch pause.',
      hold: 'Press high onto the balls of feet and squeeze calves hard.',
      concentric: 'Rise smoothly vertically without rolling ankles outward.',
      finish: 'Slow deliberate rhythm builds true calf muscle.',
    },
    mistakes: [
      { kind: 'momentum_swing', title: 'Bouncing Quickly', whatGoesWrong: 'Tendon bounce does the work instead of calf fibers.', howToFix: 'Pause 1–2 full seconds at the bottom stretch every rep.' },
    ],
    beginnerBriefing: { setup: 'Place front half of feet securely on step edge with balance support.', movement: 'Rise tall onto big toes, hold 1s, sink gently below level.', breathing: 'Exhale pushing up, inhale stretching down.', safety: 'Hold a sturdy rail if performing single-leg raises.' },
    contractionCue: 'Calves raise heels smoothly to peak',
    relaxationCue: 'Deep Achilles/calf stretch at bottom',
  },
  dip: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front', 'back'],
    primaryJointLabel: 'Elbow / Shoulder',
    targetAngleRange: [84, 174],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Brace shoulders down away from ears' },
      eccentric: { action: 'Inhale', instruction: 'Lower slowly leaning chest ~20–25°' },
      hold: { action: 'Brace', instruction: 'Pause softly when shoulders near elbows' },
      concentric: { action: 'Exhale', instruction: 'Exhale driving strongly to top support' },
      finish: { action: 'Inhale', instruction: 'Reset shoulders packed down cleanly' },
    },
    subtitleByPhase: {
      start: 'Locked strong arms on parallel bars, shoulders depressed, abs tight.',
      eccentric: 'Lower smoothly to comfortable stretch depth — never drop fast.',
      hold: 'Pause 1s keeping tension across lower chest and triceps.',
      concentric: 'Press cleanly upward back to tall strong support.',
      finish: 'Control breath steadily before descending again.',
    },
    mistakes: [
      { kind: 'shoulder_shrug', title: 'Shrugging / Dropping Too Deep', whatGoesWrong: 'Puts high stress on the front shoulder ligaments.', howToFix: 'Keep shoulders pushed down and limit depth if pinching occurs.' },
    ],
    beginnerBriefing: { setup: 'Start assisted (band/machine) or try bench/incline push-ups first.', movement: 'Lower with steady control until upper arms near parallel.', breathing: 'Inhale descending, exhale driving upward.', safety: 'Stop immediately on any front-shoulder pinching.' },
    contractionCue: 'Lower chest & triceps press upward',
    relaxationCue: 'Deep controlled pec/tricep stretch',
  },
  plank: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front'],
    primaryJointLabel: 'Body Line',
    targetAngleRange: [172, 180],
    breathByPhase: {
      start: { action: 'Steady', instruction: 'Stack elbows directly under shoulders' },
      eccentric: { action: 'Steady', instruction: 'Steady nasal breathing — never hold breath' },
      hold: { action: 'Steady', instruction: 'Squeeze glutes, quads & pull ribs gently in' },
      concentric: { action: 'Steady', instruction: 'Maintain one crisp straight line' },
      finish: { action: 'Steady', instruction: 'Stop calmly before lower back sags' },
    },
    subtitleByPhase: {
      start: 'Form a straight plank line from crown of head through heels.',
      eccentric: 'Keep neck neutral looking calmly down between forearms.',
      hold: 'Imagine pulling elbows gently toward toes to fire your core.',
      concentric: 'Breathe steadily while glutes and abs stay locked tight.',
      finish: 'Quality straight alignment beats long sagging holds.',
    },
    mistakes: [
      { kind: 'hip_sag', title: 'Sagging Hips / Arching Back', whatGoesWrong: 'Drops core tension directly onto the lower lumbar spine.', howToFix: 'Tuck tailbone gently and squeeze glutes — or regress to knee plank.' },
      { kind: 'neck_crane', title: 'Looking Forward / Up', whatGoesWrong: 'Strains the neck and throws spine alignment off.', howToFix: 'Keep gaze relaxed straight down at your mat.' },
    ],
    beginnerBriefing: { setup: 'Elbows under shoulders, toes grounded (or knees on mat).', movement: 'Hold a rock-solid straight line without hip sag or high pike.', breathing: 'Calm rhythmic belly breaths throughout — never hold breath.', safety: 'Rest the instant your lower back begins to sag.' },
    contractionCue: 'Abs, glutes & shoulders brace rigidly',
    relaxationCue: 'Steady recovery breathing between holds',
  },
  crunch: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front'],
    primaryJointLabel: 'Trunk Curl',
    targetAngleRange: [118, 175],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Rest lower back gently on mat' },
      eccentric: { action: 'Inhale', instruction: 'Unroll slowly keeping light ab tension' },
      hold: { action: 'Exhale', instruction: 'Squeeze ribs toward pelvis for 1s' },
      concentric: { action: 'Exhale', instruction: 'Exhale completely curling shoulders up' },
      finish: { action: 'Inhale', instruction: 'Never tug neck with your hands' },
    },
    subtitleByPhase: {
      start: 'Knees bent comfortably, fingertips resting lightly beside temples.',
      eccentric: 'Lower shoulder blades slowly back toward the mat.',
      hold: 'Hold crisp upper-ab squeeze without pulling on your head.',
      concentric: 'Exhale as you bring ribs smoothly closer to your hips.',
      finish: 'Keep eyes angled softly upward toward the ceiling.',
    },
    mistakes: [
      { kind: 'neck_crane', title: 'Pulling Hard on Neck', whatGoesWrong: 'Strains neck muscles instead of working abdominals.', howToFix: 'Cross hands lightly on chest and keep chin off chest.' },
    ],
    beginnerBriefing: { setup: 'Supine on mat, knees bent, feet planted comfortably flat.', movement: 'Lift shoulder blades slightly by curling ribs toward hips.', breathing: 'Exhale hard curling up, inhale lowering slowly.', safety: 'Move slowly — never yank your head forward.' },
    contractionCue: 'Rectus abdominis shortens curling ribs in',
    relaxationCue: 'Smooth unrolling lengthens core safely',
  },
  mobility_stretch: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front', 'back'],
    primaryJointLabel: 'Range of Motion',
    targetAngleRange: [25, 145],
    breathByPhase: {
      start: { action: 'Inhale', instruction: 'Settle comfortably & inhale softly' },
      eccentric: { action: 'Inhale', instruction: 'Return calmly to neutral starting zone' },
      hold: { action: 'Exhale', instruction: 'Long slow exhale deepening gentle stretch' },
      concentric: { action: 'Exhale', instruction: 'Open smoothly into pleasant stretch' },
      finish: { action: 'Steady', instruction: 'Relax jaw, shoulders & breathe slowly' },
    },
    subtitleByPhase: {
      start: 'Support kneeling/side position comfortably with folded mat if needed.',
      eccentric: 'Ease back smoothly without rushing or bouncing.',
      hold: 'Breathe out deeply to help tight muscles relax naturally.',
      concentric: 'Glide gently into openness — never push into sharp pinching.',
      finish: 'Repeat evenly on both left and right sides.',
    },
    mistakes: [
      { kind: 'lumbar_round', title: 'Forcing Depth / Arching Back', whatGoesWrong: 'Fakes mobility by straining the lower spine.', howToFix: 'Keep pelvis gently tucked and stretch softly within comfort.' },
    ],
    beginnerBriefing: { setup: 'Clear floor space and place a towel or mat under knees.', movement: 'Slow smooth flow into gentle pleasant stretch.', breathing: 'Slow long exhales release tension effectively.', safety: 'Never bounce or force past sharp joint pinching.' },
    contractionCue: 'Supporting muscles stabilize joint calmly',
    relaxationCue: 'Target tissues lengthen with slow exhale',
  },
  cardio_run: {
    defaultCamera: 'side',
    availableCameras: ['side', 'front', 'back'],
    primaryJointLabel: 'Stride Rhythm',
    targetAngleRange: [65, 165],
    breathByPhase: {
      start: { action: 'Steady', instruction: 'Tall upright posture & relaxed shoulders' },
      eccentric: { action: 'Steady', instruction: 'Soft midfoot landing beneath hips' },
      hold: { action: 'Steady', instruction: 'Crisp natural arm swing driving rhythm' },
      concentric: { action: 'Steady', instruction: 'Rhythmic steady inhale & exhale cycle' },
      finish: { action: 'Steady', instruction: 'Keep pace sustainable & conversational' },
    },
    subtitleByPhase: {
      start: 'Stay tall with slight forward lean from ankles, not the waist.',
      eccentric: 'Land quietly and softly underneath your center of mass.',
      hold: 'Relax hands & jaw — avoid shrugging shoulders up.',
      concentric: 'Drive elbows calmly back and forth matching your stride.',
      finish: 'Steady nasal-plus-mouth breathing keeps conditioning smooth.',
    },
    mistakes: [
      { kind: 'lumbar_round', title: 'Hunching Forward / Slouching', whatGoesWrong: 'Restricts lung breathing and adds back fatigue.', howToFix: 'Lift sternum subtly and glance smoothly down the path.' },
    ],
    beginnerBriefing: { setup: 'Warm up with 3–5 min brisk walking and loose arm swings.', movement: 'Short quiet strides with comfortable athletic cadence.', breathing: 'Steady rhythmic breathing (conversational pace for fat loss).', safety: 'Slow down smoothly if joints feel sharp impact.' },
    contractionCue: 'Legs & glutes propel smooth forward stride',
    relaxationCue: 'Quick swing recovery between contacts',
  },
};

// Map specialized trainer archetypes cleanly onto rich education profiles
function resolveBaseArchetype(type: AnimationArchetype): string {
  if (type.startsWith('plank_')) return 'plank';
  if (type.startsWith('pushup_')) return 'press_bench';
  if (type.startsWith('squat_')) return 'squat';
  if (type.startsWith('chinup_') || type === 'scapular_pull') return 'pullup';
  if (type === 'dead_bug' || type === 'situp_crunch' || type === 'reverse_crunch' || type === 'situp_standard' || type === 'bicycle_crunch') return 'crunch';
  return ARCHETYPE_DEFAULTS[type] ? type : 'cardio_run';
}

const ARCHETYPE_VARIATIONS: Record<string, ExerciseVariationInfo[]> = {
  press_bench: [
    { level: 'beginner', label: 'Knee / Standard Push-Up', exerciseId: 'pushup_weighted', cue: 'Master strict core bracing & chest depth first.' },
    { level: 'intermediate', label: 'Dumbbell Flat Bench Press', exerciseId: 'db_flat_bench_press', cue: 'Greater stretch range & balanced left/right strength.' },
    { level: 'advanced', label: 'Barbell Flat Bench Press', exerciseId: 'bb_bench_press', cue: 'Max progressive overload with controlled 1s pause.' },
  ],
  press_incline: [
    { level: 'beginner', label: 'Machine Chest Press', exerciseId: 'machine_chest_press', cue: 'Guided stable path for learning chest press control.' },
    { level: 'intermediate', label: 'Incline Dumbbell Press', exerciseId: 'db_incline_press', cue: '30° upper-chest focus with natural wrist path.' },
    { level: 'advanced', label: 'Weighted Parallel Dips', exerciseId: 'dip_chest', cue: 'Deep loaded stretch compound for chest thickness.' },
  ],
  squat: [
    { level: 'beginner', label: 'Dumbbell Goblet Squat', exerciseId: 'goblet_squat', cue: 'Front weight keeps torso tall & teaches depth safely.' },
    { level: 'intermediate', label: '45° Machine Leg Press', exerciseId: 'leg_press_45', cue: 'High stability quad overload without spine strain.' },
    { level: 'advanced', label: 'Barbell High-Bar Back Squat', exerciseId: 'bb_back_squat', cue: 'Full lower-body strength & progressive overload.' },
  ],
  pullup: [
    { level: 'beginner', label: 'Wide-Grip Lat Pulldown', exerciseId: 'lat_pulldown', cue: 'Build clean vertical pulling mechanics gradually.' },
    { level: 'intermediate', label: 'Assisted Pull-Up (Band)', exerciseId: 'assisted_pullup', cue: 'Bridge the gap smoothly into full bodyweight reps.' },
    { level: 'advanced', label: 'Strict Pull-Up / Chin-Up', exerciseId: 'pullup_wide', cue: 'Full dead-hang stretch to chest/chin above bar.' },
  ],
  pulldown: [
    { level: 'beginner', label: 'Seated Cable Row', exerciseId: 'seated_cable_row', cue: 'Easy mid-back engagement with neutral spine.' },
    { level: 'intermediate', label: 'Wide-Grip Lat Pulldown', exerciseId: 'lat_pulldown', cue: 'Controlled lat sweep without body swing.' },
    { level: 'advanced', label: 'Weighted / Strict Pull-Up', exerciseId: 'pullup_wide', cue: 'Full bodyweight vertical pulling challenge.' },
  ],
  deadlift: [
    { level: 'beginner', label: 'Seated Hamstring Curl', exerciseId: 'seated_leg_curl', cue: 'Safe hamstring strengthening with zero back load.' },
    { level: 'intermediate', label: 'Barbell Romanian Deadlift', exerciseId: 'bb_romanian_deadlift', cue: 'Master pure hip hinge & loaded hamstring stretch.' },
    { level: 'advanced', label: 'Conventional Barbell Deadlift', exerciseId: 'conventional_deadlift', cue: 'Full posterior-chain strength compound.' },
  ],
  curl_bicep: [
    { level: 'beginner', label: 'Resistance Band Curl', exerciseId: 'band_bicep_curl', cue: 'Joint-friendly constant tension for strict form.' },
    { level: 'intermediate', label: 'Standing Dumbbell Curl', exerciseId: 'db_bicep_curl', cue: 'Balanced wrist rotation & unilateral symmetry.' },
    { level: 'advanced', label: 'Incline Dumbbell Curl', exerciseId: 'db_incline_curl', cue: 'Extreme stretched-position biceps peak stimulus.' },
  ],
  extension_tricep: [
    { level: 'beginner', label: 'Rope Tricep Pushdown', exerciseId: 'cable_tricep_pushdown', cue: 'Easy joint-friendly isolation with steady cable.' },
    { level: 'intermediate', label: 'Overhead Cable Extension', exerciseId: 'overhead_tricep_ext', cue: 'Targets long head of triceps under full stretch.' },
    { level: 'advanced', label: 'EZ-Bar Skull Crusher', exerciseId: 'skull_crusher', cue: 'Heavy strict overload for dense horseshoe arms.' },
  ],
  plank: [
    { level: 'beginner', label: 'Knee / Incline Plank', cue: 'Keep hips flat with reduced lever load.' },
    { level: 'intermediate', label: 'Standard Forearm Plank', exerciseId: 'plank_weighted', cue: 'Solid straight line for 30–60 seconds.' },
    { level: 'advanced', label: 'Hanging Leg Raise', exerciseId: 'hanging_leg_raise', cue: 'Dynamic pelvic-tilt lower ab progression.' },
  ],
  crunch: [
    { level: 'beginner', label: 'Floor Crunches', exerciseId: 'floor_crunches', cue: 'Controlled short curl without neck strain.' },
    { level: 'intermediate', label: 'Kneeling Cable Crunch', exerciseId: 'cable_crunch', cue: 'Weighted progressive abdominal hypertrophy.' },
    { level: 'advanced', label: 'Hanging Knee / Leg Raise', exerciseId: 'hanging_leg_raise', cue: 'Full anti-swing posterior pelvic curl.' },
  ],
};

export function getStickmanEducationProfile(
  animationType: AnimationArchetype,
  exercise?: Exercise
): StickmanEducationProfile {
  const baseKey = resolveBaseArchetype(animationType);
  const template = ARCHETYPE_DEFAULTS[baseKey] || ARCHETYPE_DEFAULTS.cardio_run;
  const fallbackVariations: ExerciseVariationInfo[] = [
    { level: 'beginner', label: 'Light Controlled Version', cue: 'Slow 3s lowering, lighter load, focus on clean alignment.' },
    { level: 'intermediate', label: exercise?.name || 'Standard Working Form', exerciseId: exercise?.id, cue: 'Full range of motion with steady breathing.' },
    { level: 'advanced', label: 'Pause / Tempo Overload', cue: 'Add 1–2s stretch pause or slightly heavier strict load.' },
  ];

  // Override mistakes & briefing dynamically with exercise-specific database copy when available
  const customMistakes: ExerciseMistakeProfile[] = exercise?.commonMistakes?.length
    ? template.mistakes.map((m, idx) => ({
        ...m,
        whatGoesWrong: exercise.commonMistakes[idx] || m.whatGoesWrong,
      }))
    : template.mistakes;

  const altVariations: ExerciseVariationInfo[] =
    ARCHETYPE_VARIATIONS[baseKey] ||
    (exercise?.alternatives?.length
      ? [
          { level: 'beginner', label: getExerciseById(exercise.alternatives[0])?.name || 'Regressed Variation', exerciseId: exercise.alternatives[0], cue: 'Easier controlled angle/load to nail clean form.' },
          { level: 'intermediate', label: exercise.name, exerciseId: exercise.id, cue: 'Standard full-range working variation.' },
          { level: 'advanced', label: getExerciseById(exercise.alternatives[1] || exercise.alternatives[0])?.name || 'Advanced Tempo Hold', exerciseId: exercise.alternatives[1] || exercise.id, cue: 'Add a 2-second pause or heavier strict progression.' },
        ]
      : fallbackVariations);

  return {
    animationType,
    ...template,
    mistakes: customMistakes,
    beginnerBriefing: exercise
      ? {
          setup: exercise.startingPosition,
          movement: exercise.execution[0] || template.beginnerBriefing.movement,
          breathing: exercise.breathing || template.beginnerBriefing.breathing,
          safety: exercise.safetyInstructions[0] || template.beginnerBriefing.safety,
        }
      : template.beginnerBriefing,
    variations: altVariations,
  };
}

/**
 * Safe Android/Web Speech API voice coaching helper (no crash if unsupported)
 */
let lastSpokenText = '';
let lastSpokenAt = 0;

export function speakCoachingCue(text: string, enabled: boolean, rate = 1.0): void {
  if (!enabled || !text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const now = Date.now();
  if (text === lastSpokenText && now - lastSpokenAt < 1800) return;
  lastSpokenText = text;
  lastSpokenAt = now;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = Math.max(0.75, Math.min(1.25, rate));
    utter.pitch = 1.0;
    utter.volume = 0.9;
    window.speechSynthesis.speak(utter);
  } catch {
    // Gracefully ignore restricted WebView speech engines
  }
}

export function stopCoachingVoice(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}
