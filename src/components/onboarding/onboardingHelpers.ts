import {
  EQUIPMENT_PRESETS,
  type EquipmentPresetId,
} from '@/lib/fitnessLabels';
import type {
  EquipmentType,
  ExperienceLevel,
  FitnessGoal,
  Gender,
  SyncCreateInput,
  UnitPreference,
  UserProfile,
} from '@/types';

export interface OnboardingDraft {
  goal: FitnessGoal;
  experience: ExperienceLevel;
  days_per_week: number;
  scheduled_days: number[];
  equipment: EquipmentType[];
  gender: Gender;
  age: number;
  unit_pref: UnitPreference;
  injuries: string;
  petName: string;
}

export const INITIAL_ONBOARDING_DRAFT: OnboardingDraft = {
  goal: 'hypertrophy',
  experience: 'intermediate',
  days_per_week: 4,
  scheduled_days: [1, 2, 4, 5],
  equipment: [...EQUIPMENT_PRESETS[0].equipment],
  gender: 'prefer_not_to_say',
  age: 26,
  unit_pref: 'kg',
  injuries: '',
  petName: 'Spot',
};

const DEFAULT_DAYS_BY_COUNT: Record<number, number[]> = {
  1: [1],
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 4, 5],
  6: [1, 2, 3, 4, 5, 6],
  7: [0, 1, 2, 3, 4, 5, 6],
};

export function getDefaultScheduledDays(daysPerWeek: number): number[] {
  const clamped = Math.max(1, Math.min(7, Math.round(daysPerWeek)));
  return [...(DEFAULT_DAYS_BY_COUNT[clamped] ?? [1, 3, 5])];
}

export function toggleScheduledDay(
  currentDays: readonly number[],
  dayIndex: number,
): number[] {
  const normalized = Math.max(0, Math.min(6, Math.round(dayIndex)));
  const set = new Set(currentDays);
  if (set.has(normalized)) {
    if (set.size <= 1) {
      return [...set].sort((a, b) => a - b);
    }
    set.delete(normalized);
  } else {
    set.add(normalized);
  }
  return [...set].sort((a, b) => a - b);
}

export function toggleEquipmentItem(
  current: readonly EquipmentType[],
  item: EquipmentType,
): EquipmentType[] {
  const set = new Set(current);
  if (set.has(item)) {
    if (set.size <= 1) return [...set];
    set.delete(item);
  } else {
    set.add(item);
  }
  return [...set];
}

export function matchEquipmentPreset(
  selected: readonly EquipmentType[],
): EquipmentPresetId | null {
  const selectedSet = new Set(selected);
  for (const preset of EQUIPMENT_PRESETS) {
    if (
      preset.equipment.length === selectedSet.size &&
      preset.equipment.every((item) => selectedSet.has(item))
    ) {
      return preset.id;
    }
  }
  return null;
}

export function clampAge(age: number): number {
  if (!Number.isFinite(age)) return 26;
  return Math.max(13, Math.min(100, Math.round(age)));
}

export function buildProfileInput(
  draft: OnboardingDraft,
): SyncCreateInput<UserProfile> {
  const scheduled = [...new Set(draft.scheduled_days)]
    .filter((day) => day >= 0 && day <= 6)
    .sort((a, b) => a - b);
  const safeScheduled = scheduled.length > 0 ? scheduled : [1, 3, 5];
  const safeEquipment: EquipmentType[] =
    draft.equipment.length > 0 ? [...new Set(draft.equipment)] : ['bodyweight'];

  return {
    gender: draft.gender,
    age: clampAge(draft.age),
    goal: draft.goal,
    experience: draft.experience,
    days_per_week: safeScheduled.length,
    scheduled_days: safeScheduled,
    equipment: safeEquipment,
    injuries: draft.injuries.trim(),
    unit_pref: draft.unit_pref,
  };
}

export function formatProgressBytes(loaded?: number, total?: number): string | null {
  if (typeof loaded !== 'number' || typeof total !== 'number' || total <= 0) {
    return null;
  }
  const toMb = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1);
  return `${toMb(loaded)} MB / ${toMb(total)} MB`;
}

export function extractProgressFileName(file?: string): string | null {
  if (!file) return null;
  const parts = file.split('/');
  return parts[parts.length - 1] || file;
}
