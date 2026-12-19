import type { SyncMetadata } from '@/types/sync';

export type PetMood = 'thriving' | 'hungry' | 'tired' | 'sick';

export type EquipSlot = 'hat' | 'glasses' | 'handheld' | 'background';

export type ShopItemCategory = 'food' | EquipSlot | 'shield';

export interface EquippedItems {
  hat?: string;
  glasses?: string;
  handheld?: string;
  background?: string;
}

export interface PetState extends SyncMetadata {
  name: string;
  /** Clamped 0-100 */
  health: number;
  mood: PetMood;
  coins: number;
  xp: number;
  streak_count: number;
  equipped_items: EquippedItems;
  owned_item_ids: string[];
  vacation_shield_until: string | null;
  last_evaluated_at: string;
}

export interface ShopItem {
  id: string;
  name: string;
  description: string;
  category: ShopItemCategory;
  price: number;
  visual_key: string;
  /** Applicable when category === 'food' */
  health_boost?: number;
  /** Applicable when category === 'shield' */
  shield_days?: number;
  /** Applicable when category is an EquipSlot */
  slot?: EquipSlot;
}
