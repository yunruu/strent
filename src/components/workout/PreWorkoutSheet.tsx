import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BatteryLow,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  Dumbbell,
  Play,
  RefreshCw,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  extractProgressFileName,
  formatProgressBytes,
} from '@/components/onboarding/onboardingHelpers';
import {
  type ActiveWorkoutLaunchConfig,
  extractSuggestedWeightsFromDiffs,
  formatWeightNumber,
} from '@/components/workout/workoutHelpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getExerciseById } from '@/data';
import { profileRepo, workoutRepo } from '@/db/repositories';
import { applyDeterministicAdjustment } from '@/engine/fallbackSwap';
import { calculateRoutineOverload } from '@/engine/overload';
import { EQUIPMENT_LABELS, getDayLabel } from '@/lib/fitnessLabels';
import { cn } from '@/lib/utils';
import { disposeActiveAIWorkers, refineWorkout } from '@/services/aiService';
import type {
  AdjustmentChip,
  ExerciseLog,
  LLMWorkerProgress,
  PreWorkoutAdjustmentResult,
  Routine,
  UnitPreference,
  UserProfile,
} from '@/types';

export interface PreWorkoutSheetProps {
  routine: Routine | null;
  onClose: () => void;
  onStartWorkout: (config: ActiveWorkoutLaunchConfig) => void;
}

type SheetPhase = 'idle' | 'analyzing' | 'preview';

const CHIP_OPTIONS: ReadonlyArray<{
  id: AdjustmentChip;
  label: string;
  description: string;
  icon: typeof Zap;
}> = [
  {
    id: 'progressive_overload',
    label: '⚡ Suggest Progressive Overload',
    description: 'Calculate weight & rep progressions from recent logs',
    icon: Zap,
  },
  {
    id: 'swap_equipment',
    label: '🏋️ Swap Unavailable Equipment',
    description: 'Tap busy or unavailable exercises to replace them',
    icon: RefreshCw,
  },
  {
    id: 'low_energy',
    label: '🔋 Low Energy / Short on Time',
    description: 'Trim volume & rest to finish fast and protect streak',
    icon: BatteryLow,
  },
];

export function PreWorkoutSheet({
  routine,
  onClose,
  onStartWorkout,
}: PreWorkoutSheetProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [selectedChips, setSelectedChips] = useState<AdjustmentChip[]>([]);
  const [swapExerciseIds, setSwapExerciseIds] = useState<string[]>([]);
  const [customNote, setCustomNote] = useState('');
  const [phase, setPhase] = useState<SheetPhase>('idle');
  const [progress, setProgress] = useState<LLMWorkerProgress | null>(null);
  const [result, setResult] = useState<PreWorkoutAdjustmentResult | null>(null);
  const [recentLogsCache, setRecentLogsCache] = useState<Map<string, ExerciseLog[]> | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const requestTokenRef = useRef(0);

  const unitPref: UnitPreference = profile?.unit_pref ?? 'kg';

  useEffect(() => {
    if (!routine) return;
    let cancelled = false;

    setExpanded(false);
    setSelectedChips([]);
    setSwapExerciseIds([]);
    setCustomNote('');
    setPhase('idle');
    setProgress(null);
    setResult(null);
    setRecentLogsCache(null);

    void profileRepo.getActive().then((active) => {
      if (!cancelled && active) {
        setProfile(active);
      }
    });

    return () => {
      cancelled = true;
      abortRef.current?.abort();
      abortRef.current = null;
      disposeActiveAIWorkers();
    };
  }, [routine]);

  const stopPendingInference = () => {
    requestTokenRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    disposeActiveAIWorkers();
  };

  const handleClose = () => {
    stopPendingInference();
    onClose();
  };

  const handleStartAsIs = () => {
    if (!routine) return;
    stopPendingInference();
    onStartWorkout({
      routine,
      exercises: routine.exercises,
    });
  };

  const toggleChip = (chip: AdjustmentChip) => {
    setSelectedChips((prev) => {
      const exists = prev.includes(chip);
      if (exists) {
        if (chip === 'swap_equipment') {
          setSwapExerciseIds([]);
        }
        return prev.filter((item) => item !== chip);
      }
      return [...prev, chip];
    });
  };

  const toggleSwapExercise = (exerciseId: string) => {
    setSwapExerciseIds((prev) =>
      prev.includes(exerciseId)
        ? prev.filter((id) => id !== exerciseId)
        : [...prev, exerciseId],
    );
  };

  const fetchRoutineLogs = async (targetRoutine: Routine): Promise<Map<string, ExerciseLog[]>> => {
    const entries = await Promise.all(
      targetRoutine.exercises.map(async (item) => {
        const logs = await workoutRepo.getRecentLogsForExercise(item.exercise_id, 3);
        return [item.exercise_id, logs] as const;
      }),
    );
    return new Map(entries);
  };

  const handleRunAnalysis = async () => {
    if (!routine) return;

    stopPendingInference();
    const token = requestTokenRef.current;
    const controller = new AbortController();
    abortRef.current = controller;

    setPhase('analyzing');
    setProgress({ status: 'initiate', message: 'Analyzing recent workout logs...' });

    try {
      const logsByExercise = await fetchRoutineLogs(routine);
      if (token !== requestTokenRef.current || controller.signal.aborted) return;

      setRecentLogsCache(logsByExercise);

      const activeChips: AdjustmentChip[] =
        selectedChips.length > 0 ? selectedChips : ['progressive_overload'];
      const overloadSuggestions = activeChips.includes('progressive_overload')
        ? calculateRoutineOverload(routine, logsByExercise, unitPref)
        : [];

      const adjustment = await refineWorkout(
        routine,
        overloadSuggestions,
        {
          chips: activeChips,
          availableEquipment: profile?.equipment ?? [
            'bodyweight',
            'dumbbell',
            'barbell',
            'cable',
            'machine',
            'bench',
          ],
          swapExerciseIds: activeChips.includes('swap_equipment') ? swapExerciseIds : undefined,
          injuries: profile?.injuries ?? '',
          unitPref,
          weight: profile?.weight,
          note: customNote.trim() || undefined,
          recentLogsByExercise: logsByExercise,
        },
        (nextProgress) => {
          if (token === requestTokenRef.current) {
            setProgress(nextProgress);
          }
        },
        { signal: controller.signal },
      );

      if (token !== requestTokenRef.current || controller.signal.aborted) return;

      disposeActiveAIWorkers();
      setResult(adjustment);
      setPhase('preview');
    } catch {
      if (token !== requestTokenRef.current || controller.signal.aborted) return;
      disposeActiveAIWorkers();
      handleInstantFallback();
    }
  };

  const handleInstantFallback = async () => {
    if (!routine) return;
    stopPendingInference();

    const logsByExercise = recentLogsCache ?? (await fetchRoutineLogs(routine));
    const activeChips: AdjustmentChip[] =
      selectedChips.length > 0 ? selectedChips : ['progressive_overload'];

    const fallbackResult = applyDeterministicAdjustment(
      {
        routine,
        chips: activeChips,
        swap_exercise_ids: activeChips.includes('swap_equipment') ? swapExerciseIds : undefined,
        note: customNote.trim() || undefined,
      },
      {
        profile: {
          equipment: profile?.equipment ?? [
            'bodyweight',
            'dumbbell',
            'barbell',
            'cable',
            'machine',
            'bench',
          ],
          injuries: profile?.injuries ?? '',
          unit_pref: unitPref,
          weight: profile?.weight,
        },
        recentLogsByExercise: logsByExercise,
      },
    );

    setResult(fallbackResult);
    setPhase('preview');
  };

  const handleAcceptAndStart = () => {
    if (!routine || !result) return;
    stopPendingInference();
    onStartWorkout({
      routine,
      exercises: result.exercises,
      suggestedWeights: extractSuggestedWeightsFromDiffs(result.diffs),
      coachingTip: result.coaching_tip,
      sessionNote: customNote.trim() || undefined,
    });
  };

  const canAnalyze = useMemo(() => {
    const swapSelected = selectedChips.includes('swap_equipment');
    const hasSwapTargets = !swapSelected || swapExerciseIds.length > 0;
    const hasAnyInput = selectedChips.length > 0 || customNote.trim().length > 0;
    return hasAnyInput && hasSwapTargets;
  }, [selectedChips, swapExerciseIds, customNote]);

  const progressPercent = useMemo(() => {
    if (!progress) return 10;
    if (progress.status === 'inferring') return 92;
    if (progress.status === 'ready') return 85;
    if (typeof progress.progress === 'number' && Number.isFinite(progress.progress)) {
      return Math.max(5, Math.min(100, Math.round(progress.progress)));
    }
    return 18;
  }, [progress]);

  const trimmedExercises = useMemo(() => {
    if (!routine || !result) return [];
    const remainingIds = new Set(result.exercises.map((ex) => ex.exercise_id));
    const swappedOriginals = new Set(result.diffs.map((diff) => diff.original_exercise_id));
    return routine.exercises.filter(
      (ex) => !remainingIds.has(ex.exercise_id) && !swappedOriginals.has(ex.exercise_id),
    );
  }, [routine, result]);

  return (
    <AnimatePresence>
      {routine && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pre-workout check-in for ${routine.name}`}
          className="fixed inset-0 z-50 flex items-end justify-center"
        >
          <motion.button
            type="button"
            aria-label="Close check-in sheet"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-xs"
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="safe-bottom relative z-10 flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-x border-border bg-card shadow-2xl"
          >
            <div className="flex justify-center pt-3 pb-1">
              <div className="h-1.5 w-12 rounded-full bg-border" />
            </div>

            <div className="flex items-start justify-between gap-3 border-b border-border/70 px-5 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Badge variant="default">{getDayLabel(routine.day_index, 'short')}</Badge>
                  <span className="text-xs font-medium text-muted-foreground">
                    {routine.exercises.length}{' '}
                    {routine.exercises.length === 1 ? 'exercise' : 'exercises'}
                  </span>
                </div>
                <h2 className="truncate pt-1 text-lg font-extrabold tracking-tight text-foreground">
                  {routine.name}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={handleClose}
                className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {phase === 'idle' && (
                <div className="flex flex-col gap-3">
                  <Button
                    type="button"
                    size="lg"
                    className="w-full text-base font-bold"
                    onClick={handleStartAsIs}
                  >
                    <Play className="size-4 fill-current" />
                    <span>Start Workout As-Is</span>
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="w-full justify-between"
                    onClick={() => setExpanded((prev) => !prev)}
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="size-4 text-primary" />
                      <span>Adjust / Analyze Progress</span>
                    </span>
                    {expanded ? (
                      <ChevronUp className="size-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="size-4 text-muted-foreground" />
                    )}
                  </Button>

                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="flex flex-col gap-3 pt-2">
                          <div className="flex flex-col gap-2">
                            {CHIP_OPTIONS.map((chip) => {
                              const active = selectedChips.includes(chip.id);
                              return (
                                <button
                                  key={chip.id}
                                  type="button"
                                  onClick={() => toggleChip(chip.id)}
                                  className={cn(
                                    'flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors',
                                    active
                                      ? 'border-primary bg-primary/14 text-foreground'
                                      : 'border-border bg-secondary/40 text-foreground hover:bg-secondary/70',
                                  )}
                                >
                                  <div className="min-w-0">
                                    <div className="text-sm font-bold">{chip.label}</div>
                                    <div className="text-xs text-muted-foreground">
                                      {chip.description}
                                    </div>
                                  </div>
                                  <div
                                    className={cn(
                                      'flex size-6 shrink-0 items-center justify-center rounded-full border',
                                      active
                                        ? 'border-primary bg-primary text-primary-foreground'
                                        : 'border-border bg-background',
                                    )}
                                  >
                                    {active && <Check className="size-3.5 stroke-[3]" />}
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {selectedChips.includes('swap_equipment') && (
                            <div className="rounded-2xl border border-border bg-secondary/35 p-3.5">
                              <p className="pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                Tap exercises to swap
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {routine.exercises.map((item) => {
                                  const meta = getExerciseById(item.exercise_id);
                                  const selected = swapExerciseIds.includes(item.exercise_id);
                                  return (
                                    <button
                                      key={item.exercise_id}
                                      type="button"
                                      onClick={() => toggleSwapExercise(item.exercise_id)}
                                      className={cn(
                                        'inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors',
                                        selected
                                          ? 'border-primary bg-primary text-primary-foreground'
                                          : 'border-border bg-card text-foreground hover:bg-secondary',
                                      )}
                                    >
                                      <Dumbbell className="size-3.5 shrink-0" />
                                      <span>{meta?.name ?? item.exercise_id}</span>
                                      {meta && (
                                        <span
                                          className={cn(
                                            'text-[10px]',
                                            selected
                                              ? 'text-primary-foreground/80'
                                              : 'text-muted-foreground',
                                          )}
                                        >
                                          ({EQUIPMENT_LABELS[meta.equipment]})
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                              {swapExerciseIds.length === 0 && (
                                <p className="pt-2 text-[11px] text-warning">
                                  Select at least one exercise to replace.
                                </p>
                              )}
                            </div>
                          )}

                          <div>
                            <label
                              htmlFor="preworkout-note"
                              className="mb-1.5 block text-xs font-semibold text-muted-foreground"
                            >
                              Optional quick note
                            </label>
                            <input
                              id="preworkout-note"
                              type="text"
                              value={customNote}
                              onChange={(e) => setCustomNote(e.target.value)}
                              placeholder="e.g., shoulder feels tight, only 30 mins"
                              maxLength={140}
                              className="h-11 w-full rounded-xl border border-border bg-secondary/60 px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/40"
                            />
                          </div>

                          <div className="flex flex-col gap-2 pt-1">
                            <Button
                              type="button"
                              size="lg"
                              disabled={!canAnalyze}
                              onClick={() => void handleRunAnalysis()}
                            >
                              <Sparkles className="size-4" />
                              <span>Analyze & Preview Changes</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={!canAnalyze}
                              onClick={() => void handleInstantFallback()}
                            >
                              Skip AI & Use Preloaded Rules
                            </Button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {phase === 'analyzing' && (
                <div className="flex flex-col gap-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                      <Cpu className="size-5 animate-pulse" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-foreground">
                        {progress?.status === 'inferring'
                          ? 'Generating tailored workout plan...'
                          : 'Preparing local AI model...'}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {progress?.message ??
                          extractProgressFileName(progress?.file) ??
                          'Running on-device WebGPU / WASM inference'}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-300"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] tabular-nums text-muted-foreground">
                      <span>{progressPercent}%</span>
                      <span>
                        {formatProgressBytes(progress?.loaded, progress?.total) ??
                          'Cached locally after first load'}
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      className="flex-1"
                      onClick={() => void handleInstantFallback()}
                    >
                      Use Preloaded Rules
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleStartAsIs}
                    >
                      Start As-Is
                    </Button>
                  </div>
                </div>
              )}

              {phase === 'preview' && result && (
                <div className="flex flex-col gap-4">
                  <div className="rounded-2xl border border-primary/35 bg-primary/10 p-4">
                    <div className="flex items-center justify-between gap-2 pb-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary">
                        Coach Cue
                      </span>
                      <Badge variant="default" className="text-[11px]">
                        {result.source === 'llm' ? 'Local AI' : 'Preloaded Rules'}
                      </Badge>
                    </div>
                    <p className="text-sm font-medium leading-relaxed text-foreground">
                      {result.coaching_tip}
                    </p>
                  </div>

                  {result.diffs.length === 0 && trimmedExercises.length === 0 ? (
                    <div className="rounded-2xl border border-border bg-secondary/35 p-4 text-sm text-muted-foreground">
                      No exercsie swaps or weight changes required.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Proposed Adjustments
                      </p>
                      {result.diffs.map((diff, idx) => {
                        const origEx = getExerciseById(diff.original_exercise_id);
                        const nextEx = getExerciseById(diff.updated_exercise_id);
                        const exerciseSwapped =
                          diff.original_exercise_id !== diff.updated_exercise_id;
                        const weightChanged =
                          diff.original_weight !== undefined &&
                          diff.suggested_weight !== undefined &&
                          diff.original_weight !== diff.suggested_weight;
                        const setsOrRepsChanged =
                          diff.original_sets !== diff.suggested_sets ||
                          diff.original_reps_min !== diff.suggested_reps_min ||
                          diff.original_reps_max !== diff.suggested_reps_max;

                        return (
                          <div
                            key={`${diff.original_exercise_id}-${diff.updated_exercise_id}-${idx}`}
                            className="rounded-2xl border border-border bg-secondary/40 p-3.5"
                          >
                            {exerciseSwapped ? (
                              <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                                <span className="text-muted-foreground line-through">
                                  {origEx?.name ?? diff.original_exercise_id}
                                </span>
                                <ArrowRight className="size-3.5 shrink-0 text-primary" />
                                <span className="text-foreground">
                                  {nextEx?.name ?? diff.updated_exercise_id}
                                </span>
                              </div>
                            ) : (
                              <div className="text-sm font-bold text-foreground">
                                {nextEx?.name ?? diff.updated_exercise_id}
                              </div>
                            )}

                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs tabular-nums">
                              {weightChanged && (
                                <Badge variant="default" className="gap-1">
                                  <span>
                                    {formatWeightNumber(diff.original_weight!)}
                                    {unitPref}
                                  </span>
                                  <ArrowRight className="size-3" />
                                  <span>
                                    {formatWeightNumber(diff.suggested_weight!)}
                                    {unitPref}
                                  </span>
                                </Badge>
                              )}
                              {setsOrRepsChanged && (
                                <Badge variant="secondary" className="gap-1">
                                  <span>
                                    {diff.original_sets}×{diff.original_reps_min}–
                                    {diff.original_reps_max}
                                  </span>
                                  <ArrowRight className="size-3" />
                                  <span>
                                    {diff.suggested_sets}×{diff.suggested_reps_min}–
                                    {diff.suggested_reps_max}
                                  </span>
                                </Badge>
                              )}
                            </div>

                            {diff.reason && (
                              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                                {diff.reason}
                              </p>
                            )}
                          </div>
                        );
                      })}

                      {trimmedExercises.map((ex) => {
                        const meta = getExerciseById(ex.exercise_id);
                        return (
                          <div
                            key={ex.exercise_id}
                            className="flex items-center justify-between gap-2 rounded-2xl border border-border/70 bg-secondary/25 px-3.5 py-2.5 text-xs"
                          >
                            <span className="text-muted-foreground line-through">
                              {meta?.name ?? ex.exercise_id}
                            </span>
                            <Badge variant="warning" className="text-[11px]">
                              Trimmed for time
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 pt-1">
                    <Button
                      type="button"
                      size="lg"
                      className="w-full font-bold"
                      onClick={handleAcceptAndStart}
                    >
                      <Check className="size-4" />
                      <span>Accept & Start</span>
                    </Button>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={handleStartAsIs}
                      >
                        Keep Original
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setPhase('idle');
                          setExpanded(true);
                        }}
                      >
                        Adjust Chips
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
