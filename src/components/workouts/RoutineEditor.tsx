import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Minus,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { ExercisePicker } from '@/components/workouts/ExercisePicker';
import {
  createRoutineExerciseFromCatalog,
  reorderRoutineExercises,
  updateRoutineExerciseField,
} from '@/components/workouts/routineHelpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getExerciseById } from '@/data';
import { routineRepo } from '@/db/repositories';
import {
  DAYS_OF_WEEK,
  EQUIPMENT_LABELS,
  MUSCLE_GROUP_LABELS,
  formatRestTime,
} from '@/lib/fitnessLabels';
import { cn } from '@/lib/utils';
import type { Exercise, Routine, RoutineExercise } from '@/types';

export interface RoutineEditorProps {
  routine: Routine | null;
  defaultDayIndex: number;
  onCancel: () => void;
  onSaved: (routine: Routine) => void;
  onDeleted?: (routineId: string) => void;
}

interface NumberStepperProps {
  label: string;
  valueDisplay: string;
  onDecrement: () => void;
  onIncrement: () => void;
  disableDecrement?: boolean;
  disableIncrement?: boolean;
}

function NumberStepper({
  label,
  valueDisplay,
  onDecrement,
  onIncrement,
  disableDecrement,
  disableIncrement,
}: NumberStepperProps) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border/80 bg-secondary/40 p-2">
      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          disabled={disableDecrement}
          onClick={onDecrement}
          className="flex size-8 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-accent disabled:opacity-35"
        >
          <Minus className="size-3.5" />
        </button>
        <span className="min-w-10 text-center text-xs font-bold tabular-nums text-foreground">
          {valueDisplay}
        </span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          disabled={disableIncrement}
          onClick={onIncrement}
          className="flex size-8 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-accent disabled:opacity-35"
        >
          <Plus className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

export function RoutineEditor({
  routine,
  defaultDayIndex,
  onCancel,
  onSaved,
  onDeleted,
}: RoutineEditorProps) {
  const isEditing = routine !== null;
  const [name, setName] = useState(routine?.name ?? '');
  const [dayIndex, setDayIndex] = useState<number>(routine?.day_index ?? defaultDayIndex);
  const [exercises, setExercises] = useState<RoutineExercise[]>(
    routine ? routine.exercises.map((item) => ({ ...item })) : [],
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const trimmedName = name.trim();
  const canSave = trimmedName.length > 0 && !saving && !deleting;

  const handleAddExercise = (exercise: Exercise) => {
    setExercises((prev) => {
      if (prev.some((item) => item.exercise_id === exercise.id)) return prev;
      return [...prev, createRoutineExerciseFromCatalog(exercise)];
    });
  };

  const handleRemoveExercise = (index: number) => {
    setExercises((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    setExercises((prev) => reorderRoutineExercises(prev, index, direction));
  };

  const handleFieldPatch = (
    index: number,
    patch: Partial<
      Pick<
        RoutineExercise,
        'target_sets' | 'target_reps_min' | 'target_reps_max' | 'rest_seconds'
      >
    >,
  ) => {
    setExercises((prev) => updateRoutineExerciseField(prev, index, patch));
  };

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setErrorMessage(null);

    try {
      let persisted: Routine;
      if (routine) {
        const updated = await routineRepo.update(routine.id, {
          name: trimmedName,
          day_index: dayIndex,
          exercises,
        });
        if (!updated) {
          setErrorMessage('Routine could not be found. It may have been deleted.');
          setSaving(false);
          return;
        }
        persisted = updated;
      } else {
        persisted = await routineRepo.create({
          name: trimmedName,
          day_index: dayIndex,
          exercises,
        });
      }
      onSaved(persisted);
    } catch {
      setErrorMessage('Could not save routine changes locally. Please try again.');
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!routine || deleting) return;
    setDeleting(true);
    setErrorMessage(null);

    try {
      const ok = await routineRepo.softDelete(routine.id);
      if (ok) {
        onDeleted?.(routine.id);
      } else {
        setErrorMessage('Routine could not be deleted.');
        setDeleting(false);
      }
    } catch {
      setErrorMessage('Could not delete routine locally. Please try again.');
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} className="-ml-2">
          <ArrowLeft className="size-4" />
          <span>Back</span>
        </Button>
        <h2 className="text-base font-extrabold tracking-tight">
          {isEditing ? 'Edit Routine' : 'New Routine'}
        </h2>
        <Button type="button" size="sm" disabled={!canSave} onClick={handleSave}>
          <Save className="size-3.5" />
          <span>{saving ? 'Saving...' : 'Save'}</span>
        </Button>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-sm text-destructive">
          {errorMessage}
        </div>
      )}

      <Card>
        <CardContent className="flex flex-col gap-4 pt-5">
          <div className="space-y-1.5">
            <label
              htmlFor="routine-name-input"
              className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
            >
              Routine Name
            </label>
            <input
              id="routine-name-input"
              type="text"
              maxLength={48}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Upper Push, Legs A, Full Body"
              className="h-12 w-full rounded-xl border border-border bg-secondary/50 px-3.5 text-base font-semibold text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/40"
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Assigned Day
            </span>
            <div className="grid grid-cols-7 gap-1.5">
              {DAYS_OF_WEEK.map((day) => {
                const selected = dayIndex === day.index;
                return (
                  <button
                    key={day.index}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDayIndex(day.index)}
                    className={cn(
                      'flex min-h-11 items-center justify-center rounded-xl border text-xs font-bold transition-colors',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Exercises ({exercises.length})
          </h3>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={() => setPickerOpen(true)}>
          <Plus className="size-4" />
          <span>Add Exercise</span>
        </Button>
      </div>

      {exercises.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm font-semibold text-foreground">No exercises added yet</p>
            <p className="text-xs text-muted-foreground">
              Search the 114-movement catalog by muscle group or equipment to build this day.
            </p>
            <Button type="button" onClick={() => setPickerOpen(true)}>
              <Plus className="size-4" />
              <span>Browse Exercise Catalog</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {exercises.map((item, idx) => {
            const meta = getExerciseById(item.exercise_id);
            return (
              <Card key={`${item.exercise_id}-${idx}`}>
                <CardContent className="flex flex-col gap-3 pt-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-secondary text-[11px] font-bold tabular-nums text-muted-foreground">
                          {idx + 1}
                        </span>
                        <h4 className="truncate text-sm font-bold text-foreground">
                          {meta?.name ?? item.exercise_id}
                        </h4>
                      </div>
                      {meta && (
                        <div className="flex flex-wrap gap-1.5 pl-7">
                          <Badge variant="secondary" className="text-[11px]">
                            {MUSCLE_GROUP_LABELS[meta.muscle_group]}
                          </Badge>
                          <Badge variant="outline" className="text-[11px]">
                            {EQUIPMENT_LABELS[meta.equipment]}
                          </Badge>
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="icon"
                        aria-label={`Move ${meta?.name ?? 'exercise'} up`}
                        disabled={idx === 0}
                        onClick={() => handleMove(idx, 'up')}
                        className="size-9 rounded-lg"
                      >
                        <ArrowUp className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="icon"
                        aria-label={`Move ${meta?.name ?? 'exercise'} down`}
                        disabled={idx === exercises.length - 1}
                        onClick={() => handleMove(idx, 'down')}
                        className="size-9 rounded-lg"
                      >
                        <ArrowDown className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${meta?.name ?? 'exercise'}`}
                        onClick={() => handleRemoveExercise(idx)}
                        className="size-9 rounded-lg text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <NumberStepper
                      label="Sets"
                      valueDisplay={`${item.target_sets}`}
                      disableDecrement={item.target_sets <= 1}
                      disableIncrement={item.target_sets >= 10}
                      onDecrement={() =>
                        handleFieldPatch(idx, { target_sets: item.target_sets - 1 })
                      }
                      onIncrement={() =>
                        handleFieldPatch(idx, { target_sets: item.target_sets + 1 })
                      }
                    />
                    <NumberStepper
                      label="Rest"
                      valueDisplay={formatRestTime(item.rest_seconds)}
                      disableDecrement={item.rest_seconds <= 15}
                      disableIncrement={item.rest_seconds >= 300}
                      onDecrement={() =>
                        handleFieldPatch(idx, { rest_seconds: item.rest_seconds - 15 })
                      }
                      onIncrement={() =>
                        handleFieldPatch(idx, { rest_seconds: item.rest_seconds + 15 })
                      }
                    />
                    <NumberStepper
                      label="Min Reps"
                      valueDisplay={`${item.target_reps_min}`}
                      disableDecrement={item.target_reps_min <= 1}
                      disableIncrement={item.target_reps_min >= 50}
                      onDecrement={() =>
                        handleFieldPatch(idx, { target_reps_min: item.target_reps_min - 1 })
                      }
                      onIncrement={() =>
                        handleFieldPatch(idx, { target_reps_min: item.target_reps_min + 1 })
                      }
                    />
                    <NumberStepper
                      label="Max Reps"
                      valueDisplay={`${item.target_reps_max}`}
                      disableDecrement={item.target_reps_max <= 1}
                      disableIncrement={item.target_reps_max >= 100}
                      onDecrement={() =>
                        handleFieldPatch(idx, { target_reps_max: item.target_reps_max - 1 })
                      }
                      onIncrement={() =>
                        handleFieldPatch(idx, { target_reps_max: item.target_reps_max + 1 })
                      }
                    />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-2.5 pt-2">
        <Button type="button" size="lg" className="w-full" disabled={!canSave} onClick={handleSave}>
          <Save className="size-4" />
          <span>{saving ? 'Saving Routine...' : isEditing ? 'Save Changes' : 'Create Routine'}</span>
        </Button>

        {isEditing && !confirmingDelete && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full border-destructive/40 text-destructive hover:bg-destructive/10"
            onClick={() => setConfirmingDelete(true)}
          >
            <Trash2 className="size-4" />
            <span>Delete Routine</span>
          </Button>
        )}

        {isEditing && confirmingDelete && (
          <Card className="border-destructive/50 bg-destructive/10">
            <CardContent className="flex flex-col gap-3 pt-4">
              <p className="text-sm font-semibold text-foreground">
                Delete &ldquo;{routine.name}&rdquo;?
              </p>
              <p className="text-xs text-muted-foreground">
                This removes the routine from your active training split. Past workout logs stay
                preserved in history.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={deleting}
                  onClick={() => setConfirmingDelete(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {pickerOpen && (
        <ExercisePicker
          existingExerciseIds={exercises.map((e) => e.exercise_id)}
          onAddExercise={handleAddExercise}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
