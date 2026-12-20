import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Coins,
  Eye,
  Heart,
  Image as ImageIcon,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MascotAvatar, type MascotReaction } from '@/components/mascot';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SHOP_ITEMS } from '@/data';
import { petRepo } from '@/db/repositories';
import {
  countOwnedItem,
  createInitialPetStateInput,
  equipShopItem,
  feedOwnedFoodItem,
  isVacationShieldActive,
  purchaseShopItem,
  stockFoodItem,
  unequipShopSlot,
} from '@/engine/petStateMachine';
import { cn } from '@/lib/utils';
import type { EquipSlot, EquippedItems, PetState, ShopItem } from '@/types';

type ShopTab = 'food' | 'accessories' | 'backgrounds' | 'shields';
type AccessoryFilter = 'all' | 'hat' | 'glasses' | 'handheld';

const SHOP_TABS: ReadonlyArray<{ id: ShopTab; label: string; icon: typeof Utensils }> = [
  { id: 'food', label: 'Food', icon: Utensils },
  { id: 'accessories', label: 'Gear', icon: Sparkles },
  { id: 'backgrounds', label: 'Rooms', icon: ImageIcon },
  { id: 'shields', label: 'Shields', icon: Shield },
];

const ACCESSORY_FILTERS: ReadonlyArray<{ id: AccessoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'hat', label: 'Hats' },
  { id: 'glasses', label: 'Glasses' },
  { id: 'handheld', label: 'Handheld' },
];

const SLOT_LABELS: Record<EquipSlot, string> = {
  hat: 'Hat',
  glasses: 'Glasses',
  handheld: 'Handheld',
  background: 'Room',
};

function formatExpiryDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function Shop() {
  const [loading, setLoading] = useState(true);
  const [pet, setPet] = useState<PetState | null>(null);
  const [activeTab, setActiveTab] = useState<ShopTab>('food');
  const [accessoryFilter, setAccessoryFilter] = useState<AccessoryFilter>('all');
  const [previewOverrides, setPreviewOverrides] = useState<EquippedItems>({});
  const [previewLabel, setPreviewLabel] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [reaction, setReaction] = useState<MascotReaction>('none');
  const [reactionKey, setReactionKey] = useState(0);

  const triggerReaction = useCallback((nextReaction: MascotReaction) => {
    setReaction(nextReaction);
    setReactionKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 3200);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  useEffect(() => {
    let cancelled = false;

    async function loadPet() {
      setLoading(true);
      try {
        let activePet = await petRepo.getActive();
        if (!activePet) {
          activePet = await petRepo.create(createInitialPetStateInput('Spot'));
        }
        if (!cancelled) {
          setPet(activePet);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadPet();
    return () => {
      cancelled = true;
    };
  }, []);

  const persistPet = useCallback(async (nextState: PetState) => {
    const updated = await petRepo.update(nextState.id, {
      health: nextState.health,
      mood: nextState.mood,
      coins: nextState.coins,
      xp: nextState.xp,
      streak_count: nextState.streak_count,
      equipped_items: nextState.equipped_items,
      owned_item_ids: nextState.owned_item_ids,
      vacation_shield_until: nextState.vacation_shield_until,
      last_evaluated_at: nextState.last_evaluated_at,
    });
    setPet(updated ?? nextState);
  }, []);

  const filteredItems = useMemo(() => {
    switch (activeTab) {
      case 'food':
        return SHOP_ITEMS.filter((item) => item.category === 'food');
      case 'accessories':
        return SHOP_ITEMS.filter((item) => {
          if (item.category !== 'hat' && item.category !== 'glasses' && item.category !== 'handheld') {
            return false;
          }
          return accessoryFilter === 'all' || item.category === accessoryFilter;
        });
      case 'backgrounds':
        return SHOP_ITEMS.filter((item) => item.category === 'background');
      case 'shields':
        return SHOP_ITEMS.filter((item) => item.category === 'shield');
    }
  }, [activeTab, accessoryFilter]);

  const effectiveEquipped = useMemo<EquippedItems>(() => {
    if (!pet) return {};
    return {
      ...pet.equipped_items,
      ...previewOverrides,
    };
  }, [pet, previewOverrides]);

  const hasPreview = Object.keys(previewOverrides).length > 0;

  const clearPreview = () => {
    setPreviewOverrides({});
    setPreviewLabel(null);
  };

  const handlePreviewCosmetic = (item: ShopItem) => {
    if (!item.slot) return;
    if (previewOverrides[item.slot] === item.id) {
      const next = { ...previewOverrides };
      delete next[item.slot];
      setPreviewOverrides(next);
      if (Object.keys(next).length === 0) setPreviewLabel(null);
      return;
    }
    setPreviewOverrides((prev) => ({ ...prev, [item.slot!]: item.id }));
    setPreviewLabel(item.name);
  };

  const handleBuyItem = async (item: ShopItem) => {
    if (!pet) return;
    const result = purchaseShopItem(pet, item);
    if (!result.ok) {
      setFeedback({ kind: 'error', text: result.error });
      return;
    }
    await persistPet(result.nextState);
    if (item.slot && previewOverrides[item.slot] === item.id) {
      const next = { ...previewOverrides };
      delete next[item.slot];
      setPreviewOverrides(next);
      if (Object.keys(next).length === 0) setPreviewLabel(null);
    }
    triggerReaction(item.category === 'food' ? 'eat' : 'equip');
    setFeedback({ kind: 'success', text: result.message });
  };

  const handleStockFood = async (item: ShopItem) => {
    if (!pet) return;
    const result = stockFoodItem(pet, item);
    if (!result.ok) {
      setFeedback({ kind: 'error', text: result.error });
      return;
    }
    await persistPet(result.nextState);
    setFeedback({ kind: 'success', text: result.message });
  };

  const handleFeedOwned = async (item: ShopItem) => {
    if (!pet) return;
    const result = feedOwnedFoodItem(pet, item);
    if (!result.ok) {
      setFeedback({ kind: 'error', text: result.error });
      return;
    }
    await persistPet(result.nextState);
    triggerReaction('eat');
    setFeedback({ kind: 'success', text: result.message });
  };

  const handleToggleEquip = async (item: ShopItem) => {
    if (!pet || !item.slot) return;
    const currentlyEquipped = pet.equipped_items[item.slot] === item.id;

    if (currentlyEquipped) {
      const nextState = unequipShopSlot(pet, item.slot);
      await persistPet(nextState);
      setFeedback({ kind: 'success', text: `Unequipped ${item.name}.` });
      return;
    }

    const result = equipShopItem(pet, item);
    if (!result.ok) {
      setFeedback({ kind: 'error', text: result.error });
      return;
    }
    clearPreview();
    await persistPet(result.nextState);
    triggerReaction('equip');
    setFeedback({ kind: 'success', text: result.message });
  };

  if (loading || !pet) {
    return (
      <div className="flex flex-col gap-4 py-6">
        <div className="h-52 animate-pulse rounded-2xl border border-border bg-card" />
        <div className="h-28 animate-pulse rounded-2xl border border-border bg-card" />
        <div className="h-28 animate-pulse rounded-2xl border border-border bg-card" />
      </div>
    );
  }

  const shieldActive = isVacationShieldActive(pet);

  return (
    <div className="flex flex-col gap-4">
      {/* Live Preview Header */}
      <Card className="overflow-hidden border-border/90">
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-base font-extrabold tracking-tight text-foreground">
                  {pet.name}&apos;s Shop
                </h1>
                {shieldActive && pet.vacation_shield_until && (
                  <Badge variant="info" className="text-[11px]">
                    <ShieldCheck className="size-3" />
                    <span>Shield till {formatExpiryDate(pet.vacation_shield_until)}</span>
                  </Badge>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Heart className="size-3 text-primary" />
                  {pet.health}/100 HP
                </span>
                <span>·</span>
                <span className="capitalize">{pet.mood}</span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-primary/35 bg-primary/15 px-3 py-1.5 text-sm font-extrabold tabular-nums text-primary">
              <Coins className="size-4" />
              <span>{pet.coins}</span>
            </div>
          </div>

          <MascotAvatar
            compact
            mood={pet.mood}
            equippedItems={effectiveEquipped}
            name={pet.name}
            reaction={reaction}
            reactionKey={reactionKey}
          />

          {hasPreview && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs">
              <span className="truncate font-semibold text-foreground">
                Previewing: {previewLabel ?? 'Cosmetic'}
              </span>
              <button
                type="button"
                onClick={clearPreview}
                className="inline-flex shrink-0 items-center gap-1 font-bold text-primary hover:underline"
              >
                <RotateCcw className="size-3" />
                <span>Reset</span>
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Feedback Banner */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className={cn(
              'flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold',
              feedback.kind === 'error'
                ? 'border-destructive/40 bg-destructive/15 text-foreground'
                : 'border-primary/40 bg-primary/15 text-foreground',
            )}
          >
            <span className="min-w-0 truncate">{feedback.text}</span>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setFeedback(null)}
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Category Tabs */}
      <div
        role="tablist"
        aria-label="Shop categories"
        className="grid grid-cols-4 gap-1.5 rounded-2xl border border-border bg-secondary/50 p-1"
      >
        {SHOP_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[11px] font-bold transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="size-4" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Accessory Sub-Filters */}
      {activeTab === 'accessories' && (
        <div className="flex flex-wrap gap-1.5">
          {ACCESSORY_FILTERS.map((filter) => {
            const active = accessoryFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                onClick={() => setAccessoryFilter(filter.id)}
                className={cn(
                  'min-h-9 rounded-full border px-3.5 text-xs font-bold transition-colors',
                  active
                    ? 'border-primary bg-primary/15 text-primary'
                    : 'border-border bg-secondary/50 text-muted-foreground hover:text-foreground',
                )}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Item List */}
      <div className="flex flex-col gap-3">
        {filteredItems.map((item) => {
          const canAfford = pet.coins >= item.price;

          if (item.category === 'food') {
            const ownedCount = countOwnedItem(pet, item.id);
            const isSick = pet.mood === 'sick';

            return (
              <Card key={item.id} className="border-border/85">
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-sm font-extrabold text-foreground">
                          {item.name}
                        </h3>
                        <Badge variant="default" className="text-[11px]">
                          +{item.health_boost ?? 15} HP
                        </Badge>
                        {ownedCount > 0 && (
                          <Badge variant="info" className="text-[11px]">
                            Pantry ×{ownedCount}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 text-sm font-extrabold tabular-nums text-primary">
                      <Coins className="size-3.5" />
                      <span>{item.price}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {ownedCount > 0 ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={isSick}
                        onClick={() => void handleFeedOwned(item)}
                      >
                        <Utensils className="size-3.5" />
                        <span>{isSick ? 'Sick (Locked)' : 'Feed Pantry'}</span>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        disabled={!canAfford || isSick}
                        onClick={() => void handleBuyItem(item)}
                      >
                        <Utensils className="size-3.5" />
                        <span>{isSick ? 'Sick (Locked)' : `Buy & Feed`}</span>
                      </Button>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={!canAfford}
                      onClick={() => void handleStockFood(item)}
                    >
                      <span>+1 Pantry ({item.price})</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          }

          if (item.category === 'shield') {
            return (
              <Card key={item.id} className="border-border/85">
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-sm font-extrabold text-foreground">
                          {item.name}
                        </h3>
                        <Badge variant="info" className="text-[11px]">
                          +{item.shield_days ?? 3} Days
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {item.description}
                      </p>
                      {shieldActive && pet.vacation_shield_until && (
                        <p className="mt-1.5 text-xs font-semibold text-info">
                          Currently active until {formatExpiryDate(pet.vacation_shield_until)}. Purchasing extends by +{item.shield_days ?? 3} days.
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1 text-sm font-extrabold tabular-nums text-primary">
                      <Coins className="size-3.5" />
                      <span>{item.price}</span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    className="w-full font-bold"
                    disabled={!canAfford}
                    onClick={() => void handleBuyItem(item)}
                  >
                    <ShieldCheck className="size-4" />
                    <span>
                      {canAfford
                        ? shieldActive
                          ? `Extend Shield (+${item.shield_days ?? 3}d)`
                          : `Activate Shield (${item.price} coins)`
                        : `Need ${item.price - pet.coins} more coins`}
                    </span>
                  </Button>
                </CardContent>
              </Card>
            );
          }

          // Cosmetic item (hat, glasses, handheld, background)
          const owned = pet.owned_item_ids.includes(item.id);
          const equipped = Boolean(item.slot && pet.equipped_items[item.slot] === item.id);
          const isPreviewing = Boolean(item.slot && previewOverrides[item.slot] === item.id);

          return (
            <Card
              key={item.id}
              className={cn(
                'border-border/85 transition-colors',
                equipped && 'border-primary/50 bg-primary/[0.04]',
              )}
            >
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="truncate text-sm font-extrabold text-foreground">
                        {item.name}
                      </h3>
                      {item.slot && (
                        <Badge variant="secondary" className="text-[11px]">
                          {SLOT_LABELS[item.slot]}
                        </Badge>
                      )}
                      {equipped && (
                        <Badge variant="default" className="text-[11px]">
                          Equipped
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </div>

                  {!owned && (
                    <div className="flex shrink-0 items-center gap-1 text-sm font-extrabold tabular-nums text-primary">
                      <Coins className="size-3.5" />
                      <span>{item.price}</span>
                    </div>
                  )}
                </div>

                {owned ? (
                  <Button
                    type="button"
                    size="sm"
                    variant={equipped ? 'default' : 'secondary'}
                    className="w-full font-bold"
                    onClick={() => void handleToggleEquip(item)}
                  >
                    {equipped ? (
                      <>
                        <Check className="size-4" />
                        <span>Equipped (Tap to Remove)</span>
                      </>
                    ) : (
                      <span>Equip</span>
                    )}
                  </Button>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={isPreviewing ? 'secondary' : 'outline'}
                      onClick={() => handlePreviewCosmetic(item)}
                    >
                      <Eye className="size-3.5" />
                      <span>{isPreviewing ? 'Previewing' : 'Preview'}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!canAfford}
                      onClick={() => void handleBuyItem(item)}
                    >
                      <Coins className="size-3.5" />
                      <span>Buy ({item.price})</span>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export default Shop;
