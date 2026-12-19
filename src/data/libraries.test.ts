import { describe, expect, it } from 'vitest';
import {
  EXERCISE_BY_ID,
  EXERCISES,
  getExerciseById,
  getShopItemById,
  SHOP_ITEMS,
} from '@/data';
import type { EquipmentType, MovementPattern, MuscleGroup, ShopItemCategory } from '@/types';

const VALID_MUSCLES = new Set<MuscleGroup>([
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'core',
  'full_body',
]);

const VALID_EQUIPMENT = new Set<EquipmentType>([
  'barbell',
  'dumbbell',
  'kettlebell',
  'cable',
  'machine',
  'bodyweight',
  'bands',
  'pull_up_bar',
  'bench',
]);

const VALID_PATTERNS = new Set<MovementPattern>([
  'horizontal_push',
  'vertical_push',
  'horizontal_pull',
  'vertical_pull',
  'squat',
  'hinge',
  'lunge',
  'carry',
  'isolation',
  'core_stability',
  'core_flexion',
  'plyometric',
]);

const VALID_SHOP_CATEGORIES = new Set<ShopItemCategory>([
  'food',
  'hat',
  'glasses',
  'handheld',
  'background',
  'shield',
]);

describe('bundled exercises catalog', () => {
  it('contains at least 100 unique, valid exercises', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(100);
    expect(EXERCISE_BY_ID.size).toBe(EXERCISES.length);

    for (const exercise of EXERCISES) {
      expect(exercise.id).toMatch(/^[a-z0-9-]+$/);
      expect(exercise.name.trim().length).toBeGreaterThan(2);
      expect(VALID_MUSCLES.has(exercise.muscle_group)).toBe(true);
      for (const sec of exercise.secondary_muscles) {
        expect(VALID_MUSCLES.has(sec)).toBe(true);
      }
      expect(VALID_EQUIPMENT.has(exercise.equipment)).toBe(true);
      expect(VALID_PATTERNS.has(exercise.movement_pattern)).toBe(true);
      expect(exercise.default_rep_range.min).toBeGreaterThan(0);
      expect(exercise.default_rep_range.max).toBeGreaterThanOrEqual(
        exercise.default_rep_range.min,
      );
    }
  });

  it('supports O(1) lookup by ID', () => {
    const bench = getExerciseById('barbell-bench-press');
    expect(bench?.name).toBe('Barbell Bench Press');
    expect(bench?.muscle_group).toBe('chest');
    expect(getExerciseById('nonexistent-id')).toBeUndefined();
  });
});

describe('bundled shop items catalog', () => {
  it('covers food, all cosmetic slots, and the 3-day Vacation Shield', () => {
    const ids = new Set(SHOP_ITEMS.map((item) => item.id));
    expect(ids.size).toBe(SHOP_ITEMS.length);

    const categories = new Set(SHOP_ITEMS.map((item) => item.category));
    for (const category of VALID_SHOP_CATEGORIES) {
      expect(categories.has(category)).toBe(true);
    }

    for (const item of SHOP_ITEMS) {
      expect(item.price).toBeGreaterThan(0);
      if (item.category === 'food') {
        expect(item.health_boost).toBeGreaterThan(0);
      }
      if (item.category === 'shield') {
        expect(item.shield_days).toBeGreaterThanOrEqual(3);
      }
      if (
        item.category === 'hat' ||
        item.category === 'glasses' ||
        item.category === 'handheld' ||
        item.category === 'background'
      ) {
        expect(item.slot).toBe(item.category);
      }
    }

    const shield = getShopItemById('shield-vacation-3d');
    expect(shield?.shield_days).toBe(3);
  });
});
