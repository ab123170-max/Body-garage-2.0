import React, { useEffect, useState } from 'react';
import {
  BRAND_ICON_512_PATH,
  BRAND_SPLASH_PATH,
  BRAND_TAGLINE,
  BRAND_TITLE,
} from '../../config/brand';

const SPLASH_SESSION_KEY = 'muscle_mania_splash_seen_v1';

export function MuscleManiaSplash() {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'gone'>(() => {
    if (typeof window === 'undefined') return 'gone';
    try {
      return window.sessionStorage.getItem(SPLASH_SESSION_KEY) === '1' ? 'gone' : 'visible';
    } catch {
      return 'visible';
    }
  });

  useEffect(() => {
    if (phase === 'gone') return;
    const fadeTimer = window.setTimeout(() => {
      setPhase('fading');
    }, 1150);
    const hideTimer = window.setTimeout(() => {
      setPhase('gone');
      try {
        window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      } catch {
        // Ignore storage errors in restricted WebViews
      }
    }, 1600);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [phase]);

  if (phase === 'gone') return null;

  return (
    <div
      role="status"
      aria-label={`Loading ${BRAND_TITLE}`}
      onClick={() => {
        setPhase('gone');
        try {
          window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
        } catch {
          // ignore
        }
      }}
      className={`fixed inset-0 z-[100] h-[100dvh] w-full pt-safe pb-safe px-safe flex flex-col items-center justify-center bg-[#0B0D10] overflow-hidden transition-opacity duration-500 ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <img
        src={BRAND_SPLASH_PATH}
        alt=""
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-50 scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D10] via-[#0B0D10]/70 to-[#0B0D10]/85" />
      <div className="absolute w-64 sm:w-72 h-64 sm:h-72 rounded-full bg-orange-600/20 blur-3xl animate-pulse" />

      <div className="relative z-10 flex flex-col items-center text-center px-5 select-none max-w-full">
        <div className="relative mb-5 sm:mb-6">
          <div className="absolute -inset-2 rounded-[2rem] bg-gradient-to-br from-orange-400/50 to-orange-700/20 blur-md animate-pulse" />
          <img
            src={BRAND_ICON_512_PATH}
            alt={BRAND_TITLE}
            referrerPolicy="no-referrer"
            className="relative w-20 h-20 sm:w-28 sm:h-28 rounded-[1.5rem] sm:rounded-[1.75rem] object-cover border border-orange-500/45 shadow-2xl shadow-black/80"
          />
        </div>

        <h1 className="font-display text-4xl min-[380px]:text-5xl sm:text-6xl font-extrabold tracking-[0.07em] text-white leading-none">
          MUSCLE <span className="text-orange-500">MANIA</span>
        </h1>
        <p className="mt-2.5 text-[11px] sm:text-sm font-semibold tracking-[0.12em] uppercase text-white/75 max-w-xs">
          {BRAND_TAGLINE}
        </p>

        <div className="mt-8 w-36 h-1 rounded-full bg-white/15 overflow-hidden">
          <div className="h-full w-full bg-gradient-to-r from-orange-600 via-amber-400 to-orange-500 animate-pulse" />
        </div>
      </div>
    </div>
  );
}
