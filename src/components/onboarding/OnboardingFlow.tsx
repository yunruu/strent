import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Coins,
  Dumbbell,
  Flame,
  Heart,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import {
  INITIAL_ONBOARDING_DRAFT,
  type OnboardingDraft,
  buildProfileInput,
  clampAge,
  convertBodyWeight,
  getBodyWeightRange,
  getDefaultScheduledDays,
  matchEquipmentPreset,
  parseBodyWeightInput,
  toggleEquipmentItem,
  toggleScheduledDay,
} from '@/components/onboarding/onboardingHelpers';
import { RoutineGenerationStep } from '@/components/onboarding/RoutineGenerationStep';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { petRepo, profileRepo } from '@/db/repositories';
import { createInitialPetStateInput } from '@/engine/petStateMachine';
import {
  DAYS_OF_WEEK,
  EQUIPMENT_OPTIONS,
  EQUIPMENT_PRESETS,
  GENDER_LABELS,
} from '@/lib/fitnessLabels';
import { cn } from '@/lib/utils';
import type {
  ExperienceLevel,
  FitnessGoal,
  Gender,
  PetState,
  Routine,
  UnitPreference,
  UserProfile,
} from '@/types';

export interface OnboardingFlowProps {
  onComplete: (result: {
    profile: UserProfile;
    pet: PetState;
    routines: Routine[];
  }) => void;
}

const TOTAL_QUESTION_STEPS = 6;

const GOAL_CARDS: ReadonlyArray<{
  id: FitnessGoal;
  title: string;
  subtitle: string;
  icon: typeof Dumbbell;
}> = [
  {
    id: 'hypertrophy',
    title: 'Build Muscle',
    subtitle: 'Hypertrophy volume (8–15 reps) for balanced growth.',
    icon: Dumbbell,
  },
  {
    id: 'strength',
    title: 'Get Stronger',
    subtitle: 'Heavy compounds (4–6 reps) & longer rest for peak force.',
    icon: Trophy,
  },
  {
    id: 'fat_loss',
    title: 'Lose Fat',
    subtitle: 'Crisp tempo (12–15 reps) to preserve muscle while leaning out.',
    icon: Flame,
  },
  {
    id: 'endurance',
    title: 'Build Endurance',
    subtitle: 'High-rep conditioning (15–20 reps) with short rest periods.',
    icon: Activity,
  },
];

const EXPERIENCE_CARDS: ReadonlyArray<{
  id: ExperienceLevel;
  title: string;
  subtitle: string;
  detail: string;
}> = [
  {
    id: 'beginner',
    title: 'Beginner',
    subtitle: 'New to lifting or returning after a long break.',
    detail: '4 exercises / workout',
  },
  {
    id: 'intermediate',
    title: 'Intermediate',
    subtitle: 'Consistent training for 6+ months with solid form.',
    detail: '5 exercises / workout',
  },
  {
    id: 'advanced',
    title: 'Advanced',
    subtitle: '2+ years of structured progressive overload.',
    detail: '6 exercises / workout',
  },
];

const GENDER_OPTIONS: readonly Gender[] = [
  'male',
  'female',
  'non_binary',
  'prefer_not_to_say',
];

const INJURY_SUGGESTIONS: ReadonlyArray<{ label: string; keyword: string }> = [
  { label: 'Shoulder', keyword: 'shoulder' },
  { label: 'Knee', keyword: 'knee' },
  { label: 'Lower Back', keyword: 'lower back' },
  { label: 'Wrist / Elbow', keyword: 'wrist' },
];

const PET_NAME_SUGGESTIONS = ['Spot', 'Pip', 'Bolt', 'Mochi', 'Grit'] as const;

const stepVariants = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 28 : -28,
  }),
  center: {
    opacity: 1,
    x: 0,
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -28 : 28,
  }),
};

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [draft, setDraft] = useState<OnboardingDraft>(INITIAL_ONBOARDING_DRAFT);
  const [ageInput, setAgeInput] = useState<string>(String(INITIAL_ONBOARDING_DRAFT.age));
  const [weightInput, setWeightInput] = useState<string>(
    INITIAL_ONBOARDING_DRAFT.weight !== undefined ? String(INITIAL_ONBOARDING_DRAFT.weight) : '',
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedProfile, setSavedProfile] = useState<UserProfile | null>(null);
  const [savedPet, setSavedPet] = useState<PetState | null>(null);

  const isGenerationStep = step === TOTAL_QUESTION_STEPS;
  const progressPercent = isGenerationStep
    ? 100
    : Math.round(((step + 1) / TOTAL_QUESTION_STEPS) * 100);

  const activePreset = matchEquipmentPreset(draft.equipment);
  const weightRange = getBodyWeightRange(draft.unit_pref);
  const weightCheck = parseBodyWeightInput(weightInput, draft.unit_pref);

  const canAdvance = (() => {
    if (step === 2) return draft.scheduled_days.length > 0;
    if (step === 3) return draft.equipment.length > 0;
    if (step === 4) {
      return Number.isFinite(draft.age) && draft.age >= 13 && draft.age <= 100 && weightCheck.valid;
    }
    if (step === 5) return draft.petName.trim().length > 0;
    return true;
  })();

  const goNext = () => {
    if (!canAdvance) return;
    setDirection(1);
    setStep((prev) => Math.min(TOTAL_QUESTION_STEPS, prev + 1));
  };

  const goBack = () => {
    setSaveError(null);
    setDirection(-1);
    setStep((prev) => Math.max(0, prev - 1));
  };

  const handleSaveAndContinue = async () => {
    if (!canAdvance || savingProfile) return;
    setSavingProfile(true);
    setSaveError(null);

    try {
      const profileInput = buildProfileInput(draft);
      const petName = draft.petName.trim() || 'Spot';

      let nextProfile: UserProfile;
      if (savedProfile) {
        nextProfile =
          (await profileRepo.update(savedProfile.id, profileInput)) ??
          (await profileRepo.create(profileInput));
      } else {
        nextProfile = await profileRepo.create(profileInput);
      }

      let nextPet: PetState;
      if (savedPet) {
        nextPet =
          (await petRepo.update(savedPet.id, { name: petName })) ??
          (await petRepo.create(createInitialPetStateInput(petName)));
      } else {
        const existingPet = await petRepo.getActive();
        nextPet = existingPet
          ? ((await petRepo.update(existingPet.id, { name: petName })) ?? existingPet)
          : await petRepo.create(createInitialPetStateInput(petName));
      }

      setSavedProfile(nextProfile);
      setSavedPet(nextPet);
      setDirection(1);
      setStep(TOTAL_QUESTION_STEPS);
    } catch {
      setSaveError('Could not save your profile locally. Please try again.');
    } finally {
      setSavingProfile(false);
    }
  };

  const toggleInjuryKeyword = (keyword: string) => {
    setDraft((prev) => {
      const lower = prev.injuries.toLowerCase();
      if (lower.includes(keyword)) {
        const parts = prev.injuries
          .split(',')
          .map((part) => part.trim())
          .filter((part) => part.length > 0 && part.toLowerCase() !== keyword);
        return { ...prev, injuries: parts.join(', ') };
      }
      const next = prev.injuries.trim() ? `${prev.injuries.trim()}, ${keyword}` : keyword;
      return { ...prev, injuries: next };
    });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="safe-top sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {step > 0 && !isGenerationStep ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Previous step"
                  className="size-9 rounded-lg"
                  onClick={goBack}
                >
                  <ArrowLeft className="size-4" />
                </Button>
              ) : (
                <img
                  src="/icons/icon.svg"
                  alt="Strent"
                  className="size-7 rounded-lg border border-border/80"
                />
              )}
              <span className="text-sm font-extrabold tracking-tight">Strent Setup</span>
            </div>

            <Badge variant="secondary" className="tabular-nums">
              {isGenerationStep ? 'Plan Generation' : `Step ${step + 1} of ${TOTAL_QUESTION_STEPS}`}
            </Badge>
          </div>

          <div
            role="progressbar"
            aria-label="Onboarding progress"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
          >
            <motion.div
              className="h-full rounded-full bg-primary"
              initial={false}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 pb-28 pt-5">
        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.div
            key={step}
            custom={direction}
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="flex flex-1 flex-col"
          >
            {step === 0 && (
              <div className="flex flex-col gap-4">
                <div className="space-y-1.5">
                  <Badge variant="default" className="w-fit">
                    <Target className="size-3" />
                    <span>Primary Goal</span>
                  </Badge>
                  <h1 className="text-2xl font-extrabold tracking-tight">
                    What are you training for?
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    Strent tunes your rep ranges, rest timers, and progression curve to match your
                    goal.
                  </p>
                </div>

                <div className="flex flex-col gap-3">
                  {GOAL_CARDS.map((card) => {
                    const Icon = card.icon;
                    const selected = draft.goal === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, goal: card.id }))}
                        aria-pressed={selected}
                        className={cn(
                          'flex min-h-20 w-full items-center gap-4 rounded-2xl border p-4 text-left transition-all active:scale-[0.99]',
                          selected
                            ? 'border-primary bg-primary/12 shadow-sm'
                            : 'border-border bg-card hover:bg-secondary/60',
                        )}
                      >
                        <div
                          className={cn(
                            'flex size-11 shrink-0 items-center justify-center rounded-xl',
                            selected
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-secondary text-muted-foreground',
                          )}
                        >
                          <Icon className="size-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-base font-bold text-foreground">{card.title}</div>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            {card.subtitle}
                          </p>
                        </div>
                        <div
                          className={cn(
                            'flex size-6 shrink-0 items-center justify-center rounded-full border',
                            selected
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border',
                          )}
                        >
                          {selected && <Check className="size-3.5" strokeWidth={3} />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="flex flex-col gap-4">
                <div className="space-y-1.5">
                  <Badge variant="default" className="w-fit">
                    <Zap className="size-3" />
                    <span>Experience</span>
                  </Badge>
                  <h1 className="text-2xl font-extrabold tracking-tight">
                    How experienced are you with lifting?
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    This sets your starting exercise count and weekly working volume.
                  </p>
                </div>

                <div className="flex flex-col gap-3">
                  {EXPERIENCE_CARDS.map((card) => {
                    const selected = draft.experience === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, experience: card.id }))}
                        aria-pressed={selected}
                        className={cn(
                          'flex min-h-20 w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all active:scale-[0.99]',
                          selected
                            ? 'border-primary bg-primary/12'
                            : 'border-border bg-card hover:bg-secondary/60',
                        )}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-base font-bold text-foreground">
                              {card.title}
                            </span>
                            <Badge variant={selected ? 'default' : 'secondary'} className="text-[11px]">
                              {card.detail}
                            </Badge>
                          </div>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            {card.subtitle}
                          </p>
                        </div>
                        <div
                          className={cn(
                            'flex size-6 shrink-0 items-center justify-center rounded-full border',
                            selected
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border',
                          )}
                        >
                          {selected && <Check className="size-3.5" strokeWidth={3} />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="flex flex-col gap-5">
                <div className="space-y-1.5">
                  <Badge variant="default" className="w-fit">
                    <CalendarDays className="size-3" />
                    <span>Weekly Schedule</span>
                  </Badge>
                  <h1 className="text-2xl font-extrabold tracking-tight">
                    Pick your training days
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    Choose how many days per week you train and which exact days are workout days vs.
                    rest days.
                  </p>
                </div>

                <Card>
                  <CardContent className="flex flex-col gap-4 pt-5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Days Per Week
                        </span>
                        <span className="text-sm font-bold tabular-nums text-primary">
                          {draft.days_per_week}{' '}
                          {draft.days_per_week === 1 ? 'day' : 'days'} / week
                        </span>
                      </div>
                      <div className="grid grid-cols-7 gap-1.5">
                        {[1, 2, 3, 4, 5, 6, 7].map((count) => {
                          const selected = draft.days_per_week === count;
                          return (
                            <button
                              key={count}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => {
                                const days = getDefaultScheduledDays(count);
                                setDraft((prev) => ({
                                  ...prev,
                                  days_per_week: days.length,
                                  scheduled_days: days,
                                }));
                              }}
                              className={cn(
                                'flex min-h-11 items-center justify-center rounded-xl border text-sm font-bold tabular-nums transition-colors',
                                selected
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-border bg-secondary/50 text-foreground hover:bg-accent',
                              )}
                            >
                              {count}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Scheduled Workout Days
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {7 - draft.scheduled_days.length} rest{' '}
                          {7 - draft.scheduled_days.length === 1 ? 'day' : 'days'}
                        </span>
                      </div>
                      <div className="grid grid-cols-7 gap-1.5">
                        {DAYS_OF_WEEK.map((day) => {
                          const active = draft.scheduled_days.includes(day.index);
                          return (
                            <button
                              key={day.index}
                              type="button"
                              aria-pressed={active}
                              aria-label={`${day.full} ${active ? 'workout day' : 'rest day'}`}
                              onClick={() => {
                                const nextDays = toggleScheduledDay(
                                  draft.scheduled_days,
                                  day.index,
                                );
                                setDraft((prev) => ({
                                  ...prev,
                                  scheduled_days: nextDays,
                                  days_per_week: nextDays.length,
                                }));
                              }}
                              className={cn(
                                'flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-bold transition-all',
                                active
                                  ? 'border-primary bg-primary/15 text-primary'
                                  : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                              )}
                            >
                              <span>{day.short}</span>
                              <span className="text-[10px] font-medium uppercase">
                                {active ? 'Lift' : 'Rest'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <div className="flex items-start gap-3 rounded-2xl border border-info/25 bg-info/10 p-4 text-xs leading-relaxed text-foreground">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-info" />
                  <p>
                    <strong className="text-info">Schedule-aware pet protection:</strong> Your
                    gym buddy rests with you on your rest days!
                  </p>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="flex flex-col gap-5">
                <div className="space-y-1.5">
                  <Badge variant="default" className="w-fit">
                    <Dumbbell className="size-3" />
                    <span>Equipment</span>
                  </Badge>
                  <h1 className="text-2xl font-extrabold tracking-tight">
                    What gear do you have access to?
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    Pick a quick preset or customize individual equipment chips below.
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Quick Presets
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {EQUIPMENT_PRESETS.map((preset) => {
                      const isActive = activePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              equipment: [...preset.equipment],
                            }))
                          }
                          className={cn(
                            'flex min-h-14 flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition-colors',
                            isActive
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-border bg-card text-foreground hover:bg-secondary/60',
                          )}
                        >
                          <span className="text-xs font-bold leading-tight">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Available Equipment
                    </span>
                    <span className="text-xs font-semibold text-primary">
                      {draft.equipment.length} selected
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {EQUIPMENT_OPTIONS.map((item) => {
                      const selected = draft.equipment.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              equipment: toggleEquipmentItem(prev.equipment, item.id),
                            }))
                          }
                          className={cn(
                            'flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition-colors',
                            selected
                              ? 'border-primary bg-primary/12 text-foreground'
                              : 'border-border bg-card text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <span className="truncate">{item.label}</span>
                          <span
                            className={cn(
                              'flex size-5 shrink-0 items-center justify-center rounded-full border',
                              selected
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-border',
                            )}
                          >
                            {selected && <Check className="size-3" strokeWidth={3} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="flex flex-col gap-5">
                <div className="space-y-1.5">
                  <Badge variant="default" className="w-fit">
                    <Heart className="size-3" />
                    <span>About You</span>
                  </Badge>
                  <h1 className="text-2xl font-extrabold tracking-tight">
                    Units, demographics &amp; joints
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    Everything stays stored privately in your browser. Mention any sensitive joints
                    so Strent filters aggravating movements.
                  </p>
                </div>

                <Card>
                  <CardContent className="flex flex-col gap-5 pt-5">
                    <div className="space-y-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Preferred Weight Unit
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(['kg', 'lbs'] as const satisfies readonly UnitPreference[]).map(
                          (unit) => {
                            const active = draft.unit_pref === unit;
                            return (
                              <button
                                key={unit}
                                type="button"
                                aria-pressed={active}
                                onClick={() => {
                                  if (draft.unit_pref === unit) return;
                                  const prevCheck = parseBodyWeightInput(
                                    weightInput,
                                    draft.unit_pref,
                                  );
                                  if (prevCheck.valid && prevCheck.value !== undefined) {
                                    const converted = convertBodyWeight(
                                      prevCheck.value,
                                      draft.unit_pref,
                                      unit,
                                    );
                                    setWeightInput(String(converted));
                                    setDraft((prev) => ({
                                      ...prev,
                                      unit_pref: unit,
                                      weight: converted,
                                    }));
                                  } else {
                                    setDraft((prev) => ({
                                      ...prev,
                                      unit_pref: unit,
                                      weight: undefined,
                                    }));
                                  }
                                }}
                                className={cn(
                                  'min-h-12 rounded-xl border text-sm font-bold transition-colors',
                                  active
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border bg-secondary/50 text-foreground hover:bg-accent',
                                )}
                              >
                                {unit === 'kg' ? 'Kilograms (kg)' : 'Pounds (lbs)'}
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Gender
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {GENDER_OPTIONS.map((option) => {
                          const active = draft.gender === option;
                          return (
                            <button
                              key={option}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setDraft((prev) => ({ ...prev, gender: option }))}
                              className={cn(
                                'min-h-11 rounded-xl border px-3 text-sm font-semibold transition-colors',
                                active
                                  ? 'border-primary bg-primary/15 text-primary'
                                  : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {GENDER_LABELS[option]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="onboarding-age"
                        className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
                      >
                        Age
                      </label>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          aria-label="Decrease age"
                          onClick={() => {
                            const nextAge = clampAge(draft.age - 1);
                            setDraft((prev) => ({ ...prev, age: nextAge }));
                            setAgeInput(String(nextAge));
                          }}
                        >
                          <Minus className="size-4" />
                        </Button>
                        <input
                          id="onboarding-age"
                          type="number"
                          inputMode="numeric"
                          min={13}
                          max={100}
                          value={ageInput}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setAgeInput(raw);
                            const parsed = Number.parseInt(raw, 10);
                            if (!Number.isNaN(parsed)) {
                              setDraft((prev) => ({ ...prev, age: parsed }));
                            }
                          }}
                          onBlur={() => {
                            const clamped = clampAge(draft.age);
                            setDraft((prev) => ({ ...prev, age: clamped }));
                            setAgeInput(String(clamped));
                          }}
                          className="h-11 flex-1 rounded-xl border border-border bg-secondary/50 px-4 text-center text-base font-bold tabular-nums text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/40"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          aria-label="Increase age"
                          onClick={() => {
                            const nextAge = clampAge(draft.age + 1);
                            setDraft((prev) => ({ ...prev, age: nextAge }));
                            setAgeInput(String(nextAge));
                          }}
                        >
                          <Plus className="size-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="onboarding-weight"
                        className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
                      >
                        Body Weight ({draft.unit_pref})
                      </label>
                      <div className="relative flex items-center">
                        <input
                          id="onboarding-weight"
                          type="number"
                          inputMode="decimal"
                          min={weightRange.min}
                          max={weightRange.max}
                          step="0.5"
                          value={weightInput}
                          placeholder={draft.unit_pref === 'kg' ? 'e.g. 70' : 'e.g. 155'}
                          aria-invalid={!weightCheck.valid}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setWeightInput(raw);
                            const nextCheck = parseBodyWeightInput(raw, draft.unit_pref);
                            setDraft((prev) => ({
                              ...prev,
                              weight: nextCheck.valid ? nextCheck.value : undefined,
                            }));
                          }}
                          onBlur={() => {
                            const nextCheck = parseBodyWeightInput(weightInput, draft.unit_pref);
                            if (nextCheck.valid && nextCheck.value !== undefined) {
                              setWeightInput(String(nextCheck.value));
                            }
                          }}
                          className={cn(
                            'h-11 w-full rounded-xl border bg-secondary/50 pl-4 pr-14 text-base font-bold tabular-nums text-foreground placeholder:font-normal placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/40',
                            weightCheck.valid
                              ? 'border-border focus:border-primary'
                              : 'border-destructive focus:border-destructive',
                          )}
                        />
                        <span className="pointer-events-none absolute right-3.5 text-xs font-bold uppercase text-muted-foreground">
                          {draft.unit_pref}
                        </span>
                      </div>
                      {!weightCheck.valid && weightCheck.error ? (
                        <p className="text-xs font-medium text-destructive">{weightCheck.error}</p>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">
                          Optional ({weightRange.min}–{weightRange.max} {draft.unit_pref}) — helps
                          tailor starting intensity and bodyweight progressions.
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="onboarding-injuries"
                        className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
                      >
                        Injuries or Sensitivities (Optional)
                      </label>
                      <input
                        id="onboarding-injuries"
                        type="text"
                        value={draft.injuries}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, injuries: e.target.value }))
                        }
                        placeholder="e.g. shoulder impingement, knee pain, lower back"
                        className="h-12 w-full rounded-xl border border-border bg-secondary/50 px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/40"
                      />
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {INJURY_SUGGESTIONS.map((item) => {
                          const active = draft.injuries.toLowerCase().includes(item.keyword);
                          return (
                            <button
                              key={item.keyword}
                              type="button"
                              onClick={() => toggleInjuryKeyword(item.keyword)}
                              className={cn(
                                'min-h-8 rounded-full border px-3 text-xs font-semibold transition-colors',
                                active
                                  ? 'border-warning/50 bg-warning/15 text-warning'
                                  : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {active ? `✓ ${item.label}` : `+ ${item.label}`}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {step === 5 && (
              <div className="flex flex-col gap-5">
                <div className="space-y-1.5">
                  <Badge variant="default" className="w-fit">
                    <Sparkles className="size-3" />
                    <span>Gym Companion</span>
                  </Badge>
                  <h1 className="text-2xl font-extrabold tracking-tight">Name your gym buddy</h1>
                  <p className="text-sm text-muted-foreground">
                    Your buddy thrives when you hit your scheduled days and earns bonus coins for
                    every completed workout.
                  </p>
                </div>

                <Card className="border-primary/25 bg-gradient-to-b from-card to-secondary/50">
                  <CardContent className="flex flex-col items-center gap-4 pt-6 text-center">
                    <div className="flex size-20 items-center justify-center rounded-3xl border border-primary/30 bg-primary/15 text-primary shadow-inner">
                      <Sparkles className="size-9" />
                    </div>
                    <div className="space-y-1">
                      <div className="text-xl font-extrabold tracking-tight">
                        {draft.petName.trim() || 'Spot'}
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Badge variant="default">Thriving</Badge>
                        <Badge variant="secondary" className="tabular-nums">
                          <Heart className="size-3 text-primary" />
                          <span>100 HP</span>
                        </Badge>
                        <Badge variant="secondary" className="tabular-nums">
                          <Coins className="size-3 text-warning" />
                          <span>50 Coins</span>
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="flex flex-col gap-3 pt-5">
                    <label
                      htmlFor="onboarding-pet-name"
                      className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
                    >
                      Buddy Name
                    </label>
                    <input
                      id="onboarding-pet-name"
                      type="text"
                      maxLength={24}
                      value={draft.petName}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, petName: e.target.value }))
                      }
                      placeholder="Enter a name"
                      className="h-12 w-full rounded-xl border border-border bg-secondary/50 px-4 text-base font-semibold text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/40"
                    />
                    <div className="flex flex-wrap gap-2">
                      {PET_NAME_SUGGESTIONS.map((name) => {
                        const active = draft.petName.trim() === name;
                        return (
                          <button
                            key={name}
                            type="button"
                            onClick={() => setDraft((prev) => ({ ...prev, petName: name }))}
                            className={cn(
                              'min-h-9 rounded-full border px-3.5 text-xs font-semibold transition-colors',
                              active
                                ? 'border-primary bg-primary/15 text-primary'
                                : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                            )}
                          >
                            {name}
                          </button>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                {saveError && (
                  <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-sm text-destructive">
                    {saveError}
                  </div>
                )}
              </div>
            )}

            {isGenerationStep && savedProfile && savedPet && (
              <RoutineGenerationStep
                profile={savedProfile}
                petName={savedPet.name}
                onBack={goBack}
                onFinish={(routines) =>
                  onComplete({
                    profile: savedProfile,
                    pet: savedPet,
                    routines,
                  })
                }
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {!isGenerationStep && (
        <footer className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border/80 bg-background/95 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-lg items-center gap-3 px-4 py-3">
            {step > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={goBack}
                disabled={savingProfile}
              >
                <ArrowLeft className="size-4" />
                <span>Back</span>
              </Button>
            )}
            <Button
              type="button"
              size="lg"
              className="flex-1"
              disabled={!canAdvance || savingProfile}
              onClick={step === TOTAL_QUESTION_STEPS - 1 ? handleSaveAndContinue : goNext}
            >
              <span>
                {step === TOTAL_QUESTION_STEPS - 1
                  ? savingProfile
                    ? 'Saving Profile...'
                    : 'Save & Build My Plan'
                  : 'Continue'}
              </span>
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </footer>
      )}
    </div>
  );
}
