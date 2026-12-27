import React from 'react';
import {
  Activity,
  Cloud,
  CloudOff,
  Download,
  Dumbbell,
  Flame,
  Home,
  MessageSquareText,
  Moon,
  PlayCircle,
  Settings,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  Utensils,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { NavTab } from '../../types/fitness';
import { getSyncStatusLabel } from '../../engines/syncEngine';
import { MuscleManiaLogo } from '../brand/MuscleManiaLogo';

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'trainer', label: 'Train', icon: PlayCircle },
  { id: 'workout', label: 'Plan', icon: Dumbbell },
  { id: 'nutrition', label: 'Nutrition', icon: Utensils },
  { id: 'progress', label: 'Progress', icon: TrendingUp },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    db,
    activeTab,
    setActiveTab,
    setShowSettings,
    setShowDownloadPage,
    setShowMotivationHub,
    setShowTransformationPlanner,
    setShowOnboarding,
    openMentor,
    updateSettings,
    updateProfile,
    toasts,
    dismissToast,
    storageError,
    syncMeta,
    updateInfo,
  } = useApp();

  const syncStatusLabel = getSyncStatusLabel(syncMeta.status);
  const syncDotClass =
    syncMeta.status === 'online_synced'
      ? 'text-emerald-500'
      : syncMeta.status === 'failed'
      ? 'text-red-500'
      : syncMeta.status === 'offline' || syncMeta.status === 'pending'
      ? 'text-amber-500'
      : 'text-[#5A6270] dark:text-[#949BA6]';

  const toggleTheme = () => {
    updateSettings({ theme: db.settings.theme === 'dark' ? 'light' : 'dark' });
  };

  const toggleHypertrophyMode = () => {
    updateProfile({ hypertrophyMode: !db.profile.hypertrophyMode });
  };

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-clip flex flex-col lg:flex-row bg-[#F5F6F8] dark:bg-[#0B0D10] text-[#111318] dark:text-[#F2F4F7]">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E2E5EA] dark:border-[#1E232B] bg-white dark:bg-[#0F1216] z-30">
        <div className="px-5 py-5 flex items-center justify-between">
          <button
            onClick={() => setActiveTab('home')}
            className="text-left min-w-0 hover:opacity-90 transition-opacity"
            aria-label="Muscle Mania Home"
          >
            <MuscleManiaLogo size="md" showTagline />
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-orange-600/12 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400'
                    : 'text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-100 dark:hover:bg-[#171B22] hover:text-[#111318] dark:hover:text-[#F2F4F7]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-4 border-t border-[#E2E5EA] dark:border-[#1E232B] space-y-2.5">
          <button
            onClick={() => openMentor({ mode: 'coach' })}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <MessageSquareText className="w-4 h-4 shrink-0" />
            <span>Ask Coach Gemini</span>
          </button>

          <button
            onClick={() => setShowMotivationHub(true)}
            className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-orange-500/35 bg-orange-500/8 hover:bg-orange-500/15 text-orange-700 dark:text-orange-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Daily Motivation & Coach</span>
          </button>

          <button
            onClick={() => setShowTransformationPlanner(true)}
            className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <Target className="w-3.5 h-3.5 shrink-0" />
            <span>Transform Planner</span>
          </button>

          {/* Hypertrophy Mode Quick Switch */}
          <button
            onClick={toggleHypertrophyMode}
            className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
              db.profile.hypertrophyMode
                ? 'bg-orange-600/10 border-orange-500/35 text-orange-700 dark:text-orange-300'
                : 'bg-[#F5F6F8] dark:bg-[#161A21] border-[#E2E5EA] dark:border-[#262C36] text-[#5A6270] dark:text-[#949BA6]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Flame className="w-4 h-4 shrink-0" />
              <span className="text-xs font-semibold truncate">Hypertrophy Mode</span>
            </div>
            <span className="text-[11px] font-mono-num font-bold shrink-0">
              {db.profile.hypertrophyMode ? 'ON' : 'OFF'}
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex-1 min-h-[40px] flex items-center justify-center gap-2 rounded-xl text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-100 dark:hover:bg-[#171B22] transition-colors"
            >
              {db.settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {db.settings.theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <button
              onClick={() => setShowSettings(true)}
              aria-label="Profile and Settings"
              className="flex-1 min-h-[40px] flex items-center justify-center gap-2 rounded-xl text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-100 dark:hover:bg-[#171B22] transition-colors"
            >
              <Settings className="w-4 h-4" />
              Profile
            </button>
          </div>
          <button
            onClick={() => setShowDownloadPage(true)}
            className="w-full min-h-[36px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold flex items-center justify-between gap-2 text-[#111318] dark:text-[#E5E9F0] hover:border-orange-500/45 hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
            title="Open official latest APK download and updates page"
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <Download className="w-3.5 h-3.5 shrink-0 text-orange-500" />
              <span className="truncate">Official APK / Updates</span>
            </span>
            {updateInfo?.updateAvailable && (
              <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" aria-label="Update available" />
            )}
          </button>
          <button
            onClick={() => setShowSettings(true)}
            className="w-full min-h-[36px] px-3 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-[11px] font-semibold flex items-center justify-between gap-2 text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-100 dark:hover:bg-[#171B22] transition-colors"
            title="View sync status, version, and settings"
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              {syncMeta.isOnline ? (
                <Cloud className={`w-3.5 h-3.5 shrink-0 ${syncDotClass}`} />
              ) : (
                <CloudOff className={`w-3.5 h-3.5 shrink-0 ${syncDotClass}`} />
              )}
              <span className="truncate">{syncStatusLabel}</span>
            </span>
            {syncMeta.cloudConfigured && syncMeta.pendingCount > 0 && (
              <span className="font-mono-num text-[10px] text-amber-600 dark:text-amber-400 shrink-0">
                {syncMeta.pendingCount}
              </span>
            )}
          </button>
          {!db.profile.onboardingCompleted && (
            <button
              onClick={() => setShowOnboarding(true)}
              className="w-full min-h-[40px] rounded-xl text-xs font-semibold bg-[#111318] dark:bg-white text-white dark:text-[#0B0D10] hover:opacity-90 transition-opacity"
            >
              Complete Profile Setup
            </button>
          )}
        </div>
      </aside>

      {/* MOBILE STICKY TOP BAR (edge-to-edge safe area + zero overflow down to 320px) */}
      <header className="lg:hidden sticky top-0 z-30 w-full pt-safe border-b border-[#E2E5EA] dark:border-[#1E232B] bg-white/95 dark:bg-[#0B0D10]/95 backdrop-blur-md">
        <div className="h-[52px] px-2.5 min-[380px]:px-3.5 px-safe flex items-center justify-between gap-1.5 min-w-0">
          <button
            onClick={() => setActiveTab('home')}
            className="text-left min-w-0 shrink hover:opacity-90 transition-opacity"
            aria-label="Muscle Mania Home"
          >
            <MuscleManiaLogo size="sm" />
          </button>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={() => setShowSettings(true)}
              aria-label={`Sync status: ${syncStatusLabel}`}
              title={syncStatusLabel}
              className={`hidden min-[412px]:flex min-h-[40px] min-w-[36px] items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-[#171B22] ${syncDotClass}`}
            >
              {syncMeta.isOnline ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setShowTransformationPlanner(true)}
              aria-label="Open Automatic Body Transformation Planner"
              title="Transformation Planner"
              className="hidden min-[360px]:flex min-h-[40px] min-w-[36px] items-center justify-center rounded-xl text-emerald-500 hover:bg-emerald-500/10"
            >
              <Target className="w-[18px] h-[18px]" />
            </button>
            <button
              onClick={() => setShowMotivationHub(true)}
              aria-label="Daily Motivation and Accountability Coach"
              title="Daily Motivation"
              className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-xl text-amber-500 hover:bg-amber-500/10"
            >
              <Sparkles className="w-[18px] h-[18px]" />
            </button>
            <button
              onClick={() => openMentor({ mode: 'coach' })}
              aria-label="Ask Coach Gemini"
              className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-xl text-orange-600 dark:text-orange-400 hover:bg-orange-500/10"
            >
              <MessageSquareText className="w-[18px] h-[18px]" />
            </button>
            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="hidden min-[390px]:flex min-h-[40px] min-w-[36px] items-center justify-center rounded-xl text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-100 dark:hover:bg-[#171B22]"
            >
              {db.settings.theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
            <button
              onClick={() => setShowSettings(true)}
              aria-label="Open settings"
              className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-xl text-[#5A6270] dark:text-[#949BA6] hover:bg-slate-100 dark:hover:bg-[#171B22]"
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT VIEWPORT */}
      <main className="flex-1 min-w-0 w-full max-w-full overflow-x-clip lg:pl-64 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:pb-12">
        {storageError && (
          <div className="mx-3 sm:mx-6 mt-3 lg:mx-8 p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2">
            <Activity className="w-4 h-4 shrink-0" />
            <span>Local storage is near capacity. Consider exporting a backup and removing large progress photos.</span>
          </div>
        )}
        {updateInfo?.updateAvailable && (
          <div className="mx-3 sm:mx-6 mt-3 lg:mx-8 p-3 rounded-xl bg-orange-500/12 border border-orange-500/35 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-semibold text-orange-700 dark:text-orange-300 min-w-0">
              <Download className="w-4 h-4 shrink-0" />
              <span>Muscle Mania v{updateInfo.latestVersion} is available — verified update keeps all your data safe.</span>
            </span>
            <button
              onClick={() => setShowDownloadPage(true)}
              className="min-h-[34px] px-3.5 py-1.5 rounded-lg bg-orange-600 text-white text-[11px] font-bold hover:bg-orange-500 shrink-0"
            >
              Update Now
            </button>
          </div>
        )}
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-4 lg:pt-8 min-w-0">{children}</div>
      </main>

      {/* MOBILE 5-DESTINATION BOTTOM NAVIGATION */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 w-full border-t border-[#E2E5EA] dark:border-[#1E232B] bg-white/95 dark:bg-[#0F1216]/95 backdrop-blur-md pb-safe px-safe"
        aria-label="Bottom Navigation"
      >
        <div className="grid grid-cols-5 h-[60px] items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] min-w-0 px-0.5 flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-orange-600 dark:text-orange-400' : 'text-[#5A6270] dark:text-[#949BA6]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[10px] font-semibold tracking-tight leading-none truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* TOAST NOTIFICATIONS */}
      {toasts.length > 0 && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 left-3 right-3 sm:left-auto sm:right-6 z-50 flex flex-col gap-2 sm:max-w-xs pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-xs font-semibold shadow-lg border ${
                t.tone === 'success'
                  ? 'bg-[#13161B] text-white border-emerald-500/40 dark:bg-[#1C2027]'
                  : t.tone === 'warning'
                    ? 'bg-[#13161B] text-white border-amber-500/40 dark:bg-[#1C2027]'
                    : 'bg-[#13161B] text-white border-[#262C36] dark:bg-[#1C2027]'
              }`}
            >
              <span>{t.text}</span>
              <button onClick={() => dismissToast(t.id)} aria-label="Dismiss" className="opacity-70 hover:opacity-100">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
