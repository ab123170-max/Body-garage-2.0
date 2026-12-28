import { memo, useEffect, useRef, useState } from 'react';
import { EquipmentArtKey } from '../../engines/equipmentGuideEngine';

const FRAME = '#64748B';
const METAL = '#94A3B8';
const PAD = '#334155';
const P = '#F97316';
const S = '#38BDF8';
const G = '#10B981';

function EquipmentArtwork({ artKey }: { artKey: EquipmentArtKey }) {
  switch (artKey) {
    case 'chest_press_machine':
      return (
        <g>
          <rect x="20" y="18" width="8" height="58" rx="2" fill={FRAME} />
          <rect x="28" y="24" width="6" height="30" rx="2" fill={PAD} />
          <rect x="28" y="54" width="22" height="6" rx="2" fill={PAD} />
          <line x1="44" y1="60" x2="44" y2="76" stroke={FRAME} strokeWidth="4" />
          <line x1="24" y1="20" x2="64" y2="38" stroke={METAL} strokeWidth="3.5" />
          <line x1="64" y1="32" x2="64" y2="44" stroke={P} strokeWidth="4.5" strokeLinecap="round" />
          <rect x="68" y="24" width="16" height="52" rx="2" fill="#18202C" stroke={FRAME} strokeWidth="1.5" />
          {[0, 1, 2, 3].map((i) => <rect key={i} x="71" y={46 + i * 7} width="10" height="4.5" rx="1" fill={i < 2 ? P : PAD} />)}
        </g>
      );

    case 'tbar_row_machine':
      return (
        <g>
          <line x1="22" y1="64" x2="72" y2="30" stroke={METAL} strokeWidth="4" />
          <circle cx="34" cy="56" r="9" fill={PAD} stroke={METAL} strokeWidth="1.5" />
          <circle cx="34" cy="56" r="2.5" fill={P} />
          <line x1="56" y1="24" x2="68" y2="54" stroke={PAD} strokeWidth="8" strokeLinecap="round" />
          <line x1="62" y1="40" x2="62" y2="76" stroke={FRAME} strokeWidth="4.5" />
          <line x1="72" y1="26" x2="72" y2="38" stroke={P} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="16" y1="76" x2="80" y2="76" stroke="#242C38" strokeWidth="2.5" />
        </g>
      );

    case 'leg_press_machine':
      return (
        <g>
          <line x1="30" y1="64" x2="76" y2="20" stroke={FRAME} strokeWidth="4.5" />
          <line x1="16" y1="42" x2="36" y2="66" stroke={PAD} strokeWidth="8" strokeLinecap="round" />
          <line x1="54" y1="22" x2="72" y2="42" stroke={METAL} strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="72" cy="24" r="10" fill={PAD} stroke={P} strokeWidth="2" />
          <line x1="16" y1="76" x2="84" y2="76" stroke="#242C38" strokeWidth="2.5" />
        </g>
      );

    case 'leg_extension_machine':
      return (
        <g>
          <rect x="20" y="24" width="8" height="34" rx="2" fill={PAD} />
          <rect x="20" y="54" width="32" height="7" rx="2" fill={PAD} />
          <line x1="36" y1="61" x2="36" y2="76" stroke={FRAME} strokeWidth="4.5" />
          <line x1="50" y1="54" x2="68" y2="48" stroke={METAL} strokeWidth="3.5" />
          <circle cx="68" cy="48" r="6" fill={P} />
          <rect x="70" y="22" width="14" height="54" rx="2" fill="#18202C" stroke={FRAME} strokeWidth="1.4" />
        </g>
      );

    case 'seated_leg_curl_machine':
      return (
        <g>
          <rect x="22" y="22" width="8" height="34" rx="2" fill={PAD} />
          <rect x="22" y="52" width="32" height="7" rx="2" fill={PAD} />
          <line x1="38" y1="59" x2="38" y2="76" stroke={FRAME} strokeWidth="4.5" />
          <circle cx="52" cy="46" r="4.5" fill={S} />
          <line x1="52" y1="54" x2="62" y2="70" stroke={METAL} strokeWidth="3.5" />
          <circle cx="62" cy="70" r="5" fill={P} />
          <rect x="70" y="22" width="14" height="54" rx="2" fill="#18202C" stroke={FRAME} strokeWidth="1.4" />
        </g>
      );

    case 'standing_calf_machine':
      return (
        <g>
          <rect x="30" y="66" width="34" height="10" rx="2" fill={FRAME} />
          <line x1="47" y1="18" x2="47" y2="34" stroke={FRAME} strokeWidth="4.5" />
          <rect x="34" y="32" width="26" height="8" rx="3" fill={P} />
          <rect x="68" y="20" width="16" height="56" rx="2" fill="#18202C" stroke={FRAME} strokeWidth="1.4" />
          {[0, 1, 2, 3].map((i) => <rect key={i} x="71" y={42 + i * 8} width="10" height="5" rx="1" fill={PAD} />)}
        </g>
      );

    case 'incline_treadmill':
      return (
        <g>
          <line x1="16" y1="70" x2="72" y2="54" stroke={FRAME} strokeWidth="8" strokeLinecap="round" />
          <line x1="68" y1="54" x2="76" y2="20" stroke={FRAME} strokeWidth="4.5" strokeLinecap="round" />
          <rect x="60" y="14" width="22" height="10" rx="2" fill="#0F172A" stroke={S} strokeWidth="1.6" />
          <line x1="22" y1="68" x2="64" y2="56" stroke={P} strokeWidth="2.5" strokeDasharray="4 3" />
        </g>
      );

    case 'adjustable_dumbbells':
    case 'heavy_dumbbells':
      return (
        <g transform={artKey === 'heavy_dumbbells' ? 'translate(48,46) rotate(-18)' : 'translate(48,46) rotate(-25)'}>
          <rect x="-24" y="-3.5" width="48" height="7" rx="2" fill={METAL} />
          <rect x="-30" y="-17" width="11" height="34" rx="3" fill={P} stroke="#7C2D12" strokeWidth="1" />
          <rect x="19" y="-17" width="11" height="34" rx="3" fill={P} stroke="#7C2D12" strokeWidth="1" />
          {artKey === 'heavy_dumbbells' && (
            <>
              <rect x="-36" y="-12" width="6" height="24" rx="2" fill={S} />
              <rect x="30" y="-12" width="6" height="24" rx="2" fill={S} />
            </>
          )}
        </g>
      );

    case 'olympic_barbell':
      return (
        <g>
          <line x1="10" y1="46" x2="86" y2="46" stroke={METAL} strokeWidth="4" strokeLinecap="round" />
          <rect x="18" y="24" width="8" height="44" rx="2" fill={P} stroke="#7C2D12" strokeWidth="1" />
          <rect x="70" y="24" width="8" height="44" rx="2" fill={P} stroke="#7C2D12" strokeWidth="1" />
          <rect x="12" y="30" width="5" height="32" rx="1.5" fill={S} />
          <rect x="79" y="30" width="5" height="32" rx="1.5" fill={S} />
        </g>
      );

    case 'ez_curl_bar':
      return (
        <g>
          <path d="M12 46 L26 46 L35 38 L48 52 L61 38 L70 46 L84 46" fill="none" stroke={METAL} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="15" y="28" width="7" height="36" rx="2" fill={P} />
          <rect x="74" y="28" width="7" height="36" rx="2" fill={P} />
        </g>
      );

    case 'bumper_plates':
      return (
        <g>
          <circle cx="38" cy="48" r="24" fill={PAD} stroke={METAL} strokeWidth="2.5" />
          <circle cx="38" cy="48" r="14" fill="none" stroke={P} strokeWidth="2" />
          <circle cx="38" cy="48" r="5" fill="#0E1217" stroke={METAL} strokeWidth="1.5" />
          <circle cx="62" cy="54" r="17" fill="#1E293B" stroke={S} strokeWidth="2" />
          <circle cx="62" cy="54" r="4" fill="#0E1217" stroke={METAL} strokeWidth="1.2" />
        </g>
      );

    case 'squat_rack':
      return (
        <g>
          <rect x="22" y="16" width="5" height="60" rx="1" fill={FRAME} />
          <rect x="69" y="16" width="5" height="60" rx="1" fill={FRAME} />
          <rect x="22" y="16" width="52" height="5" rx="1" fill={FRAME} />
          <line x1="12" y1="36" x2="84" y2="36" stroke={METAL} strokeWidth="3.2" />
          <rect x="15" y="24" width="6" height="24" rx="1.5" fill={P} />
          <rect x="75" y="24" width="6" height="24" rx="1.5" fill={P} />
          <line x1="27" y1="54" x2="40" y2="54" stroke={S} strokeWidth="3" />
          <line x1="56" y1="54" x2="69" y2="54" stroke={S} strokeWidth="3" />
        </g>
      );

    case 'cable_crossover':
      return (
        <g>
          <rect x="14" y="16" width="12" height="60" rx="2" fill="#18202C" stroke={FRAME} strokeWidth="1.5" />
          <rect x="70" y="16" width="12" height="60" rx="2" fill="#18202C" stroke={FRAME} strokeWidth="1.5" />
          <line x1="20" y1="16" x2="76" y2="16" stroke={FRAME} strokeWidth="4" />
          <line x1="20" y1="22" x2="42" y2="48" stroke={S} strokeWidth="2" strokeDasharray="3 2" />
          <line x1="76" y1="22" x2="54" y2="48" stroke={S} strokeWidth="2" strokeDasharray="3 2" />
          <circle cx="42" cy="50" r="3.5" fill={P} />
          <circle cx="54" cy="50" r="3.5" fill={P} />
        </g>
      );

    case 'lat_pulldown_station':
      return (
        <g>
          <rect x="24" y="16" width="48" height="5" rx="1.5" fill={FRAME} />
          <line x1="48" y1="21" x2="48" y2="34" stroke={S} strokeWidth="2" />
          <path d="M26 37 L38 33 L58 33 L70 37" stroke={METAL} strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <rect x="34" y="58" width="28" height="7" rx="2" fill={PAD} />
          <line x1="48" y1="65" x2="48" y2="76" stroke={FRAME} strokeWidth="4.5" />
          <rect x="28" y="48" width="12" height="6" rx="3" fill={P} />
          <rect x="56" y="48" width="12" height="6" rx="3" fill={P} />
        </g>
      );

    case 'seated_cable_row':
      return (
        <g>
          <rect x="14" y="18" width="12" height="58" rx="2" fill="#18202C" stroke={FRAME} strokeWidth="1.4" />
          <line x1="26" y1="54" x2="56" y2="48" stroke={S} strokeWidth="2.2" />
          <rect x="56" y="42" width="6" height="12" rx="1.5" fill={P} />
          <rect x="40" y="60" width="40" height="7" rx="2" fill={PAD} />
          <line x1="60" y1="67" x2="60" y2="76" stroke={FRAME} strokeWidth="4.5" />
        </g>
      );

    case 'cable_rope_attachment':
      return (
        <g>
          <circle cx="48" cy="20" r="6" fill="none" stroke={METAL} strokeWidth="3" />
          <path d="M46 25 Q38 42 30 62" stroke="#E2E8F0" strokeWidth="6" strokeLinecap="round" fill="none" />
          <path d="M50 25 Q58 42 66 62" stroke="#E2E8F0" strokeWidth="6" strokeLinecap="round" fill="none" />
          <circle cx="29" cy="64" r="5" fill={P} />
          <circle cx="67" cy="64" r="5" fill={P} />
        </g>
      );

    case 'flat_bench':
    case 'hip_thrust_bench':
      return (
        <g>
          <rect x="18" y="42" width="60" height="10" rx="3" fill={PAD} stroke={METAL} strokeWidth="1.2" />
          <rect x="26" y="52" width="6" height="24" rx="1" fill={FRAME} />
          <rect x="64" y="52" width="6" height="24" rx="1" fill={FRAME} />
          {artKey === 'hip_thrust_bench' && <rect x="18" y="38" width="60" height="4" rx="1" fill={P} />}
        </g>
      );

    case 'incline_bench':
      return (
        <g>
          <line x1="22" y1="26" x2="54" y2="56" stroke={PAD} strokeWidth="10" strokeLinecap="round" />
          <line x1="54" y1="56" x2="78" y2="56" stroke={PAD} strokeWidth="9" strokeLinecap="round" />
          <line x1="34" y1="40" x2="34" y2="76" stroke={FRAME} strokeWidth="5" />
          <line x1="68" y1="56" x2="68" y2="76" stroke={FRAME} strokeWidth="5" />
        </g>
      );

    case 'decline_bench':
      return (
        <g>
          <line x1="18" y1="60" x2="58" y2="38" stroke={PAD} strokeWidth="9" strokeLinecap="round" />
          <line x1="58" y1="38" x2="76" y2="38" stroke={PAD} strokeWidth="7" strokeLinecap="round" />
          <circle cx="74" cy="32" r="5" fill={P} />
          <line x1="30" y1="54" x2="30" y2="76" stroke={FRAME} strokeWidth="5" />
          <line x1="66" y1="38" x2="66" y2="76" stroke={FRAME} strokeWidth="5" />
        </g>
      );

    case 'preacher_pad':
      return (
        <g>
          <line x1="56" y1="26" x2="38" y2="56" stroke={P} strokeWidth="11" strokeLinecap="round" opacity="0.85" />
          <line x1="46" y1="44" x2="46" y2="76" stroke={FRAME} strokeWidth="5" />
          <rect x="18" y="56" width="22" height="7" rx="2" fill={PAD} />
          <line x1="28" y1="63" x2="28" y2="76" stroke={FRAME} strokeWidth="4.5" />
        </g>
      );

    case 'pullup_bar':
      return (
        <g>
          <line x1="18" y1="22" x2="18" y2="76" stroke={FRAME} strokeWidth="4.5" />
          <line x1="78" y1="22" x2="78" y2="76" stroke={FRAME} strokeWidth="4.5" />
          <line x1="12" y1="22" x2="84" y2="22" stroke={METAL} strokeWidth="5" strokeLinecap="round" />
          <rect x="26" y="19" width="12" height="6" rx="2" fill={P} />
          <rect x="58" y="19" width="12" height="6" rx="2" fill={P} />
        </g>
      );

    case 'dip_bars':
      return (
        <g>
          <line x1="22" y1="34" x2="74" y2="34" stroke={METAL} strokeWidth="5" strokeLinecap="round" />
          <line x1="26" y1="34" x2="26" y2="76" stroke={FRAME} strokeWidth="4.5" />
          <line x1="70" y1="34" x2="70" y2="76" stroke={FRAME} strokeWidth="4.5" />
          <rect x="34" y="30.5" width="28" height="7" rx="2" fill={P} />
        </g>
      );

    case 'exercise_mat':
      return (
        <g>
          <ellipse cx="26" cy="52" rx="10" ry="14" fill="#1E3A5F" stroke={S} strokeWidth="2" />
          <rect x="26" y="38" width="48" height="28" rx="4" fill="#1E3A5F" stroke={S} strokeWidth="2" />
          <ellipse cx="26" cy="52" rx="4" ry="7" fill="#0E1217" stroke={S} strokeWidth="1.2" />
        </g>
      );

    case 'resistance_bands':
    case 'assist_band':
      return (
        <g>
          <ellipse cx="48" cy="46" rx="28" ry="14" fill="none" stroke={G} strokeWidth="6" />
          {artKey === 'resistance_bands' && (
            <ellipse cx="48" cy="46" rx="18" ry="9" fill="none" stroke={P} strokeWidth="4" />
          )}
        </g>
      );

    case 'lifting_belt':
      return (
        <g>
          <ellipse cx="48" cy="48" rx="30" ry="14" fill="#7C2D12" stroke={P} strokeWidth="3.5" />
          <rect x="42" y="54" width="12" height="12" rx="2" fill={METAL} stroke="#0E1217" strokeWidth="1.5" />
        </g>
      );

    case 'wrist_straps':
      return (
        <g>
          <circle cx="34" cy="44" r="14" fill="none" stroke={P} strokeWidth="5" />
          <path d="M46 48 L72 62" stroke={P} strokeWidth="5" strokeLinecap="round" />
          <circle cx="62" cy="36" r="10" fill="none" stroke={S} strokeWidth="4" />
        </g>
      );

    case 'barbell_pad':
      return (
        <g>
          <line x1="12" y1="46" x2="84" y2="46" stroke={METAL} strokeWidth="4" strokeLinecap="round" />
          <rect x="26" y="34" width="44" height="24" rx="10" fill="#1E293B" stroke={P} strokeWidth="2.5" />
        </g>
      );

    case 'foam_roller':
      return (
        <g transform="rotate(-16 48 46)">
          <rect x="18" y="34" width="60" height="24" rx="6" fill="#0F766E" stroke={S} strokeWidth="2" />
          <ellipse cx="76" cy="46" rx="4" ry="12" fill="#0E1217" stroke={S} strokeWidth="1.5" />
        </g>
      );

    case 'pec_deck':
      return (
        <g>
          <rect x="42" y="18" width="12" height="58" rx="2" fill={PAD} stroke={FRAME} strokeWidth="1.4" />
          <path d="M22 24 L26 52 L42 52" fill="none" stroke={METAL} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M74 24 L70 52 L54 52" fill="none" stroke={METAL} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="18" y="26" width="7" height="16" rx="2" fill={P} className="mm-anim-push-x" />
          <rect x="71" y="26" width="7" height="16" rx="2" fill={P} className="mm-anim-push-x" />
          <rect x="34" y="56" width="28" height="7" rx="2" fill={FRAME} />
        </g>
      );

    case 'smith_machine':
      return (
        <g>
          <rect x="20" y="14" width="5" height="62" rx="1" fill={FRAME} />
          <rect x="71" y="14" width="5" height="62" rx="1" fill={FRAME} />
          <rect x="20" y="14" width="56" height="5" rx="1" fill={FRAME} />
          <g className="mm-anim-press">
            <line x1="12" y1="42" x2="84" y2="42" stroke={METAL} strokeWidth="4" strokeLinecap="round" />
            <rect x="14" y="28" width="7" height="28" rx="2" fill={P} />
            <rect x="75" y="28" width="7" height="28" rx="2" fill={P} />
          </g>
        </g>
      );

    case 'stationary_bike':
      return (
        <g>
          <circle cx="30" cy="58" r="14" fill="#18202C" stroke={S} strokeWidth="3" />
          <circle cx="30" cy="58" r="5" fill={P} className="mm-anim-muscle" />
          <path d="M30 58 L54 58 L68 28 M54 58 L46 34" fill="none" stroke={FRAME} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="40" y1="34" x2="54" y2="34" stroke={P} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="60" y1="24" x2="76" y2="24" stroke={METAL} strokeWidth="4" strokeLinecap="round" />
          <line x1="16" y1="74" x2="80" y2="74" stroke="#242C38" strokeWidth="2.5" />
        </g>
      );

    case 'kettlebell':
      return (
        <g className="mm-anim-swing">
          <path d="M36 32 Q48 12 60 32" fill="none" stroke={METAL} strokeWidth="6" strokeLinecap="round" />
          <circle cx="48" cy="52" r="21" fill="#1E293B" stroke={P} strokeWidth="3" />
          <circle cx="48" cy="52" r="8" fill={P} opacity="0.85" />
        </g>
      );

    case 'timer_chalk':
    default:
      return (
        <g>
          <rect x="22" y="28" width="52" height="40" rx="8" fill="#1E293B" stroke={S} strokeWidth="2" />
          <circle cx="48" cy="48" r="13" fill="#0E1217" stroke={P} strokeWidth="2.5" />
          <line x1="48" y1="48" x2="48" y2="39" stroke={P} strokeWidth="2" strokeLinecap="round" />
          <line x1="48" y1="48" x2="55" y2="48" stroke={S} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
  }
}

function getEquipmentMotionClass(artKey: EquipmentArtKey): string {
  switch (artKey) {
    case 'chest_press_machine':
    case 'seated_cable_row':
    case 'pec_deck':
      return 'mm-anim-push-x';
    case 'lat_pulldown_station':
    case 'pullup_bar':
    case 'cable_crossover':
    case 'cable_rope_attachment':
      return 'mm-anim-pull';
    case 'leg_press_machine':
    case 'olympic_barbell':
    case 'adjustable_dumbbells':
    case 'heavy_dumbbells':
    case 'ez_curl_bar':
    case 'standing_calf_machine':
    case 'dip_bars':
    case 'squat_rack':
    case 'tbar_row_machine':
      return 'mm-anim-press';
    case 'leg_extension_machine':
    case 'seated_leg_curl_machine':
      return 'mm-anim-swing';
    case 'resistance_bands':
    case 'assist_band':
      return 'mm-anim-band';
    case 'incline_treadmill':
    case 'stationary_bike':
      return 'mm-anim-muscle';
    case 'smith_machine':
    case 'kettlebell':
      return ''; // internal animated group already applied
    default:
      return '';
  }
}

export interface EquipmentIllustrationProps {
  artKey: EquipmentArtKey;
  label: string;
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-11 h-11 rounded-xl',
  md: 'w-14 h-14 rounded-xl',
  lg: 'w-20 h-20 rounded-2xl',
};

export const EquipmentIllustration = memo(function EquipmentIllustration({
  artKey,
  label,
  size = 'md',
  animated = true,
  className = '',
}: EquipmentIllustrationProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || !animated || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) setInView(e.isIntersecting);
      },
      { rootMargin: '60px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [animated]);

  const motionClass = animated ? getEquipmentMotionClass(artKey) : '';

  return (
    <div
      ref={ref}
      data-equipment-art={artKey}
      data-animated={animated && inView ? 'true' : 'false'}
      className={`${SIZE_MAP[size]} shrink-0 bg-[#0E1217] border border-[#262D38] overflow-hidden flex items-center justify-center ${
        !inView ? 'mm-paused' : ''
      } ${className}`}
    >
      <svg viewBox="0 0 96 88" className="w-full h-full" role="img" aria-label={label}>
        <defs>
          <radialGradient id={`eq-glow-${artKey}`} cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#F97316" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#0E1217" stopOpacity="1" />
          </radialGradient>
        </defs>
        <rect width="96" height="88" fill={`url(#eq-glow-${artKey})`} />
        <g className={motionClass}>
          <EquipmentArtwork artKey={artKey} />
        </g>
      </svg>
    </div>
  );
});
