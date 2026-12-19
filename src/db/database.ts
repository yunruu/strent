import Dexie, { type EntityTable } from 'dexie';
import type {
  ExerciseLog,
  PetState,
  Routine,
  UserProfile,
  WorkoutSession,
} from '@/types';

export class StrentDatabase extends Dexie {
  user_profiles!: EntityTable<UserProfile, 'id'>;
  routines!: EntityTable<Routine, 'id'>;
  workout_sessions!: EntityTable<WorkoutSession, 'id'>;
  exercise_logs!: EntityTable<ExerciseLog, 'id'>;
  pet_state!: EntityTable<PetState, 'id'>;

  constructor(name = 'strent_local_v1') {
    super(name);

    this.version(1).stores({
      user_profiles: 'id, updated_at',
      routines: 'id, day_index, updated_at',
      workout_sessions: 'id, routine_id, started_at, completed_at, updated_at',
      exercise_logs:
        'id, session_id, exercise_id, [session_id+exercise_id], [exercise_id+updated_at], updated_at',
      pet_state: 'id, updated_at',
    });
  }
}

export const strentDb = new StrentDatabase();

export function createDatabase(name: string): StrentDatabase {
  return new StrentDatabase(name);
}
