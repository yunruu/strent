import type { SyncMetadata } from '@/types/sync';

export type Gender = 'male' | 'female' | 'non_binary' | 'prefer_not_to_say';

export type FitnessGoal = 'hypertrophy' | 'strength' | 'fat_loss' | 'endurance';

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';

export type UnitPreference = 'kg' | 'lbs';

export type EquipmentType =
  | 'barbell'
  | 'dumbbell'
  | 'kettlebell'
  | 'cable'
  | 'machine'
  | 'bodyweight'
  | 'bands'
  | 'pull_up_bar'
  | 'bench';

export interface UserProfile extends SyncMetadata {
  gender: Gender;
  age: number;
  /** Body weight stored in the user's selected unit_pref (kg or lbs). */
  weight?: number;
  goal: FitnessGoal;
  experience: ExperienceLevel;
  days_per_week: number;
  /** 0 = Sunday .. 6 = Saturday */
  scheduled_days: number[];
  equipment: EquipmentType[];
  injuries: string;
  unit_pref: UnitPreference;
}
