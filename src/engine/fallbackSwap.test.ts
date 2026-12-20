import { describe, expect, it } from 'vitest';
import { EXERCISE_BY_ID, getExerciseById } from '@/data';
import {
  applyDeterministicAdjustment,
  findReplacementExercise,
  generateDeterministicRoutines,
} from '@/engine/fallbackSwap';
import type { ExerciseLog, Routine } from '@/types';

describe('fallbackSwap engine', () => {
  it('swaps unavailable barbell bench press to matching dumbbell chest press', () => {
    const swap = findReplacementExercise('barbell-bench-press', {
      availableEquipment: ['barbell', 'dumbbell', 'cable', 'machine'],
      unavailableEquipment: ['barbell'],
    });

    expect(swap).not.toBeNull();
    expect(swap?.muscle_group).toBe('chest');
    expect(swap?.movement_pattern).toBe('horizontal_push');
    expect(swap?.equipment).not.toBe('barbell');
  });

  it('respects shoulder injury avoidance when swapping', () => {
    const swap = findReplacementExercise('barbell-overhead-press', {
      availableEquipment: ['barbell', 'dumbbell', 'cable', 'machine'],
      unavailableEquipment: ['barbell'],
      injuries: 'left shoulder rotator pain',
    });

    expect(swap).not.toBeNull();
    expect(swap?.movement_pattern).not.toBe('vertical_push');
  });

  it('generates valid routines across split counts, equipment sets, and goals', () => {
    const routines4Day = generateDeterministicRoutines({
      goal: 'hypertrophy',
      experience: 'intermediate',
      days_per_week: 4,
      scheduled_days: [1, 2, 4, 5],
      equipment: ['barbell', 'dumbbell', 'cable', 'machine'],
      injuries: '',
    });

    expect(routines4Day).toHaveLength(4);
    expect(routines4Day.map((r) => r.day_index)).toEqual([1, 2, 4, 5]);
    for (const routine of routines4Day) {
      expect(routine.exercises.length).toBeGreaterThanOrEqual(4);
      const uniqueIds = new Set(routine.exercises.map((e) => e.exercise_id));
      expect(uniqueIds.size).toBe(routine.exercises.length);
      for (const ex of routine.exercises) {
        const meta = EXERCISE_BY_ID.get(ex.exercise_id);
        expect(meta).toBeDefined();
        expect(['barbell', 'dumbbell', 'cable', 'machine']).toContain(meta?.equipment);
      }
    }

    // Bodyweight-only beginner strength routine stays 100% grounded
    const bodyweightRoutines = generateDeterministicRoutines({
      goal: 'strength',
      experience: 'beginner',
      days_per_week: 3,
      scheduled_days: [1, 3, 5],
      equipment: ['bodyweight'],
      injuries: 'knee pain',
    });

    expect(bodyweightRoutines).toHaveLength(3);
    for (const routine of bodyweightRoutines) {
      for (const ex of routine.exercises) {
        const meta = getExerciseById(ex.exercise_id);
        expect(meta?.equipment).toBe('bodyweight');
        expect(meta?.movement_pattern).not.toBe('plyometric');
      }
    }
  });

  it('applies equipment swaps, overload math, and low-energy adjustments cleanly', () => {
    const routine: Routine = {
      id: crypto.randomUUID(),
      name: 'Push A',
      day_index: 1,
      exercises: [
        {
          exercise_id: 'barbell-bench-press',
          target_sets: 4,
          target_reps_min: 6,
          target_reps_max: 10,
          rest_seconds: 120,
        },
        {
          exercise_id: 'dumbbell-lateral-raise',
          target_sets: 3,
          target_reps_min: 12,
          target_reps_max: 18,
          rest_seconds: 75,
        },
        {
          exercise_id: 'cable-tricep-pushdown',
          target_sets: 3,
          target_reps_min: 10,
          target_reps_max: 15,
          rest_seconds: 60,
        },
        {
          exercise_id: 'pec-deck-fly',
          target_sets: 3,
          target_reps_min: 12,
          target_reps_max: 15,
          rest_seconds: 60,
        },
      ],
      updated_at: '2026-12-10T00:00:00.000Z',
      deleted_at: null,
      is_synced: false,
    };

    const logsMap = new Map<string, ExerciseLog[]>([
      [
        'dumbbell-lateral-raise',
        [1, 2, 3].map((set_number) => ({
          id: crypto.randomUUID(),
          session_id: 'prev-1',
          exercise_id: 'dumbbell-lateral-raise',
          set_number,
          weight: 10,
          reps: 18,
          rpe: 8,
          is_completed: true,
          is_pr: false,
          updated_at: '2026-12-08T10:00:00.000Z',
          deleted_at: null,
          is_synced: false,
        })),
      ],
    ]);

    const adjusted = applyDeterministicAdjustment(
      {
        routine,
        chips: ['swap_equipment', 'progressive_overload', 'low_energy'],
        unavailable_equipment: ['barbell'],
      },
      {
        profile: {
          equipment: ['barbell', 'dumbbell', 'cable', 'machine'],
          injuries: '',
          unit_pref: 'kg',
        },
        recentLogsByExercise: logsMap,
      },
    );

    expect(adjusted.source).toBe('fallback');
    expect(adjusted.exercises.length).toBe(3);
    expect(adjusted.exercises[0].exercise_id).not.toBe('barbell-bench-press');
    expect(getExerciseById(adjusted.exercises[0].exercise_id)?.equipment).not.toBe('barbell');
    expect(adjusted.exercises[0].target_sets).toBeLessThan(4);

    const lateralDiff = adjusted.diffs.find(
      (d) => d.original_exercise_id === 'dumbbell-lateral-raise',
    );
    expect(lateralDiff?.original_weight).toBe(10);
    expect(lateralDiff?.suggested_weight).toBe(12);
    expect(adjusted.coaching_tip.length).toBeGreaterThan(10);
  });

  it('uses optional body weight to inform bodyweight routine prescriptions cleanly', () => {
    const baseProfile = {
      goal: 'hypertrophy' as const,
      experience: 'beginner' as const,
      days_per_week: 2,
      scheduled_days: [1, 4],
      equipment: ['bodyweight' as const],
      injuries: '',
      unit_pref: 'kg' as const,
    };

    const lighter = generateDeterministicRoutines({ ...baseProfile, weight: 55 });
    const heavier = generateDeterministicRoutines({ ...baseProfile, weight: 105 });

    expect(lighter).toHaveLength(2);
    expect(heavier).toHaveLength(2);
    expect(lighter[0].exercises[0].target_reps_min).toBeGreaterThan(
      heavier[0].exercises[0].target_reps_min,
    );
    expect(heavier[0].exercises[0].rest_seconds).toBeGreaterThanOrEqual(
      lighter[0].exercises[0].rest_seconds,
    );
  });
});
