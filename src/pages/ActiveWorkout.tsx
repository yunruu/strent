import {
  Check,
  Clock,
  Dumbbell,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExerciseLogCard } from '@/components/workout/ExerciseLogCard';
import {
  RestTimerBanner,
  type RestTimerState,
} from '@/components/workout/RestTimerBanner';
import {
  type PrHighlight,
  type WorkoutSummaryData,
  WorkoutSummaryModal,
} from '@/components/workout/WorkoutSummaryModal';
import {
  type ActiveExerciseDraft,
  type ActiveWorkoutLaunchConfig,
  type ExerciseHistoryBaseline,
  buildHistoryBaseline,
  buildInitialExerciseDraft,
  calculateDraftTotalVolume,
  countDraftCompletedSets,
  countDraftPrs,
  createNextSetDraft,
  formatElapsedTimer,
  formatVolume,
  parseNumericInput,
  parseOptionalRpe,
  recomputeExercisePrFlags,
} from '@/components/workout/workoutHelpers';
import { ExercisePicker } from '@/components/workouts/ExercisePicker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getExerciseById } from '@/data';
import { petRepo, profileRepo, workoutRepo } from '@/db/repositories';
import { findReplacementExercise } from '@/engine/fallbackSwap';
import {
  applyWorkoutReward,
  createInitialPetStateInput,
} from '@/engine/petStateMachine';
import { EQUIPMENT_LABELS, MUSCLE_GROUP_LABELS } from '@/lib/fitnessLabels';
import { disposeActiveAIWorkers } from '@/services/aiService';
import type {
  Exercise,
  ExerciseLog,
  SyncCreateInput,
  UnitPreference,
  UserProfile,
} from '@/types';

export interface ActiveWorkoutProps {
  config: ActiveWorkoutLaunchConfig;
  onExit: (destination: 'workouts' | 'history') => void;
}

export function ActiveWorkout({ config, onExit }: ActiveWorkoutProps) {
  const startedAtMsRef = useRef<number>(Date.now());
  const startedAtIsoRef = useRef<string>(new Date(startedAtMsRef.current).toISOString());

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [exercises, setExercises] = useState<ActiveExerciseDraft[]>([]);
  const [baselines, setBaselines] = useState<Record<string, ExerciseHistoryBaseline>>({});
  const [loading, setLoading] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [notes, setNotes] = useState(config.sessionNote ?? '');
  const [showCoachTip, setShowCoachTip] = useState(Boolean(config.coachingTip));

  const [restTimer, setRestTimer] = useState<RestTimerState | null>(null);
  const [restRemaining, setRestRemaining] = useState(0);

  const [swapTargetUid, setSwapTargetUid] = useState<string | null>(null);
  const [pickerMode, setPickerMode] = useState<'add' | 'swap' | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<WorkoutSummaryData | null>(null);

  const unitPref: UnitPreference = profile?.unit_pref ?? 'kg';

  useEffect(() => {
    // Belt-and-suspenders memory release: guarantee zero LLM worker RAM during active logging.
    disposeActiveAIWorkers();

    let cancelled = false;

    async function hydrateWorkout() {
      setLoading(true);
      try {
        const activeProfile = await profileRepo.getActive();
        const resolvedUnit: UnitPreference = activeProfile?.unit_pref ?? 'kg';

        const baselineEntries = await Promise.all(
          config.exercises.map(async (item) => {
            const historyLogs = await workoutRepo.listCompletedLogsForExercise(item.exercise_id);
            return [item.exercise_id, buildHistoryBaseline(historyLogs)] as const;
          }),
        );

        if (cancelled) return;

        const baselineMap: Record<string, ExerciseHistoryBaseline> = {};
        for (const [id, baseline] of baselineEntries) {
          baselineMap[id] = baseline;
        }

        const initialDrafts = config.exercises.map((item) =>
          buildInitialExerciseDraft(
            item,
            baselineMap[item.exercise_id] ?? buildHistoryBaseline([]),
            resolvedUnit,
            config.suggestedWeights?.[item.exercise_id],
          ),
        );

        if (activeProfile) setProfile(activeProfile);
        setBaselines(baselineMap);
        setExercises(initialDrafts);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void hydrateWorkout();

    return () => {
      cancelled = true;
    };
  }, [config]);

  useEffect(() => {
    if (summary) return;
    const interval = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAtMsRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [summary]);

  useEffect(() => {
    if (!restTimer) {
      setRestRemaining(0);
      return;
    }

    const syncRemaining = () => {
      const next = Math.ceil((restTimer.endsAtMs - Date.now()) / 1000);
      if (next <= 0) {
        setRestRemaining(0);
        setRestTimer(null);
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(120);
        }
      } else {
        setRestRemaining(next);
      }
    };

    syncRemaining();
    const interval = window.setInterval(syncRemaining, 250);
    return () => window.clearInterval(interval);
  }, [restTimer]);

  const totalVolume = useMemo(() => calculateDraftTotalVolume(exercises), [exercises]);
  const completedSetsCount = useMemo(() => countDraftCompletedSets(exercises), [exercises]);

  const getBaseline = useCallback(
    (exerciseId: string): ExerciseHistoryBaseline =>
      baselines[exerciseId] ?? buildHistoryBaseline([]),
    [baselines],
  );

  const handleUpdateSetField = useCallback(
    (
      exerciseUid: string,
      setId: string,
      field: 'weight' | 'reps' | 'rpe',
      value: string,
    ) => {
      setFinishError(null);
      setExercises((prev) =>
        prev.map((exercise) => {
          if (exercise.uid !== exerciseUid) return exercise;
          const updatedSets = exercise.sets.map((set) =>
            set.id === setId ? { ...set, [field]: value } : set,
          );
          return {
            ...exercise,
            sets: recomputeExercisePrFlags(updatedSets, getBaseline(exercise.exercise_id)),
          };
        }),
      );
    },
    [getBaseline],
  );

  const handleToggleSetComplete = useCallback(
    (exerciseUid: string, setId: string) => {
      setFinishError(null);
      let triggerTimer: { exerciseName: string; seconds: number } | null = null;

      setExercises((prev) =>
        prev.map((exercise) => {
          if (exercise.uid !== exerciseUid) return exercise;
          const updatedSets = exercise.sets.map((set) => {
            if (set.id !== setId) return set;
            const nextCompleted = !set.is_completed;
            if (nextCompleted && exercise.rest_seconds > 0) {
              const meta = getExerciseById(exercise.exercise_id);
              triggerTimer = {
                exerciseName: meta?.name ?? exercise.exercise_id,
                seconds: exercise.rest_seconds,
              };
            }
            const safeReps =
              nextCompleted && !set.reps.trim() ? String(exercise.target_reps_min) : set.reps;
            return {
              ...set,
              reps: safeReps,
              is_completed: nextCompleted,
            };
          });

          return {
            ...exercise,
            sets: recomputeExercisePrFlags(updatedSets, getBaseline(exercise.exercise_id)),
          };
        }),
      );

      if (triggerTimer) {
        const timerInfo: { exerciseName: string; seconds: number } = triggerTimer;
        setRestTimer({
          exerciseName: timerInfo.exerciseName,
          totalSeconds: timerInfo.seconds,
          endsAtMs: Date.now() + timerInfo.seconds * 1000,
        });
      }
    },
    [getBaseline],
  );

  const handleAddSet = useCallback(
    (exerciseUid: string) => {
      setExercises((prev) =>
        prev.map((exercise) => {
          if (exercise.uid !== exerciseUid) return exercise;
          const baseline = getBaseline(exercise.exercise_id);
          const nextNum = exercise.sets.length + 1;
          const prevLog =
            baseline.previousSets.find((log) => log.set_number === nextNum) ??
            baseline.previousSets[baseline.previousSets.length - 1];
          const lastDraft = exercise.sets[exercise.sets.length - 1];
          const nextSet = createNextSetDraft(
            nextNum,
            prevLog,
            lastDraft,
            exercise.target_reps_min,
            unitPref,
          );
          return {
            ...exercise,
            sets: [...exercise.sets, nextSet],
          };
        }),
      );
    },
    [getBaseline, unitPref],
  );

  const handleRemoveLastSet = useCallback(
    (exerciseUid: string) => {
      setExercises((prev) =>
        prev.map((exercise) => {
          if (exercise.uid !== exerciseUid || exercise.sets.length <= 1) return exercise;
          const last = exercise.sets[exercise.sets.length - 1];
          if (last?.is_completed) return exercise;
          return {
            ...exercise,
            sets: exercise.sets.slice(0, -1),
          };
        }),
      );
    },
    [],
  );

  const loadBaselineForExercise = async (exerciseId: string): Promise<ExerciseHistoryBaseline> => {
    if (baselines[exerciseId]) return baselines[exerciseId];
    const historyLogs = await workoutRepo.listCompletedLogsForExercise(exerciseId);
    const baseline = buildHistoryBaseline(historyLogs);
    setBaselines((prev) => ({ ...prev, [exerciseId]: baseline }));
    return baseline;
  };

  const applyExerciseSwap = async (targetUid: string, replacement: Exercise) => {
    const baseline = await loadBaselineForExercise(replacement.id);
    setExercises((prev) =>
      prev.map((exercise) => {
        if (exercise.uid !== targetUid) return exercise;
        const rebuilt = buildInitialExerciseDraft(
          {
            exercise_id: replacement.id,
            target_sets: exercise.sets.length,
            target_reps_min: exercise.target_reps_min,
            target_reps_max: exercise.target_reps_max,
            rest_seconds: exercise.rest_seconds,
          },
          baseline,
          unitPref,
        );
        return {
          ...rebuilt,
          uid: exercise.uid,
        };
      }),
    );
    setSwapTargetUid(null);
    setPickerMode(null);
  };

  const handleAddExerciseFromCatalog = async (exercise: Exercise) => {
    const baseline = await loadBaselineForExercise(exercise.id);
    const draft = buildInitialExerciseDraft(
      {
        exercise_id: exercise.id,
        target_sets: 3,
        target_reps_min: exercise.default_rep_range.min,
        target_reps_max: exercise.default_rep_range.max,
        rest_seconds: 90,
      },
      baseline,
      unitPref,
    );
    setExercises((prev) => [...prev, draft]);
    setPickerMode(null);
  };

  const handleAdjustRestTimer = (deltaSeconds: number) => {
    setRestTimer((prev) => {
      if (!prev) return null;
      const nextEndsAt = prev.endsAtMs + deltaSeconds * 1000;
      const remaining = Math.ceil((nextEndsAt - Date.now()) / 1000);
      if (remaining <= 0) return null;
      return {
        ...prev,
        totalSeconds: Math.max(prev.totalSeconds, remaining),
        endsAtMs: nextEndsAt,
      };
    });
  };

  const handleFinishWorkout = async () => {
    if (saving) return;

    if (completedSetsCount === 0) {
      setFinishError('Check off at least one completed set before finishing, or tap Cancel.');
      return;
    }

    setSaving(true);
    setFinishError(null);
    setRestTimer(null);

    try {
      const completedAt = new Date().toISOString();
      const durationSeconds = Math.max(
        1,
        Math.floor((Date.now() - startedAtMsRef.current) / 1000),
      );
      const finalVolume = calculateDraftTotalVolume(exercises);
      const finalPrCount = countDraftPrs(exercises);

      const session = await workoutRepo.createSession({
        routine_id: config.routine.id,
        started_at: startedAtIsoRef.current,
        completed_at: completedAt,
        duration_seconds: durationSeconds,
        total_volume: finalVolume,
        notes: notes.trim(),
      });

      const logInputs: Array<SyncCreateInput<ExerciseLog>> = [];
      const prHighlights: PrHighlight[] = [];

      for (const exercise of exercises) {
        const meta = getExerciseById(exercise.exercise_id);
        let persistedSetNumber = 0;

        for (const set of exercise.sets) {
          if (!set.is_completed) continue;
          const reps = Math.floor(parseNumericInput(set.reps));
          if (reps <= 0) continue;

          persistedSetNumber += 1;
          const weight = parseNumericInput(set.weight);
          const rpe = parseOptionalRpe(set.rpe);

          logInputs.push({
            session_id: session.id,
            exercise_id: exercise.exercise_id,
            set_number: persistedSetNumber,
            weight,
            reps,
            rpe,
            is_completed: true,
            is_pr: set.is_pr,
          });

          if (set.is_pr) {
            prHighlights.push({
              exerciseName: meta?.name ?? exercise.exercise_id,
              weight,
              reps,
            });
          }
        }
      }

      await workoutRepo.bulkAddExerciseLogs(logInputs);

      let pet = await petRepo.getActive();
      if (!pet) {
        pet = await petRepo.create(createInitialPetStateInput('Spot', completedAt));
      }

      const reward = applyWorkoutReward(
        pet,
        {
          completedSets: logInputs.length,
          prCount: finalPrCount,
        },
        completedAt,
      );

      await petRepo.update(pet.id, {
        health: reward.nextState.health,
        mood: reward.nextState.mood,
        coins: reward.nextState.coins,
        xp: reward.nextState.xp,
        streak_count: reward.nextState.streak_count,
        last_evaluated_at: reward.nextState.last_evaluated_at,
      });

      setSummary({
        routineName: config.routine.name,
        durationSeconds,
        totalVolume: finalVolume,
        completedSets: logInputs.length,
        prHighlights,
        petName: pet.name,
        reward,
      });
    } catch {
      setFinishError('Could not save workout locally. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const swapTargetExercise = useMemo(
    () => exercises.find((ex) => ex.uid === swapTargetUid) ?? null,
    [exercises, swapTargetUid],
  );

  const smartSwapCandidate = useMemo(() => {
    if (!swapTargetExercise) return null;
    const currentMeta = getExerciseById(swapTargetExercise.exercise_id);
    const excludeIds = exercises.map((ex) => ex.exercise_id);
    const availableEquipment = profile?.equipment ?? [
      'bodyweight',
      'dumbbell',
      'barbell',
      'cable',
      'machine',
      'bench',
    ];

    const altGear = currentMeta
      ? findReplacementExercise(swapTargetExercise.exercise_id, {
          availableEquipment,
          unavailableEquipment: [currentMeta.equipment],
          excludeIds,
          injuries: profile?.injuries ?? '',
        })
      : null;

    return (
      altGear ??
      findReplacementExercise(swapTargetExercise.exercise_id, {
        availableEquipment,
        excludeIds,
        injuries: profile?.injuries ?? '',
      })
    );
  }, [swapTargetExercise, exercises, profile]);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="safe-top sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-2 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowCancelConfirm(true)}
              className="min-h-10 px-2.5 text-muted-foreground hover:text-destructive"
            >
              <X className="size-4" />
              <span>Cancel</span>
            </Button>

            <div className="min-w-0 flex-1 text-center">
              <p className="truncate text-sm font-extrabold tracking-tight text-foreground">
                {config.routine.name}
              </p>
            </div>

            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={() => void handleFinishWorkout()}
              className="min-h-10 px-4 font-bold"
            >
              <Check className="size-4" />
              <span>{saving ? 'Saving...' : 'Finish'}</span>
            </Button>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-xl border border-border/70 bg-secondary/45 px-3 py-2 text-center">
            <div>
              <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Clock className="size-3 text-primary" />
                <span>Time</span>
              </div>
              <p className="text-sm font-extrabold tabular-nums text-foreground">
                {formatElapsedTimer(elapsedSeconds)}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Dumbbell className="size-3 text-primary" />
                <span>Volume</span>
              </div>
              <p className="text-sm font-extrabold tabular-nums text-foreground">
                {formatVolume(totalVolume, unitPref)}
              </p>
            </div>

            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Sets
              </div>
              <p className="text-sm font-extrabold tabular-nums text-primary">
                {completedSetsCount}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main
        className={
          restTimer && restRemaining > 0
            ? 'mx-auto flex w-full max-w-lg flex-1 flex-col gap-3.5 px-4 pt-4 pb-32'
            : 'safe-bottom mx-auto flex w-full max-w-lg flex-1 flex-col gap-3.5 px-4 pt-4 pb-10'
        }
      >
        {finishError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-2xl border border-destructive/40 bg-destructive/15 px-4 py-3 text-xs font-semibold text-destructive"
          >
            <span>{finishError}</span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setFinishError(null)}
              className="shrink-0"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {showCoachTip && config.coachingTip && (
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-primary/35 bg-primary/10 px-4 py-3 text-xs">
            <div className="flex items-start gap-2">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
              <p className="leading-relaxed text-foreground">{config.coachingTip}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss coach cue"
              onClick={() => setShowCoachTip(false)}
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-44 animate-pulse rounded-2xl border border-border bg-card"
              />
            ))}
          </div>
        ) : (
          <>
            {exercises.map((exercise) => (
              <ExerciseLogCard
                key={exercise.uid}
                exercise={exercise}
                unitPref={unitPref}
                onUpdateSetField={handleUpdateSetField}
                onToggleSetComplete={handleToggleSetComplete}
                onAddSet={handleAddSet}
                onRemoveLastSet={handleRemoveLastSet}
                onRequestSwap={(uid) => setSwapTargetUid(uid)}
              />
            ))}

            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={() => setPickerMode('add')}
            >
              <Plus className="size-4" />
              <span>Add Exercise</span>
            </Button>

            <div className="rounded-2xl border border-border bg-card p-4">
              <label
                htmlFor="active-workout-notes"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted-foreground"
              >
                Workout Notes
              </label>
              <textarea
                id="active-workout-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="How did the session feel?"
                className="w-full resize-none rounded-xl border border-border bg-secondary/50 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/40"
              />
            </div>
          </>
        )}
      </main>

      <RestTimerBanner
        timer={restTimer}
        remainingSeconds={restRemaining}
        onAdjust={handleAdjustRestTimer}
        onSkip={() => setRestTimer(null)}
      />

      {swapTargetExercise && pickerMode !== 'swap' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Swap exercise"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-xs"
        >
          <div className="safe-bottom w-full max-w-lg rounded-3xl border border-border bg-card p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Swap Exercise
                </p>
                <h3 className="pt-0.5 text-lg font-extrabold text-foreground">
                  {getExerciseById(swapTargetExercise.exercise_id)?.name ??
                    swapTargetExercise.exercise_id}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close swap dialog"
                onClick={() => setSwapTargetUid(null)}
                className="flex size-9 items-center justify-center rounded-xl border border-border bg-secondary text-muted-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            {smartSwapCandidate && (
              <div className="mt-4 rounded-2xl border border-primary/35 bg-primary/10 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                  Smart Match
                </p>
                <p className="mt-1 text-base font-bold text-foreground">
                  {smartSwapCandidate.name}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Badge variant="secondary" className="text-[11px]">
                    {MUSCLE_GROUP_LABELS[smartSwapCandidate.muscle_group]}
                  </Badge>
                  <Badge variant="outline" className="text-[11px]">
                    {EQUIPMENT_LABELS[smartSwapCandidate.equipment]}
                  </Badge>
                </div>
                <Button
                  type="button"
                  className="mt-3 w-full"
                  onClick={() => void applyExerciseSwap(swapTargetExercise.uid, smartSwapCandidate)}
                >
                  <RefreshCw className="size-4" />
                  <span>Swap to {smartSwapCandidate.name}</span>
                </Button>
              </div>
            )}

            <div className="mt-3 flex flex-col gap-2">
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => setPickerMode('swap')}
              >
                Browse All Exercises
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => setSwapTargetUid(null)}
              >
                Keep Current Exercise
              </Button>
            </div>
          </div>
        </div>
      )}

      {pickerMode && (
        <ExercisePicker
          existingExerciseIds={exercises.map((ex) => ex.exercise_id)}
          onAddExercise={(exercise) => {
            if (pickerMode === 'swap' && swapTargetUid) {
              void applyExerciseSwap(swapTargetUid, exercise);
            } else {
              void handleAddExerciseFromCatalog(exercise);
            }
          }}
          onClose={() => {
            setPickerMode(null);
            if (pickerMode === 'swap') setSwapTargetUid(null);
          }}
        />
      )}

      {showCancelConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Discard active workout"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 shadow-2xl">
            <h3 className="text-lg font-extrabold text-foreground">Discard Workout?</h3>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {completedSetsCount > 0
                ? `You have ${completedSetsCount} completed ${
                    completedSetsCount === 1 ? 'set' : 'sets'
                  }. Canceling will discard this session without saving.`
                : 'Leave this active workout session and return to your routines?'}
            </p>
            <div className="mt-5 flex gap-2">
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                onClick={() => setShowCancelConfirm(false)}
              >
                Keep Logging
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="flex-1"
                onClick={() => onExit('workouts')}
              >
                Discard
              </Button>
            </div>
          </div>
        </div>
      )}

      {summary && (
        <WorkoutSummaryModal
          summary={summary}
          unitPref={unitPref}
          onViewHistory={() => onExit('history')}
          onDone={() => onExit('workouts')}
        />
      )}
    </div>
  );
}

export default ActiveWorkout;
