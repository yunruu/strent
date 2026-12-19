import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type StrentDatabase } from '@/db/database';
import {
  petRepo,
  profileRepo,
  routineRepo,
  workoutRepo,
} from '@/db/repositories';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('Sync-ready Dexie repositories', () => {
  let db: StrentDatabase;

  beforeEach(() => {
    db = createDatabase(`strent-test-${crypto.randomUUID()}`);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  describe('profileRepo', () => {
    it('enforces UUID, sync metadata, updates, and soft deletes', async () => {
      const created = await profileRepo.create(
        {
          gender: 'male',
          age: 28,
          goal: 'hypertrophy',
          experience: 'intermediate',
          days_per_week: 4,
          scheduled_days: [1, 2, 4, 5],
          equipment: ['barbell', 'dumbbell', 'cable', 'machine'],
          injuries: '',
          unit_pref: 'kg',
        },
        db,
      );

      expect(created.id).toMatch(UUID_REGEX);
      expect(Date.parse(created.updated_at)).not.toBeNaN();
      expect(created.deleted_at).toBeNull();
      expect(created.is_synced).toBe(false);

      const active = await profileRepo.getActive(db);
      expect(active?.id).toBe(created.id);

      // Simulate synced record, then update to verify is_synced resets to false
      await db.user_profiles.update(created.id, { is_synced: true });
      const updated = await profileRepo.update(
        created.id,
        { unit_pref: 'lbs', days_per_week: 5 },
        db,
      );
      expect(updated?.unit_pref).toBe('lbs');
      expect(updated?.days_per_week).toBe(5);
      expect(updated?.is_synced).toBe(false);

      const deleted = await profileRepo.softDelete(created.id, db);
      expect(deleted).toBe(true);
      expect(await profileRepo.getById(created.id, db)).toBeUndefined();
      expect(await profileRepo.getActive(db)).toBeUndefined();

      // Tombstone remains in IndexedDB for future sync
      const unsynced = await profileRepo.listUnsynced(db);
      expect(unsynced).toHaveLength(1);
      expect(unsynced[0].deleted_at).not.toBeNull();
    });
  });

  describe('routineRepo', () => {
    it('creates, sorts by day_index, updates, and replaces routines transactionally', async () => {
      const day2 = await routineRepo.create(
        {
          name: 'Pull Day',
          day_index: 2,
          exercises: [
            {
              exercise_id: 'lat-pulldown',
              target_sets: 3,
              target_reps_min: 8,
              target_reps_max: 12,
              rest_seconds: 90,
            },
          ],
        },
        db,
      );
      const day0 = await routineRepo.create(
        {
          name: 'Push Day',
          day_index: 0,
          exercises: [
            {
              exercise_id: 'barbell-bench-press',
              target_sets: 3,
              target_reps_min: 6,
              target_reps_max: 10,
              rest_seconds: 120,
            },
          ],
        },
        db,
      );

      const listed = await routineRepo.list(db);
      expect(listed.map((r) => r.id)).toEqual([day0.id, day2.id]);
      expect((await routineRepo.getByDayIndex(2, db))?.name).toBe('Pull Day');

      const renamed = await routineRepo.update(day0.id, { name: 'Upper Push' }, db);
      expect(renamed?.name).toBe('Upper Push');

      const replaced = await routineRepo.replaceAll(
        [
          {
            name: 'Full Body A',
            day_index: 0,
            exercises: [
              {
                exercise_id: 'barbell-back-squat',
                target_sets: 3,
                target_reps_min: 5,
                target_reps_max: 8,
                rest_seconds: 150,
              },
            ],
          },
        ],
        db,
      );

      expect(replaced).toHaveLength(1);
      expect((await routineRepo.list(db)).map((r) => r.name)).toEqual(['Full Body A']);

      // Previous 2 routines are soft-deleted tombstones + 1 new active = 3 unsynced rows
      const unsynced = await routineRepo.listUnsynced(db);
      expect(unsynced).toHaveLength(3);
      expect(unsynced.filter((r) => r.deleted_at !== null)).toHaveLength(2);
    });
  });

  describe('workoutRepo', () => {
    it('tracks sessions, exercise logs, recent history, best sets, and cascading soft deletes', async () => {
      const s1 = await workoutRepo.createSession(
        {
          routine_id: null,
          started_at: '2026-12-01T10:00:00.000Z',
          completed_at: null,
          duration_seconds: 0,
          total_volume: 0,
          notes: '',
        },
        db,
      );
      expect((await workoutRepo.getActiveSession(db))?.id).toBe(s1.id);

      await workoutRepo.bulkAddExerciseLogs(
        [
          {
            session_id: s1.id,
            exercise_id: 'barbell-bench-press',
            set_number: 1,
            weight: 60,
            reps: 10,
            rpe: 8,
            is_completed: true,
            is_pr: true,
          },
          {
            session_id: s1.id,
            exercise_id: 'barbell-bench-press',
            set_number: 2,
            weight: 60,
            reps: 9,
            rpe: 9,
            is_completed: true,
            is_pr: false,
          },
        ],
        db,
      );

      await workoutRepo.completeSession(
        s1.id,
        {
          completed_at: '2026-12-01T10:45:00.000Z',
          duration_seconds: 2700,
          total_volume: 1140,
          notes: 'Strong session',
        },
        db,
      );
      expect(await workoutRepo.getActiveSession(db)).toBeUndefined();

      const s2 = await workoutRepo.createSession(
        {
          routine_id: null,
          started_at: '2026-12-04T10:00:00.000Z',
          completed_at: '2026-12-04T10:50:00.000Z',
          duration_seconds: 3000,
          total_volume: 1300,
          notes: '',
        },
        db,
      );
      await workoutRepo.addExerciseLog(
        {
          session_id: s2.id,
          exercise_id: 'barbell-bench-press',
          set_number: 1,
          weight: 65,
          reps: 8,
          rpe: 8.5,
          is_completed: true,
          is_pr: true,
        },
        db,
      );

      const completed = await workoutRepo.listCompletedSessions(undefined, db);
      expect(completed.map((s) => s.id)).toEqual([s2.id, s1.id]);

      const recentOneSession = await workoutRepo.getRecentLogsForExercise(
        'barbell-bench-press',
        1,
        db,
      );
      expect(recentOneSession).toHaveLength(1);
      expect(recentOneSession[0].weight).toBe(65);

      const best = await workoutRepo.getBestSetForExercise('barbell-bench-press', db);
      expect(best?.weight).toBe(65);
      expect(best?.reps).toBe(8);

      // Soft-deleting a session cascades to its exercise logs
      const deleted = await workoutRepo.softDeleteSession(s2.id, db);
      expect(deleted).toBe(true);
      expect(await workoutRepo.getLogsBySession(s2.id, db)).toHaveLength(0);
      expect((await workoutRepo.getBestSetForExercise('barbell-bench-press', db))?.weight).toBe(60);
    });
  });

  describe('petRepo', () => {
    it('clamps health 0-100, persists equipped items, and supports soft delete', async () => {
      const pet = await petRepo.create(
        {
          name: 'Spot',
          health: 120,
          mood: 'thriving',
          coins: 50,
          xp: 0,
          streak_count: 1,
          equipped_items: {},
          owned_item_ids: [],
          vacation_shield_until: null,
          last_evaluated_at: '2026-12-19T00:00:00.000Z',
        },
        db,
      );

      expect(pet.id).toMatch(UUID_REGEX);
      expect(pet.health).toBe(100);

      const updated = await petRepo.update(
        pet.id,
        {
          health: -15,
          mood: 'sick',
          coins: 150,
          equipped_items: { hat: 'hat-sweatband' },
          owned_item_ids: ['hat-sweatband'],
        },
        db,
      );
      expect(updated?.health).toBe(0);
      expect(updated?.mood).toBe('sick');
      expect(updated?.equipped_items.hat).toBe('hat-sweatband');

      expect(await petRepo.softDelete(pet.id, db)).toBe(true);
      expect(await petRepo.getActive(db)).toBeUndefined();
      expect(await petRepo.listUnsynced(db)).toHaveLength(1);
    });
  });
});
