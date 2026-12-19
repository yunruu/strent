import { describe, expect, it } from 'vitest';
import {
  calculateOverloadRecommendation,
  calculateRoutineOverload,
  getWeightIncrement,
} from '@/engine/overload';
import type { ExerciseLog, Routine, RoutineExercise } from '@/types';

function makeLog(overrides: Partial<ExerciseLog>): ExerciseLog {
  return {
    id: crypto.randomUUID(),
    session_id: 'session-1',
    exercise_id: 'barbell-bench-press',
    set_number: 1,
    weight: 60,
    reps: 10,
    rpe: 8,
    is_completed: true,
    is_pr: false,
    updated_at: '2026-12-10T10:00:00.000Z',
    deleted_at: null,
    is_synced: false,
    ...overrides,
  };
}

const benchTarget: RoutineExercise = {
  exercise_id: 'barbell-bench-press',
  target_sets: 3,
  target_reps_min: 6,
  target_reps_max: 10,
  rest_seconds: 120,
};

describe('progressive overload engine', () => {
  it('returns null when no completed active logs exist', () => {
    const rec = calculateOverloadRecommendation({
      exercise: benchTarget,
      recentLogs: [
        makeLog({ is_completed: false }),
        makeLog({ deleted_at: '2026-12-11T00:00:00.000Z' }),
      ],
      unitPref: 'kg',
    });
    expect(rec).toBeNull();
  });

  it('adds +2.5kg for barbell when hitting rep ceiling on all sets', () => {
    const logs = [
      makeLog({ set_number: 1, weight: 60, reps: 10 }),
      makeLog({ set_number: 2, weight: 60, reps: 10 }),
      makeLog({ set_number: 3, weight: 60, reps: 11 }),
    ];

    const rec = calculateOverloadRecommendation({
      exercise: benchTarget,
      recentLogs: logs,
      unitPref: 'kg',
    });

    expect(rec?.action).toBe('increase_weight');
    expect(rec?.previous_weight).toBe(60);
    expect(rec?.suggested_weight).toBe(62.5);
    expect(rec?.suggested_reps).toBe(6);
  });

  it('adds +2kg for dumbbell in kg and +5lbs in lbs', () => {
    const dbTarget: RoutineExercise = {
      exercise_id: 'dumbbell-bench-press',
      target_sets: 3,
      target_reps_min: 8,
      target_reps_max: 12,
      rest_seconds: 90,
    };

    const logs = [1, 2, 3].map((set_number) =>
      makeLog({
        exercise_id: 'dumbbell-bench-press',
        set_number,
        weight: 20,
        reps: 12,
      }),
    );

    const recKg = calculateOverloadRecommendation({
      exercise: dbTarget,
      recentLogs: logs,
      unitPref: 'kg',
    });
    expect(recKg?.action).toBe('increase_weight');
    expect(recKg?.suggested_weight).toBe(22);

    const recLbs = calculateOverloadRecommendation({
      exercise: dbTarget,
      recentLogs: logs,
      unitPref: 'lbs',
    });
    expect(recLbs?.action).toBe('increase_weight');
    expect(recLbs?.suggested_weight).toBe(25);
    expect(getWeightIncrement('bodyweight', 'kg')).toBe(0);
  });

  it('progresses reps instead of weight for bodyweight exercises at ceiling', () => {
    const pushUpTarget: RoutineExercise = {
      exercise_id: 'push-up',
      target_sets: 3,
      target_reps_min: 10,
      target_reps_max: 20,
      rest_seconds: 60,
    };
    const logs = [1, 2, 3].map((set_number) =>
      makeLog({
        exercise_id: 'push-up',
        set_number,
        weight: 0,
        reps: 20,
      }),
    );

    const rec = calculateOverloadRecommendation({
      exercise: pushUpTarget,
      recentLogs: logs,
      unitPref: 'kg',
    });
    expect(rec?.action).toBe('increase_reps');
    expect(rec?.suggested_weight).toBe(0);
    expect(rec?.suggested_reps).toBe(21);
  });

  it('suggests +1 rep when inside target window with manageable RPE, and holds at RPE >= 9.5', () => {
    const midLogs = [1, 2, 3].map((set_number) =>
      makeLog({ set_number, weight: 60, reps: 8, rpe: 8 }),
    );
    const recMid = calculateOverloadRecommendation({
      exercise: benchTarget,
      recentLogs: midLogs,
      unitPref: 'kg',
    });
    expect(recMid?.action).toBe('increase_reps');
    expect(recMid?.suggested_weight).toBe(60);
    expect(recMid?.suggested_reps).toBe(9);

    const hardLogs = [1, 2, 3].map((set_number) =>
      makeLog({ set_number, weight: 60, reps: 8, rpe: 9.5 }),
    );
    const recHard = calculateOverloadRecommendation({
      exercise: benchTarget,
      recentLogs: hardLogs,
      unitPref: 'kg',
    });
    expect(recHard?.action).toBe('hold');
    expect(recHard?.suggested_reps).toBe(8);
  });

  it('holds after 1 missed session and deloads ~10% after 2 consecutive misses', () => {
    const oneMiss = [
      makeLog({ session_id: 's2', set_number: 1, weight: 80, reps: 6, rpe: 8.5 }),
      makeLog({ session_id: 's2', set_number: 2, weight: 80, reps: 5, rpe: 9 }),
      makeLog({ session_id: 's2', set_number: 3, weight: 80, reps: 4, rpe: 9 }),
    ];

    const holdRec = calculateOverloadRecommendation({
      exercise: benchTarget,
      recentLogs: oneMiss,
      unitPref: 'kg',
    });
    expect(holdRec?.action).toBe('hold');
    expect(holdRec?.suggested_weight).toBe(80);

    const twoMisses = [
      ...oneMiss,
      makeLog({ session_id: 's1', set_number: 1, weight: 80, reps: 5, rpe: 9 }),
      makeLog({ session_id: 's1', set_number: 2, weight: 80, reps: 5, rpe: 9 }),
    ];

    const deloadRec = calculateOverloadRecommendation({
      exercise: benchTarget,
      recentLogs: twoMisses,
      unitPref: 'kg',
    });
    expect(deloadRec?.action).toBe('deload');
    expect(deloadRec?.suggested_weight).toBe(72.5);
    expect(deloadRec?.suggested_reps).toBe(6);
  });

  it('computes batch recommendations across a full routine', () => {
    const routine: Routine = {
      id: crypto.randomUUID(),
      name: 'Push A',
      day_index: 1,
      exercises: [
        benchTarget,
        {
          exercise_id: 'dumbbell-lateral-raise',
          target_sets: 3,
          target_reps_min: 12,
          target_reps_max: 18,
          rest_seconds: 60,
        },
      ],
      updated_at: '2026-12-10T00:00:00.000Z',
      deleted_at: null,
      is_synced: false,
    };

    const logsMap = new Map<string, ExerciseLog[]>([
      [
        'barbell-bench-press',
        [1, 2, 3].map((n) => makeLog({ set_number: n, weight: 60, reps: 10 })),
      ],
    ]);

    const recs = calculateRoutineOverload(routine, logsMap, 'kg');
    expect(recs).toHaveLength(1);
    expect(recs[0].exercise_id).toBe('barbell-bench-press');
    expect(recs[0].suggested_weight).toBe(62.5);
  });
});
