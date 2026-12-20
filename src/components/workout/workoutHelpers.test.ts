import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import {
  buildHistoryBaseline,
  buildInitialExerciseDraft,
  calculateDraftTotalVolume,
  countDraftCompletedSets,
  countDraftPrs,
  derivePersonalRecords,
  estimateOneRepMax,
  extractSuggestedWeightsFromDiffs,
  formatDurationShort,
  formatElapsedTimer,
  formatVolume,
  groupLogsByExerciseOrder,
  recomputeExercisePrFlags,
} from '@/components/workout/workoutHelpers';
import { createDatabase } from '@/db/database';
import { petRepo, routineRepo, workoutRepo } from '@/db/repositories';
import { applyDeterministicAdjustment } from '@/engine/fallbackSwap';
import {
  applyWorkoutReward,
  createInitialPetStateInput,
} from '@/engine/petStateMachine';
import {
  type WorkerLike,
  disposeActiveAIWorkers,
  refineWorkout,
} from '@/services/aiService';
import type { ExerciseLog, Routine } from '@/types';

function makeLog(overrides: Partial<ExerciseLog> = {}): ExerciseLog {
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

describe('Phase 6 workout helpers & PR detection', () => {
  it('computes Epley estimated 1RM and detects weight, 1RM, and bodyweight PRs', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(60, 10)).toBe(80);

    const baseline = buildHistoryBaseline([
      makeLog({ set_number: 1, weight: 60, reps: 10 }), // e1RM = 80
      makeLog({ set_number: 2, weight: 60, reps: 8 }), // e1RM = 76
    ]);

    expect(baseline.maxWeight).toBe(60);
    expect(baseline.maxEstimated1RM).toBe(80);
    expect(baseline.previousSets).toHaveLength(2);

    const draft = buildInitialExerciseDraft(
      {
        exercise_id: 'barbell-bench-press',
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        rest_seconds: 90,
      },
      baseline,
      'kg',
      62.5,
    );

    expect(draft.sets[0]?.weight).toBe('62.5');
    expect(draft.sets[0]?.previousLabel).toBe('60kg × 10');

    // Set 1 matches history (60x10) -> not PR
    // Set 2 beats estimated 1RM (60x12 -> 84 > 80) -> PR
    // Set 3 beats max weight (62.5x8 -> 62.5 > 60) -> PR
    const evaluated = recomputeExercisePrFlags(
      [
        { ...draft.sets[0]!, weight: '60', reps: '10', is_completed: true },
        { ...draft.sets[1]!, weight: '60', reps: '12', is_completed: true },
        { ...draft.sets[2]!, weight: '62.5', reps: '8', is_completed: true },
      ],
      baseline,
    );

    expect(evaluated.map((s) => s.is_pr)).toEqual([false, true, true]);

    // Unchecking set 2 clears its PR flag
    const unchecked = recomputeExercisePrFlags(
      evaluated.map((s, idx) => (idx === 1 ? { ...s, is_completed: false } : s)),
      baseline,
    );
    expect(unchecked[1]?.is_pr).toBe(false);
    expect(unchecked[2]?.is_pr).toBe(true);

    // Bodyweight rep PR when no weight history exists
    const bwBaseline = buildHistoryBaseline([
      makeLog({ exercise_id: 'push-up', weight: 0, reps: 15 }),
    ]);
    const bwSets = recomputeExercisePrFlags(
      [
        { ...draft.sets[0]!, weight: '0', reps: '14', is_completed: true },
        { ...draft.sets[1]!, weight: '0', reps: '18', is_completed: true },
      ],
      bwBaseline,
    );
    expect(bwSets.map((s) => s.is_pr)).toEqual([false, true]);
  });

  it('calculates totals, formats timers/volume, and extracts PRs & exercise groups for History', () => {
    const baseline = buildHistoryBaseline([]);
    const ex = buildInitialExerciseDraft(
      {
        exercise_id: 'barbell-back-squat',
        target_sets: 2,
        target_reps_min: 5,
        target_reps_max: 8,
        rest_seconds: 120,
      },
      baseline,
      'kg',
    );
    ex.sets = recomputeExercisePrFlags(
      [
        { ...ex.sets[0]!, weight: '100', reps: '5', is_completed: true },
        { ...ex.sets[1]!, weight: '100', reps: '5', is_completed: false },
      ],
      baseline,
    );

    expect(calculateDraftTotalVolume([ex])).toBe(500);
    expect(countDraftCompletedSets([ex])).toBe(1);
    expect(countDraftPrs([ex])).toBe(1);
    expect(formatElapsedTimer(65)).toBe('01:05');
    expect(formatElapsedTimer(3665)).toBe('1:01:05');
    expect(formatDurationShort(2520)).toBe('42m');
    expect(formatVolume(2450, 'kg')).toBe('2,450 kg');
    expect(formatVolume(12600, 'kg', true)).toBe('12.6k kg');

    const suggested = extractSuggestedWeightsFromDiffs([
      {
        original_exercise_id: 'barbell-bench-press',
        updated_exercise_id: 'barbell-bench-press',
        original_weight: 60,
        suggested_weight: 62.5,
        original_sets: 3,
        suggested_sets: 3,
        original_reps_min: 8,
        original_reps_max: 12,
        suggested_reps_min: 8,
        suggested_reps_max: 12,
        reason: 'Add +2.5kg',
      },
    ]);
    expect(suggested).toEqual({ 'barbell-bench-press': 62.5 });

    const logs: ExerciseLog[] = [
      makeLog({ session_id: 's1', exercise_id: 'barbell-bench-press', set_number: 1, weight: 60, reps: 10 }),
      makeLog({ session_id: 's2', exercise_id: 'barbell-bench-press', set_number: 1, weight: 70, reps: 8 }),
      makeLog({ session_id: 's2', exercise_id: 'pull-up', set_number: 1, weight: 0, reps: 12 }),
    ];
    const dates = new Map([
      ['s1', '2026-12-01T10:00:00.000Z'],
      ['s2', '2026-12-10T10:00:00.000Z'],
    ]);

    const prs = derivePersonalRecords(logs, dates);
    expect(prs).toHaveLength(2);
    expect(prs[0]?.bestWeight).toBe(70);

    const grouped = groupLogsByExerciseOrder(logs.filter((l) => l.session_id === 's2'));
    expect(grouped.map((g) => g.exercise_id)).toEqual(['barbell-bench-press', 'pull-up']);
  });

  it('swaps only tapped exercises via swap_exercise_ids and disposes aborted LLM workers', async () => {
    const routine: Routine = {
      id: 'routine-1',
      name: 'Upper A',
      day_index: 1,
      exercises: [
        {
          exercise_id: 'barbell-bench-press',
          target_sets: 3,
          target_reps_min: 8,
          target_reps_max: 12,
          rest_seconds: 90,
        },
        {
          exercise_id: 'barbell-bent-over-row',
          target_sets: 3,
          target_reps_min: 8,
          target_reps_max: 12,
          rest_seconds: 90,
        },
      ],
      updated_at: '2026-12-10T10:00:00.000Z',
      deleted_at: null,
      is_synced: false,
    };

    const adjusted = applyDeterministicAdjustment(
      {
        routine,
        chips: ['swap_equipment'],
        swap_exercise_ids: ['barbell-bench-press'],
      },
      {
        profile: {
          equipment: ['barbell', 'dumbbell', 'bench', 'cable', 'bodyweight'],
          injuries: '',
          unit_pref: 'kg',
        },
      },
    );

    expect(adjusted.exercises[0]?.exercise_id).not.toBe('barbell-bench-press');
    expect(adjusted.exercises[1]?.exercise_id).toBe('barbell-bent-over-row');
    expect(adjusted.diffs).toHaveLength(1);

    const terminate = vi.fn();
    const postMessage = vi.fn();
    const mockWorker: WorkerLike = {
      postMessage,
      terminate,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    const controller = new AbortController();
    const promise = refineWorkout(
      routine,
      [],
      {
        chips: ['low_energy'],
        availableEquipment: ['barbell', 'dumbbell', 'bodyweight'],
      },
      undefined,
      {
        createWorker: () => mockWorker,
        signal: controller.signal,
      },
    );

    controller.abort();
    const fallbackResult = await promise;
    disposeActiveAIWorkers();

    expect(terminate).toHaveBeenCalled();
    expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ command: 'DISPOSE' }));
    expect(fallbackResult.source).toBe('fallback');
  });

  it('persists completed workout logs, updates pet rewards, and resolves deleted routine names', async () => {
    const db = createDatabase(`strent-phase6-${crypto.randomUUID()}`);
    try {
      const routine = await routineRepo.create(
        {
          name: 'Push Day',
          day_index: 1,
          exercises: [
            {
              exercise_id: 'barbell-bench-press',
              target_sets: 3,
              target_reps_min: 8,
              target_reps_max: 12,
              rest_seconds: 90,
            },
          ],
        },
        db,
      );

      const pet = await petRepo.create(createInitialPetStateInput('Bongo'), db);

      const session = await workoutRepo.createSession(
        {
          routine_id: routine.id,
          started_at: '2026-12-20T10:00:00.000Z',
          completed_at: '2026-12-20T10:45:00.000Z',
          duration_seconds: 2700,
          total_volume: 1200,
          notes: 'Strong session',
        },
        db,
      );

      await workoutRepo.bulkAddExerciseLogs(
        [
          {
            session_id: session.id,
            exercise_id: 'barbell-bench-press',
            set_number: 1,
            weight: 60,
            reps: 10,
            rpe: 8,
            is_completed: true,
            is_pr: true,
          },
          {
            session_id: session.id,
            exercise_id: 'barbell-bench-press',
            set_number: 2,
            weight: 60,
            reps: 10,
            rpe: 8.5,
            is_completed: true,
            is_pr: false,
          },
        ],
        db,
      );

      const reward = applyWorkoutReward(pet, { completedSets: 2, prCount: 1 });
      const updatedPet = await petRepo.update(
        pet.id,
        {
          coins: reward.nextState.coins,
          xp: reward.nextState.xp,
          streak_count: reward.nextState.streak_count,
          health: reward.nextState.health,
          mood: reward.nextState.mood,
          last_evaluated_at: reward.nextState.last_evaluated_at,
        },
        db,
      );

      expect(updatedPet?.streak_count).toBe(1);
      expect(updatedPet?.coins).toBeGreaterThan(pet.coins);

      // Soft-delete routine and confirm History can still resolve its name
      await routineRepo.softDelete(routine.id, db);
      const namesMap = await routineRepo.listNamesMap(db);
      expect(namesMap[routine.id]).toBe('Push Day');

      const allLogs = await workoutRepo.listAllCompletedLogs(db);
      expect(allLogs).toHaveLength(2);
      const exLogs = await workoutRepo.listCompletedLogsForExercise('barbell-bench-press', db);
      expect(exLogs).toHaveLength(2);
    } finally {
      await db.delete();
    }
  });
});
