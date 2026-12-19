import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  ChevronRight,
  Dumbbell,
  Pencil,
  Play,
  Plus,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { RoutineEditor } from '@/components/workouts/RoutineEditor';
import {
  getNextAvailableDayIndex,
  getRoutineMuscleGroups,
} from '@/components/workouts/routineHelpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { getExerciseById } from '@/data';
import { routineRepo } from '@/db/repositories';
import { MUSCLE_GROUP_LABELS, getDayLabel } from '@/lib/fitnessLabels';
import type { Routine } from '@/types';

type EditorTarget = { mode: 'create' } | { mode: 'edit'; routine: Routine } | null;

export function Workouts() {
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [loading, setLoading] = useState(true);
  const [editorTarget, setEditorTarget] = useState<EditorTarget>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadRoutines = useCallback(async () => {
    setLoading(true);
    try {
      const items = await routineRepo.list();
      setRoutines(items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRoutines();
  }, [loadRoutines]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const handleStartWorkout = (routine: Routine) => {
    setToastMessage(
      `Ready for "${routine.name}" — Pre-Workout Check-in & Active Logger arrive in Phase 6.`,
    );
  };

  if (editorTarget) {
    return (
      <RoutineEditor
        routine={editorTarget.mode === 'edit' ? editorTarget.routine : null}
        defaultDayIndex={getNextAvailableDayIndex(routines)}
        onCancel={() => setEditorTarget(null)}
        onSaved={async () => {
          setEditorTarget(null);
          await loadRoutines();
        }}
        onDeleted={async () => {
          setEditorTarget(null);
          await loadRoutines();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight">Your Training Split</h2>
          <p className="text-xs text-muted-foreground">
            {routines.length === 0
              ? 'Build or customize your weekly routines.'
              : `${routines.length} active ${routines.length === 1 ? 'routine' : 'routines'} saved locally`}
          </p>
        </div>
        <Button type="button" size="sm" onClick={() => setEditorTarget({ mode: 'create' })}>
          <Plus className="size-4" />
          <span>New Routine</span>
        </Button>
      </div>

      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            role="status"
            className="flex items-start justify-between gap-3 rounded-2xl border border-primary/35 bg-primary/12 px-4 py-3 text-xs font-medium text-foreground"
          >
            <span className="leading-relaxed">{toastMessage}</span>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setToastMessage(null)}
              className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {loading ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((skeleton) => (
            <Card key={skeleton} className="animate-pulse">
              <CardHeader className="p-5">
                <div className="h-5 w-36 rounded-md bg-secondary" />
                <div className="mt-2 h-3.5 w-24 rounded-md bg-secondary/70" />
              </CardHeader>
            </Card>
          ))}
        </div>
      ) : routines.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader className="items-center text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Dumbbell className="size-6" />
            </div>
            <CardTitle className="pt-2">No routines yet</CardTitle>
            <CardDescription>
              Create your first custom workout day and pick exercises from the bundled catalog.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button
              type="button"
              size="lg"
              onClick={() => setEditorTarget({ mode: 'create' })}
            >
              <Plus className="size-4" />
              <span>New Routine</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {routines.map((routine) => {
            const muscles = getRoutineMuscleGroups(routine);
            const visibleMuscles = muscles.slice(0, 4);
            const extraMuscles = Math.max(0, muscles.length - visibleMuscles.length);

            return (
              <Card key={routine.id} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setEditorTarget({ mode: 'edit', routine })}
                  className="block w-full text-left transition-colors hover:bg-secondary/30"
                >
                  <CardHeader className="p-5 pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="default" className="gap-1">
                            <Calendar className="size-3" />
                            <span>{getDayLabel(routine.day_index, 'short')}</span>
                          </Badge>
                          <span className="text-xs font-medium text-muted-foreground">
                            {routine.exercises.length}{' '}
                            {routine.exercises.length === 1 ? 'exercise' : 'exercises'}
                          </span>
                        </div>
                        <CardTitle className="truncate pt-0.5 text-lg">{routine.name}</CardTitle>
                      </div>
                      <ChevronRight className="mt-1 size-5 shrink-0 text-muted-foreground" />
                    </div>

                    {visibleMuscles.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1.5">
                        {visibleMuscles.map((muscle) => (
                          <Badge key={muscle} variant="secondary" className="text-[11px]">
                            {MUSCLE_GROUP_LABELS[muscle]}
                          </Badge>
                        ))}
                        {extraMuscles > 0 && (
                          <Badge variant="outline" className="text-[11px]">
                            +{extraMuscles}
                          </Badge>
                        )}
                      </div>
                    )}
                  </CardHeader>

                  {routine.exercises.length > 0 && (
                    <CardContent className="px-5 pb-3">
                      <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                        {routine.exercises.slice(0, 3).map((item, idx) => {
                          const meta = getExerciseById(item.exercise_id);
                          return (
                            <div
                              key={`${item.exercise_id}-${idx}`}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="truncate text-foreground/90">
                                {meta?.name ?? item.exercise_id}
                              </span>
                              <span className="shrink-0 tabular-nums">
                                {item.target_sets} × {item.target_reps_min}–{item.target_reps_max}
                              </span>
                            </div>
                          );
                        })}
                        {routine.exercises.length > 3 && (
                          <span className="pt-0.5 text-[11px] font-semibold text-primary">
                            +{routine.exercises.length - 3} more exercises
                          </span>
                        )}
                      </div>
                    </CardContent>
                  )}
                </button>

                <CardFooter className="gap-2 border-t border-border/60 px-5 py-3.5">
                  <Button
                    type="button"
                    className="flex-1"
                    onClick={() => handleStartWorkout(routine)}
                  >
                    <Play className="size-4 fill-current" />
                    <span>Start Workout</span>
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    aria-label={`Edit ${routine.name}`}
                    onClick={() => setEditorTarget({ mode: 'edit', routine })}
                  >
                    <Pencil className="size-4" />
                    <span>Edit</span>
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default Workouts;
