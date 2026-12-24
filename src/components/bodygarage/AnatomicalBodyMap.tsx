import { AnatomyMuscleId, AnatomyMuscleRecoveryInfo, RecoveryZoneColor } from '../../engines/muscleAnatomyData';

interface AnatomicalBodyMapProps {
  selectedMuscleId: AnatomyMuscleId;
  onSelectMuscle: (id: AnatomyMuscleId) => void;
  mode: 'anatomy' | 'recovery';
  recoveryMap?: Record<AnatomyMuscleId, AnatomyMuscleRecoveryInfo>;
  view?: 'both' | 'front' | 'back';
  highlightedSecondary?: AnatomyMuscleId[];
}

function zoneFill(zone?: RecoveryZoneColor): string {
  if (zone === 'RED') return '#DC2626';
  if (zone === 'ORANGE') return '#EA580C';
  if (zone === 'YELLOW') return '#EAB308';
  return '#16A34A';
}

export function AnatomicalBodyMap({
  selectedMuscleId,
  onSelectMuscle,
  mode,
  recoveryMap,
  view = 'both',
  highlightedSecondary = [],
}: AnatomicalBodyMapProps) {
  const secondarySet = new Set<AnatomyMuscleId>(highlightedSecondary);

  const getFill = (id: AnatomyMuscleId): string => {
    if (mode === 'recovery' && recoveryMap?.[id]) {
      return zoneFill(recoveryMap[id].zone);
    }
    if (selectedMuscleId === id) return '#EA580C';
    if (secondarySet.has(id)) return '#F59E0B';
    return '#64748B';
  };

  const getOpacity = (id: AnatomyMuscleId): number => {
    if (mode === 'recovery') {
      return selectedMuscleId === id ? 1 : 0.78;
    }
    if (selectedMuscleId === id) return 0.96;
    if (secondarySet.has(id)) return 0.72;
    return 0.38;
  };

  const getStroke = (id: AnatomyMuscleId): string => {
    if (selectedMuscleId === id) return '#FFFFFF';
    if (secondarySet.has(id)) return '#FDE68A';
    return 'rgba(15, 23, 42, 0.45)';
  };

  const muscleProps = (id: AnatomyMuscleId, label: string) => ({
    fill: getFill(id),
    fillOpacity: getOpacity(id),
    stroke: getStroke(id),
    strokeWidth: selectedMuscleId === id ? 2 : 0.9,
    className: 'cursor-pointer transition-all duration-200 hover:fill-opacity-95 focus:outline-none',
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': `${label}${mode === 'recovery' && recoveryMap?.[id] ? ` — ${recoveryMap[id].recoveryPct}% ${recoveryMap[id].zone}` : ''}`,
    onClick: () => onSelectMuscle(id),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectMuscle(id);
      }
    },
  });

  const renderFront = () => (
    <div className="flex flex-col items-center">
      <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A6270] dark:text-[#949BA6] mb-2">
        Front View (Anterior)
      </span>
      <svg
        viewBox="0 0 220 420"
        className="w-full max-w-[215px] h-auto select-none"
        aria-label="Front human muscular anatomy map"
      >
        {/* Base anatomical silhouette */}
        <g fill="none" stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeWidth="1.2">
          {/* Head & Neck */}
          <ellipse cx="110" cy="30" rx="16" ry="21" fill="currentColor" fillOpacity="0.16" />
          <path d="M100 50 L100 66 L120 66 L120 50 Z" fill="currentColor" fillOpacity="0.16" />
          {/* Torso frame */}
          <path
            d="M72 72 Q110 62 148 72 L152 122 Q144 156 138 192 L144 214 L138 232 L110 236 L82 232 L76 214 L82 192 Q76 156 68 122 Z"
            fill="currentColor"
            fillOpacity="0.08"
          />
          {/* Arms silhouette */}
          <path d="M68 78 L46 116 L36 164 L26 208 L22 222 L34 224 L42 208 L54 166 L66 122 Z" fill="currentColor" fillOpacity="0.08" />
          <path d="M152 78 L174 116 L184 164 L194 208 L198 222 L186 224 L178 208 L166 166 L154 122 Z" fill="currentColor" fillOpacity="0.08" />
          {/* Legs silhouette */}
          <path d="M80 228 L74 282 L80 328 L78 368 L74 402 L86 408 L94 398 L98 366 L102 328 L106 250 Z" fill="currentColor" fillOpacity="0.08" />
          <path d="M140 228 L146 282 L140 328 L142 368 L146 402 L134 408 L126 398 L122 366 L118 328 L114 250 Z" fill="currentColor" fillOpacity="0.08" />
        </g>

        {/* TRAPEZIUS (front upper collar edges) */}
        <path d="M98 58 L80 71 L96 73 L103 62 Z" {...muscleProps('trapezius', 'Trapezius')} />
        <path d="M122 58 L140 71 L124 73 L117 62 Z" {...muscleProps('trapezius', 'Trapezius')} />

        {/* UPPER CHEST (Clavicular head) */}
        <path d="M80 77 Q94 73 108 80 L108 90 L79 88 Z" {...muscleProps('upper_chest', 'Upper Chest')} />
        <path d="M140 77 Q126 73 112 80 L112 90 L141 88 Z" {...muscleProps('upper_chest', 'Upper Chest')} />

        {/* CHEST (Mid / Sternal head) */}
        <path d="M77 90 L108 92 L108 109 L78 108 Q74 100 77 90 Z" {...muscleProps('chest', 'Chest (Mid)')} />
        <path d="M143 90 L112 92 L112 109 L142 108 Q146 100 143 90 Z" {...muscleProps('chest', 'Chest (Mid)')} />

        {/* LOWER CHEST (Costal margin) */}
        <path d="M79 110 L108 111 L107 120 Q92 122 80 117 Z" {...muscleProps('lower_chest', 'Lower Chest')} />
        <path d="M141 110 L112 111 L113 120 Q128 122 140 117 Z" {...muscleProps('lower_chest', 'Lower Chest')} />

        {/* FRONT DELTOIDS */}
        <path d="M76 76 Q64 78 62 94 L72 102 Q77 92 78 82 Z" {...muscleProps('front_deltoids', 'Front Deltoids')} />
        <path d="M144 76 Q156 78 158 94 L148 102 Q143 92 142 82 Z" {...muscleProps('front_deltoids', 'Front Deltoids')} />

        {/* SIDE DELTOIDS (Outer cap) */}
        <path d="M62 80 Q52 88 53 108 L61 110 Q64 96 63 85 Z" {...muscleProps('side_deltoids', 'Side Deltoids')} />
        <path d="M158 80 Q168 88 167 108 L159 110 Q156 96 157 85 Z" {...muscleProps('side_deltoids', 'Side Deltoids')} />

        {/* BICEPS */}
        <path d="M56 113 Q45 128 45 152 L57 156 Q65 136 66 118 Z" {...muscleProps('biceps', 'Biceps')} />
        <path d="M164 113 Q175 128 175 152 L163 156 Q155 136 154 118 Z" {...muscleProps('biceps', 'Biceps')} />

        {/* FOREARMS */}
        <path d="M44 157 Q34 176 28 205 L38 207 Q48 186 55 162 Z" {...muscleProps('forearms', 'Forearms')} />
        <path d="M176 157 Q186 176 192 205 L182 207 Q172 186 165 162 Z" {...muscleProps('forearms', 'Forearms')} />

        {/* ABDOMINALS (Rectus Abdominis 6-pack segments) */}
        <g {...muscleProps('abs', 'Abdominals')}>
          <rect x="97" y="124" width="11.5" height="17" rx="3" />
          <rect x="111.5" y="124" width="11.5" height="17" rx="3" />
          <rect x="97" y="144" width="11.5" height="18" rx="3" />
          <rect x="111.5" y="144" width="11.5" height="18" rx="3" />
          <rect x="97" y="165" width="11.5" height="19" rx="3" />
          <rect x="111.5" y="165" width="11.5" height="19" rx="3" />
          <path d="M98 187 L108.5 187 L108.5 212 Q101 206 98 187 Z" />
          <path d="M111.5 187 L122 187 Q119 206 111.5 212 Z" />
        </g>

        {/* OBLIQUES */}
        <path d="M81 124 L94 126 L94 196 L84 196 Q78 160 81 124 Z" {...muscleProps('obliques', 'Obliques')} />
        <path d="M139 124 L126 126 L126 196 L136 196 Q142 160 139 124 Z" {...muscleProps('obliques', 'Obliques')} />

        {/* QUADRICEPS (Rectus Femoris + Vastus Lateralis/Medialis) */}
        <g {...muscleProps('quads', 'Quadriceps')}>
          <path d="M80 226 Q73 262 79 306 L89 314 Q94 274 92 228 Z" />
          <path d="M94 230 L105 236 L101 308 L92 314 Q94 272 94 230 Z" />
          <path d="M140 226 Q147 262 141 306 L131 314 Q126 274 128 228 Z" />
          <path d="M126 230 L115 236 L119 308 L128 314 Q126 272 126 230 Z" />
        </g>

        {/* CALVES (Anterior lateral peek / gastrocnemius silhouette) */}
        <path d="M80 334 Q75 358 79 384 L86 382 Q89 358 86 336 Z" {...muscleProps('calves', 'Calves')} />
        <path d="M140 334 Q145 358 141 384 L134 382 Q131 358 134 336 Z" {...muscleProps('calves', 'Calves')} />
      </svg>
    </div>
  );

  const renderBack = () => (
    <div className="flex flex-col items-center">
      <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A6270] dark:text-[#949BA6] mb-2">
        Back View (Posterior)
      </span>
      <svg
        viewBox="0 0 220 420"
        className="w-full max-w-[215px] h-auto select-none"
        aria-label="Back human muscular anatomy map"
      >
        {/* Base anatomical silhouette */}
        <g fill="none" stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeWidth="1.2">
          <ellipse cx="110" cy="30" rx="16" ry="21" fill="currentColor" fillOpacity="0.16" />
          <path d="M100 50 L100 64 L120 64 L120 50 Z" fill="currentColor" fillOpacity="0.16" />
          <path
            d="M72 72 Q110 60 148 72 L152 122 Q144 156 138 192 L144 218 L138 236 L110 240 L82 236 L76 218 L82 192 Q76 156 68 122 Z"
            fill="currentColor"
            fillOpacity="0.08"
          />
          <path d="M68 78 L46 116 L36 164 L26 208 L22 222 L34 224 L42 208 L54 166 L66 122 Z" fill="currentColor" fillOpacity="0.08" />
          <path d="M152 78 L174 116 L184 164 L194 208 L198 222 L186 224 L178 208 L166 166 L154 122 Z" fill="currentColor" fillOpacity="0.08" />
          <path d="M80 232 L74 282 L80 328 L78 368 L74 402 L86 408 L94 398 L98 366 L102 328 L106 250 Z" fill="currentColor" fillOpacity="0.08" />
          <path d="M140 232 L146 282 L140 328 L142 368 L146 402 L134 408 L126 398 L122 366 L118 328 L114 250 Z" fill="currentColor" fillOpacity="0.08" />
        </g>

        {/* TRAPEZIUS (Upper/Mid diamond) */}
        <path
          d="M100 58 L76 74 L92 98 L110 128 L128 98 L144 74 L120 58 Z"
          {...muscleProps('trapezius', 'Trapezius')}
        />

        {/* REAR DELTOIDS */}
        <path d="M74 75 Q60 80 58 100 L68 108 Q77 96 78 82 Z" {...muscleProps('rear_deltoids', 'Rear Deltoids')} />
        <path d="M146 75 Q160 80 162 100 L152 108 Q143 96 142 82 Z" {...muscleProps('rear_deltoids', 'Rear Deltoids')} />

        {/* SIDE DELTOIDS (Outer cap) */}
        <path d="M58 84 Q51 94 52 108 L59 109 Q60 96 58 84 Z" {...muscleProps('side_deltoids', 'Side Deltoids')} />
        <path d="M162 84 Q169 94 168 108 L161 109 Q160 96 162 84 Z" {...muscleProps('side_deltoids', 'Side Deltoids')} />

        {/* TRICEPS (Horseshoe posterior arm) */}
        <path d="M56 113 Q45 128 45 154 L58 158 Q66 138 66 116 Z" {...muscleProps('triceps', 'Triceps')} />
        <path d="M164 113 Q175 128 175 154 L162 158 Q154 138 154 116 Z" {...muscleProps('triceps', 'Triceps')} />

        {/* FOREARMS */}
        <path d="M44 159 Q34 178 28 205 L38 207 Q48 186 55 163 Z" {...muscleProps('forearms', 'Forearms')} />
        <path d="M176 159 Q186 178 192 205 L182 207 Q172 186 165 163 Z" {...muscleProps('forearms', 'Forearms')} />

        {/* LATISSIMUS DORSI (V-taper wings) */}
        <path d="M74 106 L94 108 L103 144 L96 184 L81 174 Q73 140 74 106 Z" {...muscleProps('lats', 'Latissimus Dorsi')} />
        <path d="M146 106 L126 108 L117 144 L124 184 L139 174 Q147 140 146 106 Z" {...muscleProps('lats', 'Latissimus Dorsi')} />

        {/* LOWER BACK (Erector spinae columns) */}
        <path d="M98 148 L108 134 L108 196 L94 196 Z" {...muscleProps('lower_back', 'Lower Back')} />
        <path d="M122 148 L112 134 L112 196 L126 196 Z" {...muscleProps('lower_back', 'Lower Back')} />

        {/* GLUTES (Gluteus Maximus & Medius) */}
        <path d="M80 198 Q105 194 109 216 L108 242 Q86 248 76 226 Z" {...muscleProps('glutes', 'Glutes')} />
        <path d="M140 198 Q115 194 111 216 L112 242 Q134 248 144 226 Z" {...muscleProps('glutes', 'Glutes')} />

        {/* HAMSTRINGS */}
        <path d="M79 242 L104 246 L99 314 L81 312 Q74 278 79 242 Z" {...muscleProps('hamstrings', 'Hamstrings')} />
        <path d="M141 242 L116 246 L121 314 L139 312 Q146 278 141 242 Z" {...muscleProps('hamstrings', 'Hamstrings')} />

        {/* CALVES (Gastrocnemius medial/lateral heads) */}
        <path d="M80 328 Q72 356 80 388 L90 390 Q98 358 96 328 Z" {...muscleProps('calves', 'Calves')} />
        <path d="M140 328 Q148 356 140 388 L130 390 Q122 358 124 328 Z" {...muscleProps('calves', 'Calves')} />
      </svg>
    </div>
  );

  return (
    <div className="space-y-3">
      <div
        className={`grid gap-4 items-center justify-items-center ${
          view === 'both' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {(view === 'both' || view === 'front') && renderFront()}
        {(view === 'both' || view === 'back') && renderBack()}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-[#5A6270] dark:text-[#949BA6]">
        {mode === 'recovery' ? (
          <>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Ready</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-yellow-500" /> Recovering</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-orange-600" /> High Fatigue</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-600" /> Stop / Pain</span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-orange-600" /> Selected / Primary</span>
            {secondarySet.size > 0 && (
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Secondary</span>
            )}
            <span className="text-[10px]">Tap any muscle group to inspect</span>
          </>
        )}
      </div>
    </div>
  );
}
