import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getShopItemById } from '@/data';
import { createDatabase, type StrentDatabase } from '@/db/database';
import { petRepo, profileRepo, routineRepo, workoutRepo } from '@/db/repositories';
import {
  countOwnedItem,
  createInitialPetStateInput,
  feedOwnedFoodItem,
  stockFoodItem,
} from '@/engine/petStateMachine';
import {
  clearAICache,
  formatBackupFilename,
  importAllData,
  serializeBackupData,
} from '@/services/backupService';

describe('backupService', () => {
  let sourceDb: StrentDatabase;
  let targetDb: StrentDatabase;

  beforeEach(() => {
    sourceDb = createDatabase(`strent-backup-src-${crypto.randomUUID()}`);
    targetDb = createDatabase(`strent-backup-dst-${crypto.randomUUID()}`);
  });

  afterEach(async () => {
    sourceDb.close();
    targetDb.close();
    await sourceDb.delete();
    await targetDb.delete();
    vi.unstubAllGlobals();
  });

  it('formats backup filenames as strent-backup-YYYY-MM-DD.json', () => {
    const filename = formatBackupFilename(new Date(2026, 11, 5));
    expect(filename).toBe('strent-backup-2026-12-05.json');
  });

  it('serializes all 5 tables and restores them cleanly into a fresh database', async () => {
    const profile = await profileRepo.create(
      {
        gender: 'non_binary',
        age: 29,
        goal: 'strength',
        experience: 'intermediate',
        days_per_week: 3,
        scheduled_days: [1, 3, 5],
        equipment: ['barbell', 'dumbbell', 'bench', 'bodyweight'],
        injuries: '',
        unit_pref: 'kg',
      },
      sourceDb,
    );

    const routine = await routineRepo.create(
      {
        name: 'Push Day A',
        day_index: 1,
        exercises: [
          {
            exercise_id: 'barbell-bench-press',
            target_sets: 3,
            target_reps_min: 6,
            target_reps_max: 8,
            rest_seconds: 120,
          },
        ],
      },
      sourceDb,
    );

    const session = await workoutRepo.createSession(
      {
        routine_id: routine.id,
        started_at: '2026-12-01T10:00:00.000Z',
        completed_at: '2026-12-01T10:45:00.000Z',
        duration_seconds: 2700,
        total_volume: 1440,
        notes: 'Felt strong',
      },
      sourceDb,
    );

    const log = await workoutRepo.addExerciseLog(
      {
        session_id: session.id,
        exercise_id: 'barbell-bench-press',
        set_number: 1,
        weight: 80,
        reps: 8,
        rpe: 8,
        is_completed: true,
        is_pr: true,
      },
      sourceDb,
    );

    const pet = await petRepo.create(
      {
        ...createInitialPetStateInput('Atlas', '2026-12-01T10:45:00.000Z'),
        coins: 240,
        streak_count: 5,
        owned_item_ids: ['hat-crown', 'food-protein-shake'],
        equipped_items: { hat: 'hat-crown' },
      },
      sourceDb,
    );

    const json = await serializeBackupData(sourceDb);
    const parsed = JSON.parse(json) as { version: number; routines: unknown[] };
    expect(parsed.version).toBe(1);
    expect(parsed.routines).toHaveLength(1);

    const importResult = await importAllData(json, targetDb);
    expect(importResult.ok).toBe(true);
    if (importResult.ok) {
      expect(importResult.counts).toEqual({
        profiles: 1,
        routines: 1,
        sessions: 1,
        logs: 1,
        pets: 1,
      });
    }

    const restoredProfile = await profileRepo.getActive(targetDb);
    const restoredRoutines = await routineRepo.list(targetDb);
    const restoredSessions = await workoutRepo.listCompletedSessions(undefined, targetDb);
    const restoredLogs = await workoutRepo.getLogsBySession(session.id, targetDb);
    const restoredPet = await petRepo.getActive(targetDb);

    expect(restoredProfile?.id).toBe(profile.id);
    expect(restoredRoutines[0]?.id).toBe(routine.id);
    expect(restoredSessions[0]?.id).toBe(session.id);
    expect(restoredLogs[0]?.id).toBe(log.id);
    expect(restoredPet?.id).toBe(pet.id);
    expect(restoredPet?.equipped_items.hat).toBe('hat-crown');
  });

  it('rejects invalid JSON and malformed backups without mutating existing records', async () => {
    const existingPet = await petRepo.create(
      createInitialPetStateInput('KeepMe'),
      targetDb,
    );

    const badSyntax = await importAllData('{ not valid json', targetDb);
    expect(badSyntax.ok).toBe(false);

    const emptyStr = await importAllData('   ', targetDb);
    expect(emptyStr.ok).toBe(false);

    const wrongVersion = await importAllData(
      JSON.stringify({
        version: 2,
        exported_at: new Date().toISOString(),
        user_profiles: [],
        routines: [],
        workout_sessions: [],
        exercise_logs: [],
        pet_state: [],
      }),
      targetDb,
    );
    expect(wrongVersion.ok).toBe(false);

    const missingTable = await importAllData(
      JSON.stringify({
        version: 1,
        exported_at: new Date().toISOString(),
        user_profiles: [],
        routines: [],
        workout_sessions: [],
      }),
      targetDb,
    );
    expect(missingTable.ok).toBe(false);

    const invalidRecord = await importAllData(
      JSON.stringify({
        version: 1,
        exported_at: new Date().toISOString(),
        user_profiles: [],
        routines: [{ id: 'r1' }],
        workout_sessions: [],
        exercise_logs: [],
        pet_state: [],
      }),
      targetDb,
    );
    expect(invalidRecord.ok).toBe(false);

    const stillThere = await petRepo.getActive(targetDb);
    expect(stillThere?.id).toBe(existingPet.id);
    expect(stillThere?.name).toBe('KeepMe');
  });

  it('clears AI model caches while preserving Workbox PWA precache', async () => {
    const deleted: string[] = [];
    vi.stubGlobal('caches', {
      keys: async () => ['workbox-precache-v2-strent', 'transformers-cache', 'onnx-runtime'],
      delete: async (name: string) => {
        deleted.push(name);
        return true;
      },
    });

    const result = await clearAICache();
    expect(result.ok).toBe(true);
    expect(result.clearedCount).toBe(2);
    expect(deleted).toEqual(['transformers-cache', 'onnx-runtime']);
  });

  it('supports stocking and feeding pantry food items while enforcing sick lockout', async () => {
    const shake = getShopItemById('food-protein-shake');
    expect(shake).toBeDefined();

    const pet = await petRepo.create(
      {
        ...createInitialPetStateInput('Spot'),
        health: 70,
        mood: 'hungry',
        coins: 100,
      },
      sourceDb,
    );

    const stocked = stockFoodItem(pet, shake!);
    expect(stocked.ok).toBe(true);
    if (!stocked.ok) return;
    expect(stocked.nextState.coins).toBe(70);
    expect(countOwnedItem(stocked.nextState, shake!.id)).toBe(1);

    const fed = feedOwnedFoodItem(stocked.nextState, shake!);
    expect(fed.ok).toBe(true);
    if (!fed.ok) return;
    expect(fed.nextState.health).toBe(85);
    expect(fed.nextState.mood).toBe('thriving');
    expect(countOwnedItem(fed.nextState, shake!.id)).toBe(0);

    const sickPet = { ...stocked.nextState, health: 15, mood: 'sick' as const };
    const blocked = feedOwnedFoodItem(sickPet, shake!);
    expect(blocked.ok).toBe(false);
  });
});
