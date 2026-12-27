/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { HomeView } from './views/HomeView';
import { WorkoutView } from './views/WorkoutView';
import { TrainerView } from './views/TrainerView';
import { NutritionView } from './views/NutritionView';
import { ProgressView } from './views/ProgressView';
import { OnboardingModal } from './views/OnboardingModal';
import { SettingsModal } from './views/SettingsModal';
import { DownloadPageModal } from './views/DownloadPageModal';
import { MentorPanel } from './components/MentorView';
import { ModalSheet } from './components/ui/Primitives';
import { ActiveAlarmOverlay } from './components/bodygarage/ActiveAlarmOverlay';
import { MorningMotivationGate } from './components/motivation/MorningMotivationGate';
import { DailyMotivationHub } from './components/motivation/DailyMotivationHub';
import { TransformationPlannerModal } from './components/transformation/TransformationPlannerModal';
import { MuscleManiaSplash } from './components/brand/MuscleManiaSplash';
import { getProgramById } from './data/programs';

function MainRouter() {
  const {
    db,
    activeTab,
    showMentor,
    mentorInit,
    closeMentor,
    showMorningGate,
    setShowMorningGate,
    showMotivationHub,
    setShowMotivationHub,
    showTransformationPlanner,
    setShowTransformationPlanner,
    launchTrainerWithWorkout,
  } = useApp();

  const handleLaunchTodayWorkout = () => {
    const activeProgram = getProgramById(db.settings.activeProgramId);
    const nextDay = activeProgram.days[db.settings.activeProgramDayIndex % activeProgram.days.length];
    if (!nextDay) return;
    const targetRepsByEx: Record<string, string> = {};
    const targetSetsByEx: Record<string, number> = {};
    const restSecByEx: Record<string, number> = {};
    nextDay.slots.forEach((s) => {
      targetRepsByEx[s.exerciseId] = s.reps;
      targetSetsByEx[s.exerciseId] = s.sets;
      restSecByEx[s.exerciseId] = s.restSec;
    });
    launchTrainerWithWorkout({
      programId: activeProgram.id,
      programDayId: nextDay.id,
      title: nextDay.title,
      exerciseIds: nextDay.slots.map((s) => s.exerciseId),
      targetRepsByEx,
      targetSetsByEx,
      restSecByEx,
    });
  };

  return (
    <AppShell>
      {activeTab === 'home' && <HomeView />}
      {activeTab === 'workout' && <WorkoutView />}
      {activeTab === 'trainer' && <TrainerView />}
      {activeTab === 'nutrition' && <NutritionView />}
      {activeTab === 'progress' && <ProgressView />}
      <OnboardingModal />
      <SettingsModal />
      <DownloadPageModal />
      <ModalSheet
        open={showMentor}
        onClose={closeMentor}
        title="Coach Gemini"
        subtitle="Personal mentor, workout supervisor & tutorial video guide"
        maxWidth="max-w-3xl"
      >
        <MentorPanel
          key={`${mentorInit.mode || 'coach'}-${mentorInit.prompt || ''}-${mentorInit.extraContext?.activeExerciseName || ''}`}
          initialMode={mentorInit.mode}
          initialPrompt={mentorInit.prompt}
          extraContext={mentorInit.extraContext}
          compact
        />
      </ModalSheet>
      <ActiveAlarmOverlay />
      <MorningMotivationGate
        open={showMorningGate}
        onClose={() => setShowMorningGate(false)}
        onStartWorkout={handleLaunchTodayWorkout}
      />
      <DailyMotivationHub
        open={showMotivationHub}
        onClose={() => setShowMotivationHub(false)}
        onStartWorkout={handleLaunchTodayWorkout}
        onOpenMorningGate={() => setShowMorningGate(true)}
      />
      <TransformationPlannerModal
        open={showTransformationPlanner}
        onClose={() => setShowTransformationPlanner(false)}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MuscleManiaSplash />
      <MainRouter />
    </AppProvider>
  );
}
