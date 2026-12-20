import { AnimatePresence, motion } from 'framer-motion';
import { Check, Plus, RefreshCw, Trash2, Trophy } from 'lucide-react';
import type { ActiveExerciseDraft, WorkoutSetDraft } from '@/components/workout/workoutHelpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { getExerciseById } from '@/data';
import { EQUIPMENT_LABELS, formatRestTime } from '@/lib/fitnessLabels';
import { cn } from '@/lib/utils';
import type { UnitPreference } from '@/types';

export interface ExerciseLogCardProps {
  exercise: ActiveExerciseDraft;
  unitPref: UnitPreference;
  onUpdateSetField: (
    exerciseUid: string,
    setId: string,
    field: 'weight' | 'reps' | 'rpe',
    value: string,
  ) => void;
  onToggleSetComplete: (exerciseUid: string, setId: string) => void;
  onAddSet: (exerciseUid: string) => void;
  onRemoveLastSet: (exerciseUid: string) => void;
  onRequestSwap: (exerciseUid: string) => void;
}

export function ExerciseLogCard({
  exercise,
  unitPref,
  onUpdateSetField,
  onToggleSetComplete,
  onAddSet,
  onRemoveLastSet,
  onRequestSwap,
}: ExerciseLogCardProps) {
  const meta = getExerciseById(exercise.exercise_id);
  const completedCount = exercise.sets.filter((set) => set.is_completed).length;
  const canRemoveLast =
    exercise.sets.length > 1 && !exercise.sets[exercise.sets.length - 1]?.is_completed;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-start justify-between gap-2 space-y-0 border-b border-border/60 p-4 pb-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-base font-extrabold tracking-tight text-foreground">
              {meta?.name ?? exercise.exercise_id}
            </h3>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {meta && (
              <Badge variant="secondary" className="text-[11px]">
                {EQUIPMENT_LABELS[meta.equipment]}
              </Badge>
            )}
            <span className="tabular-nums">
              Target {exercise.target_reps_min}–{exercise.target_reps_max} reps
            </span>
            <span>·</span>
            <span className="tabular-nums">Rest {formatRestTime(exercise.rest_seconds)}</span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded-lg bg-secondary px-2 py-1 text-[11px] font-bold tabular-nums text-muted-foreground">
            {completedCount}/{exercise.sets.length}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label={`Swap ${meta?.name ?? exercise.exercise_id}`}
            onClick={() => onRequestSwap(exercise.uid)}
            className="min-h-9 px-2.5"
          >
            <RefreshCw className="size-3.5" />
            <span>Swap</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-3 pt-2.5">
        <div className="grid grid-cols-[2.25rem_minmax(0,1fr)_4.25rem_3.75rem_3.25rem_2.75rem] items-center gap-1.5 px-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          <span className="text-center">Set</span>
          <span>Previous</span>
          <span className="text-center">{unitPref.toUpperCase()}</span>
          <span className="text-center">Reps</span>
          <span className="text-center">RPE</span>
          <span className="text-center">Done</span>
        </div>

        <div className="flex flex-col gap-1.5">
          {exercise.sets.map((set: WorkoutSetDraft) => (
            <div
              key={set.id}
              className={cn(
                'grid grid-cols-[2.25rem_minmax(0,1fr)_4.25rem_3.75rem_3.25rem_2.75rem] items-center gap-1.5 rounded-xl px-1 py-1.5 transition-colors',
                set.is_completed ? 'bg-primary/12' : 'bg-secondary/35',
              )}
            >
              <div className="flex flex-col items-center justify-center gap-0.5">
                <span
                  className={cn(
                    'text-xs font-extrabold tabular-nums',
                    set.is_completed ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  {set.set_number}
                </span>
                <AnimatePresence>
                  {set.is_completed && set.is_pr && (
                    <motion.span
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: [0.4, 1.2, 1], opacity: 1 }}
                      exit={{ scale: 0.5, opacity: 0 }}
                      transition={{ duration: 0.3 }}
                      aria-label="Personal Record"
                      className="inline-flex items-center gap-0.5 rounded-full bg-warning/20 px-1.5 py-0.5 text-[9px] font-extrabold text-warning"
                    >
                      <Trophy className="size-2.5" />
                      <span>PR</span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              <span className="truncate text-xs tabular-nums text-muted-foreground">
                {set.previousLabel ?? '—'}
              </span>

              <input
                type="text"
                inputMode="decimal"
                value={set.weight}
                onChange={(e) =>
                  onUpdateSetField(exercise.uid, set.id, 'weight', e.target.value)
                }
                placeholder="0"
                aria-label={`Set ${set.set_number} weight in ${unitPref}`}
                className={cn(
                  'h-11 w-full rounded-xl border px-1.5 text-center text-sm font-bold tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/40',
                  set.is_completed
                    ? 'border-primary/40 bg-background/80 text-foreground'
                    : 'border-border bg-background text-foreground',
                )}
              />

              <input
                type="text"
                inputMode="numeric"
                value={set.reps}
                onChange={(e) =>
                  onUpdateSetField(exercise.uid, set.id, 'reps', e.target.value)
                }
                placeholder={String(exercise.target_reps_min)}
                aria-label={`Set ${set.set_number} reps`}
                className={cn(
                  'h-11 w-full rounded-xl border px-1.5 text-center text-sm font-bold tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/40',
                  set.is_completed
                    ? 'border-primary/40 bg-background/80 text-foreground'
                    : 'border-border bg-background text-foreground',
                )}
              />

              <input
                type="text"
                inputMode="decimal"
                value={set.rpe}
                onChange={(e) =>
                  onUpdateSetField(exercise.uid, set.id, 'rpe', e.target.value)
                }
                placeholder="—"
                aria-label={`Set ${set.set_number} RPE`}
                className={cn(
                  'h-11 w-full rounded-xl border px-1 text-center text-xs font-semibold tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/40',
                  set.is_completed
                    ? 'border-primary/40 bg-background/80 text-foreground'
                    : 'border-border bg-background text-muted-foreground',
                )}
              />

              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                aria-pressed={set.is_completed}
                aria-label={
                  set.is_completed
                    ? `Uncheck set ${set.set_number}`
                    : `Complete set ${set.set_number}`
                }
                onClick={() => onToggleSetComplete(exercise.uid, set.id)}
                className={cn(
                  'flex size-11 items-center justify-center rounded-xl border transition-colors',
                  set.is_completed
                    ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                    : 'border-border bg-secondary text-muted-foreground hover:border-primary/50 hover:text-foreground',
                )}
              >
                <Check className="size-5 stroke-[2.75]" />
              </motion.button>
            </div>
          ))}
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="min-h-10 flex-1"
            onClick={() => onAddSet(exercise.uid)}
          >
            <Plus className="size-4" />
            <span>Add Set</span>
          </Button>
          {canRemoveLast && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Remove last set"
              onClick={() => onRemoveLastSet(exercise.uid)}
              className="min-h-10 px-2.5 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
