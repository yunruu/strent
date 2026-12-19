import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createRoutineExerciseFromCatalog,
  filterExerciseCatalog,
  getNextAvailableDayIndex,
  getRoutineMuscleGroups,
  reorderRoutineExercises,
  updateRoutineExerciseField,
} from '@/components/workouts/routineHelpers';
import { EXERCISES, getExerciseById } from '@/data';
import { type StrentDatabase, createDatabase } from '@/db/database';
import { routineRepo } from '@/db/repositories';
import type { RoutineExercise } from '@/types';

describe('routineHelpers', () => {
  const openDbs: StrentDatabase[] = [];

  afterEach(async () => {
    for (const db of openDbs.splice(0)) {
      db.close();
      await db.delete();
    }
  });

  it('filters exercises by query, muscle group, and equipment', () => {
    const chestBarbell = filterExerciseCatalog(EXERCISES, {
      muscleGroup: 'chest',
      equipment: 'barbell',
    });
    expect(chestBarbell.length).toBeGreaterThan(0);
    expect(
      chestBarbell.every((ex) => ex.muscle_group === 'chest' && ex.equipment === 'barbell'),
    ).toBe(true);

    const benchMatches = filterExerciseCatalog(EXERCISES, { query: 'bench' });
    expect(benchMatches.length).toBeGreaterThan(0);
    expect(
      benchMatches.some((ex) => ex.name.toLowerCase().includes('bench')),
    ).toBe(true);
  });

  it('reorders routine exercises cleanly within bounds', () => {
    const list: RoutineExercise[] = [
      { exercise_id: 'a', target_sets: 3, target_reps_min: 8, target_reps_max: 12, rest_seconds: 90 },
      { exercise_id: 'b', target_sets: 3, target_reps_min: 8, target_reps_max: 12, rest_seconds: 90 },
      { exercise_id: 'c', target_sets: 3, target_reps_min: 8, target_reps_max: 12, rest_seconds: 90 },
    ];

    expect(reorderRoutineExercises(list, 1, 'up').map((e) => e.exercise_id)).toEqual(['b', 'a', 'c']);
    expect(reorderRoutineExercises(list, 1, 'down').map((e) => e.exercise_id)).toEqual(['a', 'c', 'b']);
    expect(reorderRoutineExercises(list, 0, 'up').map((e) => e.exercise_id)).toEqual(['a', 'b', 'c']);
    expect(reorderRoutineExercises(list, 2, 'down').map((e) => e.exercise_id)).toEqual(['a', 'b', 'c']);
  });

  it('clamps target sets, reps, and rest while maintaining min <= max reps', () => {
    const initial: RoutineExercise[] = [
      { exercise_id: 'a', target_sets: 3, target_reps_min: 8, target_reps_max: 12, rest_seconds: 90 },
    ];

    const raisedMin = updateRoutineExerciseField(initial, 0, { target_reps_min: 15 });
    expect(raisedMin[0].target_reps_min).toBe(15);
    expect(raisedMin[0].target_reps_max).toBe(15);

    const loweredMax = updateRoutineExerciseField(raisedMin, 0, { target_reps_max: 6 });
    expect(loweredMax[0].target_reps_min).toBe(6);
    expect(loweredMax[0].target_reps_max).toBe(6);

    const clamped = updateRoutineExerciseField(initial, 0, {
      target_sets: 99,
      rest_seconds: 5,
    });
    expect(clamped[0].target_sets).toBe(10);
    expect(clamped[0].rest_seconds).toBe(15);
  });

  it('derives unique primary muscle groups and next available day index', () => {
    const first = EXERCISES[0];
    const second = EXERCISES.find((ex) => ex.muscle_group !== first.muscle_group) ?? EXERCISES[1];

    const exercises = [
      createRoutineExerciseFromCatalog(first),
      createRoutineExerciseFromCatalog(first),
      createRoutineExerciseFromCatalog(second),
    ];

    const groups = getRoutineMuscleGroups({ exercises });
    expect(groups).toEqual([first.muscle_group, second.muscle_group]);

    expect(getNextAvailableDayIndex([{ day_index: 1 }, { day_index: 2 }])).toBe(3);
    expect(
      getNextAvailableDayIndex([
        { day_index: 0 },
        { day_index: 1 },
        { day_index: 2 },
        { day_index: 3 },
        { day_index: 4 },
        { day_index: 5 },
        { day_index: 6 },
      ]),
    ).toBe(1);
  });

  it('creates, edits, reorders, and soft-deletes routines through routineRepo', async () => {
    const db = createDatabase(`strent-routine-mgmt-${crypto.randomUUID()}`);
    openDbs.push(db);

    const exA = getExerciseById(EXERCISES[0].id)!;
    const exB = getExerciseById(EXERCISES[1].id)!;

    const created = await routineRepo.create(
      {
        name: 'Custom Upper',
        day_index: 1,
        exercises: [
          createRoutineExerciseFromCatalog(exA),
          createRoutineExerciseFromCatalog(exB),
        ],
      },
      db,
    );

    const reordered = reorderRoutineExercises(created.exercises, 0, 'down');
    const adjusted = updateRoutineExerciseField(reordered, 0, {
      target_sets: 4,
      rest_seconds: 120,
    });

    const updated = await routineRepo.update(
      created.id,
      { name: 'Upper Strength', day_index: 4, exercises: adjusted },
      db,
    );

    expect(updated?.name).toBe('Upper Strength');
    expect(updated?.day_index).toBe(4);
    expect(updated?.exercises[0].exercise_id).toBe(exB.id);
    expect(updated?.exercises[0].target_sets).toBe(4);
    expect(updated?.exercises[0].rest_seconds).toBe(120);

    const deleted = await routineRepo.softDelete(created.id, db);
    expect(deleted).toBe(true);
    expect(await routineRepo.list(db)).toEqual([]);
  });
});
