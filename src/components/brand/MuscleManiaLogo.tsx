import React from 'react';
import { BRAND_ICON_PATH, BRAND_NAME, BRAND_TAGLINE, BRAND_TITLE } from '../../config/brand';

interface MuscleManiaLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showTagline?: boolean;
  className?: string;
  uppercase?: boolean;
  lightTextOnly?: boolean;
}

const ICON_SIZES = {
  sm: 'w-7 h-7 rounded-lg',
  md: 'w-9 h-9 rounded-xl',
  lg: 'w-11 h-11 sm:w-12 sm:h-12 rounded-2xl',
  xl: 'w-16 h-16 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl',
};

const WORDMARK_SIZES = {
  sm: 'text-[17px] min-[360px]:text-xl leading-none tracking-[0.03em]',
  md: 'text-xl min-[380px]:text-2xl leading-none tracking-[0.04em]',
  lg: 'text-2xl sm:text-3xl leading-none tracking-[0.05em]',
  xl: 'text-3xl sm:text-5xl leading-none tracking-[0.06em]',
};

export function MuscleManiaLogo({
  size = 'md',
  showTagline = false,
  className = '',
  uppercase = true,
  lightTextOnly = false,
}: MuscleManiaLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 min-[380px]:gap-2.5 min-w-0 max-w-full ${className}`}>
      <img
        src={BRAND_ICON_PATH}
        alt={`${BRAND_NAME} logo`}
        referrerPolicy="no-referrer"
        className={`${ICON_SIZES[size]} object-cover shrink-0 border border-orange-500/35 shadow-sm shadow-orange-950/40 bg-[#0B0D10]`}
      />
      <span className="flex flex-col min-w-0 text-left">
        <span
          className={`font-display font-extrabold whitespace-nowrap ${WORDMARK_SIZES[size]} ${
            lightTextOnly ? 'text-white' : 'text-[#111318] dark:text-white'
          }`}
        >
          {uppercase ? (
            <>
              MUSCLE <span className="text-orange-500">MANIA</span>
            </>
          ) : (
            <>
              Muscle <span className="text-orange-500">Mania</span>
            </>
          )}
        </span>
        {showTagline && (
          <span
            className={`text-[10px] font-semibold tracking-wide truncate mt-0.5 ${
              lightTextOnly ? 'text-white/75' : 'text-[#5A6270] dark:text-[#949BA6]'
            }`}
          >
            {BRAND_TAGLINE}
          </span>
        )}
      </span>
    </span>
  );
}

export function MuscleManiaEmblem({
  size = 'lg',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  return (
    <img
      src={BRAND_ICON_PATH}
      alt={BRAND_TITLE}
      referrerPolicy="no-referrer"
      className={`${ICON_SIZES[size]} object-cover shrink-0 border border-orange-500/40 shadow-lg shadow-orange-950/50 bg-[#0B0D10] ${className}`}
    />
  );
}
