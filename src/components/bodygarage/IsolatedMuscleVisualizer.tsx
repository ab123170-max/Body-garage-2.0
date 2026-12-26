import { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Info } from 'lucide-react';
import { Exercise } from '../../types/fitness';
import {
  ISOLATED_MUSCLE_CATALOG,
  IsolatedMuscleId,
  MuscleRole,
  VisualizerView,
  getIsolatedExerciseMuscles,
} from '../../engines/isolatedMuscleData';

type BodySide = 'Left' | 'Right' | 'Lateral (Right)';

const ROLE_COLORS: Record<
  MuscleRole,
  { fill: string; stroke: string; label: string; dotClass: string; badgeClass: string }
> = {
  primary: {
    fill: '#EA580C',
    stroke: '#FFEDD5',
    label: 'Primary',
    dotClass: 'bg-orange-600',
    badgeClass: 'bg-orange-600/15 text-orange-700 dark:text-orange-300 border-orange-500/40',
  },
  secondary: {
    fill: '#F59E0B',
    stroke: '#FEF3C7',
    label: 'Secondary',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40',
  },
  stabilizing: {
    fill: '#0284C7',
    stroke: '#E0F2FE',
    label: 'Stabilizing',
    dotClass: 'bg-sky-600',
    badgeClass: 'bg-sky-600/15 text-sky-800 dark:text-sky-300 border-sky-500/40',
  },
};

interface MuscleSelection {
  id: IsolatedMuscleId;
  side: BodySide;
}

interface MuscleRecoveryBadge {
  label: string;
  score: number; // 0-100 readiness
}

interface IsolatedMuscleVisualizerProps {
  exercise: Exercise;
  /** Compact layout for modals (e.g., ExerciseKnowledgeModal). */
  compact?: boolean;
  /** Optional live muscle recovery map keyed by MuscleGroup/region name. */
  recoveryByMuscle?: Record<string, MuscleRecoveryBadge>;
  /** Optional callback if parent wants to jump to recovery/anatomy inspector. */
  onInspectMuscleName?: (name: string) => void;
}

/**
 * Isolated Exercise Muscle Visualizer
 *
 * Strictly renders ONLY the muscles involved in the selected exercise
 * (Primary, Secondary, Stabilizing) over a neutral anatomical human body
 * contour. Unrelated muscles are hidden by default (optional faint neutral
 * boundary toggle), and skeletal landmarks remain OFF unless requested.
 *
 * 100% offline-capable inline SVG geometry.
 */
export function IsolatedMuscleVisualizer({
  exercise,
  compact = false,
  recoveryByMuscle,
}: IsolatedMuscleVisualizerProps) {
  const profile = useMemo(() => getIsolatedExerciseMuscles(exercise), [exercise]);

  const [view, setView] = useState<VisualizerView>(profile.defaultView);
  const [selected, setSelected] = useState<MuscleSelection | null>(null);
  const [showNeutralContext, setShowNeutralContext] = useState(false);
  const [showBoneLandmarks, setShowBoneLandmarks] = useState(false);

  // Automatic synchronization whenever the selected exercise changes:
  // snap immediately to the optimal anatomical view and clear any previous
  // muscle highlight so zero state leaks from the prior exercise.
  useEffect(() => {
    setView(profile.defaultView);
    setSelected(null);
  }, [exercise.id, profile.defaultView]);

  const activeMuscleCount =
    profile.primary.length + profile.secondary.length + profile.stabilizing.length;

  const handleTapMuscle = (id: IsolatedMuscleId, side: BodySide) => {
    const role = profile.roleById[id];
    if (!role) return; // Never select or highlight unrelated muscles
    setSelected((prev) =>
      prev && prev.id === id && prev.side === side ? null : { id, side }
    );
  };

  /**
   * Returns SVG rendering attributes strictly for the given muscle ID.
   * Returns null if unrelated and neutral context outlines are OFF (so the
   * unrelated muscle is completely omitted from the DOM).
   */
  const shapeProps = (id: IsolatedMuscleId, side: BodySide) => {
    const role = profile.roleById[id];
    const isSelected = selected?.id === id && (selected.side === side || side === 'Lateral (Right)');
    const spec = ISOLATED_MUSCLE_CATALOG[id];

    if (!role) {
      if (!showNeutralContext) return null;
      return {
        fill: '#64748B',
        fillOpacity: 0.09,
        stroke: 'rgba(100,116,139,0.28)',
        strokeWidth: 0.55,
        className: 'pointer-events-none',
        'aria-hidden': true as const,
      };
    }

    const palette = ROLE_COLORS[role];
    return {
      fill: palette.fill,
      fillOpacity: isSelected ? 1 : role === 'primary' ? 0.94 : role === 'secondary' ? 0.85 : 0.8,
      stroke: isSelected ? '#FFFFFF' : palette.stroke,
      strokeWidth: isSelected ? 2.1 : role === 'primary' ? 1.15 : 0.9,
      className:
        'cursor-pointer transition-opacity duration-150 hover:opacity-100 focus:outline-none',
      role: 'button' as const,
      tabIndex: 0,
      'aria-label': `${side} ${spec.name} — ${palette.label} muscle`,
      onClick: () => handleTapMuscle(id, side),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleTapMuscle(id, side);
        }
      },
    };
  };

  const renderShape = (
    key: string,
    id: IsolatedMuscleId,
    side: BodySide,
    d: string
  ) => {
    const props = shapeProps(id, side);
    if (!props) return null;
    return <path key={key} d={d} {...props} />;
  };

  /* --------------------------------------------------------------------------
   * FRONT (ANTERIOR) VIEW — Anatomical position (viewer left = body Right)
   * -------------------------------------------------------------------------- */
  const renderFrontView = () => (
    <div className="flex flex-col items-center">
      <div className="flex items-center justify-between w-full max-w-[230px] mb-1.5 px-1">
        <span className="text-[10px] font-bold text-[#949BA6]">R</span>
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#5A6270] dark:text-[#949BA6]">
          Front (Anterior)
        </span>
        <span className="text-[10px] font-bold text-[#949BA6]">L</span>
      </div>
      <svg
        key={`front-${exercise.id}`}
        viewBox="0 0 240 450"
        className={`w-full h-auto select-none ${compact ? 'max-w-[195px]' : 'max-w-[235px]'}`}
        aria-label={`Front isolated muscle view for ${exercise.name}`}
      >
        {/* Clean neutral human body contour (no unrelated muscle shading) */}
        <g
          className="text-slate-300 dark:text-slate-700"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinejoin="round"
        >
          {/* Head & Neck */}
          <path d="M120 10 C108 10 101 20 101 33 C101 46 108 55 120 55 C132 55 139 46 139 33 C139 20 132 10 120 10 Z" />
          <path d="M109 53 L107 68 L133 68 L131 53 Z" />
          {/* Full Torso + Pelvis + Arms + Legs unified anatomical silhouette */}
          <path d="M107 68 Q94 71 78 78 Q63 83 56 97 L46 130 L34 176 L26 218 L21 232 Q22 239 29 239 L37 224 L42 206 L53 173 L66 135 L73 118 L79 144 Q82 174 79 202 L77 222 Q73 250 75 280 L81 318 L83 346 Q78 372 82 400 L80 422 L75 432 Q80 439 95 436 L101 424 L102 396 L107 352 L111 316 L116 258 Q118 248 120 248 Q122 248 124 258 L129 316 L133 352 L138 396 L139 424 L145 436 Q160 439 165 432 L160 422 L158 400 Q162 372 157 346 L159 318 L165 280 Q167 250 163 222 L161 202 Q158 174 161 144 L167 118 L174 135 L187 173 L198 206 L203 224 L211 239 Q218 239 219 232 L214 218 L206 176 L194 130 L184 97 Q177 83 162 78 Q146 71 133 68 Z" />
        </g>

        {/* Optional minimal skeletal landmarks — OFF by default */}
        {showBoneLandmarks && (
          <g
            fill="none"
            stroke="currentColor"
            className="text-slate-400/70 dark:text-slate-500/70 pointer-events-none"
            strokeWidth="1"
            strokeDasharray="3 2.5"
          >
            {/* Clavicles & Sternum */}
            <path d="M120 74 L120 130" />
            <path d="M78 82 Q98 76 120 78 Q142 76 162 82" />
            {/* Pelvis axis */}
            <path d="M84 220 Q120 232 156 220" />
            {/* Patellae */}
            <ellipse cx="97" cy="336" rx="7" ry="8" />
            <ellipse cx="143" cy="336" rx="7" ry="8" />
            {/* Center midline */}
            <path d="M120 130 L120 238" strokeOpacity="0.45" />
          </g>
        )}

        {/* ===== UPPER TRAPEZIUS (front collar ridge) ===== */}
        {renderShape('f-trap-r', 'trapezius_upper', 'Right', 'M107 62 L85 76 L104 78 L112 67 Z')}
        {renderShape('f-trap-l', 'trapezius_upper', 'Left', 'M133 62 L155 76 L136 78 L128 67 Z')}

        {/* ===== PECTORALIS MAJOR (3 anatomical heads) ===== */}
        {/* Clavicular (Upper) */}
        {renderShape('f-pec-u-r', 'pectoralis_major_clavicular', 'Right', 'M84 84 Q101 79 118 87 L118 98 L81 95 Q81 88 84 84 Z')}
        {renderShape('f-pec-u-l', 'pectoralis_major_clavicular', 'Left', 'M156 84 Q139 79 122 87 L122 98 L159 95 Q159 88 156 84 Z')}
        {/* Sternal (Mid) */}
        {renderShape('f-pec-m-r', 'pectoralis_major_sternal', 'Right', 'M79 97 L118 99 L118 118 L83 117 Q77 107 79 97 Z')}
        {renderShape('f-pec-m-l', 'pectoralis_major_sternal', 'Left', 'M161 97 L122 99 L122 118 L157 117 Q163 107 161 97 Z')}
        {/* Costal (Lower) */}
        {renderShape('f-pec-l-r', 'pectoralis_major_costal', 'Right', 'M84 119 L117 120 L116 129 Q98 132 85 126 Z')}
        {renderShape('f-pec-l-l', 'pectoralis_major_costal', 'Left', 'M156 119 L123 120 L124 129 Q142 132 155 126 Z')}

        {/* ===== ANTERIOR & LATERAL DELTOIDS ===== */}
        {renderShape('f-adelt-r', 'anterior_deltoid', 'Right', 'M80 82 Q66 86 64 106 L74 115 Q82 103 82 88 Z')}
        {renderShape('f-adelt-l', 'anterior_deltoid', 'Left', 'M160 82 Q174 86 176 106 L166 115 Q158 103 158 88 Z')}
        {renderShape('f-ldelt-r', 'lateral_deltoid', 'Right', 'M64 87 Q53 96 54 117 L63 121 Q66 105 64 87 Z')}
        {renderShape('f-ldelt-l', 'lateral_deltoid', 'Left', 'M176 87 Q187 96 186 117 L177 121 Q174 105 176 87 Z')}

        {/* ===== BICEPS BRACHII (anterior belly) ===== */}
        {renderShape('f-bic-r', 'biceps_brachii', 'Right', 'M62 120 Q56 138 56 158 L66 160 Q73 142 74 122 Z')}
        {renderShape('f-bic-l', 'biceps_brachii', 'Left', 'M178 120 Q184 138 184 158 L174 160 Q167 142 166 122 Z')}

        {/* ===== BRACHIALIS (deep outer-lower elbow flexor flanking biceps) ===== */}
        {renderShape('f-brac-r', 'brachialis', 'Right', 'M54 128 Q47 143 46 163 L55 165 Q57 148 59 132 Z')}
        {renderShape('f-brac-l', 'brachialis', 'Left', 'M186 128 Q193 143 194 163 L185 165 Q183 148 181 132 Z')}

        {/* ===== BRACHIORADIALIS (distinct thumb-side upper-outer forearm ridge) ===== */}
        {renderShape('f-brad-r', 'brachioradialis', 'Right', 'M46 164 Q38 180 35 203 L42 203 Q48 185 54 168 Z')}
        {renderShape('f-brad-l', 'brachioradialis', 'Left', 'M194 164 Q202 180 205 203 L198 203 Q192 185 186 168 Z')}

        {/* ===== WRIST FLEXORS (inner anterior forearm) ===== */}
        {renderShape('f-wflex-r', 'wrist_flexors', 'Right', 'M55 167 Q49 186 43 207 L51 208 Q59 188 63 166 Z')}
        {renderShape('f-wflex-l', 'wrist_flexors', 'Left', 'M185 167 Q191 186 197 207 L189 208 Q181 188 177 166 Z')}

        {/* ===== RECTUS ABDOMINIS ===== */}
        {renderShape('f-abs-r1', 'rectus_abdominis', 'Right', 'M105 135 L118 135 L118 153 L105 153 Q104 144 105 135 Z')}
        {renderShape('f-abs-l1', 'rectus_abdominis', 'Left', 'M122 135 L135 135 Q136 144 135 153 L122 153 Z')}
        {renderShape('f-abs-r2', 'rectus_abdominis', 'Right', 'M105 156 L118 156 L118 174 L105 174 Z')}
        {renderShape('f-abs-l2', 'rectus_abdominis', 'Left', 'M122 156 L135 156 L135 174 L122 174 Z')}
        {renderShape('f-abs-r3', 'rectus_abdominis', 'Right', 'M105 177 L118 177 L118 196 L105 196 Z')}
        {renderShape('f-abs-l3', 'rectus_abdominis', 'Left', 'M122 177 L135 177 L135 196 L122 196 Z')}
        {renderShape('f-abs-r4', 'rectus_abdominis', 'Right', 'M106 199 L118 199 L118 228 Q109 221 106 199 Z')}
        {renderShape('f-abs-l4', 'rectus_abdominis', 'Left', 'M122 199 L134 199 Q131 221 122 228 Z')}

        {/* ===== OBLIQUES ===== */}
        {renderShape('f-obl-r', 'obliques', 'Right', 'M84 134 L102 136 L102 212 L88 210 Q80 174 84 134 Z')}
        {renderShape('f-obl-l', 'obliques', 'Left', 'M156 134 L138 136 L138 212 L152 210 Q160 174 156 134 Z')}

        {/* ===== QUADRICEPS (Rectus Femoris + Vastus Lateralis + Vastus Medialis) ===== */}
        {renderShape('f-quad-vl-r', 'quadriceps', 'Right', 'M81 240 Q74 276 80 318 L90 326 Q94 282 91 242 Z')}
        {renderShape('f-quad-rf-r', 'quadriceps', 'Right', 'M93 242 L105 248 L102 325 L92 326 Q94 280 93 242 Z')}
        {renderShape('f-quad-vm-r', 'quadriceps', 'Right', 'M107 272 L113 276 L109 324 L103 326 Q105 298 107 272 Z')}
        {renderShape('f-quad-vl-l', 'quadriceps', 'Left', 'M159 240 Q166 276 160 318 L150 326 Q146 282 149 242 Z')}
        {renderShape('f-quad-rf-l', 'quadriceps', 'Left', 'M147 242 L135 248 L138 325 L148 326 Q146 280 147 242 Z')}
        {renderShape('f-quad-vm-l', 'quadriceps', 'Left', 'M133 272 L127 276 L131 324 L137 326 Q135 298 133 272 Z')}

        {/* ===== HIP ADDUCTORS (inner thigh) ===== */}
        {renderShape('f-add-r', 'adductors', 'Right', 'M107 244 L118 250 L114 286 L107 274 Z')}
        {renderShape('f-add-l', 'adductors', 'Left', 'M133 244 L122 250 L126 286 L133 274 Z')}

        {/* ===== TIBIALIS ANTERIOR (anterior shin) ===== */}
        {renderShape('f-tib-r', 'tibialis_anterior', 'Right', 'M86 350 L95 350 L93 402 L86 402 Q83 376 86 350 Z')}
        {renderShape('f-tib-l', 'tibialis_anterior', 'Left', 'M154 350 L145 350 L147 402 L154 402 Q157 376 154 350 Z')}

        {/* ===== GASTROCNEMIUS (inner flare visible from front) ===== */}
        {renderShape('f-gas-r', 'gastrocnemius', 'Right', 'M98 352 Q106 368 102 390 L96 390 Q95 370 98 352 Z')}
        {renderShape('f-gas-l', 'gastrocnemius', 'Left', 'M142 352 Q134 368 138 390 L144 390 Q145 370 142 352 Z')}
      </svg>
    </div>
  );

  /* --------------------------------------------------------------------------
   * BACK (POSTERIOR) VIEW — Anatomical position (viewer left = body Left)
   * -------------------------------------------------------------------------- */
  const renderBackView = () => (
    <div className="flex flex-col items-center">
      <div className="flex items-center justify-between w-full max-w-[230px] mb-1.5 px-1">
        <span className="text-[10px] font-bold text-[#949BA6]">L</span>
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#5A6270] dark:text-[#949BA6]">
          Back (Posterior)
        </span>
        <span className="text-[10px] font-bold text-[#949BA6]">R</span>
      </div>
      <svg
        key={`back-${exercise.id}`}
        viewBox="0 0 240 450"
        className={`w-full h-auto select-none ${compact ? 'max-w-[195px]' : 'max-w-[235px]'}`}
        aria-label={`Back isolated muscle view for ${exercise.name}`}
      >
        {/* Neutral posterior human body contour */}
        <g
          className="text-slate-300 dark:text-slate-700"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinejoin="round"
        >
          <path d="M120 10 C108 10 101 20 101 33 C101 46 108 55 120 55 C132 55 139 46 139 33 C139 20 132 10 120 10 Z" />
          <path d="M109 53 L107 67 L133 67 L131 53 Z" />
          <path d="M107 67 Q94 70 78 78 Q63 83 56 97 L46 130 L34 176 L26 218 L21 232 Q22 239 29 239 L37 224 L42 206 L53 173 L66 135 L73 118 L79 144 Q82 174 79 202 L77 224 Q73 252 75 282 L81 318 L83 346 Q78 372 82 400 L80 422 L76 434 Q82 439 95 436 L101 424 L102 396 L107 352 L111 316 L116 258 Q118 250 120 250 Q122 250 124 258 L129 316 L133 352 L138 396 L139 424 L145 436 Q158 439 164 434 L160 422 L158 400 Q162 372 157 346 L159 318 L165 282 Q167 252 163 224 L161 202 Q158 174 161 144 L167 118 L174 135 L187 173 L198 206 L203 224 L211 239 Q218 239 219 232 L214 218 L206 176 L194 130 L184 97 Q177 83 162 78 Q146 70 133 67 Z" />
        </g>

        {/* Optional minimal skeletal landmarks — OFF by default */}
        {showBoneLandmarks && (
          <g
            fill="none"
            stroke="currentColor"
            className="text-slate-400/70 dark:text-slate-500/70 pointer-events-none"
            strokeWidth="1"
            strokeDasharray="3 2.5"
          >
            {/* Spine midline */}
            <path d="M120 64 L120 226" />
            {/* Scapular ridges */}
            <path d="M84 96 L106 102 L98 128 Z" />
            <path d="M156 96 L134 102 L142 128 Z" />
            {/* Achilles tendons */}
            <path d="M92 396 L91 428" />
            <path d="M148 396 L149 428" />
          </g>
        )}

        {/* ===== TRAPEZIUS (Upper vs Mid/Lower) ===== */}
        {renderShape('b-trapu-l', 'trapezius_upper', 'Left', 'M108 60 L82 77 L107 82 L118 68 Z')}
        {renderShape('b-trapu-r', 'trapezius_upper', 'Right', 'M132 60 L158 77 L133 82 L122 68 Z')}
        {renderShape('b-trapm-l', 'trapezius_mid_lower', 'Left', 'M107 84 L96 98 L119 138 L119 84 Z')}
        {renderShape('b-trapm-r', 'trapezius_mid_lower', 'Right', 'M133 84 L144 98 L121 138 L121 84 Z')}

        {/* ===== RHOMBOIDS (between scapulae & spine) ===== */}
        {renderShape('b-rhom-l', 'rhomboids', 'Left', 'M89 96 L108 92 L112 118 L92 120 Z')}
        {renderShape('b-rhom-r', 'rhomboids', 'Right', 'M151 96 L132 92 L128 118 L148 120 Z')}

        {/* ===== TERES MAJOR (supporting upper-lat pull muscle) ===== */}
        {renderShape('b-ter-l', 'teres_major', 'Left', 'M76 108 L92 112 L94 128 L78 126 Z')}
        {renderShape('b-ter-r', 'teres_major', 'Right', 'M164 108 L148 112 L146 128 L162 126 Z')}

        {/* ===== REAR & LATERAL DELTOIDS ===== */}
        {renderShape('b-rdelt-l', 'posterior_deltoid', 'Left', 'M79 81 Q65 86 63 106 L74 114 Q82 101 82 88 Z')}
        {renderShape('b-rdelt-r', 'posterior_deltoid', 'Right', 'M161 81 Q175 86 177 106 L166 114 Q158 101 158 88 Z')}
        {renderShape('b-ldelt-l', 'lateral_deltoid', 'Left', 'M63 87 Q52 96 54 117 L62 119 Q64 103 63 87 Z')}
        {renderShape('b-ldelt-r', 'lateral_deltoid', 'Right', 'M177 87 Q188 96 186 117 L178 119 Q176 103 177 87 Z')}

        {/* ===== TRICEPS BRACHII (posterior arm horseshoe) ===== */}
        {renderShape('b-tri-l', 'triceps_brachii', 'Left', 'M61 119 Q50 138 50 165 L63 167 Q71 144 73 121 Z')}
        {renderShape('b-tri-r', 'triceps_brachii', 'Right', 'M179 119 Q190 138 190 165 L177 167 Q169 144 167 121 Z')}

        {/* ===== BRACHIORADIALIS (upper-outer forearm) ===== */}
        {renderShape('b-brad-l', 'brachioradialis', 'Left', 'M48 166 Q39 182 36 203 L44 203 Q49 186 55 170 Z')}
        {renderShape('b-brad-r', 'brachioradialis', 'Right', 'M192 166 Q201 182 204 203 L196 203 Q191 186 185 170 Z')}

        {/* ===== WRIST EXTENSORS (posterior forearm) ===== */}
        {renderShape('b-wext-l', 'wrist_extensors', 'Left', 'M56 170 Q49 188 44 208 L52 209 Q60 189 63 169 Z')}
        {renderShape('b-wext-r', 'wrist_extensors', 'Right', 'M184 170 Q191 188 196 208 L188 209 Q180 189 177 169 Z')}

        {/* ===== LATISSIMUS DORSI (broad V-taper wings) ===== */}
        {renderShape('b-lat-l', 'latissimus_dorsi', 'Left', 'M78 128 L96 128 L113 154 L103 196 L84 188 Q76 158 78 128 Z')}
        {renderShape('b-lat-r', 'latissimus_dorsi', 'Right', 'M162 128 L144 128 L127 154 L137 196 L156 188 Q164 158 162 128 Z')}

        {/* ===== ERECTOR SPINAE (vertical spinal columns) ===== */}
        {renderShape('b-erec-l', 'erector_spinae', 'Left', 'M105 148 L118 140 L118 208 L100 206 Z')}
        {renderShape('b-erec-r', 'erector_spinae', 'Right', 'M135 148 L122 140 L122 208 L140 206 Z')}

        {/* ===== GLUTEUS MEDIUS (upper-outer hip shelf) ===== */}
        {renderShape('b-gmed-l', 'gluteus_medius', 'Left', 'M82 204 Q96 198 108 208 L100 218 L79 219 Z')}
        {renderShape('b-gmed-r', 'gluteus_medius', 'Right', 'M158 204 Q144 198 132 208 L140 218 L161 219 Z')}

        {/* ===== GLUTEUS MAXIMUS ===== */}
        {renderShape('b-gmax-l', 'gluteus_maximus', 'Left', 'M80 220 L108 214 Q118 228 117 254 Q94 260 79 240 Z')}
        {renderShape('b-gmax-r', 'gluteus_maximus', 'Right', 'M160 220 L132 214 Q122 228 123 254 Q146 260 161 240 Z')}

        {/* ===== HIP ADDUCTORS (inner upper thigh) ===== */}
        {renderShape('b-add-l', 'adductors', 'Left', 'M107 258 L118 256 L115 292 L107 288 Z')}
        {renderShape('b-add-r', 'adductors', 'Right', 'M133 258 L122 256 L125 292 L133 288 Z')}

        {/* ===== HAMSTRINGS ===== */}
        {renderShape('b-ham-l', 'hamstrings', 'Left', 'M80 256 L106 258 L105 326 L84 326 Q75 292 80 256 Z')}
        {renderShape('b-ham-r', 'hamstrings', 'Right', 'M160 256 L134 258 L135 326 L156 326 Q165 292 160 256 Z')}

        {/* ===== GASTROCNEMIUS (distinct upper two-headed calf) ===== */}
        {renderShape('b-gas-ll', 'gastrocnemius', 'Left', 'M83 346 Q77 368 85 384 L92 382 L92 346 Z')}
        {renderShape('b-gas-lm', 'gastrocnemius', 'Left', 'M94 346 L94 382 L102 384 Q109 366 102 346 Z')}
        {renderShape('b-gas-rl', 'gastrocnemius', 'Right', 'M157 346 Q163 368 155 384 L148 382 L148 346 Z')}
        {renderShape('b-gas-rm', 'gastrocnemius', 'Right', 'M146 346 L146 382 L138 384 Q131 366 138 346 Z')}

        {/* ===== SOLEUS (distinct deeper/lower calf below & flanking gastrocnemius) ===== */}
        {renderShape('b-sol-l', 'soleus', 'Left', 'M82 380 Q80 398 86 414 L98 414 Q104 398 102 382 L92 388 Z')}
        {renderShape('b-sol-r', 'soleus', 'Right', 'M158 380 Q160 398 154 414 L142 414 Q136 398 138 382 L148 388 Z')}
      </svg>
    </div>
  );

  /* --------------------------------------------------------------------------
   * SIDE (LATERAL PROFILE) VIEW — Facing right (shows Right side anatomy)
   * Ideal for Brachialis, Brachioradialis, Biceps vs Triceps, Gastroc vs Soleus
   * -------------------------------------------------------------------------- */
  const renderSideView = () => (
    <div className="flex flex-col items-center">
      <div className="flex items-center justify-between w-full max-w-[210px] mb-1.5 px-1">
        <span className="text-[10px] font-bold text-[#949BA6]">Post.</span>
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#5A6270] dark:text-[#949BA6]">
          Side (Lateral R)
        </span>
        <span className="text-[10px] font-bold text-[#949BA6]">Ant.</span>
      </div>
      <svg
        key={`side-${exercise.id}`}
        viewBox="0 0 180 450"
        className={`w-full h-auto select-none ${compact ? 'max-w-[155px]' : 'max-w-[185px]'}`}
        aria-label={`Side isolated muscle view for ${exercise.name}`}
      >
        {/* Clean lateral human body contour facing right */}
        <g
          className="text-slate-300 dark:text-slate-700"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinejoin="round"
        >
          {/* Head facing right */}
          <path d="M88 12 C73 12 66 23 67 36 C68 48 75 55 83 56 L84 68 L100 68 L99 54 Q108 52 108 42 Q112 39 109 34 Q110 21 100 15 Q94 12 88 12 Z" />
          {/* Torso, hip & leg profile */}
          <path d="M84 68 Q68 78 65 104 Q64 136 68 172 Q70 198 62 222 Q58 242 66 266 Q70 296 76 326 Q73 360 72 392 L72 422 Q68 432 76 437 L116 437 Q122 430 112 424 Q96 420 96 402 Q100 374 102 346 Q104 334 102 322 Q110 290 110 256 Q108 228 106 208 Q112 182 110 154 Q118 128 118 102 Q116 82 100 68 Z" />
          {/* Lateral arm contour */}
          <path d="M86 84 Q78 88 77 110 L76 160 L82 206 L86 226 Q92 232 96 224 L98 202 L97 158 L98 110 Q98 88 86 84 Z" fill="currentColor" fillOpacity="0.1" />
        </g>

        {showBoneLandmarks && (
          <g
            fill="none"
            stroke="currentColor"
            className="text-slate-400/70 dark:text-slate-500/70 pointer-events-none"
            strokeWidth="1"
            strokeDasharray="3 2.5"
          >
            <path d="M88 68 Q72 135 80 218 L92 332 L85 426" />
            <circle cx="96" cy="336" r="6" />
          </g>
        )}

        {/* ===== UPPER TRAP & CHEST ===== */}
        {renderShape('s-trapu', 'trapezius_upper', 'Lateral (Right)', 'M78 65 L69 81 L86 82 L88 68 Z')}
        {renderShape('s-pecu', 'pectoralis_major_clavicular', 'Lateral (Right)', 'M100 80 L114 87 L112 100 L98 94 Z')}
        {renderShape('s-pecm', 'pectoralis_major_sternal', 'Lateral (Right)', 'M99 95 L116 102 L114 124 L98 118 Z')}

        {/* ===== LATS & TERES ===== */}
        {renderShape('s-ter', 'teres_major', 'Lateral (Right)', 'M68 108 L80 112 L78 128 L66 124 Z')}
        {renderShape('s-lat', 'latissimus_dorsi', 'Lateral (Right)', 'M68 126 L80 130 L80 184 L68 176 Q64 150 68 126 Z')}

        {/* ===== DELTOID 3 HEADS ===== */}
        {renderShape('s-rdelt', 'posterior_deltoid', 'Lateral (Right)', 'M78 83 Q67 90 68 112 L78 116 L82 88 Z')}
        {renderShape('s-ldelt', 'lateral_deltoid', 'Lateral (Right)', 'M83 84 L95 86 L97 118 L79 116 Z')}
        {renderShape('s-adelt', 'anterior_deltoid', 'Lateral (Right)', 'M95 85 Q107 90 106 112 L98 116 Z')}

        {/* ===== TRICEPS / BRACHIALIS / BICEPS (clean lateral separation!) ===== */}
        {renderShape('s-tri', 'triceps_brachii', 'Lateral (Right)', 'M77 118 Q71 138 73 162 L83 162 L84 119 Z')}
        {renderShape('s-brac', 'brachialis', 'Lateral (Right)', 'M84 134 L91 136 L91 164 L84 162 Z')}
        {renderShape('s-bic', 'biceps_brachii', 'Lateral (Right)', 'M90 119 Q101 136 99 156 L91 160 L90 134 Z')}

        {/* ===== FOREARM: WRIST EXTENSORS vs BRACHIORADIALIS ===== */}
        {renderShape('s-wext', 'wrist_extensors', 'Lateral (Right)', 'M75 166 L84 168 L86 206 L79 206 Z')}
        {renderShape('s-brad', 'brachioradialis', 'Lateral (Right)', 'M86 162 Q98 172 98 198 L87 200 L85 168 Z')}

        {/* ===== CORE ===== */}
        {renderShape('s-obl', 'obliques', 'Lateral (Right)', 'M78 136 L98 140 L98 206 L78 202 Z')}
        {renderShape('s-abs', 'rectus_abdominis', 'Lateral (Right)', 'M100 134 L110 140 L108 206 L99 206 Z')}

        {/* ===== GLUTES ===== */}
        {renderShape('s-gmed', 'gluteus_medius', 'Lateral (Right)', 'M68 202 L92 204 L88 220 L65 218 Z')}
        {renderShape('s-gmax', 'gluteus_maximus', 'Lateral (Right)', 'M62 220 L88 222 Q86 248 68 258 Q56 242 62 220 Z')}

        {/* ===== THIGH: QUADRICEPS vs HAMSTRINGS ===== */}
        {renderShape('s-ham', 'hamstrings', 'Lateral (Right)', 'M68 258 L84 260 L86 328 L76 326 Q66 294 68 258 Z')}
        {renderShape('s-quad', 'quadriceps', 'Lateral (Right)', 'M85 238 L104 242 Q112 280 104 326 L87 328 Z')}

        {/* ===== LOWER LEG: GASTROCNEMIUS, SOLEUS, TIBIALIS ANTERIOR ===== */}
        {renderShape('s-gas', 'gastrocnemius', 'Lateral (Right)', 'M75 344 Q64 366 74 388 L85 384 L85 346 Z')}
        {renderShape('s-sol', 'soleus', 'Lateral (Right)', 'M73 386 Q72 404 78 418 L89 418 Q89 400 86 382 Z')}
        {renderShape('s-tib', 'tibialis_anterior', 'Lateral (Right)', 'M92 346 L101 350 L97 408 L90 406 Z')}
      </svg>
    </div>
  );

  const renderGroupList = (role: MuscleRole, ids: IsolatedMuscleId[]) => {
    if (ids.length === 0) return null;
    const palette = ROLE_COLORS[role];
    return (
      <div className="space-y-1.5">
        <p className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 text-[#5A6270] dark:text-[#949BA6]">
          <span className={`w-2.5 h-2.5 rounded-full ${palette.dotClass}`} />
          {palette.label} ({ids.length})
        </p>
        <div className="flex flex-wrap gap-1.5">
          {ids.map((id) => {
            const spec = ISOLATED_MUSCLE_CATALOG[id];
            const isSel = selected?.id === id;
            return (
              <button
                key={id}
                onClick={() =>
                  setSelected((prev) =>
                    prev?.id === id ? null : { id, side: view === 'side' ? 'Lateral (Right)' : 'Right' }
                  )
                }
                className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                  isSel
                    ? 'bg-[#111318] dark:bg-white text-white dark:text-[#111318] border-transparent'
                    : palette.badgeClass
                }`}
              >
                {spec.name}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const selectedSpec = selected ? ISOLATED_MUSCLE_CATALOG[selected.id] : null;
  const selectedRole = selected ? profile.roleById[selected.id] : undefined;

  return (
    <div
      key={`viz-${exercise.id}`}
      className="rounded-2xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-4 space-y-4"
    >
      {/* Top toolbar: View switcher & display toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
            Isolated Muscle Display · {activeMuscleCount} active
          </p>
          <p className="text-xs font-bold text-[#111318] dark:text-white">
            {exercise.name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex p-0.5 rounded-lg bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36]">
            {(
              [
                { id: 'front', label: 'Front' },
                { id: 'back', label: 'Back' },
                { id: 'side', label: 'Side' },
                { id: 'front_back', label: 'Dual' },
              ] as { id: VisualizerView; label: string }[]
            ).map((v) => (
              <button
                key={v.id}
                onClick={() => setView(v.id)}
                className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-semibold transition-colors ${
                  view === v.id
                    ? 'bg-orange-600 text-white'
                    : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main isolated anatomical canvas */}
      <div
        className={`rounded-xl bg-white dark:bg-[#111419] border border-[#E2E5EA] dark:border-[#222730] p-3 sm:p-4 grid gap-4 items-center justify-items-center ${
          view === 'front_back' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {(view === 'front' || view === 'front_back') && renderFrontView()}
        {(view === 'back' || view === 'front_back') && renderBackView()}
        {view === 'side' && renderSideView()}
      </div>

      {/* ALWAYS-VISIBLE 3-Category Legend + subtle isolation toggles */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#111318] dark:text-[#E5E9F0]">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-orange-600" />
            Primary ({profile.primary.length})
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-amber-500" />
            Secondary ({profile.secondary.length})
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-sky-600" />
            Stabilizing ({profile.stabilizing.length})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          <button
            type="button"
            onClick={() => setShowNeutralContext((v) => !v)}
            className="min-h-[28px] px-2 rounded-md border border-[#E2E5EA] dark:border-[#262C36] bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white flex items-center gap-1 font-semibold"
          >
            {showNeutralContext ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            {showNeutralContext ? 'Hide unrelated' : 'Neutral outlines'}
          </button>
          <button
            type="button"
            onClick={() => setShowBoneLandmarks((v) => !v)}
            className="min-h-[28px] px-2 rounded-md border border-[#E2E5EA] dark:border-[#262C36] bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white font-semibold"
          >
            {showBoneLandmarks ? 'Hide landmarks' : 'Bone landmarks'}
          </button>
        </div>
      </div>

      {/* Selected Muscle Tap-to-Inspect Card */}
      {selected && selectedSpec && selectedRole ? (
        <div className="rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#5A6270] dark:text-[#949BA6]">
                {selectedSpec.scientificName} · {selected.side}
              </p>
              <h4 className="font-bold text-sm text-[#111318] dark:text-white">
                {selectedSpec.name}
              </h4>
            </div>
            <div className="flex items-center gap-1.5">
              {(() => {
                const rec =
                  recoveryByMuscle?.[selectedSpec.name] ||
                  recoveryByMuscle?.[selectedSpec.region] ||
                  recoveryByMuscle?.[exercise.primaryMuscle];
                if (!rec) return null;
                const tone =
                  rec.score >= 80
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                    : rec.score >= 55
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
                    : 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/35';
                return (
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded border font-mono-num ${tone}`}>
                    {rec.label} · {rec.score}%
                  </span>
                );
              })()}
              <span
                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${ROLE_COLORS[selectedRole].badgeClass}`}
              >
                {ROLE_COLORS[selectedRole].label}
              </span>
            </div>
          </div>
          <p className="text-[#5A6270] dark:text-[#C5CBD6] leading-relaxed">
            {profile.roleNotes[selected.id] || selectedSpec.functionText}
          </p>
          <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
            <strong className="text-[#111318] dark:text-white">Joint action:</strong>{' '}
            {selectedSpec.jointAction}
          </p>
        </div>
      ) : (
        <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-orange-500 shrink-0" />
          Only muscles trained by <strong className="text-[#111318] dark:text-white">{exercise.name}</strong> are shown. Tap any highlighted muscle or pill below to inspect its name and function.
        </p>
      )}

      {/* Categorized Interactive Muscle Pills (accessible fallback for small touch targets) */}
      <div className="space-y-2.5 pt-2 border-t border-[#E2E5EA] dark:border-[#262C36]">
        {renderGroupList('primary', profile.primary)}
        {renderGroupList('secondary', profile.secondary)}
        {renderGroupList('stabilizing', profile.stabilizing)}
      </div>
    </div>
  );
}
