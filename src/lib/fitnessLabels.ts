import type {
  EquipmentType,
  ExperienceLevel,
  FitnessGoal,
  Gender,
  MuscleGroup,
  UnitPreference,
} from '@/types';

export interface DayOfWeekOption {
  index: number;
  short: string;
  full: string;
}

export const DAYS_OF_WEEK: readonly DayOfWeekOption[] = [
  { index: 0, short: 'Sun', full: 'Sunday' },
  { index: 1, short: 'Mon', full: 'Monday' },
  { index: 2, short: 'Tue', full: 'Tuesday' },
  { index: 3, short: 'Wed', full: 'Wednesday' },
  { index: 4, short: 'Thu', full: 'Thursday' },
  { index: 5, short: 'Fri', full: 'Friday' },
  { index: 6, short: 'Sat', full: 'Saturday' },
];

export function getDayLabel(dayIndex: number, format: 'short' | 'full' = 'short'): string {
  const normalized = ((Math.round(dayIndex) % 7) + 7) % 7;
  const match = DAYS_OF_WEEK[normalized];
  if (!match) return `Day ${dayIndex + 1}`;
  return format === 'short' ? match.short : match.full;
}

export const GOAL_LABELS: Record<FitnessGoal, string> = {
  hypertrophy: 'Hypertrophy',
  strength: 'Strength',
  fat_loss: 'Fat Loss',
  endurance: 'Endurance',
};

export const EXPERIENCE_LABELS: Record<ExperienceLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export const GENDER_LABELS: Record<Gender, string> = {
  male: 'Male',
  female: 'Female',
  non_binary: 'Non-binary',
  prefer_not_to_say: 'Prefer not to say',
};

export const UNIT_LABELS: Record<UnitPreference, string> = {
  kg: 'kg',
  lbs: 'lbs',
};

export const EQUIPMENT_OPTIONS: ReadonlyArray<{ id: EquipmentType; label: string }> = [
  { id: 'bodyweight', label: 'Bodyweight' },
  { id: 'dumbbell', label: 'Dumbbells' },
  { id: 'barbell', label: 'Barbell' },
  { id: 'bench', label: 'Bench' },
  { id: 'cable', label: 'Cables' },
  { id: 'machine', label: 'Machines' },
  { id: 'pull_up_bar', label: 'Pull-up Bar' },
  { id: 'kettlebell', label: 'Kettlebells' },
  { id: 'bands', label: 'Resistance Bands' },
];

export const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
  bodyweight: 'Bodyweight',
  dumbbell: 'Dumbbells',
  barbell: 'Barbell',
  bench: 'Bench',
  cable: 'Cables',
  machine: 'Machines',
  pull_up_bar: 'Pull-up Bar',
  kettlebell: 'Kettlebells',
  bands: 'Resistance Bands',
};

export type EquipmentPresetId = 'full_gym' | 'home_dumbbells' | 'bodyweight_only';

export interface EquipmentPreset {
  id: EquipmentPresetId;
  label: string;
  description: string;
  equipment: readonly EquipmentType[];
}

export const EQUIPMENT_PRESETS: readonly EquipmentPreset[] = [
  {
    id: 'full_gym',
    label: 'Full Gym',
    description: 'All commercial gym gear',
    equipment: [
      'bodyweight',
      'dumbbell',
      'barbell',
      'bench',
      'cable',
      'machine',
      'pull_up_bar',
      'kettlebell',
      'bands',
    ],
  },
  {
    id: 'home_dumbbells',
    label: 'Home Dumbbells',
    description: 'Dumbbells, bench, bands & bodyweight',
    equipment: ['bodyweight', 'dumbbell', 'bench', 'bands'],
  },
  {
    id: 'bodyweight_only',
    label: 'Bodyweight Only',
    description: 'No equipment required',
    equipment: ['bodyweight'],
  },
];

export const MUSCLE_GROUP_OPTIONS: ReadonlyArray<{ id: MuscleGroup; label: string }> = [
  { id: 'chest', label: 'Chest' },
  { id: 'back', label: 'Back' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'quads', label: 'Quads' },
  { id: 'hamstrings', label: 'Hamstrings' },
  { id: 'glutes', label: 'Glutes' },
  { id: 'biceps', label: 'Biceps' },
  { id: 'triceps', label: 'Triceps' },
  { id: 'calves', label: 'Calves' },
  { id: 'core', label: 'Core' },
  { id: 'forearms', label: 'Forearms' },
  { id: 'full_body', label: 'Full Body' },
];

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  core: 'Core',
  full_body: 'Full Body',
};

export function formatRestTime(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}
