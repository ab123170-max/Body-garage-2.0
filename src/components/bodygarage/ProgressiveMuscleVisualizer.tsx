import { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Info,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Exercise } from '../../types/fitness';
import {
  ISOLATED_MUSCLE_CATALOG,
  IsolatedMuscleId,
  MuscleRole,
  getIsolatedExerciseMuscles,
} from '../../engines/isolatedMuscleData';
import {
  ILLUSTRATIVE_PROJECTION_DISCLOSURE,
  MUSCLE_EXTENDED_META,
  PROGRESSION_STAGES,
  ProgressionStageId,
  ProgressionStageMeta,
  TimelineStageSnapshot,
} from '../../engines/exerciseMuscleEngine';

export type AnatomyAngle = 'front' | 'side' | 'back';

interface AnatomyPathDef {
  key: string;
  id: IsolatedMuscleId;
  side: 'L' | 'R' | 'Lat';
  d: string;
}

const FRONT_PATHS: AnatomyPathDef[] = [
  { key: 'ft-r', id: 'trapezius_upper', side: 'R', d: 'M107 62 L85 76 L104 78 L112 67 Z' },
  { key: 'ft-l', id: 'trapezius_upper', side: 'L', d: 'M133 62 L155 76 L136 78 L128 67 Z' },
  { key: 'fpu-r', id: 'pectoralis_major_clavicular', side: 'R', d: 'M84 84 Q101 79 118 87 L118 98 L81 95 Q81 88 84 84 Z' },
  { key: 'fpu-l', id: 'pectoralis_major_clavicular', side: 'L', d: 'M156 84 Q139 79 122 87 L122 98 L159 95 Q159 88 156 84 Z' },
  { key: 'fpm-r', id: 'pectoralis_major_sternal', side: 'R', d: 'M79 97 L118 99 L118 118 L83 117 Q77 107 79 97 Z' },
  { key: 'fpm-l', id: 'pectoralis_major_sternal', side: 'L', d: 'M161 97 L122 99 L122 118 L157 117 Q163 107 161 97 Z' },
  { key: 'fpl-r', id: 'pectoralis_major_costal', side: 'R', d: 'M84 119 L117 120 L116 129 Q98 132 85 126 Z' },
  { key: 'fpl-l', id: 'pectoralis_major_costal', side: 'L', d: 'M156 119 L123 120 L124 129 Q142 132 155 126 Z' },
  { key: 'fad-r', id: 'anterior_deltoid', side: 'R', d: 'M80 82 Q66 86 64 106 L74 115 Q82 103 82 88 Z' },
  { key: 'fad-l', id: 'anterior_deltoid', side: 'L', d: 'M160 82 Q174 86 176 106 L166 115 Q158 103 158 88 Z' },
  { key: 'fld-r', id: 'lateral_deltoid', side: 'R', d: 'M64 87 Q53 96 54 117 L63 121 Q66 105 64 87 Z' },
  { key: 'fld-l', id: 'lateral_deltoid', side: 'L', d: 'M176 87 Q187 96 186 117 L177 121 Q174 105 176 87 Z' },
  { key: 'fbic-r', id: 'biceps_brachii', side: 'R', d: 'M62 120 Q56 138 56 158 L66 160 Q73 142 74 122 Z' },
  { key: 'fbic-l', id: 'biceps_brachii', side: 'L', d: 'M178 120 Q184 138 184 158 L174 160 Q167 142 166 122 Z' },
  { key: 'fbr-r', id: 'brachialis', side: 'R', d: 'M54 128 Q47 143 46 163 L55 165 Q57 148 59 132 Z' },
  { key: 'fbr-l', id: 'brachialis', side: 'L', d: 'M186 128 Q193 143 194 163 L185 165 Q183 148 181 132 Z' },
  { key: 'fbrd-r', id: 'brachioradialis', side: 'R', d: 'M46 164 Q38 180 35 203 L42 203 Q48 185 54 168 Z' },
  { key: 'fbrd-l', id: 'brachioradialis', side: 'L', d: 'M194 164 Q202 180 205 203 L198 203 Q192 185 186 168 Z' },
  { key: 'fwf-r', id: 'wrist_flexors', side: 'R', d: 'M55 167 Q49 186 43 207 L51 208 Q59 188 63 166 Z' },
  { key: 'fwf-l', id: 'wrist_flexors', side: 'L', d: 'M185 167 Q191 186 197 207 L189 208 Q181 188 177 166 Z' },
  { key: 'fa-r1', id: 'rectus_abdominis', side: 'R', d: 'M105 135 L118 135 L118 153 L105 153 Q104 144 105 135 Z' },
  { key: 'fa-l1', id: 'rectus_abdominis', side: 'L', d: 'M122 135 L135 135 Q136 144 135 153 L122 153 Z' },
  { key: 'fa-r2', id: 'rectus_abdominis', side: 'R', d: 'M105 156 L118 156 L118 174 L105 174 Z' },
  { key: 'fa-l2', id: 'rectus_abdominis', side: 'L', d: 'M122 156 L135 156 L135 174 L122 174 Z' },
  { key: 'fa-r3', id: 'rectus_abdominis', side: 'R', d: 'M105 177 L118 177 L118 196 L105 196 Z' },
  { key: 'fa-l3', id: 'rectus_abdominis', side: 'L', d: 'M122 177 L135 177 L135 196 L122 196 Z' },
  { key: 'fa-r4', id: 'rectus_abdominis', side: 'R', d: 'M106 199 L118 199 L118 228 Q109 221 106 199 Z' },
  { key: 'fa-l4', id: 'rectus_abdominis', side: 'L', d: 'M122 199 L134 199 Q131 221 122 228 Z' },
  { key: 'fo-r', id: 'obliques', side: 'R', d: 'M84 134 L102 136 L102 212 L88 210 Q80 174 84 134 Z' },
  { key: 'fo-l', id: 'obliques', side: 'L', d: 'M156 134 L138 136 L138 212 L152 210 Q160 174 156 134 Z' },
  { key: 'fq1-r', id: 'quadriceps', side: 'R', d: 'M81 240 Q74 276 80 318 L90 326 Q94 282 91 242 Z' },
  { key: 'fq2-r', id: 'quadriceps', side: 'R', d: 'M93 242 L105 248 L102 325 L92 326 Q94 280 93 242 Z' },
  { key: 'fq3-r', id: 'quadriceps', side: 'R', d: 'M107 272 L113 276 L109 324 L103 326 Q105 298 107 272 Z' },
  { key: 'fq1-l', id: 'quadriceps', side: 'L', d: 'M159 240 Q166 276 160 318 L150 326 Q146 282 149 242 Z' },
  { key: 'fq2-l', id: 'quadriceps', side: 'L', d: 'M147 242 L135 248 L138 325 L148 326 Q146 280 147 242 Z' },
  { key: 'fq3-l', id: 'quadriceps', side: 'L', d: 'M133 272 L127 276 L131 324 L137 326 Q135 298 133 272 Z' },
  { key: 'fadx-r', id: 'adductors', side: 'R', d: 'M107 244 L118 250 L114 286 L107 274 Z' },
  { key: 'fadx-l', id: 'adductors', side: 'L', d: 'M133 244 L122 250 L126 286 L133 274 Z' },
  { key: 'ftib-r', id: 'tibialis_anterior', side: 'R', d: 'M86 350 L95 350 L93 402 L86 402 Q83 376 86 350 Z' },
  { key: 'ftib-l', id: 'tibialis_anterior', side: 'L', d: 'M154 350 L145 350 L147 402 L154 402 Q157 376 154 350 Z' },
  { key: 'fgas-r', id: 'gastrocnemius', side: 'R', d: 'M98 352 Q106 368 102 390 L96 390 Q95 370 98 352 Z' },
  { key: 'fgas-l', id: 'gastrocnemius', side: 'L', d: 'M142 352 Q134 368 138 390 L144 390 Q145 370 142 352 Z' },
];

const BACK_PATHS: AnatomyPathDef[] = [
  { key: 'btu-l', id: 'trapezius_upper', side: 'L', d: 'M108 60 L82 77 L107 82 L118 68 Z' },
  { key: 'btu-r', id: 'trapezius_upper', side: 'R', d: 'M132 60 L158 77 L133 82 L122 68 Z' },
  { key: 'btm-l', id: 'trapezius_mid_lower', side: 'L', d: 'M107 84 L96 98 L119 138 L119 84 Z' },
  { key: 'btm-r', id: 'trapezius_mid_lower', side: 'R', d: 'M133 84 L144 98 L121 138 L121 84 Z' },
  { key: 'brh-l', id: 'rhomboids', side: 'L', d: 'M89 96 L108 92 L112 118 L92 120 Z' },
  { key: 'brh-r', id: 'rhomboids', side: 'R', d: 'M151 96 L132 92 L128 118 L148 120 Z' },
  { key: 'bter-l', id: 'teres_major', side: 'L', d: 'M76 108 L92 112 L94 128 L78 126 Z' },
  { key: 'bter-r', id: 'teres_major', side: 'R', d: 'M164 108 L148 112 L146 128 L162 126 Z' },
  { key: 'bpd-l', id: 'posterior_deltoid', side: 'L', d: 'M79 81 Q65 86 63 106 L74 114 Q82 101 82 88 Z' },
  { key: 'bpd-r', id: 'posterior_deltoid', side: 'R', d: 'M161 81 Q175 86 177 106 L166 114 Q158 101 158 88 Z' },
  { key: 'bld-l', id: 'lateral_deltoid', side: 'L', d: 'M63 87 Q52 96 54 117 L62 119 Q64 103 63 87 Z' },
  { key: 'bld-r', id: 'lateral_deltoid', side: 'R', d: 'M177 87 Q188 96 186 117 L178 119 Q176 103 177 87 Z' },
  { key: 'btri-l', id: 'triceps_brachii', side: 'L', d: 'M61 119 Q50 138 50 165 L63 167 Q71 144 73 121 Z' },
  { key: 'btri-r', id: 'triceps_brachii', side: 'R', d: 'M179 119 Q190 138 190 165 L177 167 Q169 144 167 121 Z' },
  { key: 'bbrd-l', id: 'brachioradialis', side: 'L', d: 'M48 166 Q39 182 36 203 L44 203 Q49 186 55 170 Z' },
  { key: 'bbrd-r', id: 'brachioradialis', side: 'R', d: 'M192 166 Q201 182 204 203 L196 203 Q191 186 185 170 Z' },
  { key: 'bwe-l', id: 'wrist_extensors', side: 'L', d: 'M56 170 Q49 188 44 208 L52 209 Q60 189 63 169 Z' },
  { key: 'bwe-r', id: 'wrist_extensors', side: 'R', d: 'M184 170 Q191 188 196 208 L188 209 Q180 189 177 169 Z' },
  { key: 'blat-l', id: 'latissimus_dorsi', side: 'L', d: 'M78 128 L96 128 L113 154 L103 196 L84 188 Q76 158 78 128 Z' },
  { key: 'blat-r', id: 'latissimus_dorsi', side: 'R', d: 'M162 128 L144 128 L127 154 L137 196 L156 188 Q164 158 162 128 Z' },
  { key: 'bere-l', id: 'erector_spinae', side: 'L', d: 'M105 148 L118 140 L118 208 L100 206 Z' },
  { key: 'bere-r', id: 'erector_spinae', side: 'R', d: 'M135 148 L122 140 L122 208 L140 206 Z' },
  { key: 'bgme-l', id: 'gluteus_medius', side: 'L', d: 'M82 204 Q96 198 108 208 L100 218 L79 219 Z' },
  { key: 'bgme-r', id: 'gluteus_medius', side: 'R', d: 'M158 204 Q144 198 132 208 L140 218 L161 219 Z' },
  { key: 'bgma-l', id: 'gluteus_maximus', side: 'L', d: 'M80 220 L108 214 Q118 228 117 254 Q94 260 79 240 Z' },
  { key: 'bgma-r', id: 'gluteus_maximus', side: 'R', d: 'M160 220 L132 214 Q122 228 123 254 Q146 260 161 240 Z' },
  { key: 'badd-l', id: 'adductors', side: 'L', d: 'M107 258 L118 256 L115 292 L107 288 Z' },
  { key: 'badd-r', id: 'adductors', side: 'R', d: 'M133 258 L122 256 L125 292 L133 288 Z' },
  { key: 'bham-l', id: 'hamstrings', side: 'L', d: 'M80 256 L106 258 L105 326 L84 326 Q75 292 80 256 Z' },
  { key: 'bham-r', id: 'hamstrings', side: 'R', d: 'M160 256 L134 258 L135 326 L156 326 Q165 292 160 256 Z' },
  { key: 'bgas-ll', id: 'gastrocnemius', side: 'L', d: 'M83 346 Q77 368 85 384 L92 382 L92 346 Z' },
  { key: 'bgas-lm', id: 'gastrocnemius', side: 'L', d: 'M94 346 L94 382 L102 384 Q109 366 102 346 Z' },
  { key: 'bgas-rl', id: 'gastrocnemius', side: 'R', d: 'M157 346 Q163 368 155 384 L148 382 L148 346 Z' },
  { key: 'bgas-rm', id: 'gastrocnemius', side: 'R', d: 'M146 346 L146 382 L138 384 Q131 366 138 346 Z' },
  { key: 'bsol-l', id: 'soleus', side: 'L', d: 'M82 380 Q80 398 86 414 L98 414 Q104 398 102 382 L92 388 Z' },
  { key: 'bsol-r', id: 'soleus', side: 'R', d: 'M158 380 Q160 398 154 414 L142 414 Q136 398 138 382 L148 388 Z' },
];

const SIDE_PATHS: AnatomyPathDef[] = [
  { key: 'stu', id: 'trapezius_upper', side: 'Lat', d: 'M78 65 L69 81 L86 82 L88 68 Z' },
  { key: 'spu', id: 'pectoralis_major_clavicular', side: 'Lat', d: 'M100 80 L114 87 L112 100 L98 94 Z' },
  { key: 'spm', id: 'pectoralis_major_sternal', side: 'Lat', d: 'M99 95 L116 102 L114 124 L98 118 Z' },
  { key: 'ster', id: 'teres_major', side: 'Lat', d: 'M68 108 L80 112 L78 128 L66 124 Z' },
  { key: 'slat', id: 'latissimus_dorsi', side: 'Lat', d: 'M68 126 L80 130 L80 184 L68 176 Q64 150 68 126 Z' },
  { key: 'spd', id: 'posterior_deltoid', side: 'Lat', d: 'M78 83 Q67 90 68 112 L78 116 L82 88 Z' },
  { key: 'sld', id: 'lateral_deltoid', side: 'Lat', d: 'M83 84 L95 86 L97 118 L79 116 Z' },
  { key: 'sad', id: 'anterior_deltoid', side: 'Lat', d: 'M95 85 Q107 90 106 112 L98 116 Z' },
  { key: 'stri', id: 'triceps_brachii', side: 'Lat', d: 'M77 118 Q71 138 73 162 L83 162 L84 119 Z' },
  { key: 'sbr', id: 'brachialis', side: 'Lat', d: 'M84 134 L91 136 L91 164 L84 162 Z' },
  { key: 'sbic', id: 'biceps_brachii', side: 'Lat', d: 'M90 119 Q101 136 99 156 L91 160 L90 134 Z' },
  { key: 'swe', id: 'wrist_extensors', side: 'Lat', d: 'M75 166 L84 168 L86 206 L79 206 Z' },
  { key: 'sbrd', id: 'brachioradialis', side: 'Lat', d: 'M86 162 Q98 172 98 198 L87 200 L85 168 Z' },
  { key: 'sobl', id: 'obliques', side: 'Lat', d: 'M78 136 L98 140 L98 206 L78 202 Z' },
  { key: 'sabs', id: 'rectus_abdominis', side: 'Lat', d: 'M100 134 L110 140 L108 206 L99 206 Z' },
  { key: 'sgme', id: 'gluteus_medius', side: 'Lat', d: 'M68 202 L92 204 L88 220 L65 218 Z' },
  { key: 'sgma', id: 'gluteus_maximus', side: 'Lat', d: 'M62 220 L88 222 Q86 248 68 258 Q56 242 62 220 Z' },
  { key: 'sham', id: 'hamstrings', side: 'Lat', d: 'M68 258 L84 260 L86 328 L76 326 Q66 294 68 258 Z' },
  { key: 'sq', id: 'quadriceps', side: 'Lat', d: 'M85 238 L104 242 Q112 280 104 326 L87 328 Z' },
  { key: 'sgas', id: 'gastrocnemius', side: 'Lat', d: 'M75 344 Q64 366 74 388 L85 384 L85 346 Z' },
  { key: 'ssol', id: 'soleus', side: 'Lat', d: 'M73 386 Q72 404 78 418 L89 418 Q89 400 86 382 Z' },
  { key: 'stib', id: 'tibialis_anterior', side: 'Lat', d: 'M92 346 L101 350 L97 408 L90 406 Z' },
];

const ROLE_STYLE: Record<MuscleRole, { color: string; glow: string; label: string; badge: string }> = {
  primary: {
    color: '#EA580C',
    glow: '#FDBA74',
    label: 'Primary',
    badge: 'bg-orange-600/20 text-orange-300 border-orange-500/50',
  },
  secondary: {
    color: '#F59E0B',
    glow: '#FEF08A',
    label: 'Secondary',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
  },
  stabilizing: {
    color: '#0EA5E9',
    glow: '#BAE6FD',
    label: 'Stabilizing',
    badge: 'bg-sky-500/20 text-sky-300 border-sky-500/50',
  },
};

function StageAnatomyFigure({
  exercise,
  angle,
  stage,
  selectedMuscleId,
  onSelectMuscle,
  zoom = 1,
  uidPrefix,
}: {
  exercise: Exercise;
  angle: AnatomyAngle;
  stage: ProgressionStageMeta;
  selectedMuscleId: IsolatedMuscleId | null;
  onSelectMuscle: (id: IsolatedMuscleId) => void;
  zoom?: number;
  uidPrefix: string;
}) {
  const profile = useMemo(() => getIsolatedExerciseMuscles(exercise), [exercise]);
  const paths = angle === 'front' ? FRONT_PATHS : angle === 'back' ? BACK_PATHS : SIDE_PATHS;
  const viewBox = angle === 'side' ? '0 0 180 450' : '0 0 240 450';

  const gradPrimaryId = `${uidPrefix}-grad-p`;
  const gradSecondaryId = `${uidPrefix}-grad-s`;
  const gradStabId = `${uidPrefix}-grad-st`;
  const fiberPatternId = `${uidPrefix}-fibers`;

  return (
    <div className="overflow-auto rounded-xl bg-[#0D1016] border border-[#232833] p-2.5 flex items-center justify-center min-h-[250px]">
      <svg
        viewBox={viewBox}
        style={{
          width: `${Math.round((angle === 'side' ? 148 : 190) * zoom)}px`,
          maxWidth: zoom > 1 ? 'none' : '100%',
          height: 'auto',
        }}
        className="select-none transition-all duration-300 shrink-0"
        aria-label={`${exercise.name} ${angle} view at ${stage.label} (${ILLUSTRATIVE_PROJECTION_DISCLOSURE})`}
      >
        <defs>
          <linearGradient id={gradPrimaryId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FB923C" stopOpacity={0.85 + stage.illustrativeFiberOpacity * 0.15} />
            <stop offset="55%" stopColor="#EA580C" />
            <stop offset="100%" stopColor="#9A3412" />
          </linearGradient>
          <linearGradient id={gradSecondaryId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FDE047" stopOpacity="0.9" />
            <stop offset="60%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={gradStabId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.88" />
            <stop offset="60%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#075985" />
          </linearGradient>
          {/* Subtle muscle-fiber striation texture intensifying gently across timeline */}
          <pattern
            id={fiberPatternId}
            width="4"
            height="4"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(28)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="4"
              stroke="#FFFFFF"
              strokeOpacity={stage.illustrativeFiberOpacity * 0.48}
              strokeWidth="0.9"
            />
          </pattern>
        </defs>

        {/* Consistent dark studio rim-lit silhouette */}
        {angle === 'side' ? (
          <g fill="#1F2633" fillOpacity="0.72" stroke="#3B4558" strokeWidth="1.2" strokeLinejoin="round">
            <path d="M88 12 C73 12 66 23 67 36 C68 48 75 55 83 56 L84 68 L100 68 L99 54 Q108 52 108 42 Q112 39 109 34 Q110 21 100 15 Q94 12 88 12 Z" />
            <path d="M84 68 Q68 78 65 104 Q64 136 68 172 Q70 198 62 222 Q58 242 66 266 Q70 296 76 326 Q73 360 72 392 L72 422 Q68 432 76 437 L116 437 Q122 430 112 424 Q96 420 96 402 Q100 374 102 346 Q104 334 102 322 Q110 290 110 256 Q108 228 106 208 Q112 182 110 154 Q118 128 118 102 Q116 82 100 68 Z" />
            <path d="M86 84 Q78 88 77 110 L76 160 L82 206 L86 226 Q92 232 96 224 L98 202 L97 158 L98 110 Q98 88 86 84 Z" fillOpacity="0.58" />
          </g>
        ) : (
          <g fill="#1F2633" fillOpacity="0.72" stroke="#3B4558" strokeWidth="1.2" strokeLinejoin="round">
            <path d="M120 10 C108 10 101 20 101 33 C101 46 108 55 120 55 C132 55 139 46 139 33 C139 20 132 10 120 10 Z" />
            <path d="M109 53 L107 68 L133 68 L131 53 Z" />
            <path d="M107 68 Q94 71 78 78 Q63 83 56 97 L46 130 L34 176 L26 218 L21 232 Q22 239 29 239 L37 224 L42 206 L53 173 L66 135 L73 118 L79 144 Q82 174 79 202 L77 222 Q73 250 75 280 L81 318 L83 346 Q78 372 82 400 L80 422 L75 432 Q80 439 95 436 L101 424 L102 396 L107 352 L111 316 L116 258 Q118 248 120 248 Q122 248 124 258 L129 316 L133 352 L138 396 L139 424 L145 436 Q160 439 165 432 L160 422 L158 400 Q162 372 157 346 L159 318 L165 280 Q167 250 163 222 L161 202 Q158 174 161 144 L167 118 L174 135 L187 173 L198 206 L203 224 L211 239 Q218 239 219 232 L214 218 L206 176 L194 130 L184 97 Q177 83 162 78 Q146 71 133 68 Z" />
          </g>
        )}

        {/* Render ONLY associated muscles — subtle thickness & fiber-definition morph across stages */}
        {paths.map((p) => {
          const role = profile.roleById[p.id];
          if (!role) return null;
          const isSelected = selectedMuscleId === p.id;
          const gradId = role === 'primary' ? gradPrimaryId : role === 'secondary' ? gradSecondaryId : gradStabId;
          const meta = ROLE_STYLE[role];
          // Progressive outline swell illustrates thickness/fullness without distorting camera/skeleton
          const thicknessOutline =
            role === 'primary'
              ? (stage.illustrativeThicknessScale - 1) * 18
              : role === 'secondary'
              ? (stage.illustrativeThicknessScale - 1) * 10
              : 0;

          return (
            <g key={p.key}>
              {thicknessOutline > 0.1 && (
                <path
                  d={p.d}
                  fill="none"
                  stroke={meta.color}
                  strokeOpacity="0.45"
                  strokeWidth={thicknessOutline}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  className="transition-all duration-500 pointer-events-none"
                />
              )}
              <path
                d={p.d}
                fill={`url(#${gradId})`}
                stroke={isSelected ? '#FFFFFF' : meta.glow}
                strokeWidth={isSelected ? 2.4 : stage.illustrativeStrokeWidth}
                strokeOpacity={isSelected ? 1 : 0.72}
                strokeLinejoin="round"
                className="cursor-pointer transition-all duration-500 hover:brightness-110 focus:outline-none"
                role="button"
                tabIndex={0}
                aria-label={`${ISOLATED_MUSCLE_CATALOG[p.id].name} (${meta.label})`}
                onClick={() => onSelectMuscle(p.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectMuscle(p.id);
                  }
                }}
              />
              {/* Progressive fiber definition overlay */}
              <path
                d={p.d}
                fill={`url(#${fiberPatternId})`}
                className="pointer-events-none transition-opacity duration-500"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Progressive weightlifting load graphic for the Strength Progression tab */
export function ProgressiveLoadGraphic({
  currentWeightKg,
  previousWeightKg,
  prWeightKg,
  units,
}: {
  currentWeightKg: number;
  previousWeightKg: number;
  prWeightKg: number;
  units: 'metric' | 'imperial';
}) {
  const maxRef = Math.max(20, prWeightKg, currentWeightKg, previousWeightKg);
  const fmt = (kg: number) =>
    kg <= 0 ? 'BW' : units === 'imperial' ? `${Math.round(kg * 2.20462)} lb` : `${kg} kg`;

  const renderBarbell = (label: string, kg: number, tone: string) => {
    const ratio = kg <= 0 ? 0.15 : Math.max(0.2, Math.min(1, kg / maxRef));
    const plates = Math.max(1, Math.round(ratio * 4));
    return (
      <div className="flex flex-col items-center gap-1.5 flex-1">
        <svg viewBox="0 0 120 44" className="w-full max-w-[116px] h-11">
          <rect x="10" y="20" width="100" height="4" rx="2" fill="#475569" />
          {Array.from({ length: plates }).map((_, idx) => {
            const h = 34 - idx * 5;
            const y = 22 - h / 2;
            const lx = 26 - idx * 5.5;
            const rx = 90 + idx * 5.5;
            return (
              <g key={idx}>
                <rect x={lx} y={y} width="4.5" height={h} rx="1.5" fill={tone} />
                <rect x={rx} y={y} width="4.5" height={h} rx="1.5" fill={tone} />
              </g>
            );
          })}
        </svg>
        <span className="font-mono-num text-xs font-extrabold text-white">{fmt(kg)}</span>
        <span className="text-[10px] text-[#949BA6]">{label}</span>
      </div>
    );
  };

  return (
    <div className="rounded-xl bg-[#0D1016] border border-[#232833] p-4 space-y-2">
      <p className="text-[10px] font-bold uppercase tracking-wider text-orange-400">
        Progressive Load Visual (Logged Loads)
      </p>
      <div className="flex items-end justify-around gap-2">
        {renderBarbell('Previous', previousWeightKg, '#64748B')}
        {renderBarbell('Current', currentWeightKg, '#EA580C')}
        {renderBarbell('All-Time PR', prWeightKg, '#F59E0B')}
      </div>
    </div>
  );
}

interface ProgressiveMuscleVisualizerProps {
  exercise: Exercise;
  snapshots: TimelineStageSnapshot[];
  currentStageId: ProgressionStageId;
  measurementLabel: string;
  units: 'metric' | 'imperial';
  onMusclePick?: (id: IsolatedMuscleId) => void;
}

export function ProgressiveMuscleVisualizer({
  exercise,
  snapshots,
  currentStageId,
  measurementLabel,
  units,
  onMusclePick,
}: ProgressiveMuscleVisualizerProps) {
  const profile = useMemo(() => getIsolatedExerciseMuscles(exercise), [exercise]);
  const defaultAngle: AnatomyAngle =
    profile.defaultView === 'back' ? 'back' : profile.defaultView === 'side' ? 'side' : 'front';

  const [angle, setAngle] = useState<AnatomyAngle>(defaultAngle);
  const [stageIdx, setStageIdx] = useState<number>(() => {
    const idx = PROGRESSION_STAGES.findIndex((s) => s.id === currentStageId);
    return idx >= 0 ? idx : 0;
  });
  const [compareMode, setCompareMode] = useState(false);
  const [compareRightIdx, setCompareRightIdx] = useState<number>(5); // Default: Week 12
  const [zoom, setZoom] = useState<number>(1);
  const [selectedMuscleId, setSelectedMuscleId] = useState<IsolatedMuscleId | null>(
    profile.primary[0] || null
  );
  const touchStartX = useRef<number | null>(null);

  const leftSnapshot = snapshots[stageIdx] || snapshots[0];
  const rightSnapshot = snapshots[compareRightIdx] || snapshots[5] || snapshots[snapshots.length - 1];

  const handleSelectMuscle = (id: IsolatedMuscleId) => {
    setSelectedMuscleId(id);
    onMusclePick?.(id);
  };

  const fmtWeight = (kg: number) =>
    units === 'imperial' ? `${(kg * 2.20462).toFixed(1)} lb` : `${kg} kg`;

  const stepStage = (delta: number) => {
    setStageIdx((prev) => Math.max(0, Math.min(PROGRESSION_STAGES.length - 1, prev + delta)));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const diff = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(diff) > 45) {
      stepStage(diff < 0 ? 1 : -1);
    }
  };

  const renderSnapshotCard = (snap: TimelineStageSnapshot) => (
    <div className="rounded-xl bg-[#131720] border border-[#232833] p-3 space-y-2 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="font-bold text-white">{snap.stage.label}</span>
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
            snap.hasActualData
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
          }`}
        >
          {snap.hasActualData ? 'Actual Logged Data' : 'Illustrative Only'}
        </span>
      </div>

      <p className="text-[#949BA6] leading-relaxed">{snap.stage.phaseSummary}</p>

      <div className="grid grid-cols-2 gap-2 pt-1 font-mono-num">
        <div className="rounded-lg bg-[#0D1016] px-2.5 py-2">
          <p className="text-[10px] text-[#949BA6] font-sans">Top Weight</p>
          <p className="font-bold text-white">
            {snap.actualStrengthPoint ? fmtWeight(snap.actualStrengthPoint.maxWeightKg) : '—'}
          </p>
        </div>
        <div className="rounded-lg bg-[#0D1016] px-2.5 py-2">
          <p className="text-[10px] text-[#949BA6] font-sans truncate">{measurementLabel}</p>
          <p className="font-bold text-white">
            {snap.actualMeasurementCm !== null ? `${snap.actualMeasurementCm} cm` : '—'}
          </p>
        </div>
      </div>

      {snap.actualPhoto && (
        <div className="pt-1">
          <img
            src={snap.actualPhoto.dataUrl}
            alt={`Progress photo ${snap.actualPhoto.date}`}
            className="w-full h-36 object-cover rounded-lg border border-[#2A3140]"
          />
          <p className="text-[10px] text-emerald-400 mt-1">
            Actual photo ({snap.actualPhoto.pose} · {snap.actualPhoto.date})
          </p>
        </div>
      )}
    </div>
  );

  const selectedSpec = selectedMuscleId ? ISOLATED_MUSCLE_CATALOG[selectedMuscleId] : null;
  const selectedExt = selectedMuscleId ? MUSCLE_EXTENDED_META[selectedMuscleId] : null;
  const selectedRole = selectedMuscleId ? profile.roleById[selectedMuscleId] : undefined;

  return (
    <div
      className="rounded-2xl bg-[#0F131A] border border-[#232833] text-white p-4 sm:p-5 space-y-4"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Mandatory Illustrative Projection Notice */}
      <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <p>
          <strong className="text-amber-300">{ILLUSTRATIVE_PROJECTION_DISCLOSURE}</strong>{' '}
          Stage illustrations morph highlighted muscles to explain long-term consistency. Actual recorded weight, tape, and photo logs are explicitly marked separately below.
        </p>
      </div>

      {/* Top Controls: View Angle + Zoom + Compare Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#181D27] border border-[#262D3B]">
          {(['front', 'side', 'back'] as AnatomyAngle[]).map((a) => (
            <button
              key={a}
              onClick={() => setAngle(a)}
              className={`min-h-[34px] px-3 rounded-lg text-[11px] font-bold capitalize transition-colors ${
                angle === a ? 'bg-orange-600 text-white' : 'text-[#949BA6] hover:text-white'
              }`}
            >
              {a}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.4).toFixed(1))))}
            aria-label="Zoom out anatomy"
            className="min-h-[34px] min-w-[34px] rounded-lg bg-[#181D27] border border-[#262D3B] flex items-center justify-center text-[#C5CBD6] hover:text-white"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono-num text-[11px] text-[#949BA6] w-9 text-center">{zoom.toFixed(1)}×</span>
          <button
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.4).toFixed(1))))}
            aria-label="Zoom in anatomy"
            className="min-h-[34px] min-w-[34px] rounded-lg bg-[#181D27] border border-[#262D3B] flex items-center justify-center text-[#C5CBD6] hover:text-white"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setCompareMode((m) => !m)}
            className={`min-h-[34px] px-3 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-colors ${
              compareMode
                ? 'bg-orange-600 text-white border-orange-500'
                : 'bg-[#181D27] text-[#C5CBD6] border-[#262D3B] hover:border-orange-500/50'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            Compare
          </button>
        </div>
      </div>

      {/* Main Viewport(s): Single Swipeable OR Side-by-Side Stage Comparison */}
      {compareMode ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#949BA6]">Stage A</span>
                <select
                  value={stageIdx}
                  onChange={(e) => setStageIdx(Number(e.target.value))}
                  aria-label="Select comparison stage A"
                  className="min-h-[32px] px-2 rounded-lg bg-[#181D27] border border-[#262D3B] text-xs font-semibold text-white"
                >
                  {PROGRESSION_STAGES.map((st, idx) => (
                    <option key={st.id} value={idx}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
              <StageAnatomyFigure
                exercise={exercise}
                angle={angle}
                stage={leftSnapshot.stage}
                selectedMuscleId={selectedMuscleId}
                onSelectMuscle={handleSelectMuscle}
                zoom={zoom}
                uidPrefix="cmpA"
              />
              {renderSnapshotCard(leftSnapshot)}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-400">Stage B</span>
                <select
                  value={compareRightIdx}
                  onChange={(e) => setCompareRightIdx(Number(e.target.value))}
                  aria-label="Select comparison stage B"
                  className="min-h-[32px] px-2 rounded-lg bg-[#181D27] border border-[#262D3B] text-xs font-semibold text-white"
                >
                  {PROGRESSION_STAGES.map((st, idx) => (
                    <option key={st.id} value={idx}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
              <StageAnatomyFigure
                exercise={exercise}
                angle={angle}
                stage={rightSnapshot.stage}
                selectedMuscleId={selectedMuscleId}
                onSelectMuscle={handleSelectMuscle}
                zoom={zoom}
                uidPrefix="cmpB"
              />
              {renderSnapshotCard(rightSnapshot)}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-7 relative">
            <StageAnatomyFigure
              exercise={exercise}
              angle={angle}
              stage={leftSnapshot.stage}
              selectedMuscleId={selectedMuscleId}
              onSelectMuscle={handleSelectMuscle}
              zoom={zoom}
              uidPrefix="single"
            />
            <button
              onClick={() => stepStage(-1)}
              disabled={stageIdx === 0}
              aria-label="Previous stage"
              className="absolute left-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] rounded-full bg-[#181D27]/90 border border-[#2F3747] flex items-center justify-center disabled:opacity-30"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => stepStage(1)}
              disabled={stageIdx === PROGRESSION_STAGES.length - 1}
              aria-label="Next stage"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] rounded-full bg-[#181D27]/90 border border-[#2F3747] flex items-center justify-center disabled:opacity-30"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="md:col-span-5 space-y-3">
            {renderSnapshotCard(leftSnapshot)}
            <div className="flex flex-wrap gap-2 text-[10px] font-semibold">
              <span className="flex items-center gap-1.5 text-orange-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-orange-600" /> Primary ({profile.primary.length})
              </span>
              <span className="flex items-center gap-1.5 text-amber-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Secondary ({profile.secondary.length})
              </span>
              <span className="flex items-center gap-1.5 text-sky-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" /> Stabilizing ({profile.stabilizing.length})
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Timeline Scrubber: Start -> W1 -> W2 -> W4 -> W8 -> W12 -> W24 */}
      <div className="space-y-2 pt-2 border-t border-[#232833]">
        <div className="flex items-center justify-between text-[10px] text-[#949BA6]">
          <span className="font-bold uppercase tracking-wider">Progressive Timeline (Swipe or Tap)</span>
          <span className="font-mono-num">{leftSnapshot.windowLabel}</span>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {PROGRESSION_STAGES.map((st, idx) => {
            const snap = snapshots[idx];
            const active = idx === stageIdx;
            return (
              <button
                key={st.id}
                onClick={() => setStageIdx(idx)}
                className={`min-h-[42px] px-1 rounded-lg border text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'bg-orange-600 border-orange-400 text-white'
                    : snap?.hasActualData
                    ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-300 hover:border-emerald-400'
                    : 'bg-[#181D27] border-[#262D3B] text-[#949BA6] hover:text-white'
                }`}
              >
                <span>{st.shortLabel}</span>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    active ? 'bg-white' : snap?.hasActualData ? 'bg-emerald-400' : 'bg-[#475569]'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Muscle Tap-to-Inspect Card */}
      {selectedSpec && selectedExt && selectedRole && (
        <div className="rounded-xl bg-[#161B26] border border-[#262D3B] p-3.5 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-orange-400 font-bold">
                {selectedSpec.scientificName}
              </p>
              <h4 className="font-bold text-white text-sm">{selectedSpec.name}</h4>
            </div>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${ROLE_STYLE[selectedRole].badge}`}>
              {ROLE_STYLE[selectedRole].label}
            </span>
          </div>
          <p className="text-[#C5CBD6] leading-relaxed">{selectedSpec.functionText}</p>
          <p className="text-[11px] text-[#949BA6]">
            <strong className="text-white">Location:</strong> {selectedExt.location}
          </p>
        </div>
      )}
    </div>
  );
}
