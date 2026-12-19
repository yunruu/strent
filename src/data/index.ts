import rawExercises from '@/data/exercises.json';
import rawShopItems from '@/data/shopItems.json';
import type { Exercise, ShopItem } from '@/types';

export const EXERCISES: readonly Exercise[] = rawExercises as Exercise[];

export const EXERCISE_BY_ID: ReadonlyMap<string, Exercise> = new Map(
  EXERCISES.map((exercise) => [exercise.id, exercise]),
);

export const SHOP_ITEMS: readonly ShopItem[] = rawShopItems as ShopItem[];

export const SHOP_ITEM_BY_ID: ReadonlyMap<string, ShopItem> = new Map(
  SHOP_ITEMS.map((item) => [item.id, item]),
);

export function getExerciseById(id: string): Exercise | undefined {
  return EXERCISE_BY_ID.get(id);
}

export function getShopItemById(id: string): ShopItem | undefined {
  return SHOP_ITEM_BY_ID.get(id);
}
