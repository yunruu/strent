import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Dumbbell,
  Flame,
  Heart,
  HeartPulse,
  Play,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { NavTab } from '@/components/layout/navigation';
import {
  MascotAvatar,
  type MascotReaction,
  RecoveryQuestModal,
} from '@/components/mascot';
import { PreWorkoutSheet } from '@/components/workout/PreWorkoutSheet';
import type { ActiveWorkoutLaunchConfig } from '@/components/workout/workoutHelpers';
import { getRoutineMuscleGroups } from '@/components/workouts/routineHelpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getExerciseById, SHOP_ITEMS } from '@/data';
import { petRepo, profileRepo, routineRepo, workoutRepo } from '@/db/repositories';
import {
  applyRecoveryQuest,
  countOwnedItem,
  createInitialPetStateInput,
  evaluatePetDecay,
  feedOwnedFoodItem,
  isVacationShieldActive,
  toUtcDayKey,
} from '@/engine/petStateMachine';
import { getDayLabel, MUSCLE_GROUP_LABELS } from '@/lib/fitnessLabels';
import { cn } from '@/lib/utils';
import type { PetMood, PetState, Routine, ShopItem, UserProfile } from '@/types';

export interface HomeProps {
  onNavigate: (tab: NavTab) => void;
  onStartWorkout: (config: ActiveWorkoutLaunchConfig) => void;
}

const MOOD_META: Record<
  PetMood,
  {
    label: string;
    badgeVariant: 'default' | 'warning' | 'secondary' | 'destructive';
    barClass: string;
    subtitle: string;
  }
> = {
  thriving: {
    label: 'Thriving',
    badgeVariant: 'default',
    barClass: 'bg-primary',
    subtitle: '1.25× coin boost active on workouts!',
  },
  hungry: {
    label: 'Hungry',
    badgeVariant: 'warning',
    barClass: 'bg-warning',
    subtitle: 'Missed a scheduled session — feed or train soon.',
  },
  tired: {
    label: 'Tired',
    badgeVariant: 'secondary',
    barClass: 'bg-amber-400',
    subtitle: 'Energy is running low. Hit a workout to bounce back.',
  },
  sick: {
    label: 'Sick',
    badgeVariant: 'destructive',
    barClass: 'bg-destructive',
    subtitle: 'Complete a workout or 10-Min Recovery Quest to revive.',
  },
};

function formatShieldRemaining(untilIso: string): string {
  const diffMs = Date.parse(untilIso) - Date.now();
  const days = Math.max(1, Math.ceil(diffMs / 86_400_000));
  return `${days}d left`;
}

export function Home({ onNavigate, onStartWorkout }: HomeProps) {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [pet, setPet] = useState<PetState | null>(null);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [trainedToday, setTrainedToday] = useState(false);

  const [decayNotice, setDecayNotice] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [reaction, setReaction] = useState<MascotReaction>('none');
  const [reactionKey, setReactionKey] = useState(0);

  const [foodTrayOpen, setFoodTrayOpen] = useState(false);
  const [bonusPickerOpen, setBonusPickerOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [sheetRoutine, setSheetRoutine] = useState<Routine | null>(null);

  const triggerReaction = useCallback((nextReaction: MascotReaction) => {
    setReaction(nextReaction);
    setReactionKey((prev) => prev + 1);
  }, []);

  const showFeedback = useCallback((message: string) => {
    setFeedbackMessage(message);
  }, []);

  useEffect(() => {
    if (!feedbackMessage) return;
    const timeout = window.setTimeout(() => setFeedbackMessage(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [feedbackMessage]);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      setLoading(true);
      try {
        const [activeProfile, existingPet, activeRoutines, completedSessions] =
          await Promise.all([
            profileRepo.getActive(),
            petRepo.getActive(),
            routineRepo.list(),
            workoutRepo.listCompletedSessions(),
          ]);

        if (cancelled) return;

        let currentPet = existingPet;
        if (!currentPet) {
          currentPet = await petRepo.create(createInitialPetStateInput('Spot'));
          if (cancelled) return;
        }

        const completedDates = completedSessions
          .map((session) => session.completed_at)
          .filter((value): value is string => typeof value === 'string');

        const todayKey = toUtcDayKey(new Date());
        setTrainedToday(completedDates.some((iso) => toUtcDayKey(iso) === todayKey));

        if (activeProfile) {
          const evaluation = evaluatePetDecay(currentPet, {
            scheduledDays: activeProfile.scheduled_days,
            completedWorkoutDates: completedDates,
          });

          if (evaluation.nextState !== currentPet) {
            const updated = await petRepo.update(currentPet.id, {
              health: evaluation.nextState.health,
              mood: evaluation.nextState.mood,
              streak_count: evaluation.nextState.streak_count,
              last_evaluated_at: evaluation.nextState.last_evaluated_at,
            });
            if (cancelled) return;
            currentPet = updated ?? evaluation.nextState;
          }

          if (evaluation.missedScheduledDays > 0) {
            setDecayNotice(
              `Missed ${evaluation.missedScheduledDays} scheduled ${
                evaluation.missedScheduledDays === 1 ? 'day' : 'days'
              } (-${evaluation.decayedHealth} HP${
                evaluation.streakReset ? ', streak reset' : ''
              }).`,
            );
          } else if (evaluation.shieldedDays > 0) {
            setDecayNotice(
              `Vacation Shield protected ${evaluation.shieldedDays} scheduled ${
                evaluation.shieldedDays === 1 ? 'day' : 'days'
              } with zero decay.`,
            );
          }
        }

        setProfile(activeProfile ?? null);
        setPet(currentPet);
        setRoutines(activeRoutines);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  const ownedFoodItems = useMemo(() => {
    if (!pet) return [];
    return SHOP_ITEMS.filter((item) => item.category === 'food')
      .map((item) => ({ item, quantity: countOwnedItem(pet, item.id) }))
      .filter((entry) => entry.quantity > 0);
  }, [pet]);

  const totalOwnedFood = useMemo(
    () => ownedFoodItems.reduce((sum, entry) => sum + entry.quantity, 0),
    [ownedFoodItems],
  );

  const todayIndex = new Date().getDay();
  const todayRoutine = useMemo(
    () => routines.find((routine) => routine.day_index === todayIndex) ?? null,
    [routines, todayIndex],
  );

  const handleFeedItem = async (item: ShopItem) => {
    if (!pet) return;
    const result = feedOwnedFoodItem(pet, item);
    if (!result.ok) {
      showFeedback(result.error);
      return;
    }

    const updated = await petRepo.update(pet.id, {
      health: result.nextState.health,
      mood: result.nextState.mood,
      owned_item_ids: result.nextState.owned_item_ids,
    });
    setPet(updated ?? result.nextState);
    triggerReaction('eat');
    showFeedback(result.message);
    if (countOwnedItem(result.nextState, item.id) === 0 && ownedFoodItems.length <= 1) {
      setFoodTrayOpen(false);
    }
  };

  const handleQuickFeedClick = () => {
    if (!pet) return;
    if (pet.mood === 'sick') {
      showFeedback('Revive your mascot first with a workout or Recovery Quest.');
      return;
    }
    if (totalOwnedFood === 0) {
      onNavigate('shop');
      return;
    }
    if (ownedFoodItems.length === 1 && ownedFoodItems[0]) {
      void handleFeedItem(ownedFoodItems[0].item);
      return;
    }
    setFoodTrayOpen((prev) => !prev);
  };

  const handleCompleteRecoveryQuest = async () => {
    if (!pet) return;
    const outcome = applyRecoveryQuest(pet);
    const updated = await petRepo.update(pet.id, {
      health: outcome.nextState.health,
      mood: outcome.nextState.mood,
      coins: outcome.nextState.coins,
      xp: outcome.nextState.xp,
      last_evaluated_at: outcome.nextState.last_evaluated_at,
    });
    setPet(updated ?? outcome.nextState);
    setRecoveryOpen(false);
    triggerReaction('revive');
    showFeedback(
      `${pet.name} revived! +${outcome.coinsEarned} coins & +${outcome.xpEarned} XP.`,
    );
  };

  const handleStartRevivalWorkout = () => {
    const candidate = todayRoutine ?? routines[0] ?? null;
    if (candidate) {
      setSheetRoutine(candidate);
    } else {
      onNavigate('workouts');
    }
  };

  if (loading || !pet) {
    return (
      <div className="flex flex-col gap-4 py-6">
        <div className="h-64 animate-pulse rounded-2xl border border-border bg-card" />
        <div className="h-44 animate-pulse rounded-2xl border border-border bg-card" />
      </div>
    );
  }

  const moodMeta = MOOD_META[pet.mood];
  const shieldActive = isVacationShieldActive(pet);
  const mascotLevel = Math.floor(pet.xp / 200) + 1;
  const isScheduledToday = profile?.scheduled_days.includes(todayIndex) ?? Boolean(todayRoutine);

  return (
    <div className="flex flex-col gap-4">
      <AnimatePresence>
        {decayNotice && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-start justify-between gap-2 rounded-2xl border border-warning/35 bg-warning/10 px-3.5 py-2.5 text-xs text-foreground"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
              <span className="leading-relaxed">{decayNotice}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => setDecayNotice(null)}
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {feedbackMessage && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-center justify-between gap-2 rounded-2xl border border-primary/40 bg-primary/15 px-3.5 py-2.5 text-xs font-semibold text-foreground"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Sparkles className="size-3.5 shrink-0 text-primary" />
              <span className="truncate">{feedbackMessage}</span>
            </span>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setFeedbackMessage(null)}
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mascot Room Card */}
      <Card className="overflow-hidden border-border/90">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="truncate text-lg font-extrabold tracking-tight">
                  {pet.name}
                </CardTitle>
                <Badge variant={moodMeta.badgeVariant}>{moodMeta.label}</Badge>
                <Badge variant="outline" className="text-[11px] tabular-nums">
                  Lv. {mascotLevel}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{moodMeta.subtitle}</p>
            </div>

            {shieldActive && pet.vacation_shield_until && (
              <Badge variant="info" className="shrink-0 gap-1">
                <ShieldCheck className="size-3.5" />
                <span>Shield {formatShieldRemaining(pet.vacation_shield_until)}</span>
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <MascotAvatar
            mood={pet.mood}
            equippedItems={pet.equipped_items}
            name={pet.name}
            reaction={reaction}
            reactionKey={reactionKey}
          />

          {/* Health Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <Heart className="size-3.5 text-primary" />
                <span>Health</span>
              </span>
              <span className="tabular-nums text-foreground">{pet.health} / 100 HP</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
              <motion.div
                initial={false}
                animate={{ width: `${pet.health}%` }}
                transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                className={cn('h-full rounded-full', moodMeta.barClass)}
              />
            </div>
          </div>

          {/* Stats Strip */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-border/80 bg-secondary/45 px-3 py-2">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                <Flame className="size-3.5 text-warning" />
                <span>Streak</span>
              </div>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-foreground">
                {pet.streak_count}d
              </p>
            </div>

            <div className="rounded-xl border border-border/80 bg-secondary/45 px-3 py-2">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                <Coins className="size-3.5 text-primary" />
                <span>Coins</span>
              </div>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-foreground">
                {pet.coins}
              </p>
            </div>

            <div className="rounded-xl border border-border/80 bg-secondary/45 px-3 py-2">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                <Sparkles className="size-3.5 text-info" />
                <span>XP</span>
              </div>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-foreground">
                {pet.xp}
              </p>
            </div>
          </div>

          {/* Sick Revival Prompt */}
          {pet.mood === 'sick' && (
            <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-3.5">
              <div className="flex items-start gap-2.5">
                <HeartPulse className="mt-0.5 size-5 shrink-0 text-destructive" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-foreground">
                    {pet.name} is sick and needs revival
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Snacks are locked until revived. Complete a workout or finish a quick 10-Min Recovery Quest.
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  size="sm"
                  className="w-full font-bold"
                  onClick={handleStartRevivalWorkout}
                >
                  <Dumbbell className="size-4" />
                  <span>Start Workout</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="w-full font-bold"
                  onClick={() => setRecoveryOpen(true)}
                >
                  <HeartPulse className="size-4 text-primary" />
                  <span>10-Min Recovery Quest</span>
                </Button>
              </div>
            </div>
          )}

          {/* Quick-Feed & Shop Row */}
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={totalOwnedFood > 0 && pet.mood !== 'sick' ? 'default' : 'secondary'}
              className="flex-1 font-bold"
              disabled={pet.mood === 'sick'}
              onClick={handleQuickFeedClick}
            >
              <Utensils className="size-4" />
              <span>
                {pet.mood === 'sick'
                  ? 'Revive to Feed'
                  : totalOwnedFood > 0
                    ? `Quick Feed (${totalOwnedFood})`
                    : 'Get Food in Shop'}
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              onClick={() => onNavigate('shop')}
            >
              <ShoppingBag className="size-4 text-primary" />
              <span>Shop</span>
            </Button>
          </div>

          {/* Owned Food Tray (shown when user has multiple food item types) */}
          <AnimatePresence initial={false}>
            {foodTrayOpen && ownedFoodItems.length > 0 && pet.mood !== 'sick' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="space-y-2 rounded-2xl border border-border bg-secondary/40 p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Select from Pantry
                  </p>
                  {ownedFoodItems.map(({ item, quantity }) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-card px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-foreground">
                          {item.name}{' '}
                          <span className="text-muted-foreground">×{quantity}</span>
                        </p>
                        <p className="text-[11px] text-primary">
                          +{item.health_boost ?? 15} HP
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleFeedItem(item)}
                      >
                        Feed
                      </Button>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Today's Workout Card */}
      <Card className="border-border/90">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Badge variant={todayRoutine ? 'default' : 'secondary'}>
                {getDayLabel(todayIndex, 'full')}
              </Badge>
              {trainedToday && (
                <Badge variant="info" className="gap-1">
                  <CheckCircle2 className="size-3" />
                  <span>Done Today</span>
                </Badge>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('workouts')}
              className="text-xs font-semibold text-primary hover:underline"
            >
              All Routines
            </button>
          </div>
          <CardTitle className="pt-1 text-base font-extrabold tracking-tight">
            {todayRoutine ? `Today: ${todayRoutine.name}` : 'Rest Day — Pet is Safe'}
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-3.5">
          {todayRoutine ? (
            <>
              <div className="flex flex-wrap gap-1.5">
                {getRoutineMuscleGroups(todayRoutine)
                  .slice(0, 4)
                  .map((muscle) => (
                    <Badge key={muscle} variant="secondary" className="text-[11px]">
                      {MUSCLE_GROUP_LABELS[muscle]}
                    </Badge>
                  ))}
                <Badge variant="outline" className="text-[11px]">
                  {todayRoutine.exercises.length}{' '}
                  {todayRoutine.exercises.length === 1 ? 'exercise' : 'exercises'}
                </Badge>
              </div>

              <div className="space-y-1.5 rounded-2xl border border-border/70 bg-secondary/35 p-3">
                {todayRoutine.exercises.slice(0, 4).map((ex, index) => {
                  const meta = getExerciseById(ex.exercise_id);
                  return (
                    <div
                      key={`${ex.exercise_id}-${index}`}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate font-medium text-foreground">
                        {meta?.name ?? ex.exercise_id}
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {ex.target_sets}×{ex.target_reps_min}–{ex.target_reps_max}
                      </span>
                    </div>
                  );
                })}
                {todayRoutine.exercises.length > 4 && (
                  <p className="text-[11px] text-muted-foreground">
                    +{todayRoutine.exercises.length - 4} more exercises
                  </p>
                )}
              </div>

              <Button
                type="button"
                size="lg"
                className="w-full text-base font-bold"
                onClick={() => setSheetRoutine(todayRoutine)}
              >
                <Play className="size-4 fill-current" />
                <span>Start Workout</span>
              </Button>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-secondary/35 p-3.5">
                <CalendarCheck2 className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">
                    {isScheduledToday
                      ? 'No routine assigned to today yet'
                      : 'Scheduled recovery day'}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {isScheduledToday
                      ? 'Pick any routine below for today or assign one in the Workouts tab.'
                      : `Rest days never decay ${pet.name}'s health. Recover well or pick a bonus session below.`}
                  </p>
                </div>
              </div>

              {routines.length > 0 ? (
                <div className="space-y-2">
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full justify-between"
                    onClick={() => setBonusPickerOpen((prev) => !prev)}
                  >
                    <span className="flex items-center gap-2">
                      <Dumbbell className="size-4 text-primary" />
                      <span>Pick a Bonus Workout</span>
                    </span>
                    {bonusPickerOpen ? (
                      <ChevronUp className="size-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="size-4 text-muted-foreground" />
                    )}
                  </Button>

                  <AnimatePresence initial={false}>
                    {bonusPickerOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-2 pt-1">
                          {routines.map((routine) => (
                            <div
                              key={routine.id}
                              className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-secondary/45 px-3.5 py-2.5"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-foreground">
                                  {routine.name}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {getDayLabel(routine.day_index, 'short')} ·{' '}
                                  {routine.exercises.length} exercises
                                </p>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => setSheetRoutine(routine)}
                              >
                                <Play className="size-3.5 fill-current" />
                                <span>Start</span>
                              </Button>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  onClick={() => onNavigate('workouts')}
                >
                  <Dumbbell className="size-4 text-primary" />
                  <span>Create a Routine</span>
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <PreWorkoutSheet
        routine={sheetRoutine}
        onClose={() => setSheetRoutine(null)}
        onStartWorkout={(config) => {
          setSheetRoutine(null);
          onStartWorkout(config);
        }}
      />

      <RecoveryQuestModal
        open={recoveryOpen}
        petName={pet.name}
        onClose={() => setRecoveryOpen(false)}
        onComplete={handleCompleteRecoveryQuest}
      />
    </div>
  );
}

export default Home;
