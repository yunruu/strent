import { EXERCISES, getExerciseById } from '@/data';
import { calculateOverloadRecommendation } from '@/engine/overload';
import type {
  EquipmentType,
  Exercise,
  ExerciseLog,
  ExperienceLevel,
  FitnessGoal,
  MovementPattern,
  MuscleGroup,
  PreWorkoutAdjustmentRequest,
  PreWorkoutAdjustmentResult,
  Routine,
  RoutineDiffItem,
  RoutineExercise,
  SyncCreateInput,
  UnitPreference,
  UserProfile,
} from '@/types';

const KG_PER_LB = 1 / 2.2046226218;

function toWeightKg(weight?: number, unitPref: UnitPreference = 'kg'): number | undefined {
  if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0) {
    return undefined;
  }
  return unitPref === 'lbs' ? weight * KG_PER_LB : weight;
}

function isAssistedBodyweightName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.includes('assisted') ||
    lower.includes('incline') ||
    lower.includes('knee') ||
    lower.includes('wall')
  );
}

interface InjuryAvoidRule {
  keywords: string[];
  avoidIds?: string[];
  avoidPatterns?: MovementPattern[];
}

const INJURY_RULES: InjuryAvoidRule[] = [
  {
    keywords: ['shoulder', 'rotator'],
    avoidPatterns: ['vertical_push'],
    avoidIds: ['chest-dip', 'barbell-upright-row'],
  },
  {
    keywords: ['knee', 'patella', 'acl', 'meniscus'],
    avoidPatterns: ['plyometric', 'lunge'],
    avoidIds: ['barbell-back-squat', 'barbell-front-squat'],
  },
  {
    keywords: ['lower back', 'lumbar', 'spine', 'back pain'],
    avoidIds: [
      'barbell-deadlift',
      'barbell-bent-over-row',
      'pendlay-row',
      'barbell-back-squat',
    ],
  },
  {
    keywords: ['wrist', 'elbow', 'tendonitis'],
    avoidIds: ['barbell-bicep-curl', 'barbell-skull-crusher', 'barbell-front-squat'],
  },
];

export function filterExercisesForInjuries(
  candidates: readonly Exercise[],
  injuries: string,
): Exercise[] {
  const normalized = injuries.trim().toLowerCase();
  if (!normalized) return [...candidates];

  const avoidIds = new Set<string>();
  const avoidPatterns = new Set<MovementPattern>();

  for (const rule of INJURY_RULES) {
    if (rule.keywords.some((kw) => normalized.includes(kw))) {
      rule.avoidIds?.forEach((id) => avoidIds.add(id));
      rule.avoidPatterns?.forEach((p) => avoidPatterns.add(p));
    }
  }

  if (avoidIds.size === 0 && avoidPatterns.size === 0) return [...candidates];

  const safe = candidates.filter(
    (ex) => !avoidIds.has(ex.id) && !avoidPatterns.has(ex.movement_pattern),
  );
  return safe.length > 0 ? safe : [...candidates];
}

export function filterExercisesForEquipment(
  availableEquipment: readonly EquipmentType[],
  options?: {
    unavailableEquipment?: readonly EquipmentType[];
    excludeIds?: ReadonlySet<string>;
    injuries?: string;
  },
): Exercise[] {
  const blocked = new Set(options?.unavailableEquipment ?? []);
  const allowed = new Set<EquipmentType>(
    availableEquipment.filter((eq) => !blocked.has(eq)),
  );
  if (allowed.size === 0) {
    allowed.add('bodyweight');
  }

  let matches = EXERCISES.filter(
    (ex) =>
      allowed.has(ex.equipment) &&
      !blocked.has(ex.equipment) &&
      !(options?.excludeIds?.has(ex.id) ?? false),
  );

  // Always allow bodyweight fallback if strict equipment filter yields nothing
  if (matches.length === 0 && !blocked.has('bodyweight')) {
    matches = EXERCISES.filter(
      (ex) =>
        ex.equipment === 'bodyweight' &&
        !(options?.excludeIds?.has(ex.id) ?? false),
    );
  }

  return filterExercisesForInjuries(matches, options?.injuries ?? '');
}

export interface SwapOptions {
  availableEquipment: readonly EquipmentType[];
  unavailableEquipment?: readonly EquipmentType[];
  excludeIds?: readonly string[];
  injuries?: string;
  weightKg?: number;
}

export function findReplacementExercise(
  exerciseId: string,
  options: SwapOptions,
): Exercise | null {
  const original = getExerciseById(exerciseId);
  if (!original) return null;

  const excludeSet = new Set<string>([exerciseId, ...(options.excludeIds ?? [])]);
  const blocked = new Set<EquipmentType>(options.unavailableEquipment ?? []);
  const preferred = new Set<EquipmentType>(
    options.availableEquipment.filter((eq) => !blocked.has(eq)),
  );

  let pool = EXERCISES.filter(
    (ex) =>
      !excludeSet.has(ex.id) &&
      !blocked.has(ex.equipment) &&
      (preferred.size === 0 || preferred.has(ex.equipment) || ex.equipment === 'bodyweight'),
  );
  pool = filterExercisesForInjuries(pool, options.injuries ?? '');

  if (pool.length === 0) return null;

  const originalSecondary = new Set(original.secondary_muscles);

  let best: Exercise | null = null;
  let bestScore = -1;

  for (const candidate of pool) {
    let score = 0;
    if (candidate.muscle_group === original.muscle_group) score += 50;
    if (candidate.movement_pattern === original.movement_pattern) score += 30;
    if (preferred.has(candidate.equipment)) score += 12;
    else if (candidate.equipment === 'bodyweight') score += 4;

    for (const sec of candidate.secondary_muscles) {
      if (originalSecondary.has(sec) || sec === original.muscle_group) {
        score += 5;
      }
    }

    const overlapsRange =
      candidate.default_rep_range.min <= original.default_rep_range.max &&
      candidate.default_rep_range.max >= original.default_rep_range.min;
    if (overlapsRange) score += 5;

    if (options.weightKg !== undefined && options.weightKg >= 95) {
      if (candidate.equipment === 'pull_up_bar' || candidate.movement_pattern === 'plyometric') {
        score -= 6;
      } else if (
        candidate.equipment === 'machine' ||
        candidate.equipment === 'cable' ||
        candidate.equipment === 'bands' ||
        candidate.equipment === 'dumbbell'
      ) {
        score += 4;
      } else if (candidate.equipment === 'bodyweight' && isAssistedBodyweightName(candidate.name)) {
        score += 3;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best;
}

interface SlotBlueprint {
  muscle: MuscleGroup;
  pattern?: MovementPattern;
}

interface DayBlueprint {
  name: string;
  slots: SlotBlueprint[];
}

function getSplitBlueprints(daysPerWeek: number): DayBlueprint[] {
  const clamped = Math.max(1, Math.min(7, Math.round(daysPerWeek)));

  if (clamped <= 3) {
    const templates: DayBlueprint[] = [
      {
        name: 'Full Body A',
        slots: [
          { muscle: 'quads', pattern: 'squat' },
          { muscle: 'chest', pattern: 'horizontal_push' },
          { muscle: 'back', pattern: 'horizontal_pull' },
          { muscle: 'shoulders', pattern: 'vertical_push' },
          { muscle: 'hamstrings', pattern: 'hinge' },
          { muscle: 'core' },
        ],
      },
      {
        name: 'Full Body B',
        slots: [
          { muscle: 'hamstrings', pattern: 'hinge' },
          { muscle: 'back', pattern: 'vertical_pull' },
          { muscle: 'chest', pattern: 'horizontal_push' },
          { muscle: 'quads', pattern: 'lunge' },
          { muscle: 'biceps', pattern: 'isolation' },
          { muscle: 'triceps', pattern: 'isolation' },
        ],
      },
      {
        name: 'Full Body C',
        slots: [
          { muscle: 'quads', pattern: 'squat' },
          { muscle: 'shoulders', pattern: 'vertical_push' },
          { muscle: 'back', pattern: 'horizontal_pull' },
          { muscle: 'glutes', pattern: 'hinge' },
          { muscle: 'chest', pattern: 'isolation' },
          { muscle: 'core' },
        ],
      },
    ];
    return templates.slice(0, clamped);
  }

  if (clamped === 4) {
    return [
      {
        name: 'Upper A',
        slots: [
          { muscle: 'chest', pattern: 'horizontal_push' },
          { muscle: 'back', pattern: 'horizontal_pull' },
          { muscle: 'shoulders', pattern: 'vertical_push' },
          { muscle: 'back', pattern: 'vertical_pull' },
          { muscle: 'biceps', pattern: 'isolation' },
          { muscle: 'triceps', pattern: 'isolation' },
        ],
      },
      {
        name: 'Lower A',
        slots: [
          { muscle: 'quads', pattern: 'squat' },
          { muscle: 'hamstrings', pattern: 'hinge' },
          { muscle: 'quads', pattern: 'lunge' },
          { muscle: 'glutes' },
          { muscle: 'calves', pattern: 'isolation' },
          { muscle: 'core' },
        ],
      },
      {
        name: 'Upper B',
        slots: [
          { muscle: 'shoulders', pattern: 'vertical_push' },
          { muscle: 'back', pattern: 'vertical_pull' },
          { muscle: 'chest', pattern: 'horizontal_push' },
          { muscle: 'back', pattern: 'horizontal_pull' },
          { muscle: 'shoulders', pattern: 'isolation' },
          { muscle: 'triceps', pattern: 'isolation' },
        ],
      },
      {
        name: 'Lower B',
        slots: [
          { muscle: 'hamstrings', pattern: 'hinge' },
          { muscle: 'quads', pattern: 'squat' },
          { muscle: 'hamstrings', pattern: 'isolation' },
          { muscle: 'quads', pattern: 'isolation' },
          { muscle: 'calves', pattern: 'isolation' },
          { muscle: 'core' },
        ],
      },
    ];
  }

  const ppl: DayBlueprint[] = [
    {
      name: 'Push A',
      slots: [
        { muscle: 'chest', pattern: 'horizontal_push' },
        { muscle: 'shoulders', pattern: 'vertical_push' },
        { muscle: 'chest', pattern: 'horizontal_push' },
        { muscle: 'shoulders', pattern: 'isolation' },
        { muscle: 'triceps', pattern: 'isolation' },
        { muscle: 'chest', pattern: 'isolation' },
      ],
    },
    {
      name: 'Pull A',
      slots: [
        { muscle: 'back', pattern: 'vertical_pull' },
        { muscle: 'back', pattern: 'horizontal_pull' },
        { muscle: 'back', pattern: 'horizontal_pull' },
        { muscle: 'shoulders', pattern: 'horizontal_pull' },
        { muscle: 'biceps', pattern: 'isolation' },
        { muscle: 'forearms' },
      ],
    },
    {
      name: 'Legs A',
      slots: [
        { muscle: 'quads', pattern: 'squat' },
        { muscle: 'hamstrings', pattern: 'hinge' },
        { muscle: 'quads', pattern: 'lunge' },
        { muscle: 'hamstrings', pattern: 'isolation' },
        { muscle: 'calves', pattern: 'isolation' },
        { muscle: 'core' },
      ],
    },
  ];

  if (clamped === 5) {
    return [
      { ...ppl[0], name: 'Push' },
      { ...ppl[1], name: 'Pull' },
      { ...ppl[2], name: 'Legs' },
      {
        name: 'Upper',
        slots: [
          { muscle: 'chest', pattern: 'horizontal_push' },
          { muscle: 'back', pattern: 'vertical_pull' },
          { muscle: 'shoulders', pattern: 'vertical_push' },
          { muscle: 'back', pattern: 'horizontal_pull' },
          { muscle: 'biceps', pattern: 'isolation' },
          { muscle: 'triceps', pattern: 'isolation' },
        ],
      },
      {
        name: 'Lower',
        slots: [
          { muscle: 'hamstrings', pattern: 'hinge' },
          { muscle: 'quads', pattern: 'squat' },
          { muscle: 'glutes', pattern: 'hinge' },
          { muscle: 'quads', pattern: 'isolation' },
          { muscle: 'calves', pattern: 'isolation' },
          { muscle: 'core' },
        ],
      },
    ];
  }

  const sixDay: DayBlueprint[] = [
    ...ppl,
    { ...ppl[0], name: 'Push B' },
    { ...ppl[1], name: 'Pull B' },
    { ...ppl[2], name: 'Legs B' },
  ];

  if (clamped === 6) return sixDay;

  return [
    ...sixDay,
    {
      name: 'Core & Conditioning',
      slots: [
        { muscle: 'full_body' },
        { muscle: 'core', pattern: 'core_stability' },
        { muscle: 'core', pattern: 'core_flexion' },
        { muscle: 'glutes' },
        { muscle: 'calves' },
      ],
    },
  ];
}

function getGoalPrescription(
  goal: FitnessGoal,
  experience: ExperienceLevel,
  exercise: Exercise,
  weightKg?: number,
): { sets: number; minReps: number; maxReps: number; restSeconds: number } {
  const isCompound =
    exercise.movement_pattern !== 'isolation' &&
    exercise.movement_pattern !== 'core_stability' &&
    exercise.movement_pattern !== 'core_flexion';

  const baseSets = experience === 'beginner' ? 3 : experience === 'intermediate' ? 3 : 4;
  const sets = isCompound && experience === 'intermediate' ? 4 : baseSets;

  let base: { sets: number; minReps: number; maxReps: number; restSeconds: number };
  switch (goal) {
    case 'strength':
      base = {
        sets,
        minReps: isCompound ? 4 : 8,
        maxReps: isCompound ? 6 : 12,
        restSeconds: isCompound ? 150 : 90,
      };
      break;
    case 'hypertrophy':
      base = {
        sets,
        minReps: isCompound ? 8 : 10,
        maxReps: isCompound ? 12 : 15,
        restSeconds: isCompound ? 105 : 75,
      };
      break;
    case 'fat_loss':
      base = {
        sets: Math.max(3, sets - 1),
        minReps: 12,
        maxReps: 15,
        restSeconds: 60,
      };
      break;
    case 'endurance':
      base = {
        sets: 3,
        minReps: 15,
        maxReps: 20,
        restSeconds: 45,
      };
      break;
  }

  if (
    weightKg !== undefined &&
    isCompound &&
    (exercise.equipment === 'bodyweight' || exercise.equipment === 'pull_up_bar')
  ) {
    if (weightKg >= 95) {
      const minReps = Math.max(4, base.minReps - 2);
      const maxReps = Math.max(minReps + 2, base.maxReps - 2);
      return {
        ...base,
        minReps,
        maxReps,
        restSeconds: Math.min(180, base.restSeconds + 15),
      };
    }
    if (weightKg <= 60 && exercise.equipment === 'bodyweight') {
      return {
        ...base,
        minReps: base.minReps + 2,
        maxReps: base.maxReps + 2,
      };
    }
  }

  return base;
}

function pickExerciseForSlot(
  slot: SlotBlueprint,
  pool: readonly Exercise[],
  usedInDay: Set<string>,
  usedAcrossSplit: Set<string>,
  options?: { experience?: ExperienceLevel; weightKg?: number },
): Exercise | undefined {
  const unusedToday = pool.filter((ex) => !usedInDay.has(ex.id));
  if (unusedToday.length === 0) return undefined;

  const preferScalable =
    options?.weightKg !== undefined &&
    (options.weightKg >= 95 || (options.experience === 'beginner' && options.weightKg >= 85));

  const scoreCandidate = (ex: Exercise): number => {
    let score = 0;
    if (ex.muscle_group === slot.muscle) score += 50;
    else if (ex.secondary_muscles.includes(slot.muscle)) score += 15;
    if (slot.pattern && ex.movement_pattern === slot.pattern) score += 30;
    // Prefer variety across A/B split days when multiple choices exist
    if (!usedAcrossSplit.has(ex.id)) score += 8;
    if (preferScalable) {
      if (ex.equipment === 'pull_up_bar' || ex.movement_pattern === 'plyometric') {
        score -= 6;
      } else if (
        ex.equipment === 'machine' ||
        ex.equipment === 'cable' ||
        ex.equipment === 'bands' ||
        ex.equipment === 'dumbbell'
      ) {
        score += 4;
      } else if (ex.equipment === 'bodyweight') {
        score += isAssistedBodyweightName(ex.name) ? 3 : -2;
      }
    }
    return score;
  };

  let best = unusedToday[0];
  let bestScore = scoreCandidate(best);

  for (let i = 1; i < unusedToday.length; i++) {
    const candidate = unusedToday[i];
    const s = scoreCandidate(candidate);
    if (s > bestScore) {
      best = candidate;
      bestScore = s;
    }
  }

  return best;
}

export function generateDeterministicRoutines(
  profile: Pick<
    UserProfile,
    'goal' | 'experience' | 'days_per_week' | 'scheduled_days' | 'equipment' | 'injuries'
  > &
    Partial<Pick<UserProfile, 'weight' | 'unit_pref'>>,
): Array<SyncCreateInput<Routine>> {
  const blueprints = getSplitBlueprints(profile.days_per_week);
  const exerciseLimit =
    profile.experience === 'beginner' ? 4 : profile.experience === 'intermediate' ? 5 : 6;
  const weightKg = toWeightKg(profile.weight, profile.unit_pref);

  const pool = filterExercisesForEquipment(profile.equipment, {
    injuries: profile.injuries,
  });
  const usedAcrossSplit = new Set<string>();

  return blueprints.map((day, idx) => {
    const usedInDay = new Set<string>();
    const exercises: RoutineExercise[] = [];

    for (const slot of day.slots.slice(0, exerciseLimit)) {
      const picked = pickExerciseForSlot(slot, pool, usedInDay, usedAcrossSplit, {
        experience: profile.experience,
        weightKg,
      });
      if (!picked) continue;
      usedInDay.add(picked.id);
      usedAcrossSplit.add(picked.id);

      const rx = getGoalPrescription(profile.goal, profile.experience, picked, weightKg);
      exercises.push({
        exercise_id: picked.id,
        target_sets: rx.sets,
        target_reps_min: rx.minReps,
        target_reps_max: rx.maxReps,
        rest_seconds: rx.restSeconds,
      });
    }

    const dayIndex =
      profile.scheduled_days[idx] !== undefined ? profile.scheduled_days[idx] : idx;

    return {
      name: day.name,
      day_index: dayIndex,
      exercises,
    };
  });
}

export function applyDeterministicAdjustment(
  request: PreWorkoutAdjustmentRequest,
  context: {
    profile: Pick<UserProfile, 'equipment' | 'injuries' | 'unit_pref'> &
      Partial<Pick<UserProfile, 'weight'>>;
    recentLogsByExercise?: Map<string, ExerciseLog[]>;
  },
): PreWorkoutAdjustmentResult {
  const { routine, chips, unavailable_equipment = [], swap_exercise_ids = [] } = request;
  const weightKg = toWeightKg(context.profile.weight, context.profile.unit_pref);
  const unavailableSet = new Set<EquipmentType>(unavailable_equipment);
  const swapExerciseSet = new Set<string>(swap_exercise_ids);
  const wantsSwap =
    chips.includes('swap_equipment') &&
    (unavailableSet.size > 0 || swapExerciseSet.size > 0);
  const wantsOverload = chips.includes('progressive_overload');
  const wantsLowEnergy = chips.includes('low_energy');

  const updatedExercises: RoutineExercise[] = [];
  const diffs: RoutineDiffItem[] = [];
  const usedExerciseIds = new Set<string>();

  const sourceExercises = wantsLowEnergy
    ? routine.exercises.slice(0, Math.max(3, routine.exercises.length - 1))
    : routine.exercises;

  for (const item of sourceExercises) {
    let current: RoutineExercise = { ...item };
    const reasons: string[] = [];
    let originalWeight: number | undefined;
    let suggestedWeight: number | undefined;

    const catalogItem = getExerciseById(item.exercise_id);

    // 1. Equipment swap if exercise was explicitly tapped or relies on unavailable gear
    const shouldSwapByGear = catalogItem !== undefined && unavailableSet.has(catalogItem.equipment);
    const shouldSwapBySelection = swapExerciseSet.has(item.exercise_id);

    if (wantsSwap && catalogItem && (shouldSwapByGear || shouldSwapBySelection)) {
      const excludeIds = [...usedExerciseIds, ...routine.exercises.map((e) => e.exercise_id)];
      const blockedForThis = shouldSwapBySelection
        ? [...new Set<EquipmentType>([...unavailable_equipment, catalogItem.equipment])]
        : unavailable_equipment;

      let replacement = findReplacementExercise(item.exercise_id, {
        availableEquipment: context.profile.equipment,
        unavailableEquipment: blockedForThis,
        excludeIds,
        injuries: context.profile.injuries,
        weightKg,
      });

      if (!replacement && shouldSwapBySelection) {
        replacement = findReplacementExercise(item.exercise_id, {
          availableEquipment: context.profile.equipment,
          unavailableEquipment: unavailable_equipment,
          excludeIds,
          injuries: context.profile.injuries,
          weightKg,
        });
      }

      if (replacement) {
        current = { ...current, exercise_id: replacement.id };
        reasons.push(`Swapped ${catalogItem.equipment} for ${replacement.equipment}.`);
      }
    }

    usedExerciseIds.add(current.exercise_id);

    // 2. Low-energy volume adjustment
    if (wantsLowEnergy) {
      const reducedSets = Math.max(2, Math.ceil(current.target_sets * 0.67));
      if (reducedSets < current.target_sets) {
        current = {
          ...current,
          target_sets: reducedSets,
          rest_seconds: Math.max(45, current.rest_seconds - 15),
        };
        reasons.push('Trimmed volume for faster low-energy recovery.');
      }
    }

    // 3. Deterministic progressive overload calculation
    if (wantsOverload && context.recentLogsByExercise) {
      const recentLogs = context.recentLogsByExercise.get(current.exercise_id) ?? [];
      const rec = calculateOverloadRecommendation({
        exercise: current,
        recentLogs,
        unitPref: context.profile.unit_pref,
      });
      if (rec) {
        originalWeight = rec.previous_weight;
        suggestedWeight = rec.suggested_weight;
        if (rec.action === 'increase_reps') {
          current = {
            ...current,
            target_reps_min: Math.max(current.target_reps_min, rec.suggested_reps),
          };
        }
        reasons.push(rec.reason);
      }
    }

    updatedExercises.push(current);

    const changed =
      current.exercise_id !== item.exercise_id ||
      current.target_sets !== item.target_sets ||
      current.target_reps_min !== item.target_reps_min ||
      current.target_reps_max !== item.target_reps_max ||
      (suggestedWeight !== undefined && suggestedWeight !== originalWeight);

    if (changed) {
      diffs.push({
        original_exercise_id: item.exercise_id,
        updated_exercise_id: current.exercise_id,
        original_weight: originalWeight,
        suggested_weight: suggestedWeight,
        original_sets: item.target_sets,
        suggested_sets: current.target_sets,
        original_reps_min: item.target_reps_min,
        original_reps_max: item.target_reps_max,
        suggested_reps_min: current.target_reps_min,
        suggested_reps_max: current.target_reps_max,
        reason: reasons.join(' '),
      });
    }
  }

  let coachingTip = 'Focus on clean reps and controlled tempo today.';
  if (wantsLowEnergy) {
    coachingTip =
      'Workout volume reduced, complete your top working sets and protect your streak.';
  } else if (wantsSwap && diffs.some((d) => d.original_exercise_id !== d.updated_exercise_id)) {
    coachingTip =
      'Equipment swaps keep the same muscle stimulus without waiting for busy stations.';
  } else if (wantsOverload && diffs.length > 0) {
    coachingTip =
      'Progressive overload targets locked in!';
  }

  return {
    exercises: updatedExercises,
    diffs,
    coaching_tip: coachingTip,
    source: 'fallback',
  };
}
