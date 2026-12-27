import React, { useState } from 'react';
import { Dumbbell, X } from 'lucide-react';

export function ProgressRing({
  value,
  max,
  size = 64,
  strokeWidth = 5,
  color = '#F97316',
  trackColor,
  label,
  sublabel,
}: {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  label?: string;
  sublabel?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor || 'currentColor'}
          strokeWidth={strokeWidth}
          className={trackColor ? '' : 'text-slate-200 dark:text-slate-800'}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 280ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      {(label || sublabel) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
          {label && <span className="font-mono-num text-xs font-bold text-[#111318] dark:text-[#F2F4F7]">{label}</span>}
          {sublabel && <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">{sublabel}</span>}
        </div>
      )}
    </div>
  );
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-200 to-slate-300 dark:from-[#181C23] dark:to-[#101318] text-slate-600 dark:text-slate-400 p-4 ${className}`}
      >
        <Dumbbell className="w-7 h-7 mb-2 opacity-60" />
        {fallbackTitle && <span className="text-xs font-medium text-center">{fallbackTitle}</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}

export function MetaRow({ items, className = '' }: { items: (string | number | undefined | null)[]; className?: string }) {
  const filtered = items.filter((x) => x !== undefined && x !== null && String(x).trim() !== '');
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5A6270] dark:text-[#949BA6] ${className}`}>
      {filtered.map((item, idx) => (
        <React.Fragment key={idx}>
          {idx > 0 && <span aria-hidden="true">·</span>}
          <span>{item}</span>
        </React.Fragment>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-8 px-4 sm:py-10 sm:px-6 rounded-2xl border border-dashed border-[#D6DBE3] dark:border-[#262C36] bg-[#F9FAFB]/60 dark:bg-[#101318]/60">
      {icon && <div className="mb-3 text-[#5A6270] dark:text-[#949BA6]">{icon}</div>}
      <h4 className="text-sm font-semibold text-[#111318] dark:text-[#F2F4F7]">{title}</h4>
      <p className="text-xs text-[#5A6270] dark:text-[#949BA6] max-w-sm mt-1 leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-4 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold bg-orange-600 hover:bg-orange-500 text-white transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ModalSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} max-h-[92dvh] flex flex-col rounded-t-3xl md:rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-[#F2F4F7] shadow-2xl overflow-hidden pb-safe`}
      >
        <div className="md:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 shrink-0" />
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3 sm:py-4 border-b border-[#E2E5EA] dark:border-[#262C36] shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold leading-snug break-words">{title}</h3>
            {subtitle && <p className="text-[11px] sm:text-xs text-[#5A6270] dark:text-[#949BA6] mt-0.5 leading-snug break-words">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] -mr-2 -mt-0.5 flex items-center justify-center rounded-xl text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-100 dark:hover:bg-[#1C2027] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5">{children}</div>
      </div>
    </div>
  );
}
