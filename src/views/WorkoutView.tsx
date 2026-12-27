import { useEffect, useMemo, useState } from 'react';
import { Activity, BookOpen, Check, ChevronRight, Flame, MessageSquareText, Play, Search, Video } from 'lucide-react';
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

type WorkoutSubTab = 'programs' | 'adaptive' | 'library' | 'trainers' | 'academy';

export function WorkoutView() {
  const {
    db,
    updateSettings,
    launchTrainerWithWorkout,
    openMentor,
    openAcademyRequest,
    setOpenAcademyRequest,
    toast,
  } = useApp();
  const [subTab, setSubTab] = useState<WorkoutSubTab>('programs');

  useEffect(() => {
    if (openAcademyRequest) {
      setSubTab('academy');
      setOpenAcademyRequest(false);
    }
  }, [openAcademyRequest, setOpenAcademyRequest]);
  const [levelFilter, setLevelFilter] = useState<'all' | ExperienceLevel>('all');
  const [selectedProgram, setSelectedProgram] = useState<WorkoutProgram | null>(null);

  // Exercise library state
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<'All' | MuscleGroup>('All');
  const [equipFilter, setEquipFilter] = useState<'All' | EquipmentType>('All');
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);

  // Unified exact-match video player modal & progressive anatomy modal
  const [videoModal, setVideoModal] = useState<{ target: VideoSearchTarget; autoPlay: boolean } | null>(null);
  const [devExercise, setDevExercise] = useState<Exercise | null>(null);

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
      if (muscleFilter !== 'All' && ex.primaryMuscle !== muscleFilter && !ex.secondaryMuscles.includes(muscleFilter)) {
        return false;
      }
      if (equipFilter !== 'All' && ex.equipment !== equipFilter) return false;
      if (q && !ex.name.toLowerCase().includes(q) && !ex.primaryMuscle.toLowerCase().includes(q) && !ex.equipment.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [search, muscleFilter, equipFilter]);

  const activateProgram = (program: WorkoutProgram) => {
    updateSettings({ activeProgramId: program.id, activeProgramDayIndex: 0 });
    toast(`Active program set to ${program.name}`, 'success');
  };

  const startProgramDay = (program: WorkoutProgram, dayIdx: number) => {
    const day = program.days[dayIdx];
    const targetRepsByEx: Record<string, string> = {};
    const targetSetsByEx: Record<string, number> = {};
    const restSecByEx: Record<string, number> = {};
    day.slots.forEach((s) => {
      targetRepsByEx[s.exerciseId] = s.reps;
      targetSetsByEx[s.exerciseId] = s.sets;
      restSecByEx[s.exerciseId] = s.restSec;
    });
    updateSettings({ activeProgramId: program.id, activeProgramDayIndex: dayIdx });
    setSelectedProgram(null);
    launchTrainerWithWorkout({
      programId: program.id,
      programDayId: day.id,
      title: day.title,
      exerciseIds: day.slots.map((s) => s.exerciseId),
      targetRepsByEx,
      targetSetsByEx,
      restSecByEx,
    });
  };

  return (
    <div className="space-y-6">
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

      {subTab === 'adaptive' ? (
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
                        {program.code === 'MM' ? 'Signature Split' : `Program ${program.code}`}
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
              onChange={(e) => setMuscleFilter(e.target.value as 'All' | MuscleGroup)}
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
          </p>

          <div className="rounded-2xl bg-white dark:bg-[#13161B] border border-[#E2E5EA] dark:border-[#222730] divide-y divide-[#E2E5EA] dark:divide-[#1E232B] overflow-hidden">
            {filteredExercises.map((ex) => (
              <div
                key={ex.id}
                className="px-4 sm:px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-[#191D24] transition-colors flex items-center justify-between gap-3"
              >
                <button
                  onClick={() => setSelectedExercise(ex)}
                  className="flex-1 min-w-0 text-left flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-[#111318] dark:text-white truncate">{ex.name}</h4>
                    <MetaRow
                      className="mt-0.5"
                      items={[ex.primaryMuscle, ex.equipment, ex.difficulty, `${ex.defaultSets}×${ex.defaultReps}`, `Tempo ${ex.tempo}`]}
                    />
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#5A6270] dark:text-[#949BA6] shrink-0" />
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
              {selectedProgram.days.map((day, idx) => (
                <div
                  key={day.id}
                  className="rounded-2xl border border-[#E2E5EA] dark:border-[#262C36] overflow-hidden"
                >
                  <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#181C23] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#111318] dark:text-white">
                        Day {day.dayNumber}: {day.title}
                      </h4>
                      <MetaRow items={[day.focusMuscles.join(', '), `~${day.estimatedMinutes} min`, `${day.slots.length} exercises`]} />
                    </div>
                    <button
                      onClick={() => startProgramDay(selectedProgram, idx)}
                      className="min-h-[38px] px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> Train Day {day.dayNumber}
                    </button>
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
                            className="flex-1 min-w-0 text-left flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#111318] dark:text-white truncate">{ex.name}</p>
                              <MetaRow items={[ex.equipment, `RIR ${slot.intensityRir}`, `${slot.restSec}s rest`]} />
                            </div>
                            <span className="font-mono-num text-xs font-semibold text-[#5A6270] dark:text-[#949BA6] shrink-0">
                              {slot.sets} × {slot.reps}
                            </span>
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
              ))}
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
        {selectedExercise && (
          <div className="space-y-5 text-sm">
            {/* Exercise Animation */}
            <StickmanAnimator exercise={selectedExercise} />

            {/* [WATCH DEMONSTRATION VIDEO] + [Search More Videos] */}
            <InlineVideoTriggerBar
              onWatch={() => openExerciseVideos(selectedExercise, true)}
              onSearchMore={() => openExerciseVideos(selectedExercise, false)}
            />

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

            {/* Target Muscles | Equipment | Difficulty */}
            <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#E2E5EA] dark:border-[#262C36] text-xs">
              <div>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Target Muscles</p>
                <p className="font-bold text-[#111318] dark:text-white mt-0.5">
                  {selectedExercise.primaryMuscle}
                  {selectedExercise.secondaryMuscles.length
                    ? ` · ${selectedExercise.secondaryMuscles.join(', ')}`
                    : ''}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Equipment</p>
                <p className="font-bold text-[#111318] dark:text-white mt-0.5">{selectedExercise.equipment}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Difficulty</p>
                <p className="font-bold text-[#111318] dark:text-white mt-0.5 capitalize">{selectedExercise.difficulty}</p>
              </div>
            </div>

            {/* How to Perform */}
            <div className="space-y-2.5">
              <h4 className="font-bold text-[#111318] dark:text-white flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-orange-500" /> How to Perform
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

            {/* Common Mistakes */}
            <div>
              <h4 className="font-bold text-[#111318] dark:text-white mb-1.5 text-xs">Common Mistakes</h4>
              <ul className="space-y-1 text-xs text-[#5A6270] dark:text-[#949BA6] list-disc list-inside">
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

            {/* Sets and Repetitions */}
            <div className="rounded-xl bg-orange-600/8 border border-orange-500/20 p-3.5 space-y-2">
              <h4 className="font-bold text-[#111318] dark:text-white text-xs">Sets and Repetitions</h4>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6]">Recommended</p>
                  <p className="font-mono-num font-bold text-[#111318] dark:text-white">
                    {selectedExercise.defaultSets} × {selectedExercise.defaultReps}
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
        )}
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
    </div>
  );
}
