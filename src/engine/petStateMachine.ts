import type {
  EquipSlot,
  PetMood,
  PetState,
  ShopItem,
  SyncCreateInput,
} from '@/types';

const MS_PER_DAY = 86_400_000;
const HEALTH_DECAY_PER_MISSED_DAY = 26;
export const THRIVING_COIN_MULTIPLIER = 1.25;

export function clampHealth(health: number): number {
  return Math.max(0, Math.min(100, Math.round(health)));
}

export function deriveMoodFromHealth(health: number): PetMood {
  const clamped = clampHealth(health);
  if (clamped >= 80) return 'thriving';
  if (clamped >= 55) return 'hungry';
  if (clamped >= 25) return 'tired';
  return 'sick';
}

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

export function startOfUtcDayMs(value: string | Date): number {
  const d = toDate(value);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function toUtcDayKey(value: string | Date): string {
  return new Date(startOfUtcDayMs(value)).toISOString().slice(0, 10);
}

export function isVacationShieldActive(
  pet: Pick<PetState, 'vacation_shield_until'>,
  now: string | Date = new Date(),
): boolean {
  if (!pet.vacation_shield_until) return false;
  return Date.parse(pet.vacation_shield_until) > toDate(now).getTime();
}

export function createInitialPetStateInput(
  name: string,
  now: string | Date = new Date(),
): SyncCreateInput<PetState> {
  const nowIso = toDate(now).toISOString();
  return {
    name: name.trim() || 'Spot',
    health: 100,
    mood: 'thriving',
    coins: 50,
    xp: 0,
    streak_count: 0,
    equipped_items: {},
    owned_item_ids: [],
    vacation_shield_until: null,
    last_evaluated_at: nowIso,
  };
}

export interface PetDecayEvaluation {
  nextState: PetState;
  missedScheduledDays: number;
  shieldedDays: number;
  decayedHealth: number;
  streakReset: boolean;
}

export function evaluatePetDecay(
  pet: PetState,
  options: {
    scheduledDays: readonly number[];
    completedWorkoutDates?: readonly (string | Date)[];
    now?: string | Date;
  },
): PetDecayEvaluation {
  const nowDate = toDate(options.now ?? new Date());
  const nowIso = nowDate.toISOString();
  const startDayMs = startOfUtcDayMs(pet.last_evaluated_at);
  const todayMs = startOfUtcDayMs(nowDate);

  if (startDayMs >= todayMs) {
    return {
      nextState: pet,
      missedScheduledDays: 0,
      shieldedDays: 0,
      decayedHealth: 0,
      streakReset: false,
    };
  }

  const scheduledSet = new Set(options.scheduledDays);
  const completedDayKeys = new Set(
    (options.completedWorkoutDates ?? []).map((date) => toUtcDayKey(date)),
  );
  const shieldUntilMs = pet.vacation_shield_until
    ? Date.parse(pet.vacation_shield_until)
    : null;

  let missedScheduledDays = 0;
  let shieldedDays = 0;

  for (let dayMs = startDayMs; dayMs < todayMs; dayMs += MS_PER_DAY) {
    const weekday = new Date(dayMs).getUTCDay();
    if (!scheduledSet.has(weekday)) continue;

    const dayKey = new Date(dayMs).toISOString().slice(0, 10);
    if (completedDayKeys.has(dayKey)) continue;

    if (shieldUntilMs !== null && dayMs < shieldUntilMs) {
      shieldedDays += 1;
      continue;
    }

    missedScheduledDays += 1;
  }

  let nextHealth = pet.health;
  if (missedScheduledDays > 0) {
    nextHealth = clampHealth(
      pet.health - missedScheduledDays * HEALTH_DECAY_PER_MISSED_DAY,
    );
    if (missedScheduledDays >= 3) {
      nextHealth = Math.min(nextHealth, 24);
    }
  }

  const nextMood = deriveMoodFromHealth(nextHealth);
  const streakReset = missedScheduledDays > 0 && pet.streak_count > 0;
  const decayedHealth = Math.max(0, pet.health - nextHealth);

  return {
    nextState: {
      ...pet,
      health: nextHealth,
      mood: nextMood,
      streak_count: missedScheduledDays > 0 ? 0 : pet.streak_count,
      last_evaluated_at: nowIso,
    },
    missedScheduledDays,
    shieldedDays,
    decayedHealth,
    streakReset,
  };
}

export interface WorkoutRewardSummary {
  completedSets: number;
  prCount: number;
}

export interface WorkoutRewardResult {
  nextState: PetState;
  coinsEarned: number;
  xpEarned: number;
  healthRestored: number;
  thrivingBonusApplied: boolean;
  revived: boolean;
}

export function applyWorkoutReward(
  pet: PetState,
  summary: WorkoutRewardSummary,
  now: string | Date = new Date(),
): WorkoutRewardResult {
  const safeSets = Math.max(0, Math.floor(summary.completedSets));
  const safePrs = Math.max(0, Math.floor(summary.prCount));
  const thrivingBonusApplied = pet.mood === 'thriving';

  const baseCoins = 40 + Math.min(60, safeSets * 5) + safePrs * 15;
  const coinsEarned = thrivingBonusApplied
    ? Math.round(baseCoins * THRIVING_COIN_MULTIPLIER)
    : baseCoins;
  const xpEarned = 80 + safeSets * 10 + safePrs * 25;

  const wasSick = pet.mood === 'sick';
  const nextHealth = wasSick
    ? clampHealth(Math.max(60, pet.health + 40))
    : clampHealth(pet.health + 25);

  const nextMood = deriveMoodFromHealth(nextHealth);

  return {
    nextState: {
      ...pet,
      health: nextHealth,
      mood: nextMood,
      coins: pet.coins + coinsEarned,
      xp: pet.xp + xpEarned,
      streak_count: pet.streak_count + 1,
      last_evaluated_at: toDate(now).toISOString(),
    },
    coinsEarned,
    xpEarned,
    healthRestored: Math.max(0, nextHealth - pet.health),
    thrivingBonusApplied,
    revived: wasSick && nextMood !== 'sick',
  };
}

export interface RecoveryQuestResult {
  nextState: PetState;
  coinsEarned: number;
  xpEarned: number;
  revived: boolean;
}

export function applyRecoveryQuest(
  pet: PetState,
  now: string | Date = new Date(),
): RecoveryQuestResult {
  const wasSick = pet.mood === 'sick';
  const nextHealth = clampHealth(Math.max(55, pet.health + 35));
  const nextMood = deriveMoodFromHealth(nextHealth);
  const coinsEarned = 20;
  const xpEarned = 40;

  return {
    nextState: {
      ...pet,
      health: nextHealth,
      mood: nextMood,
      coins: pet.coins + coinsEarned,
      xp: pet.xp + xpEarned,
      last_evaluated_at: toDate(now).toISOString(),
    },
    coinsEarned,
    xpEarned,
    revived: wasSick && nextMood !== 'sick',
  };
}

export type ShopActionResult =
  | { ok: true; nextState: PetState; message: string }
  | { ok: false; error: string };

export function purchaseShopItem(
  pet: PetState,
  item: ShopItem,
  now: string | Date = new Date(),
): ShopActionResult {
  if (pet.coins < item.price) {
    return {
      ok: false,
      error: `Need ${item.price - pet.coins} more coins to buy ${item.name}.`,
    };
  }

  if (item.category === 'food') {
    if (pet.mood === 'sick') {
      return {
        ok: false,
        error:
          'Your pet is sick. Complete a workout or 10-min Recovery Quest to revive before feeding.',
      };
    }

    const boost = item.health_boost ?? 15;
    const nextHealth = clampHealth(pet.health + boost);
    return {
      ok: true,
      nextState: {
        ...pet,
        coins: pet.coins - item.price,
        health: nextHealth,
        mood: deriveMoodFromHealth(nextHealth),
      },
      message: `Fed ${pet.name} ${item.name} (+${nextHealth - pet.health} health).`,
    };
  }

  if (item.category === 'shield') {
    const shieldDays = Math.max(1, item.shield_days ?? 3);
    const todayStartMs = startOfUtcDayMs(now);
    const existingEndMs = pet.vacation_shield_until
      ? Date.parse(pet.vacation_shield_until)
      : 0;
    const baseMs = Math.max(todayStartMs, existingEndMs);
    const newShieldUntil = new Date(baseMs + shieldDays * MS_PER_DAY).toISOString();

    return {
      ok: true,
      nextState: {
        ...pet,
        coins: pet.coins - item.price,
        vacation_shield_until: newShieldUntil,
      },
      message: `Vacation Shield active for ${shieldDays} days.`,
    };
  }

  // Cosmetic item (hat, glasses, handheld, background)
  if (pet.owned_item_ids.includes(item.id)) {
    return { ok: false, error: `${item.name} is already owned.` };
  }

  const slot = item.slot;
  const nextEquipped = { ...pet.equipped_items };
  if (slot && !nextEquipped[slot]) {
    nextEquipped[slot] = item.id;
  }

  return {
    ok: true,
    nextState: {
      ...pet,
      coins: pet.coins - item.price,
      owned_item_ids: [...pet.owned_item_ids, item.id],
      equipped_items: nextEquipped,
    },
    message: `Unlocked ${item.name}!`,
  };
}

export function equipShopItem(pet: PetState, item: ShopItem): ShopActionResult {
  if (!item.slot) {
    return { ok: false, error: `${item.name} cannot be equipped.` };
  }
  if (!pet.owned_item_ids.includes(item.id)) {
    return { ok: false, error: `Purchase ${item.name} before equipping.` };
  }

  return {
    ok: true,
    nextState: {
      ...pet,
      equipped_items: {
        ...pet.equipped_items,
        [item.slot]: item.id,
      },
    },
    message: `Equipped ${item.name}.`,
  };
}

export function unequipShopSlot(pet: PetState, slot: EquipSlot): PetState {
  const nextEquipped = { ...pet.equipped_items };
  delete nextEquipped[slot];
  return {
    ...pet,
    equipped_items: nextEquipped,
  };
}

export function countOwnedItem(
  pet: Pick<PetState, 'owned_item_ids'>,
  itemId: string,
): number {
  let count = 0;
  for (const id of pet.owned_item_ids) {
    if (id === itemId) count += 1;
  }
  return count;
}

export function stockFoodItem(pet: PetState, item: ShopItem): ShopActionResult {
  if (item.category !== 'food') {
    return { ok: false, error: `${item.name} is not a food item.` };
  }
  if (pet.coins < item.price) {
    return {
      ok: false,
      error: `Need ${item.price - pet.coins} more coins to buy ${item.name}.`,
    };
  }

  return {
    ok: true,
    nextState: {
      ...pet,
      coins: pet.coins - item.price,
      owned_item_ids: [...pet.owned_item_ids, item.id],
    },
    message: `Added ${item.name} to pantry.`,
  };
}

export function feedOwnedFoodItem(
  pet: PetState,
  item: ShopItem,
): ShopActionResult {
  if (item.category !== 'food') {
    return { ok: false, error: `${item.name} cannot be fed.` };
  }
  if (pet.mood === 'sick') {
    return {
      ok: false,
      error:
        'Your pet is sick. Complete a workout or 10-min Recovery Quest to revive before feeding.',
    };
  }

  const idx = pet.owned_item_ids.indexOf(item.id);
  if (idx === -1) {
    return { ok: false, error: `No ${item.name} in pantry.` };
  }

  const nextOwned = [...pet.owned_item_ids];
  nextOwned.splice(idx, 1);

  const boost = item.health_boost ?? 15;
  const nextHealth = clampHealth(pet.health + boost);

  return {
    ok: true,
    nextState: {
      ...pet,
      health: nextHealth,
      mood: deriveMoodFromHealth(nextHealth),
      owned_item_ids: nextOwned,
    },
    message: `Fed ${pet.name} ${item.name} (+${nextHealth - pet.health} health).`,
  };
}
