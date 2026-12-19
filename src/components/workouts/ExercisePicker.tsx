import { Check, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { filterExerciseCatalog } from '@/components/workouts/routineHelpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EXERCISES } from '@/data';
import {
  EQUIPMENT_LABELS,
  EQUIPMENT_OPTIONS,
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUP_OPTIONS,
} from '@/lib/fitnessLabels';
import { cn } from '@/lib/utils';
import type { EquipmentType, Exercise, MuscleGroup } from '@/types';

export interface ExercisePickerProps {
  existingExerciseIds: readonly string[];
  onAddExercise: (exercise: Exercise) => void;
  onClose: () => void;
}

export function ExercisePicker({
  existingExerciseIds,
  onAddExercise,
  onClose,
}: ExercisePickerProps) {
  const [query, setQuery] = useState('');
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup | 'all'>('all');
  const [equipment, setEquipment] = useState<EquipmentType | 'all'>('all');

  const existingSet = useMemo(() => new Set(existingExerciseIds), [existingExerciseIds]);

  const filtered = useMemo(
    () => filterExerciseCatalog(EXERCISES, { query, muscleGroup, equipment }),
    [query, muscleGroup, equipment],
  );

  const hasActiveFilters = query.trim().length > 0 || muscleGroup !== 'all' || equipment !== 'all';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add exercises"
      className="fixed inset-0 z-50 flex flex-col bg-background"
    >
      <header className="safe-top border-b border-border/80 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold tracking-tight">Add Exercises</h2>
              <p className="text-xs text-muted-foreground">
                {filtered.length} of {EXERCISES.length} movements
              </p>
            </div>
            <Button type="button" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search bench, squat, lats, dumbbell..."
              aria-label="Search exercises"
              className="h-11 w-full rounded-xl border border-border bg-secondary/60 pl-10 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/40"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setMuscleGroup('all')}
                className={cn(
                  'min-h-8 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors',
                  muscleGroup === 'all'
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                )}
              >
                All Muscles
              </button>
              {MUSCLE_GROUP_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setMuscleGroup(option.id)}
                  className={cn(
                    'min-h-8 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors',
                    muscleGroup === option.id
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setEquipment('all')}
                className={cn(
                  'min-h-8 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors',
                  equipment === 'all'
                    ? 'border-info bg-info/15 text-info'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                )}
              >
                All Gear
              </button>
              {EQUIPMENT_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setEquipment(option.id)}
                  className={cn(
                    'min-h-8 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors',
                    equipment === option.id
                      ? 'border-info bg-info/15 text-info'
                      : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div className="safe-bottom mx-auto flex w-full max-w-lg flex-1 flex-col gap-2 overflow-y-auto px-4 py-3">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-secondary/30 p-8 text-center">
            <p className="text-sm font-semibold text-foreground">No matching exercises</p>
            <p className="text-xs text-muted-foreground">
              Try a different keyword or clear your muscle and equipment filters.
            </p>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setQuery('');
                  setMuscleGroup('all');
                  setEquipment('all');
                }}
              >
                Reset Filters
              </Button>
            )}
          </div>
        ) : (
          filtered.map((exercise) => {
            const alreadyAdded = existingSet.has(exercise.id);
            return (
              <button
                key={exercise.id}
                type="button"
                disabled={alreadyAdded}
                onClick={() => onAddExercise(exercise)}
                className={cn(
                  'flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors',
                  alreadyAdded
                    ? 'border-primary/25 bg-primary/8 opacity-75'
                    : 'border-border bg-card hover:bg-secondary/60 active:scale-[0.99]',
                )}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="truncate text-sm font-bold text-foreground">
                    {exercise.name}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary" className="text-[11px]">
                      {MUSCLE_GROUP_LABELS[exercise.muscle_group]}
                    </Badge>
                    <Badge variant="outline" className="text-[11px]">
                      {EQUIPMENT_LABELS[exercise.equipment]}
                    </Badge>
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {exercise.default_rep_range.min}–{exercise.default_rep_range.max} reps
                    </span>
                  </div>
                </div>
                <div
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-xl border',
                    alreadyAdded
                      ? 'border-primary/40 bg-primary/15 text-primary'
                      : 'border-border bg-secondary text-foreground',
                  )}
                >
                  {alreadyAdded ? <Check className="size-4" /> : <Plus className="size-4" />}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
