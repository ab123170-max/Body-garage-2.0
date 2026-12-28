import React from 'react';
import { ExerciseSceneId } from '../../engines/exerciseIllustrationEngine';

/**
 * Shared visual tokens for Muscle Mania anatomical exercise illustrations.
 * Obsidian matte stage + clean athlete silhouette + glowing orange primary muscles
 * + sky blue secondary muscles + realistic metallic gym equipment.
 */
const P = '#F97316'; // Primary target muscle
const S = '#38BDF8'; // Secondary assisting muscle
const BODY = '#E2E8F0'; // Athlete limb / silhouette
const TORSO = '#1E2530'; // Base garment / neutral muscle
const EQUIP = '#64748B'; // Bench, rack, machine frame
const METAL = '#94A3B8'; // Barbell shaft, cable wire, pulley wheel
const PLATE = '#334155'; // Weight plate / stack
const ARROW = '#FDBA74'; // Movement direction indicator
const GROUND = '#242C38'; // Floor plane

function Floor({ y = 128 }: { y?: number }) {
  return <line x1="16" y1={y} x2="204" y2={y} stroke={GROUND} strokeWidth="2.5" strokeLinecap="round" />;
}

function Mat({ x = 34, y = 125, w = 152 }: { x?: number; y?: number; w?: number }) {
  return <rect x={x} y={y} width={w} height="5" rx="2.5" fill="#1E3A5F" stroke="#38BDF8" strokeWidth="1" opacity="0.85" />;
}

function FlatBench({ x = 58, y = 96, w = 104 }: { x?: number; y?: number; w?: number }) {
  return (
    <g>
      <rect x={x + 14} y={y + 6} width="7" height={128 - (y + 6)} rx="1.5" fill={EQUIP} />
      <rect x={x + w - 21} y={y + 6} width="7" height={128 - (y + 6)} rx="1.5" fill={EQUIP} />
      <rect x={x} y={y} width={w} height="8" rx="3" fill="#475569" stroke={METAL} strokeWidth="1" />
    </g>
  );
}

function Dumbbell({ x, y, r = 0, w = 22 }: { x: number; y: number; r?: number; w?: number }) {
  const hw = w / 2;
  return (
    <g transform={`translate(${x},${y}) rotate(${r})`}>
      <line x1={-hw} y1="0" x2={hw} y2="0" stroke={METAL} strokeWidth="3" strokeLinecap="round" />
      <rect x={-hw - 2} y="-6" width="5" height="12" rx="1.5" fill={P} stroke="#7C2D12" strokeWidth="0.8" />
      <rect x={hw - 3} y="-6" width="5" height="12" rx="1.5" fill={P} stroke="#7C2D12" strokeWidth="0.8" />
    </g>
  );
}

function Plate({ x, y, r = 13, label }: { x: number; y: number; r?: number; label?: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={PLATE} stroke={METAL} strokeWidth="1.6" />
      <circle cx={x} cy={y} r={r * 0.65} fill="none" stroke="#475569" strokeWidth="1" />
      <circle cx={x} cy={y} r="3" fill={P} />
      {label && (
        <text x={x} y={y + r + 10} fontSize="7" textAnchor="middle" fill={METAL} fontFamily="monospace">
          {label}
        </text>
      )}
    </g>
  );
}

function UpArrow({ x, y1, y2 }: { x: number; y1: number; y2: number }) {
  return (
    <g stroke={ARROW} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
      <line x1={x} y1={y1} x2={x} y2={y2} strokeDasharray="3 3" />
      <polyline points={`${x - 4},${y2 + 5} ${x},${y2} ${x + 4},${y2 + 5}`} />
    </g>
  );
}

function DownArrow({ x, y1, y2 }: { x: number; y1: number; y2: number }) {
  return (
    <g stroke={ARROW} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
      <line x1={x} y1={y1} x2={x} y2={y2} strokeDasharray="3 3" />
      <polyline points={`${x - 4},${y2 - 5} ${x},${y2} ${x + 4},${y2 - 5}`} />
    </g>
  );
}

function CableStack({ x, height = 112 }: { x: number; height?: number }) {
  const top = 128 - height;
  return (
    <g>
      <rect x={x - 10} y={top} width="20" height={height} rx="3" fill="#18202C" stroke={EQUIP} strokeWidth="1.5" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <rect key={i} x={x - 7} y={128 - 18 - i * 9} width="14" height="6" rx="1" fill={i < 4 ? PLATE : '#2B3544'} />
      ))}
      <circle cx={x} cy={top + 5} r="4.5" fill={METAL} stroke="#0E1217" strokeWidth="1.2" />
    </g>
  );
}

function PullupRig({ x1 = 56, x2 = 164, barY = 26 }: { x1?: number; x2?: number; barY?: number }) {
  return (
    <g>
      <line x1={x1} y1={barY} x2={x1} y2="128" stroke={EQUIP} strokeWidth="4" strokeLinecap="round" />
      <line x1={x2} y1={barY} x2={x2} y2="128" stroke={EQUIP} strokeWidth="4" strokeLinecap="round" />
      <line x1={x1 - 8} y1={barY} x2={x2 + 8} y2={barY} stroke={METAL} strokeWidth="4.5" strokeLinecap="round" />
    </g>
  );
}

function Head({ cx, cy, r = 8.5 }: { cx: number; cy: number; r?: number }) {
  return <circle cx={cx} cy={cy} r={r} fill={TORSO} stroke={BODY} strokeWidth="2.2" />;
}

/**
 * Renders a unique anatomical SVG composition for each of the 63 Muscle Mania exercises.
 */
export function renderExerciseScene(scene: ExerciseSceneId): React.ReactNode {
  switch (scene) {
    // ───────────────────────────────────────────────────────────────
    // CHEST (10)
    // ───────────────────────────────────────────────────────────────
    case 'scene_bb_bench_press':
      return (
        <g>
          <Floor />
          <FlatBench x={48} y={92} w={116} />
          {/* Uprights */}
          <line x1="66" y1="54" x2="66" y2="128" stroke={EQUIP} strokeWidth="4" />
          {/* Athlete lying flat */}
          <Head cx={64} cy={83} r={7.5} />
          <path d="M74 86 L124 88" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M78 82 Q93 74 108 82 L106 90 L78 89 Z" fill={P} />
          {/* Legs */}
          <path d="M124 88 L156 96 L158 125" stroke={BODY} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <line x1="150" y1="126" x2="167" y2="126" stroke={BODY} strokeWidth="3.5" strokeLinecap="round" />
          {/* Arms pressing barbell up */}
          <path d="M90 82 L94 45" stroke={S} strokeWidth="6" strokeLinecap="round" />
          {/* Barbell + plate */}
          <line x1="94" y1="45" x2="94" y2="45" stroke={METAL} strokeWidth="4" />
          <Plate x={94} y={45} r={14} />
          <UpArrow x={128} y1={72} y2={42} />
        </g>
      );

    case 'scene_db_incline_press':
      return (
        <g>
          <Floor />
          {/* 30° Incline Bench */}
          <line x1="56" y1="62" x2="112" y2="99" stroke="#475569" strokeWidth="8" strokeLinecap="round" />
          <line x1="112" y1="99" x2="144" y2="99" stroke="#475569" strokeWidth="8" strokeLinecap="round" />
          <line x1="72" y1="74" x2="72" y2="128" stroke={EQUIP} strokeWidth="5" />
          <line x1="132" y1="99" x2="132" y2="128" stroke={EQUIP} strokeWidth="5" />
          {/* Athlete */}
          <Head cx={64} cy={52} r={7.5} />
          <path d="M72 60 L114 91" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Upper pec glow */}
          <path d="M74 56 Q88 53 96 67 L84 74 Z" fill={P} />
          <path d="M114 91 L148 96 L156 125" stroke={BODY} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {/* Arms pressing dumbbells */}
          <path d="M84 65 L98 34" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          <Dumbbell x={98} y={32} r={-12} w={26} />
          <UpArrow x={126} y1={60} y2={30} />
        </g>
      );

    case 'scene_cable_chest_fly':
      return (
        <g>
          <Floor />
          <CableStack x={28} height={106} />
          <CableStack x={192} height={106} />
          {/* Cable wires angled down-in */}
          <line x1="28" y1="27" x2="92" y2="74" stroke={METAL} strokeWidth="1.8" strokeDasharray="3 1" />
          <line x1="192" y1="27" x2="128" y2="74" stroke={METAL} strokeWidth="1.8" strokeDasharray="3 1" />
          {/* Athlete FRONT view */}
          <Head cx={110} cy={38} />
          <path d="M90 50 L130 50 L124 88 L96 88 Z" fill={TORSO} stroke={BODY} strokeWidth="2" />
          {/* Inner pec plates */}
          <path d="M93 54 L109 54 L109 70 L95 68 Z" fill={P} />
          <path d="M111 54 L127 54 L125 68 L111 70 Z" fill={P} />
          {/* Front delts */}
          <circle cx={89} cy={53} r={5} fill={S} />
          <circle cx={131} cy={53} r={5} fill={S} />
          {/* Arms sweeping together */}
          <path d="M88 53 Q74 68 92 74" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" />
          <path d="M132 53 Q146 68 128 74" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" />
          {/* Legs staggered */}
          <path d="M100 88 L94 126 M120 88 L126 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
          <path d="M74 79 Q110 92 146 79" stroke={ARROW} strokeWidth="1.6" strokeDasharray="3 3" fill="none" />
        </g>
      );

    case 'scene_machine_chest_press':
      return (
        <g>
          <Floor />
          {/* Upright seated machine frame */}
          <rect x="64" y="34" width="12" height="94" rx="2" fill={EQUIP} />
          <rect x="76" y="42" width="8" height="44" rx="3" fill="#475569" />
          <rect x="76" y="88" width="28" height="8" rx="3" fill="#475569" />
          <line x1="100" y1="96" x2="100" y2="128" stroke={EQUIP} strokeWidth="5" />
          {/* Pivot arm & handle */}
          <line x1="70" y1="36" x2="146" y2="62" stroke={METAL} strokeWidth="4" />
          <line x1="146" y1="54" x2="146" y2="70" stroke={P} strokeWidth="4.5" strokeLinecap="round" />
          {/* Athlete seated */}
          <Head cx={92} cy={38} />
          <path d="M89 49 L92 86" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M90 50 Q105 52 104 68 L90 68 Z" fill={P} />
          <path d="M92 86 L122 88 L126 125" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" />
          <path d="M95 56 L144 62" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          <rect x="160" y="54" width="18" height="74" rx="2" fill="#18202C" stroke={EQUIP} strokeWidth="1.5" />
          {[0, 1, 2, 3].map((i) => <rect key={i} x="163" y={92 + i * 8} width="12" height="5" rx="1" fill={PLATE} />)}
        </g>
      );

    case 'scene_pushup_weighted':
      return (
        <g>
          <Floor />
          <Mat x={28} y={125} w={164} />
          {/* Body in crisp push-up plank angle */}
          <Head cx={154} cy={76} r={7.5} />
          <path d="M144 82 L88 102 L44 122" stroke={BODY} strokeWidth="8.5" strokeLinecap="round" fill="none" />
          {/* Chest highlight */}
          <path d="M132 82 L147 84 L141 96 L127 92 Z" fill={P} />
          {/* Arms planted */}
          <path d="M138 86 L142 124" stroke={S} strokeWidth="6" strokeLinecap="round" />
          {/* Feet anchored */}
          <path d="M44 122 L38 124" stroke={BODY} strokeWidth="5" strokeLinecap="round" />
          {/* Core band */}
          <line x1="98" y1="98" x2="118" y2="91" stroke={S} strokeWidth="4" strokeLinecap="round" />
          <DownArrow x={176} y1={72} y2={108} />
        </g>
      );

    case 'scene_dip_chest':
      return (
        <g>
          <Floor />
          {/* Parallel dip station */}
          <line x1="72" y1="68" x2="136" y2="68" stroke={METAL} strokeWidth="5" strokeLinecap="round" />
          <line x1="76" y1="68" x2="76" y2="128" stroke={EQUIP} strokeWidth="4.5" />
          <line x1="132" y1="68" x2="132" y2="128" stroke={EQUIP} strokeWidth="4.5" />
          {/* Athlete leaning slightly forward for chest bias */}
          <Head cx={126} cy={36} r={7.5} />
          <path d="M122 46 L104 84" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M116 48 Q128 54 123 67 L111 63 Z" fill={P} />
          {/* Bent knees tucked back */}
          <path d="M104 84 L106 106 L90 112" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Arms gripping dip bar */}
          <path d="M118 49 L98 52 L106 68" stroke={S} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <DownArrow x={156} y1={42} y2={78} />
        </g>
      );

    case 'scene_band_chest_fly':
      return (
        <g>
          <Floor />
          {/* Wall anchor pillar */}
          <rect x="22" y="24" width="10" height="104" rx="2" fill={EQUIP} />
          <rect x="188" y="24" width="10" height="104" rx="2" fill={EQUIP} />
          {/* Elastic resistance bands in sky/cyan */}
          <path d="M32 62 Q64 70 92 70" stroke="#10B981" strokeWidth="3.5" fill="none" />
          <path d="M188 62 Q156 70 128 70" stroke="#10B981" strokeWidth="3.5" fill="none" />
          {/* Athlete front stance */}
          <Head cx={110} cy={38} />
          <path d="M90 50 L130 50 L124 88 L96 88 Z" fill={TORSO} stroke={BODY} strokeWidth="2" />
          <rect x="94" y="54" width="15" height="14" rx="2" fill={P} />
          <rect x="111" y="54" width="15" height="14" rx="2" fill={P} />
          <path d="M90 54 L76 66 L92 70" stroke={BODY} strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M130 54 L144 66 L128 70" stroke={BODY} strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M100 88 L94 126 M120 88 L126 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
        </g>
      );

    case 'scene_db_flat_bench_press':
      return (
        <g>
          <Floor />
          <FlatBench x={50} y={92} w={118} />
          {/* 3/4 view flat press with two visible dumbbells */}
          <Head cx={66} cy={82} r={7.5} />
          <path d="M74 86 L126 88" stroke={BODY} strokeWidth="10.5" strokeLinecap="round" />
          <path d="M78 81 Q94 72 110 81 L108 90 L78 89 Z" fill={P} />
          <path d="M126 88 L156 96 L158 125" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Near & far arms holding DBs */}
          <path d="M88 80 L84 44" stroke={S} strokeWidth="5" strokeLinecap="round" opacity="0.8" />
          <Dumbbell x={84} y={42} r={0} w={20} />
          <path d="M96 84 L106 46" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          <Dumbbell x={106} y={44} r={0} w={22} />
          <UpArrow x={136} y1={72} y2={42} />
        </g>
      );

    case 'scene_db_chest_fly':
      return (
        <g>
          <Floor />
          <FlatBench x={78} y={88} w={64} />
          {/* Front-perspective lying fly showing wide dumbbell arc */}
          <Head cx={110} cy={68} />
          <ellipse cx="110" cy="84" rx="22" ry="12" fill={TORSO} stroke={BODY} strokeWidth="2" />
          <ellipse cx="101" cy="82" rx="9" ry="7" fill={P} />
          <ellipse cx="119" cy="82" rx="9" ry="7" fill={P} />
          {/* Wide bent arms */}
          <path d="M88 82 Q62 72 52 54" stroke={S} strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M132 82 Q158 72 168 54" stroke={S} strokeWidth="5" fill="none" strokeLinecap="round" />
          <Dumbbell x={52} y={50} r={-45} w={18} />
          <Dumbbell x={168} y={50} r={45} w={18} />
          {/* Arc path */}
          <path d="M56 42 Q110 18 164 42" stroke={ARROW} strokeWidth="1.8" strokeDasharray="3 3" fill="none" />
          {/* Feet on floor */}
          <path d="M96 96 L86 126 M124 96 L134 126" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
        </g>
      );

    case 'scene_bb_decline_bench_press':
      return (
        <g>
          <Floor />
          {/* Decline bench angled head-low */}
          <line x1="56" y1="104" x2="128" y2="78" stroke="#475569" strokeWidth="8" strokeLinecap="round" />
          <line x1="128" y1="78" x2="154" y2="78" stroke="#475569" strokeWidth="6" strokeLinecap="round" />
          <line x1="78" y1="98" x2="78" y2="128" stroke={EQUIP} strokeWidth="5" />
          <line x1="138" y1="78" x2="138" y2="128" stroke={EQUIP} strokeWidth="5" />
          {/* Foot roller pad */}
          <circle cx="152" cy="72" r="5" fill={P} />
          {/* Athlete declined */}
          <Head cx={60} cy={95} r={7.2} />
          <path d="M68 95 L124 75" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M84 82 Q98 72 108 79 L96 89 Z" fill={P} />
          <path d="M124 75 L150 74 L156 102" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Press arm */}
          <path d="M92 84 L96 44" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          <Plate x={96} y={44} r={13} />
          <UpArrow x={122} y1={62} y2={34} />
        </g>
      );

    // ───────────────────────────────────────────────────────────────
    // BACK (9)
    // ───────────────────────────────────────────────────────────────
    case 'scene_pullup_wide':
      return (
        <g>
          <Floor />
          <PullupRig x1={52} x2={168} barY={24} />
          {/* Wide overhand grip */}
          <Head cx={110} cy={46} r={7.5} />
          <path d="M72 24 L86 58 L134 58 L148 24" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Back V-taper lats */}
          <path d="M88 55 L132 55 L122 92 L98 92 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          <path d="M89 58 L108 62 L101 88 Z" fill={P} />
          <path d="M131 58 L112 62 L119 88 Z" fill={P} />
          <path d="M98 55 L110 64 L122 55" fill={S} opacity="0.8" />
          {/* Hanging legs */}
          <path d="M102 92 L100 120 M118 92 L120 120" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
          <UpArrow x={182} y1={72} y2={38} />
        </g>
      );

    case 'scene_lat_pulldown':
      return (
        <g>
          <Floor />
          {/* Overhead pulley frame */}
          <rect x="64" y="18" width="92" height="6" rx="2" fill={EQUIP} />
          <line x1="110" y1="24" x2="110" y2="46" stroke={METAL} strokeWidth="2" />
          {/* Wide curved bar */}
          <path d="M68 50 L82 46 L138 46 L152 50" stroke={METAL} strokeWidth="3.5" fill="none" strokeLinecap="round" />
          {/* Seat & thigh pad */}
          <rect x="92" y="98" width="36" height="7" rx="2" fill="#475569" />
          <line x1="110" y1="105" x2="110" y2="128" stroke={EQUIP} strokeWidth="5" />
          <rect x="86" y="84" width="12" height="7" rx="3" fill={S} opacity="0.85" />
          <rect x="122" y="84" width="12" height="7" rx="3" fill={S} opacity="0.85" />
          {/* Athlete front */}
          <Head cx={110} cy={62} r={7.5} />
          <path d="M92 72 L128 72 L122 98 L98 98 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          <path d="M93 74 L106 78 L100 95 Z" fill={P} />
          <path d="M127 74 L114 78 L120 95 Z" fill={P} />
          <path d="M74 49 L90 73 M146 49 L130 73" stroke={BODY} strokeWidth="5" strokeLinecap="round" />
          <DownArrow x={172} y1={42} y2={76} />
        </g>
      );

    case 'scene_bb_bent_row':
      return (
        <g>
          <Floor />
          {/* Hinged torso bent row */}
          <Head cx={142} cy={52} r={7.5} />
          <path d="M76 80 L132 58" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Upper/Mid back lit */}
          <path d="M88 69 L126 54 L128 65 L90 78 Z" fill={P} />
          {/* Stance legs */}
          <path d="M76 80 L84 102 L76 126" stroke={S} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Arms pulling barbell to lower chest */}
          <path d="M124 62 L116 96" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          <Plate x={116} y={98} r={14} />
          <UpArrow x={162} y1={102} y2={68} />
        </g>
      );

    case 'scene_seated_cable_row':
      return (
        <g>
          <Floor />
          <CableStack x={26} height={100} />
          {/* Footplate */}
          <line x1="68" y1="88" x2="58" y2="118" stroke={EQUIP} strokeWidth="6" strokeLinecap="round" />
          {/* Low bench */}
          <rect x="86" y="96" width="76" height="8" rx="3" fill="#475569" />
          <line x1="124" y1="104" x2="124" y2="128" stroke={EQUIP} strokeWidth="5" />
          {/* Cable line */}
          <line x1="26" y1="84" x2="112" y2="74" stroke={METAL} strokeWidth="2.2" />
          {/* Seated athlete upright */}
          <Head cx={128} cy={42} r={7.5} />
          <path d="M126 52 L124 93" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M122 56 L133 56 L131 84 L122 82 Z" fill={P} />
          <path d="M124 92 L92 88 L64 98" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M124 60 L110 74" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          <rect x="108" y="68" width="6" height="12" rx="1.5" fill={P} />
        </g>
      );

    case 'scene_db_single_row':
      return (
        <g>
          <Floor />
          <FlatBench x={42} y={92} w={92} />
          {/* Knee & hand planted on bench */}
          <Head cx={136} cy={56} r={7.2} />
          <path d="M74 68 L126 62" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M84 62 L118 58 L118 68 L84 72 Z" fill={P} />
          {/* Support knee & planted arm */}
          <path d="M74 68 L74 92" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M124 62 L120 92" stroke={BODY} strokeWidth="5" strokeLinecap="round" />
          {/* Outside leg on floor */}
          <path d="M76 70 L94 102 L92 126" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" opacity="0.7" />
          {/* Rowing arm pulling dumbbell up */}
          <path d="M114 64 L106 94" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          <Dumbbell x={106} y={98} r={0} w={24} />
          <UpArrow x={158} y1={104} y2={68} />
        </g>
      );

    case 'scene_machine_tbar_row':
      return (
        <g>
          <Floor />
          {/* Angled chest pad support */}
          <line x1="94" y1="54" x2="120" y2="96" stroke="#475569" strokeWidth="9" strokeLinecap="round" />
          <line x1="112" y1="84" x2="112" y2="128" stroke={EQUIP} strokeWidth="5" />
          {/* Pivot lever bar + plate */}
          <line x1="56" y1="112" x2="126" y2="66" stroke={METAL} strokeWidth="4" />
          <Plate x={72} y={102} r={11} />
          {/* Athlete leaning against chest pad */}
          <Head cx={116} cy={38} r={7.2} />
          <path d="M118 48 L146 84" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M122 49 L142 74 L132 79 L115 56 Z" fill={P} />
          <path d="M146 84 L166 125" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
          <path d="M126 56 L104 72" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          <UpArrow x={172} y1={82} y2={48} />
        </g>
      );

    case 'scene_assisted_pullup':
      return (
        <g>
          <Floor />
          <PullupRig x1={52} x2={168} barY={24} />
          {/* Green resistance assist band looped around knee */}
          <path d="M98 24 Q102 88 110 98 Q118 88 122 24" stroke="#10B981" strokeWidth="3.2" fill="none" />
          <Head cx={110} cy={48} r={7.5} />
          <path d="M78 24 L90 58 L130 58 L142 24" stroke={BODY} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M90 56 L130 56 L120 90 L100 90 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          <path d="M91 58 L108 62 L102 86 Z" fill={P} />
          <path d="M129 58 L112 62 L118 86 Z" fill={P} />
          <path d="M102 90 L110 98 L106 118" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" />
          <path d="M118 90 L114 118" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
        </g>
      );

    case 'scene_chin_up':
      return (
        <g>
          <Floor />
          <PullupRig x1={62} x2={158} barY={24} />
          {/* Closer underhand grip - FRONT view */}
          <Head cx={110} cy={40} r={7.5} />
          <path d="M94 24 L92 52 L128 52 L126 24" stroke={S} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M94 50 L126 50 L120 88 L100 88 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          <path d="M95 54 L106 60 L101 84 Z" fill={P} />
          <path d="M125 54 L114 60 L119 84 Z" fill={P} />
          <path d="M104 88 L104 120 M116 88 L116 120" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
          <UpArrow x={176} y1={72} y2={34} />
        </g>
      );

    case 'scene_band_row':
      return (
        <g>
          <Floor />
          <Mat x={44} y={125} w={132} />
          {/* Seated on floor with band looped around feet */}
          <path d="M126 110 L62 114" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
          <line x1="60" y1="104" x2="60" y2="122" stroke={BODY} strokeWidth="4" strokeLinecap="round" />
          {/* Green band stretched to hands */}
          <path d="M60 110 L114 82" stroke="#10B981" strokeWidth="3.5" strokeLinecap="round" />
          <Head cx={130} cy={52} r={7.5} />
          <path d="M128 62 L126 108" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M124 66 L136 66 L134 94 L124 92 Z" fill={P} />
          <path d="M126 68 L114 82" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
        </g>
      );

    // ───────────────────────────────────────────────────────────────
    // SHOULDERS (8)
    // ───────────────────────────────────────────────────────────────
    case 'scene_bb_overhead_press':
      return (
        <g>
          <Floor />
          {/* Standing front overhead barbell */}
          <line x1="48" y1="22" x2="172" y2="22" stroke={METAL} strokeWidth="3.5" strokeLinecap="round" />
          <rect x="52" y="13" width="8" height="18" rx="2" fill={PLATE} stroke={METAL} strokeWidth="1.2" />
          <rect x="160" y="13" width="8" height="18" rx="2" fill={PLATE} stroke={METAL} strokeWidth="1.2" />
          <Head cx={110} cy={46} />
          <path d="M90 58 L130 58 L122 92 L98 92 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          {/* Glowing deltoid caps */}
          <circle cx="88" cy="59" r="7" fill={P} />
          <circle cx="132" cy="59" r="7" fill={P} />
          {/* Arms locked overhead */}
          <path d="M88 58 L80 22 M132 58 L140 22" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M101 92 L97 126 M119 92 L123 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
          <UpArrow x={188} y1={58} y2={26} />
        </g>
      );

    case 'scene_db_shoulder_press':
      return (
        <g>
          <Floor />
          {/* Upright bench backrest */}
          <rect x="96" y="42" width="28" height="58" rx="4" fill="#475569" stroke={EQUIP} strokeWidth="1.2" />
          <rect x="90" y="96" width="40" height="8" rx="3" fill="#475569" />
          <line x1="110" y1="104" x2="110" y2="128" stroke={EQUIP} strokeWidth="5" />
          <Head cx={110} cy={46} />
          <path d="M92 58 L128 58 L122 94 L98 94 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          <circle cx="90" cy="60" r="7" fill={P} />
          <circle cx="130" cy="60" r="7" fill={P} />
          {/* Arms pressing dumbbells */}
          <path d="M89 60 L78 30 M131 60 L142 30" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          <Dumbbell x={78} y={28} r={0} w={20} />
          <Dumbbell x={142} y={28} r={0} w={20} />
          <path d="M100 94 L94 126 M120 94 L126 126" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
        </g>
      );

    case 'scene_db_lateral_raise':
      return (
        <g>
          <Floor />
          <Head cx={110} cy={38} />
          <path d="M90 50 L130 50 L122 88 L98 88 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          {/* Lateral delt caps */}
          <circle cx="88" cy="52" r="7.5" fill={P} />
          <circle cx="132" cy="52" r="7.5" fill={P} />
          {/* Arms out in T position */}
          <path d="M86 52 L46 58 M134 52 L174 58" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
          <Dumbbell x={44} y={59} r={90} w={18} />
          <Dumbbell x={176} y={59} r={90} w={18} />
          {/* Sweep arcs */}
          <path d="M62 90 Q46 78 44 64" stroke={ARROW} strokeWidth="1.8" strokeDasharray="3 3" fill="none" />
          <path d="M158 90 Q174 78 176 64" stroke={ARROW} strokeWidth="1.8" strokeDasharray="3 3" fill="none" />
          <path d="M101 88 L97 126 M119 88 L123 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
        </g>
      );

    case 'scene_cable_lateral_raise':
      return (
        <g>
          <Floor />
          <CableStack x={34} height={106} />
          {/* Cable passing low across body */}
          <line x1="34" y1="114" x2="162" y2="56" stroke={METAL} strokeWidth="2" />
          <Head cx={108} cy={38} />
          <path d="M88 50 L128 50 L120 88 L96 88 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          <circle cx="130" cy="52" r="8" fill={P} />
          <path d="M132 52 L166 56" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M88 52 L72 78" stroke={BODY} strokeWidth="5" strokeLinecap="round" opacity="0.7" />
          <path d="M99 88 L95 126 M117 88 L121 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
          <UpArrow x={182} y1={84} y2={52} />
        </g>
      );

    case 'scene_band_face_pull':
      return (
        <g>
          <Floor />
          {/* High anchor pillar */}
          <rect x="28" y="20" width="10" height="108" rx="2" fill={EQUIP} />
          {/* Band/rope pulled toward face level */}
          <line x1="38" y1="42" x2="112" y2="46" stroke="#10B981" strokeWidth="3.2" />
          <Head cx={126} cy={42} r={7.5} />
          <path d="M126 52 L122 88" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Rear delt & upper back glow */}
          <circle cx="128" cy="56" r="7" fill={P} />
          <path d="M124 54 L108 46" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          {/* Staggered athletic stance */}
          <path d="M122 88 L112 126 M122 88 L138 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
        </g>
      );

    case 'scene_db_front_raise':
      return (
        <g>
          <Floor />
          <Head cx={94} cy={38} r={7.5} />
          <path d="M94 48 L92 88" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Front delt glow */}
          <circle cx="101" cy="54" r="6.5" fill={P} />
          {/* Straight arm extended horizontally forward */}
          <path d="M98 54 L152 54" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
          <Dumbbell x={156} y={54} r={90} w={18} />
          <path d="M138 88 Q154 78 156 62" stroke={ARROW} strokeWidth="1.8" strokeDasharray="3 3" fill="none" />
          <path d="M92 88 L88 126 M94 88 L100 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
        </g>
      );

    case 'scene_rear_delt_fly':
      return (
        <g>
          <Floor />
          {/* Deep hinged rear-delt fly side view */}
          <Head cx={142} cy={56} r={7.5} />
          <path d="M78 82 L132 60" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Posterior shoulder focus */}
          <circle cx="122" cy="58" r="7.5" fill={P} />
          <path d="M78 82 L86 102 L80 126" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Arm sweeping back/up */}
          <path d="M122 60 L118 32" stroke={S} strokeWidth="5" strokeLinecap="round" />
          <Dumbbell x={118} y={30} r={0} w={18} />
          <path d="M120 92 Q132 66 122 38" stroke={ARROW} strokeWidth="1.8" strokeDasharray="3 3" fill="none" />
        </g>
      );

    case 'scene_band_overhead_press':
      return (
        <g>
          <Floor />
          <Head cx={110} cy={46} />
          {/* Resistance band anchored beneath feet up to hands */}
          <path d="M92 126 L76 24 M128 126 L144 24" stroke="#10B981" strokeWidth="3" strokeDasharray="4 2" />
          <path d="M90 58 L130 58 L122 92 L98 92 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          <circle cx="88" cy="59" r="7" fill={P} />
          <circle cx="132" cy="59" r="7" fill={P} />
          <path d="M88 58 L76 24 M132 58 L144 24" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M100 92 L94 126 M120 92 L126 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
        </g>
      );

    // ───────────────────────────────────────────────────────────────
    // BICEPS (8)
    // ───────────────────────────────────────────────────────────────
    case 'scene_db_incline_curl':
      return (
        <g>
          <Floor />
          {/* 45° incline bench */}
          <line x1="68" y1="54" x2="108" y2="96" stroke="#475569" strokeWidth="8" strokeLinecap="round" />
          <line x1="108" y1="96" x2="140" y2="96" stroke="#475569" strokeWidth="8" strokeLinecap="round" />
          <line x1="80" y1="68" x2="80" y2="128" stroke={EQUIP} strokeWidth="5" />
          <line x1="130" y1="96" x2="130" y2="128" stroke={EQUIP} strokeWidth="5" />
          {/* Athlete reclined */}
          <Head cx={78} cy={46} r={7.5} />
          <path d="M84 56 L112 90" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M112 90 L144 96 L152 125" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Long head bicep stretched behind torso */}
          <path d="M90 60 L90 88 L112 76" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx="94" cy="74" rx="4.5" ry="9" fill={P} />
          <Dumbbell x={115} y={74} r={-20} w={20} />
        </g>
      );

    case 'scene_bb_bicep_curl':
      return (
        <g>
          <Floor />
          <Head cx={110} cy={38} />
          <path d="M90 50 L130 50 L122 88 L98 88 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          {/* Dual biceps glowing */}
          <ellipse cx="86" cy="64" rx="5.5" ry="9" fill={P} />
          <ellipse cx="134" cy="64" rx="5.5" ry="9" fill={P} />
          <path d="M88 52 L84 74 L92 66 M132 52 L136 74 L128 66" stroke={BODY} strokeWidth="5" fill="none" strokeLinecap="round" />
          {/* EZ/straight bar across chest */}
          <line x1="68" y1="68" x2="152" y2="68" stroke={METAL} strokeWidth="3.5" strokeLinecap="round" />
          <rect x="64" y="59" width="7" height="18" rx="2" fill={P} stroke="#7C2D12" strokeWidth="1" />
          <rect x="149" y="59" width="7" height="18" rx="2" fill={P} stroke="#7C2D12" strokeWidth="1" />
          <path d="M101 88 L97 126 M119 88 L123 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
        </g>
      );

    case 'scene_cable_hammer_curl':
      return (
        <g>
          <Floor />
          <CableStack x={36} height={106} />
          <line x1="36" y1="114" x2="112" y2="70" stroke={METAL} strokeWidth="2.2" />
          <Head cx={128} cy={38} r={7.5} />
          <path d="M128 48 L128 88" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Brachialis/brachioradialis glow */}
          <ellipse cx="122" cy="64" rx="5" ry="8" fill={P} />
          <path d="M128 54 L124 76 L108 66" stroke={S} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="106" cy="66" r="4.5" fill={P} />
          <path d="M128 88 L122 126 M128 88 L138 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
        </g>
      );

    case 'scene_db_bicep_curl':
      return (
        <g>
          <Floor />
          <Head cx={110} cy={38} />
          <path d="M90 50 L130 50 L122 88 L98 88 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          {/* Alternating dumbbell curl */}
          <ellipse cx="85" cy="64" rx="6" ry="9.5" fill={P} />
          <path d="M88 52 L82 74 L88 58" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" />
          <Dumbbell x={88} y={56} r={0} w={18} />
          {/* Other arm holding DB at hip */}
          <path d="M132 52 L138 86" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
          <Dumbbell x={138} y={90} r={90} w={18} />
          <path d="M101 88 L97 126 M119 88 L123 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
          <UpArrow x={60} y1={86} y2={54} />
        </g>
      );

    case 'scene_db_hammer_curl':
      return (
        <g>
          <Floor />
          <Head cx={106} cy={38} />
          {/* 3/4 view emphasizing vertical neutral grip DBs */}
          <path d="M90 50 L124 50 L118 88 L96 88 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          <ellipse cx="122" cy="64" rx="5.5" ry="9" fill={P} />
          <path d="M122 54 L126 76 L142 62" stroke={S} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Vertical neutral hammer grip dumbbell */}
          <Dumbbell x={144} y={60} r={90} w={22} />
          <path d="M92 54 L86 84" stroke={BODY} strokeWidth="5" strokeLinecap="round" opacity="0.7" />
          <Dumbbell x={86} y={86} r={0} w={16} />
          <path d="M100 88 L96 126 M114 88 L120 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
        </g>
      );

    case 'scene_preacher_curl':
      return (
        <g>
          <Floor />
          {/* Classic angled preacher pad */}
          <line x1="126" y1="62" x2="104" y2="96" stroke="#475569" strokeWidth="10" strokeLinecap="round" />
          <line x1="115" y1="80" x2="115" y2="128" stroke={EQUIP} strokeWidth="5" />
          <rect x="66" y="96" width="28" height="8" rx="3" fill="#475569" />
          <line x1="80" y1="104" x2="80" y2="128" stroke={EQUIP} strokeWidth="5" />
          {/* Seated athlete leaning onto pad */}
          <Head cx={94} cy={46} r={7.5} />
          <path d="M82 94 L98 56" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M82 94 L66 125" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
          {/* Arm pinned flush along pad */}
          <path d="M100 58 L124 80 L144 64" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx="112" cy="68" rx="7" ry="4.5" transform="rotate(42 112 68)" fill={P} />
          <Dumbbell x={146} y={62} r={-25} w={18} />
        </g>
      );

    case 'scene_concentration_curl':
      return (
        <g>
          <Floor />
          <FlatBench x={48} y={96} w={68} />
          {/* Seated forward lean, elbow anchored to inner knee */}
          <Head cx={110} cy={48} r={7.5} />
          <path d="M78 92 L106 58" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M82 92 L114 96 L118 125" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Elbow pinned on thigh */}
          <path d="M108 60 L114 94 L132 76" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx="112" cy="76" rx="5.5" ry="9" fill={P} />
          <Dumbbell x={135} y={74} r={-15} w={20} />
          <UpArrow x={158} y1={102} y2={66} />
        </g>
      );

    case 'scene_band_bicep_curl':
      return (
        <g>
          <Floor />
          <Head cx={110} cy={38} />
          {/* Loop band under both feet to hands */}
          <path d="M96 126 L84 68 M124 126 L136 68" stroke="#10B981" strokeWidth="3.2" />
          <path d="M90 50 L130 50 L122 88 L98 88 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          <ellipse cx="86" cy="64" rx="5.5" ry="9" fill={P} />
          <ellipse cx="134" cy="64" rx="5.5" ry="9" fill={P} />
          <path d="M88 52 L84 74 L84 66 M132 52 L136 74 L136 66" stroke={BODY} strokeWidth="5.2" fill="none" strokeLinecap="round" />
          <path d="M101 88 L96 126 M119 88 L124 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
        </g>
      );

    // ───────────────────────────────────────────────────────────────
    // TRICEPS (5)
    // ───────────────────────────────────────────────────────────────
    case 'scene_cable_tricep_pushdown':
      return (
        <g>
          <Floor />
          <CableStack x={42} height={110} />
          <line x1="42" y1="22" x2="88" y2="86" stroke={METAL} strokeWidth="2.2" />
          {/* Rope ends flared */}
          <path d="M88 86 L82 96 M88 86 L94 96" stroke={P} strokeWidth="3.5" strokeLinecap="round" />
          <Head cx={124} cy={38} r={7.5} />
          <path d="M124 48 L128 88" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Tricep back-of-arm glow */}
          <ellipse cx="118" cy="64" rx="5.5" ry="9" fill={P} />
          <path d="M120 52 L112 72 L88 86" stroke={S} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M128 88 L124 126 M128 88 L138 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
          <DownArrow x={66} y1={58} y2={98} />
        </g>
      );

    case 'scene_overhead_tricep_ext':
      return (
        <g>
          <Floor />
          <CableStack x={34} height={106} />
          <line x1="34" y1="68" x2="112" y2="28" stroke={METAL} strokeWidth="2" />
          {/* Athlete facing away, slight forward lean */}
          <Head cx={102} cy={46} r={7.5} />
          <path d="M98 56 L86 92" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Arms reaching overhead/forward */}
          <path d="M100 56 L96 32 L126 24" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx="94" cy="42" rx="4.5" ry="8" fill={P} />
          <path d="M86 92 L72 126 M86 92 L104 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
          <UpArrow x={156} y1={54} y2={24} />
        </g>
      );

    case 'scene_skull_crusher':
      return (
        <g>
          <Floor />
          <FlatBench x={44} y={92} w={118} />
          <Head cx={64} cy={83} r={7.5} />
          <path d="M74 86 L124 88" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M124 88 L156 96 L158 125" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Upper arm locked vertical, forearm hinged back toward forehead */}
          <path d="M88 84 L86 48 L62 56" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx="83" cy="64" rx="4.5" ry="9" fill={P} />
          <Plate x={60} y={58} r={10} />
          <path d="M56 44 Q76 34 94 42" stroke={ARROW} strokeWidth="1.8" strokeDasharray="3 3" fill="none" />
        </g>
      );

    case 'scene_close_grip_bench_press':
      return (
        <g>
          <Floor />
          <FlatBench x={46} y={92} w={118} />
          <Head cx={64} cy={83} r={7.5} />
          <path d="M74 86 L124 88" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M82 82 Q96 76 108 82" stroke={S} strokeWidth="6" strokeLinecap="round" />
          <path d="M124 88 L156 96 L158 125" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Tricep-emphasis tucked elbow close grip press */}
          <path d="M90 82 L94 44" stroke={P} strokeWidth="6.5" strokeLinecap="round" />
          <Plate x={94} y={44} r={13} />
          <rect x="82" y="39" width="6" height="10" rx="1" fill={P} />
          <UpArrow x={126} y1={72} y2={42} />
        </g>
      );

    case 'scene_db_tricep_kickback':
      return (
        <g>
          <Floor />
          <FlatBench x={44} y={94} w={82} />
          <Head cx={138} cy={56} r={7.2} />
          <path d="M78 68 L128 62" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M78 68 L78 94" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M124 62 L120 94" stroke={BODY} strokeWidth="5" strokeLinecap="round" />
          <path d="M78 70 L94 102 L92 126" stroke={BODY} strokeWidth="5.5" fill="none" opacity="0.7" />
          {/* Upper arm pinned parallel, forearm kicked straight back */}
          <path d="M114 64 L92 64 L62 60" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" />
          <ellipse cx="102" cy="61" rx="9" ry="4.5" fill={P} />
          <Dumbbell x={58} y={60} r={90} w={18} />
        </g>
      );

    // ───────────────────────────────────────────────────────────────
    // FOREARMS (2)
    // ───────────────────────────────────────────────────────────────
    case 'scene_wrist_curl_forearm':
      return (
        <g>
          <Floor />
          <FlatBench x={40} y={92} w={92} />
          <Head cx={94} cy={46} r={7.5} />
          <path d="M72 90 L90 58" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M72 90 L122 92 L128 125" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Forearm resting flat on thigh, wrist curling upward */}
          <path d="M90 64 L102 88 L142 88" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="108" y="84" width="28" height="7" rx="3" fill={P} />
          <Dumbbell x={148} y={84} r={0} w={18} />
          <UpArrow x={170} y1={96} y2={68} />
        </g>
      );

    case 'scene_farmers_walk':
      return (
        <g>
          <Floor />
          {/* Heavy walking figure front view carrying big DBs */}
          <Head cx={110} cy={32} />
          <path d="M88 44 L132 44 L124 84 L96 84 Z" fill={TORSO} stroke={BODY} strokeWidth="2" />
          <rect x="96" y="46" width="28" height="8" rx="2" fill={S} opacity="0.8" />
          {/* Forearm-lit straight arms */}
          <path d="M88 46 L76 88 M132 46 L144 88" stroke={P} strokeWidth="6" strokeLinecap="round" />
          <Dumbbell x={76} y={92} r={0} w={28} />
          <Dumbbell x={144} y={92} r={0} w={28} />
          {/* Walking stride legs */}
          <path d="M100 84 L92 126 M120 84 L132 120" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
        </g>
      );

    // ───────────────────────────────────────────────────────────────
    // ABS & CORE (6)
    // ───────────────────────────────────────────────────────────────
    case 'scene_cable_crunch':
      return (
        <g>
          <Floor />
          <Mat x={58} y={125} w={96} />
          <CableStack x={38} height={110} />
          <line x1="38" y1="22" x2="108" y2="66" stroke={METAL} strokeWidth="2.2" />
          {/* Kneeling athlete crunching forehead toward floor */}
          <path d="M126 122 L88 122 L92 92" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M92 92 Q112 68 124 84" stroke={BODY} strokeWidth="10" fill="none" strokeLinecap="round" />
          <path d="M100 82 Q114 76 118 88" stroke={P} strokeWidth="7" fill="none" strokeLinecap="round" />
          <Head cx={116} cy={92} r={7.2} />
          <DownArrow x={156} y1={58} y2={98} />
        </g>
      );

    case 'scene_hanging_leg_raise':
      return (
        <g>
          <Floor />
          <PullupRig x1={60} x2={160} barY={20} />
          {/* Hanging side profile raising straight legs */}
          <Head cx={98} cy={46} r={7.2} />
          <path d="M104 20 L98 52 L98 84" stroke={BODY} strokeWidth="9" fill="none" strokeLinecap="round" />
          {/* Abs block glowing */}
          <rect x="93" y="62" width="10" height="20" rx="3" fill={P} />
          {/* Legs lifted to horizontal 90° */}
          <path d="M98 84 L144 82" stroke={S} strokeWidth="6" strokeLinecap="round" />
          <path d="M110 118 Q134 108 144 90" stroke={ARROW} strokeWidth="1.8" strokeDasharray="3 3" fill="none" />
        </g>
      );

    case 'scene_plank_weighted':
      return (
        <g>
          <Floor />
          <Mat x={28} y={125} w={164} />
          {/* Crisp flat forearm plank */}
          <Head cx={158} cy={86} r={7.2} />
          <path d="M44 108 L148 94" stroke={BODY} strokeWidth="9.5" strokeLinecap="round" />
          {/* Core glowing straight */}
          <rect x="88" y="96" width="32" height="10" rx="4" transform="rotate(-8 104 101)" fill={P} />
          {/* Forearm base */}
          <path d="M144 96 L142 122 L162 122" stroke={S} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Toes planted */}
          <path d="M44 108 L40 123" stroke={BODY} strokeWidth="5" strokeLinecap="round" />
        </g>
      );

    case 'scene_sit_ups':
      return (
        <g>
          <Floor />
          <Mat x={34} y={125} w={152} />
          {/* Full torso sit-up angled up */}
          <path d="M116 122 L144 94 L162 122" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Head cx={94} cy={62} r={7.5} />
          <path d="M116 122 L98 72" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <rect x="97" y="84" width="12" height="24" rx="4" transform="rotate(-20 103 96)" fill={P} />
          <path d="M98 70 L114 58" stroke={S} strokeWidth="4.5" strokeLinecap="round" />
          <path d="M72 96 Q78 72 94 68" stroke={ARROW} strokeWidth="1.8" strokeDasharray="3 3" fill="none" />
        </g>
      );

    case 'scene_floor_crunches':
      return (
        <g>
          <Floor />
          <Mat x={34} y={125} w={152} />
          {/* Short upper crunch - lower back pinned flat */}
          <path d="M114 122 L144 96 L160 122" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M114 122 L76 118 Q62 114 60 100" stroke={BODY} strokeWidth="9.5" fill="none" strokeLinecap="round" />
          <rect x="86" y="114" width="24" height="9" rx="3.5" fill={P} />
          <Head cx={58} cy={92} r={7.2} />
          <UpArrow x={40} y1={116} y2={88} />
        </g>
      );

    case 'scene_mountain_climbers':
      return (
        <g>
          <Floor />
          <Mat x={28} y={125} w={164} />
          {/* High plank position with one knee driven sharply to chest */}
          <Head cx={158} cy={70} r={7.2} />
          <path d="M52 106 L146 80" stroke={BODY} strokeWidth="9.5" strokeLinecap="round" />
          <rect x="92" y="88" width="26" height="9" rx="3" transform="rotate(-15 105 92)" fill={P} />
          {/* Straight planted arms */}
          <path d="M142 82 L146 123" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          {/* Driving knee tucked forward */}
          <path d="M88 96 L118 106 L108 122" stroke={P} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Trailing leg back */}
          <path d="M52 106 L44 122" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
        </g>
      );

    // ───────────────────────────────────────────────────────────────
    // LEGS: QUADS & HAMSTRINGS (9)
    // ───────────────────────────────────────────────────────────────
    case 'scene_bb_back_squat':
      return (
        <g>
          <Floor />
          {/* Power rack vertical */}
          <line x1="48" y1="20" x2="48" y2="128" stroke={EQUIP} strokeWidth="4" />
          <line x1="42" y1="48" x2="54" y2="48" stroke={METAL} strokeWidth="3" />
          {/* Squatter at parallel depth */}
          <Head cx={116} cy={46} r={7.5} />
          <path d="M110 56 L86 88" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Thighs deep + lit quads */}
          <path d="M86 88 L128 92 L120 126" stroke={BODY} strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="90" y="84" width="32" height="9" rx="4" transform="rotate(5 106 88)" fill={P} />
          <circle cx="88" cy="88" r="6" fill={S} />
          {/* Barbell across upper traps */}
          <Plate x={106} y={54} r={14} />
          <DownArrow x={162} y1={46} y2={88} />
        </g>
      );

    case 'scene_leg_press_45':
      return (
        <g>
          <Floor />
          {/* 45° rails */}
          <line x1="90" y1="100" x2="174" y2="30" stroke={EQUIP} strokeWidth="5" />
          {/* Backrest pad */}
          <line x1="48" y1="70" x2="80" y2="106" stroke="#475569" strokeWidth="9" strokeLinecap="round" />
          {/* Footplate sled + plates */}
          <line x1="142" y1="36" x2="162" y2="62" stroke={METAL} strokeWidth="6" strokeLinecap="round" />
          <Plate x={168} y={38} r={11} />
          {/* Athlete seated pushing upward */}
          <Head cx={58} cy={62} r={7.2} />
          <path d="M64 72 L86 102" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          <path d="M86 102 L114 82 L150 50" stroke={BODY} strokeWidth="6.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="90" y="84" width="28" height="9" rx="4" transform="rotate(-36 104 88)" fill={P} />
        </g>
      );

    case 'scene_bulgarian_split_squat':
      return (
        <g>
          <Floor />
          {/* Rear bench for back foot */}
          <FlatBench x={32} y={96} w={48} />
          <Head cx={128} cy={38} r={7.5} />
          <path d="M124 48 L118 82" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Front working leg */}
          <path d="M118 82 L148 92 L146 126" stroke={BODY} strokeWidth="6.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="120" y="80" width="24" height="8" rx="4" transform="rotate(18 132 84)" fill={P} />
          {/* Back leg elevated on bench */}
          <path d="M118 82 L94 106 L64 94" stroke={S} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Dumbbells at sides */}
          <Dumbbell x={118} y={88} r={0} w={18} />
        </g>
      );

    case 'scene_leg_extension_machine':
      return (
        <g>
          <Floor />
          {/* Seated leg extension machine frame */}
          <rect x="64" y="44" width="10" height="54" rx="2" fill="#475569" />
          <rect x="64" y="92" width="46" height="8" rx="3" fill="#475569" />
          <line x1="88" y1="100" x2="88" y2="128" stroke={EQUIP} strokeWidth="5" />
          {/* Athlete seated with legs extending straight */}
          <Head cx={80} cy={38} r={7.2} />
          <path d="M78 48 L80 90" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Quads extended horizontal */}
          <path d="M80 90 L152 86" stroke={BODY} strokeWidth="7" strokeLinecap="round" />
          <rect x="88" y="84" width="32" height="9" rx="4" fill={P} />
          {/* Ankle roller pad */}
          <circle cx="150" cy="92" r="5.5" fill={P} />
          <path d="M118 118 Q138 114 152 98" stroke={ARROW} strokeWidth="1.8" strokeDasharray="3 3" fill="none" />
        </g>
      );

    case 'scene_walking_lunge':
      return (
        <g>
          <Floor />
          <Head cx={112} cy={36} r={7.5} />
          <path d="M112 46 L112 80" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Wide split lunge */}
          <path d="M112 80 L146 90 L146 125" stroke={BODY} strokeWidth="6.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="114" y="79" width="28" height="8" rx="4" transform="rotate(14 128 83)" fill={P} />
          <path d="M112 80 L84 114 L58 122" stroke={S} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Dumbbell x={112} y={88} r={0} w={20} />
        </g>
      );

    case 'scene_goblet_squat':
      return (
        <g>
          <Floor />
          <Head cx={106} cy={46} />
          {/* 3/4 view holding single vertical DB at sternum */}
          <path d="M90 58 L122 58 L116 90 L96 90 Z" fill={TORSO} stroke={BODY} strokeWidth="1.8" />
          <Dumbbell x={108} y={66} r={90} w={22} />
          {/* Deep squat knees open */}
          <path d="M96 90 L78 100 L86 126 M116 90 L138 100 L130 126" stroke={BODY} strokeWidth="6.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="80" y="92" width="22" height="8" rx="4" transform="rotate(-12 91 96)" fill={P} />
          <rect x="114" y="92" width="22" height="8" rx="4" transform="rotate(12 125 96)" fill={P} />
          <DownArrow x={166} y1={48} y2={88} />
        </g>
      );

    case 'scene_bb_romanian_deadlift':
      return (
        <g>
          <Floor />
          {/* Hip-hinge RDL with barbell hugging shins */}
          <Head cx={148} cy={52} r={7.5} />
          <path d="M74 72 L138 58" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Soft-knee vertical legs — hamstrings lit */}
          <path d="M74 72 L84 98 L82 126" stroke={BODY} strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="70" y="74" width="9" height="24" rx="4" transform="rotate(-18 74 86)" fill={P} />
          <circle cx="74" cy="72" r="6" fill={S} />
          {/* Straight arms hanging barbell close */}
          <path d="M128 60 L118 102" stroke={BODY} strokeWidth="5" strokeLinecap="round" />
          <Plate x={118} y={102} r={14} />
          <DownArrow x={168} y1={62} y2={98} />
        </g>
      );

    case 'scene_seated_leg_curl':
      return (
        <g>
          <Floor />
          <rect x="64" y="42" width="10" height="54" rx="2" fill="#475569" />
          <rect x="64" y="90" width="46" height="8" rx="3" fill="#475569" />
          <line x1="88" y1="98" x2="88" y2="128" stroke={EQUIP} strokeWidth="5" />
          <Head cx={80} cy={38} r={7.2} />
          <path d="M78 48 L80 88" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Thigh lock pad */}
          <circle cx="104" cy="78" r="5" fill={S} />
          {/* Leg curled back UNDER seat */}
          <path d="M80 88 L126 88 L108 118" stroke={BODY} strokeWidth="6.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="92" y="88" width="28" height="7" rx="3" fill={P} />
          <circle cx="108" cy="118" r="5" fill={P} />
        </g>
      );

    case 'scene_conventional_deadlift':
      return (
        <g>
          <Floor />
          {/* Large bumper plates resting on ground */}
          <Plate x={122} y={106} r={20} />
          {/* Athlete bent into strong deadlift setup */}
          <Head cx={142} cy={46} r={7.5} />
          <path d="M74 78 L132 52" stroke={BODY} strokeWidth="10.5" strokeLinecap="round" />
          {/* Hamstrings + back dual highlight */}
          <path d="M82 68 L124 49 L126 59 L86 78 Z" fill={P} />
          <path d="M74 78 L92 100 L86 126" stroke={S} strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M126 56 L122 106" stroke={BODY} strokeWidth="5.5" strokeLinecap="round" />
          <UpArrow x={172} y1={96} y2={52} />
        </g>
      );

    // ───────────────────────────────────────────────────────────────
    // GLUTES (2)
    // ───────────────────────────────────────────────────────────────
    case 'scene_bb_hip_thrust':
      return (
        <g>
          <Floor />
          <FlatBench x={32} y={88} w={42} />
          {/* Upper back braced on bench, tabletop hips locked high */}
          <Head cx={52} cy={70} r={7.2} />
          <path d="M62 84 L126 84" stroke={BODY} strokeWidth="11" strokeLinecap="round" />
          {/* Glutes lit strongly */}
          <circle cx="122" cy="84" r="10" fill={P} />
          <path d="M126 84 L158 84 L158 125" stroke={BODY} strokeWidth="6.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Barbell resting across hips */}
          <Plate x={118} y={76} r={14} />
          <UpArrow x={182} y1={108} y2={74} />
        </g>
      );

    case 'scene_hip_flexor_stretch':
      return (
        <g>
          <Floor />
          <Mat x={34} y={125} w={152} />
          {/* Half-kneeling stretch */}
          <Head cx={112} cy={38} r={7.2} />
          <path d="M110 48 L108 86" stroke={BODY} strokeWidth="9.5" strokeLinecap="round" />
          <path d="M108 86 L142 94 L142 124" stroke={BODY} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M108 86 L88 122 L62 122" stroke={P} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* One arm reaching overhead */}
          <path d="M110 52 L114 22" stroke={S} strokeWidth="5" strokeLinecap="round" />
        </g>
      );

    // ───────────────────────────────────────────────────────────────
    // CALVES (1)
    // ───────────────────────────────────────────────────────────────
    case 'scene_standing_calf_raise':
      return (
        <g>
          <Floor />
          {/* Elevated calf block step */}
          <rect x="76" y="114" width="60" height="14" rx="2" fill={EQUIP} />
          {/* Overhead shoulder pads */}
          <rect x="94" y="42" width="32" height="9" rx="3" fill={S} opacity="0.8" />
          <line x1="110" y1="18" x2="110" y2="42" stroke={EQUIP} strokeWidth="5" />
          <Head cx={110} cy={30} r={7} />
          <path d="M110 46 L110 80" stroke={BODY} strokeWidth="10" strokeLinecap="round" />
          {/* Lower legs raised on toes */}
          <path d="M102 80 L102 114 M118 80 L118 114" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
          {/* Glowing calf diamonds */}
          <ellipse cx="101" cy="96" rx="4.5" ry="9" fill={P} />
          <ellipse cx="119" cy="96" rx="4.5" ry="9" fill={P} />
          <UpArrow x={156} y1={116} y2={82} />
        </g>
      );

    // ───────────────────────────────────────────────────────────────
    // FULL BODY, CARDIO & MOBILITY (3)
    // ───────────────────────────────────────────────────────────────
    case 'scene_kb_burpee_conditioning':
      return (
        <g>
          <Floor />
          {/* Explosive tuck-jump burpee finish */}
          <Head cx={118} cy={28} r={7.2} />
          <path d="M116 38 L108 72" stroke={BODY} strokeWidth="9.5" strokeLinecap="round" />
          <rect x="105" y="42" width="12" height="22" rx="4" transform="rotate(14 111 53)" fill={P} />
          <path d="M114 42 L94 14 M114 42 L138 14" stroke={S} strokeWidth="5" strokeLinecap="round" />
          <path d="M108 72 L94 96 L84 88 M108 72 L126 94 L118 110" stroke={BODY} strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <UpArrow x={164} y1={86} y2={30} />
        </g>
      );

    case 'scene_incline_treadmill_walk':
      return (
        <g>
          <Floor />
          {/* Inclined treadmill deck & console */}
          <line x1="42" y1="122" x2="162" y2="96" stroke={EQUIP} strokeWidth="9" strokeLinecap="round" />
          <line x1="158" y1="96" x2="168" y2="42" stroke={EQUIP} strokeWidth="5" strokeLinecap="round" />
          <rect x="150" y="34" width="24" height="12" rx="2" fill="#0F172A" stroke={S} strokeWidth="1.5" />
          {/* Athlete striding uphill */}
          <Head cx={112} cy={36} r={7.2} />
          <path d="M110 46 L104 76" stroke={BODY} strokeWidth="9" strokeLinecap="round" />
          <path d="M108 50 L124 62 L136 56" stroke={BODY} strokeWidth="4.8" fill="none" strokeLinecap="round" />
          <path d="M104 76 L86 112 M104 76 L124 104" stroke={P} strokeWidth="6" strokeLinecap="round" />
          <path d="M174 88 L194 84" stroke={ARROW} strokeWidth="2" strokeLinecap="round" />
        </g>
      );

    case 'scene_thoracic_mobility_flow':
      return (
        <g>
          <Floor />
          <Mat x={28} y={125} w={164} />
          {/* Side-lying open-book thoracic rotation */}
          <Head cx={72} cy={112} r={7.2} />
          <path d="M80 112 L134 114 L154 96" stroke={BODY} strokeWidth="8.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Rotating chest/spine opening upward */}
          <path d="M96 112 L116 68" stroke={P} strokeWidth="6" strokeLinecap="round" />
          <path d="M128 112 L88 112" stroke={S} strokeWidth="5" strokeLinecap="round" opacity="0.7" />
          <path d="M72 80 Q96 58 128 66" stroke={ARROW} strokeWidth="2" strokeDasharray="3 3" fill="none" />
        </g>
      );

    // ───────────────────────────────────────────────────────────────
    // SAFE GENERIC FALLBACK
    // ───────────────────────────────────────────────────────────────
    case 'scene_generic_fallback':
    default:
      return (
        <g>
          <Floor />
          <Head cx={110} cy={38} />
          <path d="M90 50 L130 50 L122 88 L98 88 Z" fill={TORSO} stroke={BODY} strokeWidth="2" />
          <rect x="94" y="54" width="32" height="14" rx="4" fill={P} opacity="0.85" />
          <path d="M88 54 L66 70 M132 54 L154 70" stroke={S} strokeWidth="5.5" strokeLinecap="round" />
          <Dumbbell x={64} y={74} r={0} w={18} />
          <Dumbbell x={156} y={74} r={0} w={18} />
          <path d="M100 88 L95 126 M120 88 L125 126" stroke={BODY} strokeWidth="6" strokeLinecap="round" />
        </g>
      );
  }
}
