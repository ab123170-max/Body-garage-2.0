import { useEffect, useMemo, useState } from 'react';
import { Activity, BookOpen, Check, ChevronRight, Flame, History, MessageSquareText, Play, Search, Video } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { WORKOUT_PROGRAMS } from '../data/programs';
import {
  ALL_EQUIPMENT_TYPES,
  ALL_MUSCLE_GROUPS,
  EXERCISES,
  getExerciseById,
} from '../data/exercises';
import { APP_IMAGES } from '../assets/images';
import { EquipmentType, Exercise, ExperienceLevel, MuscleGroup, WorkoutProgram } from '../types/fitness';
import { MetaRow, ModalSheet, SafeImage } from '../components/ui/Primitives';
import { StickmanAnimator } from '../components/StickmanAnimator';
import { CoreTrainerSuite } from '../components/CoreTrainerSuite';
import { CareerAcademyView } from '../components/CareerAcademyView';
import { BodyGarageView } from '../components/BodyGarageView';
import { ExerciseVideoModal, InlineVideoTriggerBar } from '../components/ExerciseVideoPlayer';
import { ExerciseDevelopmentModal } from '../components/bodygarage/ExerciseDevelopmentModal';
import { VideoSearchTarget } from '../engines/videoSearch';
import {
  WORKOUT_CATEGORY_LIST,
  WorkoutCategoryIcon,
  WorkoutCategoryId,
  matchesWorkoutCategory,
} from '../components/visuals/WorkoutCategoryIcon';
import { ExerciseIllustration } from '../components/visuals/ExerciseIllustration';
import { AnimatedExerciseIcon } from '../components/visuals/AnimatedExerciseIcon';
import { getStickmanEducationProfile } from '../engines/stickmanEducationEngine';
import { computeRecommendedWeight, getExerciseIllustrationSpec } from '../engines/exerciseIllustrationEngine';
import { EquipmentGuidePanel } from '../components/EquipmentGuidePanel';
import { ExerciseHistoryModal } from '../components/memory/ExerciseHistoryModal';
import { PlanDayEditorModal } from '../components/workout/PlanDayEditorModal';
import {
  buildSyncedTrainerDraft,
  getEffectiveProgram,
  isProgramDayCustomized,
} from '../engines/workoutSyncEngine';
import { computeSmartWeightRecommendation, getLastSessionSnapshot } from '../engines/workoutMemoryEngine';
import { formatWeight, shortDateLabel } from '../engines/science';

export type WorkoutSubTab = 'programs' | 'equipment' | 'adaptive' | 'library' | 'trainers' | 'academy';

interface WorkoutViewProps {
  initialSubTab?: WorkoutSubTab;
  embedded?: boolean;
}

export function WorkoutView({ initialSubTab, embedded = false }: WorkoutViewProps = {}) {
  const {
    db,
    updateSettings,
    launchTrainerWithWorkout,
    openMentor,
    openAcademyRequest,
    setOpenAcademyRequest,
    toast,
  } = useApp();
  const [subTab, setSubTab] = useState<WorkoutSubTab>(initialSubTab || 'programs');

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (openAcademyRequest) {
      setSubTab('academy');
      setOpenAcademyRequest(false);
    }
  }, [openAcademyRequest, setOpenAcademyRequest]);

  useEffect(() => {
    const valid: WorkoutSubTab[] = ['programs', 'equipment', 'adaptive', 'library', 'trainers', 'academy'];
    const applyRequested = () => {
      try {
        if (sessionStorage.getItem('mm_open_equipment_tab') === '1') {
          sessionStorage.removeItem('mm_open_equipment_tab');
          setSubTab('equipment');
          return;
        }
        const req = sessionStorage.getItem('mm_open_workout_subtab') as WorkoutSubTab | null;
        if (req && valid.includes(req)) {
          sessionStorage.removeItem('mm_open_workout_subtab');
          setSubTab(req);
        }
      } catch {
        // ignore
      }
    };
    applyRequested();
    window.addEventListener('mm:workout-subtab', applyRequested);
    return () => window.removeEventListener('mm:workout-subtab', applyRequested);
  }, []);
  const [levelFilter, setLevelFilter] = useState<'all' | ExperienceLevel>('all');
  const [selectedProgram, setSelectedProgram] = useState<WorkoutProgram | null>(null);

  // Exercise library state
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<'All' | MuscleGroup>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | WorkoutCategoryId>('All');
  const [equipFilter, setEquipFilter] = useState<'All' | EquipmentType>('All');
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);

  // Unified exact-match video player modal, progressive anatomy modal & history modal
  const [videoModal, setVideoModal] = useState<{ target: VideoSearchTarget; autoPlay: boolean } | null>(null);
  const [devExercise, setDevExercise] = useState<Exercise | null>(null);
  const [historyExercise, setHistoryExercise] = useState<Exercise | null>(null);
  const [editingDay, setEditingDay] = useState<{ programId: string; dayId: string } | null>(null);

  const openExerciseVideos = (ex: Exercise, autoPlay = true) => {
    setVideoModal({
      autoPlay,
      target: {
        exerciseName: ex.name,
        muscleGroup: ex.primaryMuscle,
        equipment: ex.equipment,
        difficulty: ex.difficulty,
      },
    });
  };

  const filteredPrograms = useMemo(() => {
    return WORKOUT_PROGRAMS.filter((p) => {
      if (db.profile.hypertrophyMode && levelFilter === 'all') {
        return true; // keep all visible with bodybuilding highlighted first
      }
      if (levelFilter !== 'all' && p.recommendedLevel !== levelFilter) return false;
      return true;
    }).sort((a, b) => {
      if (db.profile.hypertrophyMode) {
        return (b.isBodybuildingSpecial ? 1 : 0) - (a.isBodybuildingSpecial ? 1 : 0);
      }
      return 0;
    });
  }, [levelFilter, db.profile.hypertrophyMode]);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EXERCISES.filter((ex) => {
      if (categoryFilter !== 'All' && !matchesWorkoutCategory(ex, categoryFilter)) {
        return false;
      }
      if (muscleFilter !== 'All' && ex.primaryMuscle !== muscleFilter && !ex.secondaryMuscles.includes(muscleFilter)) {
        return false;
      }
      if (equipFilter !== 'All' && ex.equipment !== equipFilter) return false;
      if (q && !ex.name.toLowerCase().includes(q) && !ex.primaryMuscle.toLowerCase().includes(q) && !ex.equipment.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [search, muscleFilter, categoryFilter, equipFilter]);

  const activateProgram = (program: WorkoutProgram) => {
    updateSettings({ activeProgramId: program.id, activeProgramDayIndex: 0 });
    toast(`Active program set to ${program.name}`, 'success');
  };

  const startProgramDay = (program: WorkoutProgram, dayIdx: number) => {
    const effective = getEffectiveProgram(program.id, db.customProgramDays);
    const day = effective.days[dayIdx];
    updateSettings({ activeProgramId: effective.id, activeProgramDayIndex: dayIdx });
    setSelectedProgram(null);
    launchTrainerWithWorkout(buildSyncedTrainerDraft(effective, day, db.profile));
  };

  return (
    <div className="space-y-6">
      {!embedded && (
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#111318] dark:text-white">
            Workout Programs & Library
          </h1>
          <p className="text-xs sm:text-sm text-[#5A6270] dark:text-[#949BA6] mt-1">
            Structured splits A–J, intense bodybuilding routines, and {EXERCISES.length} biomechanically documented exercises.
          </p>
        </div>

        {/* Segmented control */}
        <div className="inline-flex items-center p-1 rounded-xl bg-[#EBECEF] dark:bg-[#161A21] border border-[#E2E5EA] dark:border-[#222730] self-stretch sm:self-auto scroll-rail max-w-full">
          <button
            onClick={() => setSubTab('programs')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'programs'
                ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
            }`}
          >
            Programs ({WORKOUT_PROGRAMS.length})
          </button>
          <button
            onClick={() => setSubTab('equipment')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'equipment'
                ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
            }`}
          >
            Equipment Guide
          </button>
          <button
            onClick={() => setSubTab('trainers')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'trainers'
                ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
            }`}
          >
            5 Trainers
          </button>
          <button
            onClick={() => setSubTab('adaptive')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'adaptive'
                ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
            }`}
          >
            Muscle Mania AI
          </button>
          <button
            onClick={() => setSubTab('academy')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'academy'
                ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
            }`}
          >
            Academy
          </button>
          <button
            onClick={() => setSubTab('library')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'library'
                ? 'bg-white dark:bg-[#232832] text-[#111318] dark:text-white shadow-sm'
                : 'text-[#5A6270] dark:text-[#949BA6] hover:text-[#111318] dark:hover:text-white'
            }`}
          >
            Library ({EXERCISES.length})
          </button>
        </div>
      </div>
      )}

      {subTab === 'equipment' ? (
        <EquipmentGuidePanel
          onSelectExercise={(ex) => setSelectedExercise(ex)}
          onOpenVideo={(ex) => openExerciseVideos(ex, true)}
          onOpenAnatomy={(ex) => setDevExercise(ex)}
          onOpenHistory={(ex) => setHistoryExercise(ex)}
        />
      ) : subTab === 'adaptive' ? (
        <BodyGarageView />
      ) : subTab === 'academy' ? (
        <CareerAcademyView />
      ) : subTab === 'trainers' ? (
        <CoreTrainerSuite />
      ) : subTab === 'programs' ? (
        <div className="space-y-5">
          {/* Level filters */}
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'beginner', 'intermediate', 'advanced'] as const).map((lvl) => (
              <button
                key={lvl}
                onClick={() => setLevelFilter(lvl)}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold capitalize transition-colors border ${
                  levelFilter === lvl
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white dark:bg-[#13161B] text-[#5A6270] dark:text-[#949BA6] border-[#E2E5EA] dark:border-[#222730] hover:border-orange-500/40'
                }`}
              >
                {lvl === 'all' ? 'All levels' : lvl}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredPrograms.map((program) => {
              const isActive = db.settings.activeProgramId === program.id;
              return (
                <article
                  key={program.id}
                  className={`rounded-2xl overflow-hidden bg-white dark:bg-[#13161B] border flex flex-col transition-colors ${
                    isActive
                      ? 'border-orange-500/70'
                      : 'border-[#E2E5EA] dark:border-[#222730] hover:border-orange-500/40'
                  }`}
                >
                  <div className="relative h-40 w-full overflow-hidden">
                    <SafeImage
                      src={APP_IMAGES[program.coverImageKey]}
                      alt={program.name}
                      className="w-full h-full object-cover"
                      fallbackTitle={program.name}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-white">
                      <span className="font-mono-num font-bold tracking-wide">
                        {program.code === '6D'
                          ? '6-Day A/B/C Split'
                          : program.code === 'MM'
                          ? 'Signature Split'
                          : `Program ${program.code}`}
                      </span>
                      {program.isBodybuildingSpecial && (
                        <span className="flex items-center gap-1 text-orange-300 font-semibold">
                          <Flame className="w-3.5 h-3.5" /> Hypertrophy
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col">
                    <h3 className="text-base font-bold text-[#111318] dark:text-white leading-snug">{program.name}</h3>
                    <MetaRow
                      className="mt-1"
                      items={[
                        `${program.durationWeeks} weeks`,
                        `${program.daysPerWeek} days/wk`,
                        program.recommendedLevel,
                      ]}
                    />
                    <p className="text-xs text-[#5A6270] dark:text-[#949BA6] mt-2.5 leading-relaxed flex-1">
                      {program.tagline}
                    </p>
                    <div className="pt-4 mt-4 border-t border-[#E2E5EA] dark:border-[#222730] flex items-center gap-2">
                      <button
                        onClick={() => setSelectedProgram(program)}
                        className="flex-1 min-h-[40px] px-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        View Schedule
                      </button>
                      <button
                        onClick={() => activateProgram(program)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap flex items-center gap-1 ${
                          isActive
                            ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                            : 'bg-transparent border-[#E2E5EA] dark:border-[#262C36] text-[#111318] dark:text-[#F2F4F7] hover:bg-slate-100 dark:hover:bg-[#1C2027]'
                        }`}
                      >
                        {isActive ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Active
                          </>
                        ) : (
                          'Set Active'
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : (
        /* EXERCISE LIBRARY */
        <div className="space-y-4">
          {/* 16 WORKOUT CATEGORY VISUAL ICONS */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#5A6270] dark:text-[#949BA6]">
                Workout Categories ({WORKOUT_CATEGORY_LIST.length})
              </p>
              {categoryFilter !== 'All' && (
                <button
                  onClick={() => setCategoryFilter('All')}
                  className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline"
                >
                  Show All
                </button>
              )}
            </div>
            <div className="scroll-rail flex items-stretch gap-2 pb-1">
              {WORKOUT_CATEGORY_LIST.map((cat) => {
                const isActive = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategoryFilter((prev) => (prev === cat.id ? 'All' : cat.id));
                      setMuscleFilter('All');
                    }}
                    className={`shrink-0 w-[86px] sm:w-[94px] p-2 rounded-2xl border flex flex-col items-center gap-1.5 text-center transition-colors ${
                      isActive
                        ? 'bg-orange-600/12 border-orange-500 text-orange-700 dark:text-orange-300'
                        : 'bg-white dark:bg-[#13161B] border-[#E2E5EA] dark:border-[#222730] text-[#111318] dark:text-[#E2E8F0] hover:border-orange-500/40'
                    }`}
                  >
                    <WorkoutCategoryIcon categoryId={cat.id} size="md" active={isActive} />
                    <span className="text-[11px] font-semibold leading-tight line-clamp-2">{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 relative">
              <Search className="w-4 h-4 text-[#5A6270] dark:text-[#949BA6] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search exercises, muscles, or equipment..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-sm text-[#111318] dark:text-white placeholder:text-[#7A8290] focus:outline-none focus:border-orange-500"
              />
            </div>
            <select
              value={muscleFilter}
              onChange={(e) => {
                setMuscleFilter(e.target.value as 'All' | MuscleGroup);
                if (e.target.value !== 'All') setCategoryFilter('All');
              }}
              aria-label="Filter by muscle group"
              className="sm:col-span-3 min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-sm text-[#111318] dark:text-white focus:outline-none focus:border-orange-500"
            >
              <option value="All">All Muscle Groups</option>
              {ALL_MUSCLE_GROUPS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={equipFilter}
              onChange={(e) => setEquipFilter(e.target.value as 'All' | EquipmentType)}
              aria-label="Filter by equipment"
              className="sm:col-span-3 min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#262C36] text-sm text-[#111318] dark:text-white focus:outline-none focus:border-orange-500"
            >
              <option value="All">All Equipment</option>
              {ALL_EQUIPMENT_TYPES.map((eq) => (
                <option key={eq} value={eq}>
                  {eq}
                </option>
              ))}
            </select>
          </div>

          <p className="text-xs text-[#5A6270] dark:text-[#949BA6]">
            Showing <strong className="font-mono-num text-[#111318] dark:text-white">{filteredExercises.length}</strong> exercises
            {categoryFilter !== 'All' && (
              <>
                {' '}in <strong className="text-orange-600 dark:text-orange-400">{WORKOUT_CATEGORY_LIST.find((c) => c.id === categoryFilter)?.label}</strong>
              </>
            )}
          </p>

          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] divide-y divide-[#E2E5EA] dark:divide-[#1E232B] overflow-hidden">
            {filteredExercises.map((ex) => (
              <div
                key={ex.id}
                className="px-3 sm:px-5 py-3 hover:bg-slate-50 dark:hover:bg-[#191D24] transition-colors flex items-center justify-between gap-2.5 sm:gap-3"
              >
                <button
                  onClick={() => setSelectedExercise(ex)}
                  className="flex-1 min-w-0 text-left flex items-center gap-3"
                >
                  <AnimatedExerciseIcon exercise={ex} size="md" />
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-[#111318] dark:text-white truncate">{ex.name}</h4>
                    <MetaRow
                      className="mt-0.5"
                      items={[ex.primaryMuscle, ex.equipment, ex.difficulty, `${ex.defaultSets}×${ex.defaultReps}`]}
                    />
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#5A6270] dark:text-[#949BA6] shrink-0 hidden min-[380px]:block" />
                </button>
                <button
                  onClick={() => setHistoryExercise(ex)}
                  aria-label={`View ${ex.name} workout history`}
                  title="Workout History"
                  className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 dark:bg-[#1C2027] hover:bg-orange-600 text-[#5A6270] dark:text-[#C5CBD6] hover:text-white flex items-center justify-center gap-1 shrink-0 transition-colors text-[10px] font-bold"
                >
                  <History className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">History</span>
                </button>
                <button
                  onClick={() => setDevExercise(ex)}
                  aria-label={`Open ${ex.name} progressive muscle timeline`}
                  title="Progressive Muscle Anatomy & Timeline"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 dark:bg-[#1C2027] hover:bg-orange-600 text-[#5A6270] dark:text-[#C5CBD6] hover:text-white flex items-center justify-center shrink-0 transition-colors"
                >
                  <Activity className="w-4 h-4" />
                </button>
                <button
                  onClick={() => openExerciseVideos(ex, true)}
                  aria-label={`Watch ${ex.name} demonstration video`}
                  title="Watch demonstration video"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-orange-600/10 hover:bg-orange-600 text-orange-600 dark:text-orange-400 hover:text-white flex items-center justify-center shrink-0 transition-colors"
                >
                  <Video className="w-4 h-4" />
                </button>
              </div>
            ))}
            {filteredExercises.length === 0 && (
              <div className="p-8 text-center text-sm text-[#5A6270] dark:text-[#949BA6]">
                No exercises match those filters. Reset search or equipment filter to browse all {EXERCISES.length} movements.
              </div>
            )}
          </div>
        </div>
      )}

      {/* PROGRAM SCHEDULE MODAL */}
      <ModalSheet
        open={!!selectedProgram}
        onClose={() => setSelectedProgram(null)}
        title={selectedProgram?.name || ''}
        subtitle={
          selectedProgram
            ? `${selectedProgram.durationWeeks} weeks · ${selectedProgram.daysPerWeek} days/wk · ${selectedProgram.recommendedLevel}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {selectedProgram && (
          <div className="space-y-5">
            <p className="text-sm text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{selectedProgram.description}</p>
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#1A1E26] p-3.5 text-xs text-[#111318] dark:text-[#E5E9F0]">
              <strong>Progression rule:</strong> {selectedProgram.progressionRule}
            </div>

            <div className="space-y-4">
              {getEffectiveProgram(selectedProgram.id, db.customProgramDays).days.map((day, idx) => {
                const customized = isProgramDayCustomized(selectedProgram.id, day.id, db.customProgramDays);
                return (
                <div
                  key={day.id}
                  className="rounded-2xl border border-[#E2E5EA] dark:border-[#262C36] overflow-hidden"
                >
                  <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#181C23] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#111318] dark:text-white">
                        Day {day.dayNumber}: {day.title}
                        {customized && (
                          <span className="ml-2 text-[10px] font-semibold text-orange-600 dark:text-orange-400">
                            · Edited
                          </span>
                        )}
                      </h4>
                      <MetaRow items={[day.focusMuscles.join(', '), `~${day.estimatedMinutes} min`, `${day.slots.length} exercises`]} />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                      <button
                        onClick={() => setEditingDay({ programId: selectedProgram.id, dayId: day.id })}
                        className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#232832] border border-[#E2E5EA] dark:border-[#323A47] hover:border-orange-500/50 text-[#111318] dark:text-white text-xs font-semibold whitespace-nowrap"
                      >
                        Edit Plan
                      </button>
                      <button
                        onClick={() => {
                          updateSettings({ activeProgramId: selectedProgram.id, activeProgramDayIndex: idx });
                          setSelectedProgram(null);
                          setSubTab('equipment');
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#232832] border border-[#E2E5EA] dark:border-[#323A47] hover:border-orange-500/50 text-[#111318] dark:text-white text-xs font-semibold whitespace-nowrap"
                      >
                        Equipment
                      </button>
                      <button
                        onClick={() => startProgramDay(selectedProgram, idx)}
                        className="min-h-[38px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" /> Train Day {day.dayNumber}
                      </button>
                    </div>
                  </div>
                  <div className="divide-y divide-[#E2E5EA] dark:divide-[#1E232B]">
                    {day.slots.map((slot) => {
                      const ex = getExerciseById(slot.exerciseId);
                      if (!ex) return null;
                      return (
                        <div
                          key={slot.exerciseId}
                          className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#1A1E26]"
                        >
                          <button
                            onClick={() => setSelectedExercise(ex)}
                            className="flex-1 min-w-0 text-left flex items-center gap-2.5"
                          >
                            <AnimatedExerciseIcon exercise={ex} size="sm" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[#111318] dark:text-white truncate">{ex.name}</p>
                              <MetaRow items={[ex.equipment, `RIR ${slot.intensityRir}`, `${slot.restSec}s rest`]} />
                            </div>
                            <span className="font-mono-num text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] shrink-0">
                              {slot.sets} × {slot.reps}
                            </span>
                          </button>
                          <button
                            onClick={() => setHistoryExercise(ex)}
                            aria-label={`View ${ex.name} history`}
                            className="min-h-[34px] px-2 rounded-lg bg-slate-100 dark:bg-[#1C2027] hover:bg-orange-600 text-[#5A6270] dark:text-[#CBD5E1] hover:text-white text-[10px] font-bold flex items-center gap-1 shrink-0 transition-colors"
                          >
                            <History className="w-3 h-3" /> History
                          </button>
                          <button
                            onClick={() => openExerciseVideos(ex, true)}
                            aria-label={`Watch ${ex.name} video`}
                            className="min-h-[34px] min-w-[34px] rounded-lg bg-orange-600/10 hover:bg-orange-600 text-orange-600 dark:text-orange-400 hover:text-white flex items-center justify-center shrink-0 transition-colors"
                          >
                            <Video className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        )}
      </ModalSheet>

      {/* 12-POINT EXERCISE LEARNING DETAIL MODAL */}
      <ModalSheet
        open={!!selectedExercise}
        onClose={() => setSelectedExercise(null)}
        title={selectedExercise?.name || ''}
        subtitle={
          selectedExercise
            ? `${selectedExercise.primaryMuscle} · ${selectedExercise.equipment} · ${selectedExercise.difficulty}`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {selectedExercise && (() => {
          const illusSpec = getExerciseIllustrationSpec(selectedExercise);
          const recWeight = computeRecommendedWeight(selectedExercise, db);
          const lastSnap = getLastSessionSnapshot(selectedExercise.id, db.workoutSessions);
          const smartRec = computeSmartWeightRecommendation(lastSnap, db.settings.units);
          return (
          <div className="space-y-5 text-sm">
            {/* 1. Dedicated Exercise Visual Illustration */}
            <ExerciseIllustration exercise={selectedExercise} size="detail" />

            {/* LAST SESSION & PERMANENT MEMORY PREVIEW */}
            <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#161B23] border border-[#E2E5EA] dark:border-[#262E3B] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-orange-600 dark:text-orange-400 uppercase tracking-wide text-[10px]">
                  {lastSnap ? `Last Session · ${shortDateLabel(lastSnap.date)}` : 'Workout Memory'}
                </span>
                <button
                  onClick={() => setHistoryExercise(selectedExercise)}
                  className="min-h-[30px] px-2.5 rounded-lg bg-orange-600/15 hover:bg-orange-600 text-orange-700 dark:text-orange-300 hover:text-white text-[10px] font-bold flex items-center gap-1 transition-colors"
                >
                  <History className="w-3 h-3" /> History ({lastSnap?.totalSessionsRecorded || 0})
                </button>
              </div>
              {lastSnap ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num">
                    <div>
                      <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6] block">Weight</span>
                      <strong className="text-[#111318] dark:text-white">{formatWeight(lastSnap.topWeightKg, db.settings.units)}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6] block">Reps</span>
                      <strong className="text-[#111318] dark:text-white">{lastSnap.repsAtTopWeight}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6] block">Sets</span>
                      <strong className="text-[#111318] dark:text-white">{lastSnap.setsCompleted}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#5A6270] dark:text-[#949BA6] block">Best PR</span>
                      <strong className="text-orange-600 dark:text-orange-300">{formatWeight(lastSnap.personalRecordWeightKg, db.settings.units)}</strong>
                    </div>
                  </div>
                  <p className="text-[11px] text-sky-700 dark:text-sky-300 leading-relaxed">
                    <strong>Smart Target:</strong> {smartRec.detail}
                  </p>
                </>
              ) : (
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                  No previous sessions yet. Your first completed workout will be stored permanently offline.
                </p>
              )}
            </div>

            {/* 3, 4 & 5. Primary Muscle | Secondary Muscles | Equipment Required */}
            <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl bg-orange-600/10 border border-orange-500/30 p-3">
                <p className="text-[11px] font-medium text-orange-700 dark:text-orange-300">Primary Muscle</p>
                <p className="font-bold text-[#111318] dark:text-white mt-0.5">{selectedExercise.primaryMuscle}</p>
                <p className="text-[10px] text-[#5A6270] dark:text-orange-200/80 mt-0.5">{illusSpec.primaryLabel}</p>
              </div>
              <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 p-3">
                <p className="text-[11px] font-medium text-sky-700 dark:text-sky-300">Secondary Muscles</p>
                <p className="font-bold text-[#111318] dark:text-white mt-0.5">
                  {selectedExercise.secondaryMuscles.length
                    ? selectedExercise.secondaryMuscles.join(', ')
                    : 'Core Stabilizers'}
                </p>
              </div>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3">
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Equipment Required</p>
                <p className="font-bold text-[#111318] dark:text-white mt-0.5">{illusSpec.equipmentLabel}</p>
              </div>
            </div>

            {/* 7. Sets, Repetitions & Recommended Weight */}
            <div className="rounded-xl bg-orange-600/8 border border-orange-500/25 p-3.5 space-y-2">
              <h4 className="font-bold text-[#111318] dark:text-white text-xs">Sets, Repetitions & Recommended Weight</h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Sets × Reps</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                    {selectedExercise.defaultSets} × {selectedExercise.defaultReps}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">
                    {recWeight.source === 'logged' ? 'Working Weight' : 'Recommended Start'}
                  </p>
                  <p className="font-mono-num font-bold text-orange-700 dark:text-orange-300 leading-snug">
                    {recWeight.display}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Rest</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">{selectedExercise.defaultRestSec}s</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Tempo</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">{selectedExercise.tempo}</p>
                </div>
              </div>
              <p className="text-[11px] text-[#5A6270] dark:text-orange-100/90 leading-relaxed">
                <strong>Coaching cue:</strong> {selectedExercise.hypertrophyFocusNote}
              </p>
            </div>

            {/* Gym Faction-inspired exercise alternatives: swap based on available equipment */}
            {selectedExercise.alternatives.length > 0 && (
              <section className="rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-white dark:bg-[#13161B] p-3.5 space-y-3">
                <div>
                  <h4 className="font-bold text-[#111318] dark:text-white text-xs">Exercise Alternatives</h4>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-1">
                    Choose a similar movement if this equipment is unavailable or you need a different variation.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedExercise.alternatives
                    .map((id) => getExerciseById(id))
                    .filter((exercise): exercise is Exercise => Boolean(exercise))
                    .map((exercise) => (
                      <button
                        key={exercise.id}
                        type="button"
                        onClick={() => setSelectedExercise(exercise)}
                        className="min-h-[64px] rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-[#F7F8FA] dark:bg-[#171B22] hover:border-orange-500/50 p-2.5 text-left flex items-center gap-2.5 transition-colors"
                      >
                        <AnimatedExerciseIcon exercise={exercise} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-bold text-[#111318] dark:text-white">{exercise.name}</span>
                          <span className="block text-[10px] text-[#5A6270] dark:text-[#949BA6] mt-0.5">
                            {exercise.equipment} · {exercise.defaultSets} × {exercise.defaultReps}
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 shrink-0 text-orange-500" />
                      </button>
                    ))}
                </div>
              </section>
            )}

            {/* 9. Demonstration Video & Stickman Form Engine (PRESERVED) */}
            <InlineVideoTriggerBar
              onWatch={() => openExerciseVideos(selectedExercise, true)}
              onSearchMore={() => openExerciseVideos(selectedExercise, false)}
            />

            <StickmanAnimator exercise={selectedExercise} />

            <button
              onClick={() => {
                const ex = selectedExercise;
                setSelectedExercise(null);
                setDevExercise(ex);
              }}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#0F131A] hover:bg-[#19202B] border border-orange-500/45 text-orange-300 text-xs font-bold flex items-center justify-center gap-2"
            >
              <Activity className="w-4 h-4" /> Open Progressive Muscle Anatomy & Timeline (Wk 1–24)
            </button>

            {/* 6. Beginner-Friendly Instructions */}
            <div className="space-y-2.5">
              <h4 className="font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-orange-500" /> Beginner-Friendly Instructions
              </h4>
              <div className="rounded-xl bg-[#F5F6F8] dark:bg-[#171B22] border border-[#E2E5EA] dark:border-[#262C36] p-3.5 text-xs">
                <p className="font-semibold text-[#111318] dark:text-white mb-0.5">Starting Position</p>
                <p className="text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{selectedExercise.startingPosition}</p>
              </div>
              <ol className="space-y-1.5 text-xs text-[#5A6270] dark:text-[#949BA6] list-decimal list-inside leading-relaxed">
                {selectedExercise.execution.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>

            {/* 8. Common Mistakes */}
            <div className="rounded-xl bg-rose-500/6 border border-rose-500/20 p-3.5">
              <h4 className="font-bold text-rose-700 dark:text-rose-300 mb-1.5 text-xs">Common Mistakes to Avoid</h4>
              <ul className="space-y-1 text-xs text-[#5A6270] dark:text-[#CBD5E1] list-disc list-inside leading-relaxed">
                {selectedExercise.commonMistakes.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>

            {/* Breathing Technique */}
            <div>
              <h4 className="font-bold text-[#111318] dark:text-white mb-1 text-xs">Breathing Technique</h4>
              <p className="text-xs text-[#5A6270] dark:text-[#949BA6] leading-relaxed">{selectedExercise.breathing}</p>
            </div>

            {/* Safety Precautions */}
            <div>
              <h4 className="font-bold text-[#111318] dark:text-white mb-1.5 text-xs">Safety Precautions</h4>
              <ul className="space-y-1 text-xs text-[#5A6270] dark:text-[#949BA6] list-disc list-inside">
                {selectedExercise.safetyInstructions.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>

            {/* Beginner & Advanced Variations */}
            {(() => {
              const edu = getStickmanEducationProfile(selectedExercise.animationType, selectedExercise);
              const beginner = edu.variations.find((v) => v.level === 'beginner');
              const advanced = edu.variations.find((v) => v.level === 'advanced');
              if (!beginner && !advanced) return null;
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {beginner && (
                    <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/25 p-3 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                        Beginner Variation
                      </p>
                      <p className="font-bold text-[#111318] dark:text-white">{beginner.label}</p>
                      <p className="text-[11px] text-[#5A6270] dark:text-slate-300 leading-relaxed">
                        {beginner.cue}
                      </p>
                    </div>
                  )}
                  {advanced && (
                    <div className="rounded-xl bg-orange-600/8 border border-orange-500/25 p-3 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-orange-700 dark:text-orange-300">
                        Advanced Variation
                      </p>
                      <p className="font-bold text-[#111318] dark:text-white">{advanced.label}</p>
                      <p className="text-[11px] text-[#5A6270] dark:text-slate-300 leading-relaxed">
                        {advanced.cue}
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}

            {selectedExercise.alternatives.length > 0 && (
              <div>
                <h4 className="font-bold text-[#111318] dark:text-white mb-2 text-xs">Alternative Exercises</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedExercise.alternatives.map((altId) => {
                    const alt = getExerciseById(altId);
                    if (!alt) return null;
                    return (
                      <button
                        key={altId}
                        onClick={() => setSelectedExercise(alt)}
                        className="min-h-[34px] px-3 rounded-lg bg-[#F5F6F8] dark:bg-[#1C2027] border border-[#E2E5EA] dark:border-[#262C36] text-xs font-medium text-[#111318] dark:text-white hover:border-orange-500/40"
                      >
                        {alt.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                onClick={() => {
                  const ex = selectedExercise;
                  setSelectedExercise(null);
                  openMentor({
                    mode: 'video_finder',
                    prompt: `Give me strict hypertrophy coaching cues and verified YouTube form tutorial videos for ${ex.name} (${ex.equipment}).`,
                  });
                }}
                className="min-h-[44px] px-4 rounded-xl border border-[#E2E5EA] dark:border-[#262C36] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2027]"
              >
                <MessageSquareText className="w-4 h-4" /> Ask Coach Gemini
              </button>
              <button
                onClick={() => {
                  const ex = selectedExercise;
                  setSelectedExercise(null);
                  setSelectedProgram(null);
                  launchTrainerWithWorkout({
                    title: `${ex.name} Focus`,
                    exerciseIds: [ex.id],
                  });
                }}
                className="min-h-[44px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" /> Start Workout
              </button>
            </div>
          </div>
          );
        })()}
      </ModalSheet>

      <ExerciseVideoModal
        open={Boolean(videoModal)}
        onClose={() => setVideoModal(null)}
        target={videoModal?.target || null}
        autoPlayFirst={videoModal?.autoPlay ?? true}
      />

      <ExerciseDevelopmentModal
        exercise={devExercise}
        open={Boolean(devExercise)}
        onClose={() => setDevExercise(null)}
        onSelectExercise={(ex) => setDevExercise(ex)}
      />

      <ExerciseHistoryModal
        exercise={historyExercise}
        open={Boolean(historyExercise)}
        onClose={() => setHistoryExercise(null)}
      />

      <PlanDayEditorModal
        open={Boolean(editingDay)}
        onClose={() => setEditingDay(null)}
        programId={editingDay?.programId || db.settings.activeProgramId}
        day={
          editingDay
            ? getEffectiveProgram(editingDay.programId, db.customProgramDays).days.find(
                (d) => d.id === editingDay.dayId
              ) || null
            : null
        }
      />
    </div>
  );
}
