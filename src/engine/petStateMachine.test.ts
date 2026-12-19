import { describe, expect, it } from 'vitest';
import { getShopItemById } from '@/data';
import {
  applyRecoveryQuest,
  applyWorkoutReward,
  createInitialPetStateInput,
  deriveMoodFromHealth,
  equipShopItem,
  evaluatePetDecay,
  isVacationShieldActive,
  purchaseShopItem,
  unequipShopSlot,
} from '@/engine/petStateMachine';
import type { PetState } from '@/types';

function makePet(overrides?: Partial<PetState>): PetState {
  return {
    id: crypto.randomUUID(),
    ...createInitialPetStateInput('Spot', '2026-12-07T08:00:00.000Z'), // Monday
    updated_at: '2026-12-07T08:00:00.000Z',
    deleted_at: null,
    is_synced: false,
    ...overrides,
  };
}

describe('petStateMachine engine', () => {
  it('maps health bands to exact mood tiers', () => {
    expect(deriveMoodFromHealth(100)).toBe('thriving');
    expect(deriveMoodFromHealth(80)).toBe('thriving');
    expect(deriveMoodFromHealth(79)).toBe('hungry');
    expect(deriveMoodFromHealth(55)).toBe('hungry');
    expect(deriveMoodFromHealth(54)).toBe('tired');
    expect(deriveMoodFromHealth(25)).toBe('tired');
    expect(deriveMoodFromHealth(24)).toBe('sick');
    expect(deriveMoodFromHealth(0)).toBe('sick');
  });

  it('does not penalize rest days or days with completed workouts', () => {
    // 2026-12-07 is Monday (1). Schedule Mon(1), Wed(3), Fri(5).
    const pet = makePet({ streak_count: 4, last_evaluated_at: '2026-12-07T08:00:00.000Z' });

    // Evaluate on Wednesday morning: Monday had a workout, Tuesday is rest day -> 0 missed
    const res = evaluatePetDecay(pet, {
      scheduledDays: [1, 3, 5],
      completedWorkoutDates: ['2026-12-07T18:00:00.000Z'],
      now: '2026-12-09T09:00:00.000Z',
    });

    expect(res.missedScheduledDays).toBe(0);
    expect(res.nextState.health).toBe(100);
    expect(res.nextState.mood).toBe('thriving');
    expect(res.nextState.streak_count).toBe(4);
  });

  it('transitions thriving -> hungry (1 miss) -> tired (2 misses) -> sick (3+ misses)', () => {
    // Mon Dec 7 -> Tue Dec 8 (1 missed: Mon)
    const pet = makePet({ streak_count: 5, last_evaluated_at: '2026-12-07T08:00:00.000Z' });
    const oneMiss = evaluatePetDecay(pet, {
      scheduledDays: [1, 2, 3, 4, 5],
      now: '2026-12-08T08:00:00.000Z',
    });
    expect(oneMiss.missedScheduledDays).toBe(1);
    expect(oneMiss.nextState.mood).toBe('hungry');
    expect(oneMiss.nextState.health).toBeGreaterThanOrEqual(55);
    expect(oneMiss.nextState.health).toBeLessThanOrEqual(79);
    expect(oneMiss.nextState.streak_count).toBe(0);
    expect(oneMiss.streakReset).toBe(true);

    // Same-day re-evaluation is idempotent
    const sameDay = evaluatePetDecay(oneMiss.nextState, {
      scheduledDays: [1, 2, 3, 4, 5],
      now: '2026-12-08T22:00:00.000Z',
    });
    expect(sameDay.missedScheduledDays).toBe(0);
    expect(sameDay.nextState.health).toBe(oneMiss.nextState.health);

    // 2 missed scheduled days (Mon + Tue, checked Wed)
    const twoMisses = evaluatePetDecay(pet, {
      scheduledDays: [1, 2, 3, 4, 5],
      now: '2026-12-09T08:00:00.000Z',
    });
    expect(twoMisses.missedScheduledDays).toBe(2);
    expect(twoMisses.nextState.mood).toBe('tired');
    expect(twoMisses.nextState.health).toBeGreaterThanOrEqual(25);
    expect(twoMisses.nextState.health).toBeLessThanOrEqual(54);

    // 3 missed scheduled days (Mon + Tue + Wed, checked Thu) -> sick
    const threeMisses = evaluatePetDecay(pet, {
      scheduledDays: [1, 2, 3, 4, 5],
      now: '2026-12-10T08:00:00.000Z',
    });
    expect(threeMisses.missedScheduledDays).toBe(3);
    expect(threeMisses.nextState.mood).toBe('sick');
    expect(threeMisses.nextState.health).toBeLessThanOrEqual(24);
  });

  it('freezes schedule decay for exactly 3 days when Vacation Shield is active', () => {
    const shieldItem = getShopItemById('shield-vacation-3d')!;
    const pet = makePet({
      coins: 200,
      streak_count: 6,
      last_evaluated_at: '2026-12-07T08:00:00.000Z', // Mon
    });

    const bought = purchaseShopItem(pet, shieldItem, '2026-12-07T08:00:00.000Z');
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;

    expect(isVacationShieldActive(bought.nextState, '2026-12-09T12:00:00.000Z')).toBe(true);
    expect(isVacationShieldActive(bought.nextState, '2026-12-10T00:00:00.000Z')).toBe(false);

    // Check Thu Dec 10 (Mon, Tue, Wed were shielded = 3 full days -> 0 missed)
    const after3Days = evaluatePetDecay(bought.nextState, {
      scheduledDays: [1, 2, 3, 4, 5],
      now: '2026-12-10T08:00:00.000Z',
    });
    expect(after3Days.shieldedDays).toBe(3);
    expect(after3Days.missedScheduledDays).toBe(0);
    expect(after3Days.nextState.health).toBe(100);
    expect(after3Days.nextState.streak_count).toBe(6);

    // Check Fri Dec 11 (Thu Dec 10 was NOT shielded -> 1 missed)
    const after4Days = evaluatePetDecay(after3Days.nextState, {
      scheduledDays: [1, 2, 3, 4, 5],
      now: '2026-12-11T08:00:00.000Z',
    });
    expect(after4Days.missedScheduledDays).toBe(1);
    expect(after4Days.nextState.mood).toBe('hungry');
  });

  it('awards 1.25x thriving coin bonus and revives sick pets via workout or Recovery Quest', () => {
    const thrivingPet = makePet({ health: 95, mood: 'thriving', coins: 0, streak_count: 2 });
    const hungryPet = makePet({ health: 65, mood: 'hungry', coins: 0, streak_count: 0 });

    const thrivingReward = applyWorkoutReward(thrivingPet, { completedSets: 12, prCount: 1 });
    const hungryReward = applyWorkoutReward(hungryPet, { completedSets: 12, prCount: 1 });

    expect(thrivingReward.thrivingBonusApplied).toBe(true);
    expect(hungryReward.thrivingBonusApplied).toBe(false);
    expect(thrivingReward.coinsEarned).toBe(Math.round(hungryReward.coinsEarned * 1.25));
    expect(thrivingReward.nextState.streak_count).toBe(3);

    // Sick pet cannot be revived by food alone, but revives via Recovery Quest or Workout
    const sickPet = makePet({ health: 10, mood: 'sick', coins: 100 });
    const shake = getShopItemById('food-protein-shake')!;
    const blockedFeed = purchaseShopItem(sickPet, shake);
    expect(blockedFeed.ok).toBe(false);

    const quest = applyRecoveryQuest(sickPet);
    expect(quest.revived).toBe(true);
    expect(quest.nextState.mood).toBe('hungry');
    expect(quest.nextState.health).toBeGreaterThanOrEqual(55);

    const workoutRevive = applyWorkoutReward(sickPet, { completedSets: 6, prCount: 0 });
    expect(workoutRevive.revived).toBe(true);
    expect(workoutRevive.nextState.health).toBeGreaterThanOrEqual(60);
  });

  it('handles feeding, cosmetic purchase, equipping, and unequipping', () => {
    const pet = makePet({ health: 65, mood: 'hungry', coins: 150 });
    const shake = getShopItemById('food-protein-shake')!;
    const sweatband = getShopItemById('hat-sweatband')!;

    const fed = purchaseShopItem(pet, shake);
    expect(fed.ok).toBe(true);
    if (!fed.ok) return;
    expect(fed.nextState.health).toBe(80);
    expect(fed.nextState.mood).toBe('thriving');

    const boughtHat = purchaseShopItem(fed.nextState, sweatband);
    expect(boughtHat.ok).toBe(true);
    if (!boughtHat.ok) return;
    expect(boughtHat.nextState.owned_item_ids).toContain(sweatband.id);
    expect(boughtHat.nextState.equipped_items.hat).toBe(sweatband.id);

    // Reject duplicate purchase
    const dup = purchaseShopItem(boughtHat.nextState, sweatband);
    expect(dup.ok).toBe(false);

    // Unequip and re-equip
    const unequipped = unequipShopSlot(boughtHat.nextState, 'hat');
    expect(unequipped.equipped_items.hat).toBeUndefined();

    const reEquipped = equipShopItem(unequipped, sweatband);
    expect(reEquipped.ok).toBe(true);
    if (!reEquipped.ok) return;
    expect(reEquipped.nextState.equipped_items.hat).toBe(sweatband.id);
  });
});
