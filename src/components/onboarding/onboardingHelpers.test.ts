import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  INITIAL_ONBOARDING_DRAFT,
  buildProfileInput,
  convertBodyWeight,
  extractProgressFileName,
  formatProgressBytes,
  getDefaultScheduledDays,
  matchEquipmentPreset,
  parseBodyWeightInput,
  toggleEquipmentItem,
  toggleScheduledDay,
} from '@/components/onboarding/onboardingHelpers';
import { type StrentDatabase, createDatabase } from '@/db/database';
import { petRepo, profileRepo, routineRepo } from '@/db/repositories';
import { generateDeterministicRoutines } from '@/engine/fallbackSwap';
import { createInitialPetStateInput } from '@/engine/petStateMachine';
import { EQUIPMENT_PRESETS } from '@/lib/fitnessLabels';

describe('onboardingHelpers', () => {
  const openDbs: StrentDatabase[] = [];

  afterEach(async () => {
    for (const db of openDbs.splice(0)) {
      db.close();
      await db.delete();
    }
  });

  it('produces sensible sorted default schedules for 1 to 7 days per week', () => {
    for (let days = 1; days <= 7; days++) {
      const scheduled = getDefaultScheduledDays(days);
      expect(scheduled).toHaveLength(days);
      expect(scheduled).toEqual([...scheduled].sort((a, b) => a - b));
    }
  });

  it('toggles scheduled days while preserving at least one training day', () => {
    expect(toggleScheduledDay([1, 3, 5], 2)).toEqual([1, 2, 3, 5]);
    expect(toggleScheduledDay([1, 3, 5], 3)).toEqual([1, 5]);
    expect(toggleScheduledDay([1], 1)).toEqual([1]);
  });

  it('matches equipment presets and prevents deselecting the last equipment item', () => {
    expect(matchEquipmentPreset(EQUIPMENT_PRESETS[0].equipment)).toBe('full_gym');
    expect(matchEquipmentPreset(EQUIPMENT_PRESETS[1].equipment)).toBe('home_dumbbells');
    expect(matchEquipmentPreset(EQUIPMENT_PRESETS[2].equipment)).toBe('bodyweight_only');
    expect(matchEquipmentPreset(['barbell', 'bodyweight'])).toBeNull();

    expect(toggleEquipmentItem(['bodyweight'], 'bodyweight')).toEqual(['bodyweight']);
    expect(toggleEquipmentItem(['bodyweight'], 'dumbbell')).toEqual(['bodyweight', 'dumbbell']);
  });

  it('normalizes onboarding draft into a valid UserProfile create payload', () => {
    const profileInput = buildProfileInput({
      ...INITIAL_ONBOARDING_DRAFT,
      age: 150,
      days_per_week: 2,
      scheduled_days: [5, 1, 5],
      injuries: '  shoulder impingement  ',
      unit_pref: 'lbs',
    });

    expect(profileInput.age).toBe(100);
    expect(profileInput.scheduled_days).toEqual([1, 5]);
    expect(profileInput.days_per_week).toBe(2);
    expect(profileInput.injuries).toBe('shoulder impingement');
    expect(profileInput.unit_pref).toBe('lbs');
    expect(profileInput.weight).toBeUndefined();
  });

  it('validates, converts, and persists optional body weight across kg and lbs', () => {
    expect(parseBodyWeightInput('', 'kg')).toEqual({ valid: true, value: undefined });
    expect(parseBodyWeightInput('68.5', 'kg')).toEqual({ valid: true, value: 68.5 });
    expect(parseBodyWeightInput('25', 'kg').valid).toBe(false);
    expect(parseBodyWeightInput('700', 'lbs').valid).toBe(false);

    expect(convertBodyWeight(70, 'kg', 'lbs')).toBe(154.3);
    expect(convertBodyWeight(154.3, 'lbs', 'kg')).toBe(70);

    const profileInput = buildProfileInput({
      ...INITIAL_ONBOARDING_DRAFT,
      weight: 68.5,
      unit_pref: 'kg',
    });
    expect(profileInput.weight).toBe(68.5);
  });

  it('formats download progress filenames and MB totals cleanly', () => {
    expect(extractProgressFileName('onnx/model_q4f16.onnx')).toBe('model_q4f16.onnx');
    expect(extractProgressFileName(undefined)).toBeNull();
    expect(formatProgressBytes(52_428_800, 104_857_600)).toBe('50.0 MB / 100.0 MB');
    expect(formatProgressBytes(undefined, 100)).toBeNull();
  });

  it('persists profile, thriving starter pet, and instant split via repositories', async () => {
    const db = createDatabase(`strent-onboarding-test-${crypto.randomUUID()}`);
    openDbs.push(db);

    const profileInput = buildProfileInput({
      ...INITIAL_ONBOARDING_DRAFT,
      goal: 'strength',
      experience: 'beginner',
      scheduled_days: [1, 3, 5],
      days_per_week: 3,
      petName: 'Bolt',
    });

    const profile = await profileRepo.create(profileInput, db);
    const pet = await petRepo.create(createInitialPetStateInput('Bolt'), db);
    const generated = generateDeterministicRoutines(profile);
    const savedRoutines = await routineRepo.replaceAll(generated, db);

    const loadedProfile = await profileRepo.getActive(db);
    const loadedPet = await petRepo.getActive(db);
    const loadedRoutines = await routineRepo.list(db);

    expect(loadedProfile?.id).toBe(profile.id);
    expect(loadedPet?.id).toBe(pet.id);
    expect(loadedPet?.name).toBe('Bolt');
    expect(loadedPet?.health).toBe(100);
    expect(loadedPet?.mood).toBe('thriving');
    expect(loadedPet?.coins).toBe(50);
    expect(savedRoutines).toHaveLength(3);
    expect(loadedRoutines.map((r) => r.day_index)).toEqual([1, 3, 5]);
  });
});
