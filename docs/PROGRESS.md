# Strent Build Progress

## Current Status
- **Completed:** Phase 1 — Project Scaffolding, PWA & Design System; Phase 2 — Sync-Ready Data Layer & Bundled Libraries; Phase 3 — Deterministic Engines (Overload, Fallback Swapper, Pet State Machine); Phase 4 — In-Browser LLM Web Worker & AI Service; Phase 5 — Curated Onboarding & Routine Management; Phase 6 — Pre-Workout Check-in, Active Workout Logger, History & Theme Update; **Phase 7 — 2D Tamagotchi Mascot, Home Dashboard, Shop & Settings/Backup (V1 MVP COMPLETE)**
- **Active Branch:** `feat/phase-7-mascot-home-shop-settings` (branched from `main`)
- **Status:** **Phase 7 & V1 MVP Complete**

---

## Phase 1: Project Scaffolding, PWA & Design System (COMPLETE)

### Verification Gate
- `./node_modules/.bin/tsc --noEmit` & `npm run typecheck`: PASS (0 errors, TypeScript 5.8.3)
- `npm run build`: PASS (Vite 6.4.6 + `vite-plugin-pwa` 1.3.0; generated `dist/manifest.webmanifest`, `dist/sw.js`, 13 precached entries)
- `npm test`: PASS (Vitest 3.2.7; 2 test files, 4 tests passed)

### Completed Files & Exports

#### Configuration & PWA Assets
- `package.json`: React 19, Vite 6, TypeScript 5.8 (strict), Tailwind CSS v4 (`@tailwindcss/vite`), `vite-plugin-pwa`, `lucide-react`, `framer-motion`, shadcn/ui primitives (`@radix-ui/react-slot`, `class-variance-authority`, `clsx`, `tailwind-merge`), Vitest. Scripts: `dev`, `build`, `preview`, `typecheck`, `test`, `test:watch`.
- `tsconfig.json`: Strict TypeScript config with `@/*` -> `./src/*` path alias and `WebWorker` lib included.
- `vite.config.ts`: React + Tailwind v4 + VitePWA (`autoUpdate`, standalone portrait manifest, Workbox precaching up to 5 MiB) + ES worker output (`worker.format = 'es'`).
- `vitest.config.ts`: Vitest config mirroring `@` alias, matching `src/**/*.test.ts(x)`.
- `components.json`: shadcn/ui (`new-york`, Tailwind v4 CSS variables, `@/components/ui` alias).
- `index.html`: Dark-mode mobile-first HTML shell with `viewport-fit=cover`, PWA theme color `#09090b`, and Apple touch icon.
- `public/icons/icon.svg`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/apple-touch-icon.png`: Vector and raster PWA icons.

#### Documentation
- `docs/ARCHITECTURE.md`: System architecture, sync-ready persistence spec, hybrid AI lifecycle, Tamagotchi state machine overview, and verification gate protocol.
- `docs/PROGRESS.md`: Stateful cross-window progress tracker.

#### Design System & UI Primitives
- `src/index.css`: Tailwind v4 theme tokens (high-contrast obsidian `#09090b` dark canvas, electric lime `#a3e635` primary accent, amber warning, cyan info, crimson destructive) + `.safe-top` / `.safe-bottom` safe-area helpers and `touch-action: manipulation`.
- `src/lib/utils.ts`: exports `cn(...inputs: ClassValue[]): string`.
- `src/lib/utils.test.ts`: Unit tests for `cn`.
- `src/components/ui/button.tsx`: exports `Button`, `buttonVariants`, `ButtonProps` (44px+ thumb-friendly sizes).
- `src/components/ui/card.tsx`: exports `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`.
- `src/components/ui/badge.tsx`: exports `Badge`, `badgeVariants`, `BadgeProps`.

#### Layout & App Shell
- `src/components/layout/navigation.ts`: exports `NavTab` (`'home' | 'workouts' | 'history' | 'shop' | 'settings'`), `NavItem`, `NAV_ITEMS`, `getNavItem(tab: NavTab): NavItem`.
- `src/components/layout/navigation.test.ts`: Unit tests for `NAV_ITEMS` and `getNavItem`.
- `src/components/layout/SafeAreaView.tsx`: exports `SafeAreaView`, `SafeAreaViewProps`.
- `src/components/layout/TopHeader.tsx`: exports `TopHeader`, `TopHeaderProps` (sticky header with live `navigator.onLine` Local-First / Offline Ready badge).
- `src/components/layout/BottomNav.tsx`: exports `BottomNav`, `BottomNavProps` (5-tab thumb-ergonomic nav bar with Framer Motion `layoutId` active indicator).
- `src/components/layout/AppShell.tsx`: exports `AppShell`, `AppShellProps` (mobile-first shell with centered `max-w-lg` responsive column and tab transition animations).

#### Pages & Entry
- `src/pages/HomePage.tsx`: exports `HomePage`, `HomePageProps`.
- `src/pages/WorkoutsPage.tsx`: exports `WorkoutsPage`.
- `src/pages/HistoryPage.tsx`: exports `HistoryPage`.
- `src/pages/ShopPage.tsx`: exports `ShopPage`.
- `src/pages/SettingsPage.tsx`: exports `SettingsPage`.
- `src/App.tsx`: exports `App` (default & named), stateful tab routing across the 5 core views.
- `src/main.tsx`: React 19 `createRoot` entry + `virtual:pwa-register` immediate service worker registration.

### Technical Decisions & Notes
1. **Tailwind CSS v4 + `@tailwindcss/vite`:** Selected over PostCSS v3 pipeline for zero-config Vite 6 integration and CSS-variable theme tokens compatible with shadcn/ui.
2. **ESM Path Aliasing:** Used `fileURLToPath(new URL('./src', import.meta.url))` in `vite.config.ts` and `vitest.config.ts` for strict ESM compliance without CJS `__dirname`.
3. **Root `tsconfig.json` Direct Checking:** Placed full `compilerOptions` directly in root `tsconfig.json` (instead of project references) so `tsc --noEmit` strictly checks all `src/` and config files in one command.
4. **Tooling Note:** In this shell environment, a command hook rewrites bare `npx tsc` to an older global `tsc`; running `npm run typecheck` or `./node_modules/.bin/tsc --noEmit` invokes the workspace's TypeScript 5.8.3 binary directly.

---

## Phase 2: Sync-Ready Data Layer & Bundled Libraries (COMPLETE)

### Verification Gate
- `npm run typecheck` (`./node_modules/.bin/tsc --noEmit`): PASS (0 errors)
- `npm run build`: PASS (clean Vite + PWA build)
- `npm test`: PASS (Vitest 3.2.7; 4 test files, 11 tests passed including `fake-indexeddb` CRUD & soft-delete tests)

### Completed Files & Exports

#### Domain Types (`src/types/`)
- `src/types/sync.ts`: `SyncMetadata`, `SyncCreateInput<T>`, `SyncUpdateInput<T>`.
- `src/types/profile.ts`: `Gender`, `FitnessGoal`, `ExperienceLevel`, `UnitPreference`, `EquipmentType`, `UserProfile`.
- `src/types/exercise.ts`: `MuscleGroup`, `MovementPattern`, `RepRange`, `Exercise`.
- `src/types/routine.ts`: `RoutineExercise`, `Routine`.
- `src/types/workout.ts`: `WorkoutSession`, `ExerciseLog`.
- `src/types/pet.ts`: `PetMood`, `EquipSlot`, `ShopItemCategory`, `EquippedItems`, `PetState`, `ShopItem`.
- `src/types/ai.ts`: `OverloadAction`, `OverloadRecommendation`, `AdjustmentChip`, `PreWorkoutAdjustmentRequest`, `RoutineDiffItem`, `PreWorkoutAdjustmentResult`, `LLMWorkerProgress`, `LLMWorkerRequest`, `LLMWorkerResponse`, `BackupPayload`.
- `src/types/index.ts`: Barrel re-exporting all domain types.

#### Bundled Libraries (`src/data/`)
- `src/data/exercises.json`: 114 structured exercises across all 12 muscle groups and 9 equipment types (`barbell`, `dumbbell`, `kettlebell`, `cable`, `machine`, `bodyweight`, `bands`, `pull_up_bar`, `bench`).
- `src/data/shopItems.json`: 21 shop items covering `food`, `hat`, `glasses`, `handheld`, `background`, and `shield` (`shield-vacation-3d`, 3-day decay freeze).
- `src/data/index.ts`: `EXERCISES`, `EXERCISE_BY_ID`, `SHOP_ITEMS`, `SHOP_ITEM_BY_ID`, `getExerciseById(id)`, `getShopItemById(id)`.
- `src/data/libraries.test.ts`: Schema and integrity tests for `exercises.json` and `shopItems.json`.

#### Local Database & Repositories (`src/db/`)
- `src/db/database.ts`: `StrentDatabase` (Dexie v1 schema for `user_profiles`, `routines`, `workout_sessions`, `exercise_logs`, `pet_state`), singleton `strentDb`, factory `createDatabase(name)`.
- `src/db/syncHelpers.ts`: `nowIso()`, `createSyncRecord<T>(data)`, `touchSyncFields()`, `softDeleteFields()`, `isActiveRecord(record)`.
- `src/db/repositories/profileRepo.ts`: `profileRepo` + `createProfile`, `getProfileById`, `getActiveProfile`, `updateProfile`, `softDeleteProfile`, `listUnsyncedProfiles`.
- `src/db/repositories/routineRepo.ts`: `routineRepo` + `createRoutine`, `getRoutineById`, `listRoutines`, `getRoutineByDayIndex`, `updateRoutine`, `softDeleteRoutine`, `replaceAllRoutines`, `listUnsyncedRoutines`.
- `src/db/repositories/workoutRepo.ts`: `workoutRepo` + session CRUD (`createSession`, `getSessionById`, `getActiveSession`, `listCompletedSessions`, `updateSession`, `completeSession`, `softDeleteSession`, `listUnsyncedSessions`) and log CRUD (`addExerciseLog`, `bulkAddExerciseLogs`, `getLogsBySession`, `getRecentLogsForExercise`, `getBestSetForExercise`, `updateExerciseLog`, `softDeleteExerciseLog`, `listUnsyncedLogs`).
- `src/db/repositories/petRepo.ts`: `petRepo` + `createPetState`, `getPetStateById`, `getActivePetState`, `updatePetState`, `softDeletePetState`, `listUnsyncedPetStates` (clamps `health` to 0–100).
- `src/db/repositories/index.ts`: Barrel re-export of all repositories.
- `src/db/repositories/repositories.test.ts`: Isolated `fake-indexeddb` CRUD, UUID v4, sync metadata, cascading soft-delete, and recent-log query tests.

### Technical Decisions & Notes
1. **IndexedDB Non-Indexable Types (`boolean` / `null`):** Kept `is_synced: boolean` and `deleted_at: string | null` in stored records for sync-schema fidelity, while filtering active (`deleted_at === null`) and unsynced (`!is_synced`) rows via Dexie `.filter()` rather than IndexedDB key indexes (since `boolean` and `null` are invalid IDBKeyRange keys across browsers).
2. **Testable Repository DI:** All repository functions default to `strentDb` and accept an optional `db: StrentDatabase` parameter so unit tests run against isolated `fake-indexeddb` instances without global state leakage.
3. **Cascading Transactional Soft Deletes:** `workoutRepo.softDeleteSession` soft-deletes both the session and its `exercise_logs` inside a single read-write Dexie transaction; `routineRepo.replaceAll` atomically soft-deletes previous routines and creates new ones.

---

## Phase 3: Deterministic Engines (COMPLETE)

### Verification Gate
- `npm run typecheck` (`./node_modules/.bin/tsc --noEmit`): PASS (0 errors)
- `npm run build`: PASS (clean Vite + PWA build)
- `npm test`: PASS (Vitest 3.2.7; 7 test files, 28 tests passed)

### Completed Files & Exports

#### Progressive Overload Engine (`src/engine/overload.ts`)
- `getWeightIncrement(equipment, unitPref)`: Unit- and equipment-aware progression steps (`+2.5kg` barbell/machine/cable, `+2kg` dumbbell/kettlebell; `+5lbs` weighted; `0` bodyweight/bands).
- `roundToStep(value, step)`: Clean weight rounding helper.
- `calculateOverloadRecommendation(input: OverloadInput): OverloadRecommendation | null`: Pure TypeScript double-progression calculator across the last 2–3 completed sessions (weight bump on ceiling, `+1` rep mid-range, hold on single miss or RPE >= 9.5, ~10% deload on 2 consecutive misses or extreme fatigue).
- `calculateRoutineOverload(routine, logsByExercise, unitPref): OverloadRecommendation[]`: Batch overload computation for an entire routine.
- `src/engine/overload.test.ts`: 7 unit tests covering all progression branches and units.

#### Deterministic Routine Generator & Swapper (`src/engine/fallbackSwap.ts`)
- `filterExercisesForInjuries(candidates, injuries)`: Injury-keyword avoidance for shoulder, knee, lower back, and wrist/elbow sensitivities.
- `filterExercisesForEquipment(availableEquipment, options)`: Strict equipment filtering with graceful bodyweight fallback.
- `findReplacementExercise(exerciseId, options)`: Deterministic scoring swapper matching muscle group, movement pattern, secondary muscles, equipment availability, and rep-range overlap.
- `generateDeterministicRoutines(profile)`: Split generator for 1–7 days/week (Full Body, Upper/Lower, PPL+UL, PPLx2) tailored to goal (`strength`, `hypertrophy`, `fat_loss`, `endurance`), experience, equipment, and injuries.
- `applyDeterministicAdjustment(request, context)`: Handles `swap_equipment`, `progressive_overload`, and `low_energy` pre-workout check-in chips with structured `RoutineDiffItem[]` output and `source: 'fallback'`.
- `src/engine/fallbackSwap.test.ts`: 4 unit tests covering swaps, injury safety, multi-split generation, and combined pre-workout adjustments.

#### Higher-Stakes Tamagotchi State Machine (`src/engine/petStateMachine.ts`)
- `clampHealth`, `deriveMoodFromHealth` (`thriving` 80–100, `hungry` 55–79, `tired` 25–54, `sick` 0–24), `THRIVING_COIN_MULTIPLIER` (`1.25`).
- `startOfUtcDayMs`, `toUtcDayKey`, `isVacationShieldActive`, `createInitialPetStateInput`.
- `evaluatePetDecay(pet, { scheduledDays, completedWorkoutDates, now })`: Idempotent UTC calendar-day decay evaluator that ignores rest days, completed workout days, and Vacation Shield coverage, resetting streak on missed scheduled days.
- `applyWorkoutReward(pet, { completedSets, prCount }, now)`: Computes coins (with 1.25x thriving multiplier), XP, health restoration, streak increment, and sick revival.
- `applyRecoveryQuest(pet, now)`: 10-minute Recovery Quest revival for sick pets.
- `purchaseShopItem(pet, item, now)`, `equipShopItem(pet, item)`, `unequipShopSlot(pet, slot)`: Shop purchase rules (blocks food revival while sick, activates full-calendar-day Vacation Shield, prevents duplicate cosmetics, manages cosmetic slots).
- `src/engine/petStateMachine.test.ts`: 6 unit tests covering decay tiers, rest-day immunity, shield freeze, thriving multiplier, revival rules, and shop equip lifecycle.
- `src/engine/index.ts`: Barrel export for all deterministic engines.

### Technical Decisions & Notes
1. **Calendar-Day Shield Boundaries:** Purchasing a 3-day Vacation Shield sets `vacation_shield_until` to `max(existingEnd, startOfUtcDay(now)) + 3 days` so `dayMs < shieldUntilMs` protects exactly 3 full UTC calendar days with zero timezone or off-by-one drift.
2. **Health Decay Step (`-26` per missed scheduled day):** Starting from 100 health, 0/1/2/3 missed scheduled days land cleanly inside `thriving` (100), `hungry` (74), `tired` (48), and `sick` (22), with an explicit `<= 24` cap for 3+ missed days.
3. **Sick Revival Enforcement:** `purchaseShopItem` blocks food items while `pet.mood === 'sick'`, enforcing the higher-stakes retention rule that revival requires completing a workout or a 10-min Recovery Quest.

---

## Phase 4: In-Browser LLM Web Worker & AI Service (COMPLETE)

### Verification Gate
- `npm run typecheck` (`./node_modules/.bin/tsc --noEmit`): PASS (0 errors)
- `npm run build`: PASS (clean Vite + PWA build)
- `npm test`: PASS (Vitest 3.2.7; 8 test files, 40 tests passed)

### Completed Files & Exports

#### Dependency & AI Types
- `package.json`: Added `@huggingface/transformers` (`^3.8.1`).
- `src/types/ai.ts`: Added `LLMWorkerCommand` (`'LOAD_AND_INFER' | 'DISPOSE'`), `LLMWorkerInferRequest`, `LLMWorkerDisposeRequest`, discriminated `LLMWorkerRequest` union, `'disposed'` response type on `LLMWorkerResponse`, `InitialRoutinesResult`, and `RefineWorkoutContext`.

#### Dedicated LLM Web Worker (`src/workers/llm.worker.ts`)
- `DEFAULT_MODEL_ID`: `'onnx-community/Qwen2.5-0.5B-Instruct'`.
- Sets `env.allowLocalModels = false` so quantized weights load from Hugging Face Hub and cache via browser Cache Storage.
- **WebGPU -> WASM Auto-Fallback:** Detects `navigator.gpu` + `requestAdapter()`, chooses `q4f16` (when `shader-f16` is supported) or `q4` on WebGPU, and automatically falls back to `device: 'wasm'` (`dtype: 'q4'`) when WebGPU is unavailable or initialization fails.
- **Progress Streaming:** Maps Transformers.js `progress_callback` events (`initiate`, `download`, `progress`, `done`, `ready`) plus `inferring` and `disposed` phases to main-thread `LLMWorkerProgress` messages.
- **Strict Load -> Infer -> Dispose:** Supports `LOAD_AND_INFER` and `DISPOSE` commands; always invokes `pipeline.dispose()` before posting final `result` or `error` so GPU/WASM buffers release immediately before worker termination.

#### Main-Thread AI Service (`src/services/aiService.ts`, `src/services/index.ts`)
- `DEFAULT_INFERENCE_TIMEOUT_MS` (`90_000`), `WorkerLike`, `AIServiceOptions`, `RoutineGenerationProfile`.
- `extractJsonFromText(raw)`: Safe JSON extractor supporting raw JSON, markdown code fences (` ```json `), and stray surrounding prose with string-aware balanced bracket scanning.
- `generateInitialRoutines(profile, onProgress, options)`: Filters `exercises.json` by user equipment and injuries via `filterExercisesForEquipment`, prompts local LLM worker with a balanced catalog subset, strictly validates every returned `exercise_id` against `exercises.json` and allowed equipment, terminates worker immediately, and transparently falls back to `generateDeterministicRoutines`.
- `refineWorkout(routine, overloadSuggestions, userContext, onProgress, options)`: Combines deterministic overload math from `src/engine/overload.ts` with pre-workout chips, unavailable equipment, injuries, and custom note; strictly validates returned `exercise_id`s and unavailable equipment constraints, normalizes `coaching_tip` to one concise sentence, preserves deterministic overload weights in diffs, and transparently falls back to `applyDeterministicAdjustment` (preserving precomputed overload recommendations).
- `src/services/__tests__/aiService.test.ts`: 12 unit tests mocking the Web Worker covering JSON extraction, markdown fences, progress streaming, worker termination, hallucinated `exercise_id` rejection, unavailable equipment enforcement, and fallback on worker error/crash/timeout/malformed output.

### Technical Decisions & Notes
1. **Dispose Before Terminal PostMessage:** The worker awaits `pipe.dispose()` before posting `result` or `error`, guaranteeing ONNX WebGPU/WASM sessions release memory cleanly even when the main thread calls `worker.terminate()` immediately upon receiving the response.
2. **Adapter `shader-f16` Check:** On WebGPU, the worker selects `q4f16` only when `adapter.features.has('shader-f16')` is true and uses `q4` otherwise, preventing shader initialization failures on older mobile GPUs while keeping 4-bit quantization.
3. **Deterministic Math Authority:** `refineWorkout` attaches `overloadSuggestions` from `src/engine/overload.ts` directly onto validated `diffs` (on both LLM and fallback paths) so quantized LLM output can never alter or drop deterministic progression targets.

---

## Phase 5: Curated Onboarding & Routine Management (COMPLETE)

### Verification Gate
- `npm run typecheck` (`./node_modules/.bin/tsc --noEmit`): PASS (0 errors)
- `npm run build`: PASS (clean Vite + PWA build; 14 precached entries)
- `npm test`: PASS (Vitest 3.2.7; 10 test files, 51 tests passed)

### Completed Files & Exports

#### Shared Domain Labels (`src/lib/fitnessLabels.ts`)
- `DayOfWeekOption`, `DAYS_OF_WEEK`, `getDayLabel(dayIndex, format)`
- `GOAL_LABELS`, `EXPERIENCE_LABELS`, `GENDER_LABELS`, `UNIT_LABELS`
- `EQUIPMENT_OPTIONS`, `EQUIPMENT_LABELS`, `EquipmentPresetId`, `EquipmentPreset`, `EQUIPMENT_PRESETS` (`Full Gym`, `Home Dumbbells`, `Bodyweight Only`)
- `MUSCLE_GROUP_OPTIONS`, `MUSCLE_GROUP_LABELS`, `formatRestTime(seconds)`

#### Curated Onboarding Flow & AI Plan Generation (`src/components/onboarding/`)
- `src/components/onboarding/onboardingHelpers.ts`: `OnboardingDraft`, `INITIAL_ONBOARDING_DRAFT`, `getDefaultScheduledDays`, `toggleScheduledDay`, `toggleEquipmentItem`, `matchEquipmentPreset`, `clampAge`, `buildProfileInput`, `formatProgressBytes`, `extractProgressFileName`.
- `src/components/onboarding/OnboardingFlow.tsx`: `OnboardingFlow`, `OnboardingFlowProps` — Mobile-first 6-step Framer Motion questionnaire (Goal, Experience, Schedule with interactive Sun–Sat workout vs. rest day picker, Equipment chips + 3 quick presets, Demographics/units/injuries, Mascot setup initializing `pet_state` with 100 HP, `thriving` mood, and 50 starter coins) persisting via `profileRepo` and `petRepo`.
- `src/components/onboarding/RoutineGenerationStep.tsx`: `RoutineGenerationStep`, `RoutineGenerationStepProps` — Dual-path plan builder supporting `Generate with Local AI` (`generateInitialRoutines` with live file name, percentage, MB progress bar, ~350–500MB browser-cache notice, and mid-download instant fallback) and `Skip AI — Generate Instant Plan` (`generateDeterministicRoutines`), saving via `routineRepo.replaceAll` and displaying a full split preview before entering the app.
- `src/components/onboarding/index.ts`: Barrel export for onboarding components and helpers.
- `src/components/onboarding/onboardingHelpers.test.ts`: 6 unit & `fake-indexeddb` tests covering schedules, presets, draft normalization, progress formatting, and repository persistence.

#### Workouts & Routine Management (`src/pages/Workouts.tsx`, `src/components/workouts/`)
- `src/components/workouts/routineHelpers.ts`: `ExerciseFilterOptions`, `filterExerciseCatalog`, `createRoutineExerciseFromCatalog`, `reorderRoutineExercises`, `updateRoutineExerciseField`, `getRoutineMuscleGroups`, `getNextAvailableDayIndex`.
- `src/components/workouts/ExercisePicker.tsx`: `ExercisePicker`, `ExercisePickerProps` — Full-screen mobile-first catalog picker backed by `EXERCISES` (`src/data/exercises.json`) with instant text search, muscle group filter chips, equipment filter chips, and duplicate-prevention status.
- `src/components/workouts/RoutineEditor.tsx`: `RoutineEditor`, `RoutineEditorProps` — Create/edit view for renaming routines, assigning `day_index` (Sun–Sat), adding/removing/reordering exercises (up/down buttons), tuning `target_sets`, `target_reps_min`, `target_reps_max`, and `rest_seconds`, persisting via `routineRepo`, and soft-deleting with confirmation.
- `src/components/workouts/index.ts`: Barrel export for workout management modules.
- `src/components/workouts/routineHelpers.test.ts`: 5 unit & `fake-indexeddb` tests covering catalog filtering, reordering, target clamping, muscle derivation, and routine CRUD + soft-delete.
- `src/pages/Workouts.tsx`: `Workouts` (named + default export; replaces placeholder `src/pages/WorkoutsPage.tsx`) — Lists all active routines with day badge, exercise count, muscle group tags, `+ New Routine`, tap-to-edit, and prominent `Start Workout` Phase 6 hook.

#### App Routing Integration (`src/App.tsx`)
- Added first-run profile detection via `profileRepo.getActive()`, hiding `AppShell` and `BottomNav` while rendering `OnboardingFlow` for first-time users, and wired `Workouts` into the `workouts` bottom navigation tab.

### Technical Decisions & Notes
1. **Repository-Only UI Persistence:** Every Phase 5 page and component interacts strictly with `profileRepo`, `petRepo`, and `routineRepo` without importing `src/db/database.ts`.
2. **Schedule & Equipment Integrity:** Toggling Sun–Sat workout days automatically syncs `days_per_week` with `scheduled_days.length` (preventing desync for the pet decay state machine) and prevents deselecting the final workout day or final equipment chip.
3. **Cancel-Safe Instant Fallback During Model Download:** `RoutineGenerationStep` tracks a monotonic request token ref so switching from `Generate with Local AI` to `Skip AI — Generate Instant Plan` mid-download immediately persists the deterministic split and ignores any stale worker resolution.

---

## Phase 6: Pre-Workout Check-in, Active Workout Logger, History & Theme Update (COMPLETE)

### Verification Gate
- `npm run typecheck` (`./node_modules/.bin/tsc --noEmit`): PASS (0 errors)
- `npm run build`: PASS (clean Vite + PWA build)
- `npm test`: PASS (Vitest 3.2.7; 11 test files, 55 tests passed)

### Completed Files & Exports

#### Global Theme Color Update (`#A3E635` → `#8A8AFF`)
- `src/index.css`: Updated `--primary` and `--ring` CSS variables from `#a3e635` to `#8a8aff`; kept `--primary-foreground: #09090b` (WCAG 6.78:1 contrast ratio vs `#8A8AFF`, compared to 2.93:1 for white).
- `public/icons/icon.svg`: Updated vector dumbbell plate accent fills from `#A3E635` to `#8A8AFF`.
- `docs/ARCHITECTURE.md`: Updated primary accent documentation to `#8a8aff`.

#### Repository, Engine & AI Service Enhancements
- `src/db/repositories/workoutRepo.ts`: Added `listCompletedLogsForExercise(exerciseId, db)` and `listAllCompletedLogs(db)` (exported on `workoutRepo`) for full PR baseline lookup and History aggregation without direct Dexie imports in UI.
- `src/db/repositories/routineRepo.ts`: Added `listRoutineNamesMap(db)` (exported as `routineRepo.listNamesMap`) so History preserves routine names even after a routine is soft-deleted.
- `src/types/ai.ts`, `src/engine/fallbackSwap.ts`: Added optional `swap_exercise_ids` / `swapExerciseIds` so tapping specific exercises in Pre-Workout Check-in replaces only those exercises while preferring alternate equipment.
- `src/services/aiService.ts`: Added `AbortSignal` support on `AIServiceOptions`, active worker registry, and exported `disposeActiveAIWorkers()` to guarantee immediate `DISPOSE` + `worker.terminate()` before entering `ActiveWorkout`.

#### Pre-Workout Check-in & Active Workout Components (`src/components/workout/`)
- `src/components/workout/workoutHelpers.ts`: `ActiveWorkoutLaunchConfig`, `WorkoutSetDraft`, `ExerciseHistoryBaseline`, `ActiveExerciseDraft`, `ExercisePersonalRecord`, `estimateOneRepMax`, `parseNumericInput`, `parseOptionalRpe`, `formatWeightNumber`, `formatPreviousSetLabel`, `buildHistoryBaseline`, `recomputeExercisePrFlags`, `createNextSetDraft`, `buildInitialExerciseDraft`, `calculateDraftTotalVolume`, `countDraftCompletedSets`, `countDraftPrs`, `extractSuggestedWeightsFromDiffs`, `formatElapsedTimer`, `formatDurationShort`, `formatVolume`, `derivePersonalRecords`, `groupLogsByExerciseOrder`.
- `src/components/workout/PreWorkoutSheet.tsx`: `PreWorkoutSheet`, `PreWorkoutSheetProps` — Mobile-first bottom sheet wired to `Workouts.tsx` with instant `Start Workout As-Is`, expandable `Adjust / Analyze Progress` quick-tap chips (`Suggest Progressive Overload`, `Swap Unavailable Equipment` with per-exercise tap picker, `Low Energy / Short on Time`), optional custom note, live local LLM download/inference progress with instant rules fallback, and structured diff preview + 1-sentence coaching tip (`Accept & Start` / `Keep Original`).
- `src/components/workout/RestTimerBanner.tsx`: `RestTimerBanner`, `RestTimerState`, `RestTimerBannerProps` — Sticky wall-clock rest countdown banner with `-15s`, `+15s`, and `Skip` controls.
- `src/components/workout/ExerciseLogCard.tsx`: `ExerciseLogCard`, `ExerciseLogCardProps` — Thumb-ergonomic set logging card with `Previous` reference, `Weight` (`kg`/`lbs`), `Reps`, optional `RPE`, large `✓` toggle, inline `Swap`, `+ Add Set`, and animated `PR` trophy badge.
- `src/components/workout/WorkoutSummaryModal.tsx`: `WorkoutSummaryModal`, `PrHighlight`, `WorkoutSummaryData`, `WorkoutSummaryModalProps` — Post-workout celebration modal displaying duration, volume, completed sets, PR highlights, and mascot coins/XP/streak/health rewards.
- `src/components/workout/index.ts`: Barrel export for all workout session components and helpers.
- `src/components/workout/workoutHelpers.test.ts`: 4 unit & `fake-indexeddb` tests covering Epley 1RM, weight/1RM/bodyweight PR recomputation, History PR aggregation, targeted exercise swaps, abortable worker disposal, and end-to-end workout + pet reward persistence.

#### Top-Level Pages & App Routing
- `src/pages/ActiveWorkout.tsx`: `ActiveWorkout` (named + default export) — Full-screen logger hiding bottom nav, with live elapsed timer, total volume counter, instant PR detection, auto-starting rest timer, inline smart swap / catalog picker, cancel confirmation, and workout + pet reward persistence via `workoutRepo` and `petRepo`.
- `src/pages/History.tsx`: `History` (named + default export; replaces placeholder `src/pages/HistoryPage.tsx`) — Top stats summary (total workouts, volume, streak), compact Personal Records section derived from `exercise_logs`, reverse-chronological past sessions feed with PR badges, and expandable session detail modal with soft-delete confirmation.
- `src/pages/Workouts.tsx` & `src/App.tsx`: Replaced Phase 5 `Start Workout` stub with `PreWorkoutSheet`, wired `ActiveWorkout` full-screen route (calling `disposeActiveAIWorkers()` before mount), and wired `History` into the `history` tab.

### Technical Decisions & Notes
1. **Contrast Verification for `#8A8AFF`:** Computed WCAG relative luminance for `#8A8AFF` (`L ≈ 0.308`); dark ink `#09090B` yields **6.78:1** contrast (WCAG AA+ / AAA large) vs. `#FFFFFF` at 2.93:1 (fails AA), so `--primary-foreground` remains `#09090b`.
2. **Zero-RAM LLM Teardown Guarantee:** `aiService.ts` tracks active workers in a module set and exposes `disposeActiveAIWorkers()`, invoked on sheet close, abort, instant fallback, `Workouts -> ActiveWorkout` handoff, and `ActiveWorkout` mount so zero LLM buffers persist during logging.
3. **Wall-Clock Timers:** Both the active workout elapsed timer and the auto-starting rest timer compute remaining/elapsed time against `Date.now()` timestamps rather than incrementing tick counters, preventing drift when mobile browsers throttle background timers.

---

## Phase 7: 2D Tamagotchi Mascot, Home Dashboard, Shop, Settings & Backup (COMPLETE — V1 MVP COMPLETE)

### Verification Gate
- `npm run typecheck` (`./node_modules/.bin/tsc --noEmit`): PASS (0 errors)
- `npm run build`: PASS (clean Vite + PWA build; 14 precached entries)
- `npm test`: PASS (Vitest 3.2.7; 12 test files, 60 tests passed)

### Completed Files & Exports

#### Repository & State Machine Extensions
- `src/db/repositories/profileRepo.ts`: Added `listAllProfiles`, `replaceAllProfileRecords` (exported on `profileRepo.listAll`, `profileRepo.replaceAllRecords`).
- `src/db/repositories/routineRepo.ts`: Added `listAllRoutines`, `replaceAllRoutineRecords` (exported on `routineRepo.listAll`, `routineRepo.replaceAllRecords`).
- `src/db/repositories/workoutRepo.ts`: Added `listAllSessions`, `listAllLogs`, `replaceAllWorkoutRecords` (exported on `workoutRepo`) for atomic session + log backup restore.
- `src/db/repositories/petRepo.ts`: Added `listAllPetStates`, `replaceAllPetRecords` (exported on `petRepo.listAll`, `petRepo.replaceAllRecords`).
- `src/engine/petStateMachine.ts`: Added `countOwnedItem`, `stockFoodItem`, and `feedOwnedFoodItem` to support pantry food inventory alongside immediate shop feeding while preserving sick-state revival enforcement.

#### Layered 2D SVG Mascot (`src/components/mascot/`)
- `src/components/mascot/MascotLayers.tsx`: Exports `MascotBackgroundLayer`, `MascotHatLayer`, `MascotGlassesLayer`, and `MascotHandheldLayer` rendering bespoke vector artwork for all 16 equippable `shopItems.json` `visual_key`s plus the default `#8A8AFF` studio backdrop.
- `src/components/mascot/MascotAvatar.tsx`: Exports `MascotAvatar`, `MascotAvatarProps`, `MascotReaction` — Pure 2D layered SVG + Framer Motion mascot with distinct mood expressions and idle loops (`thriving`, `hungry`, `tired`, `sick`), live cosmetic overlays, and celebratory feedback animations (`eat`, `equip`, `revive`).
- `src/components/mascot/RecoveryQuestModal.tsx`: Exports `RecoveryQuestModal`, `RecoveryQuestModalProps` — Interactive 10-minute wall-clock countdown timer + 3-step recovery checklist modal to nurse a sick mascot back to health via `applyRecoveryQuest`.
- `src/components/mascot/index.ts`: Barrel export for mascot components.

#### Data Portability & Cache Service (`src/services/backupService.ts`)
- `src/services/backupService.ts` (re-exported via `src/services/index.ts`): Exports `formatBackupFilename`, `buildBackupPayload`, `serializeBackupData`, `exportAllData`, `validateBackupPayload`, `importAllData`, `clearAICache`, and result interfaces (`ExportBackupResult`, `BackupValidationResult`, `ImportBackupCounts`, `ImportBackupResult`, `ClearAICacheResult`).
- `src/services/__tests__/backupService.test.ts`: 5 Vitest + `fake-indexeddb` unit tests covering backup filename formatting, full 5-table serialization/restore round-trip preserving UUID relationships, malformed/invalid backup rejection without mutating existing data, AI model cache clearing preserving Workbox precache, and pantry food stock/feed/sick-lockout rules.

#### Top-Level Pages & App Routing (`src/pages/`, `src/App.tsx`)
- `src/pages/Home.tsx`: Exports `Home` (named + default), `HomeProps` (replaces placeholder `HomePage.tsx`) — Runs schedule-aware decay evaluation on mount (`evaluatePetDecay` -> `petRepo.update`), displays the Mascot Room card (health bar, mood badge, streak, coins, XP, Vacation Shield badge, Quick-Feed pantry action, Sick Revival flow with workout or 10-Min Recovery Quest), and Today's Workout card (auto-matched weekday routine or "Rest Day — Pet is Safe" bonus picker) wired directly to `PreWorkoutSheet`.
- `src/pages/Shop.tsx`: Exports `Shop` (named + default; replaces placeholder `ShopPage.tsx`) — Live `MascotAvatar` preview header + coin balance, categorized tabs (`Food`, `Gear` with slot sub-filters, `Rooms`, `Shields`), live unowned cosmetic preview/reset, purchase/pantry/equip/unequip/shield-extension actions persisted via `petRepo`.
- `src/pages/Settings.tsx`: Exports `Settings` (named + default), `SettingsProps` (replaces placeholder `SettingsPage.tsx`) — Instant-save `unit_pref`, `scheduled_days`, and `equipment` editors, JSON Backup Export/Import with confirmation & validation feedback, and 2-step `Clear Cached AI Model` control.
- `src/App.tsx`: Wired `Home`, `Shop`, and `Settings` into the bottom nav, updated post-onboarding landing tab to `'home'`, shared `handleStartWorkout` with `Home` and `Workouts`, and added backup-import state re-hydration.

### Technical Decisions & Notes
1. **Repository-Only Backup & Restore:** Added `listAll` and transactional `replaceAllRecords` / `replaceAllWorkoutRecords` helpers to the repository layer so `backupService.ts` preserves all record UUIDs and foreign keys (`session_id`, `routine_id`) without React components ever touching Dexie directly.
2. **Pantry Food Inventory Without Schema Drift:** Food items stocked for Home Quick-Feed reuse `PetState.owned_item_ids` (counting duplicate food IDs via `countOwnedItem`), preserving full backwards compatibility with `PetState`, existing Phase 3 tests, and sync schemas while supporting both Shop immediate feeding and Home pantry Quick-Feed.
3. **Selective AI Cache Eviction:** `clearAICache()` disposes active LLM workers first and filters `window.caches.keys()` to evict Transformers.js / ONNX / Hugging Face caches while explicitly skipping `workbox-*` caches so offline PWA precaching remains intact.

---

## V1 MVP Status
**Phase 7 & V1 MVP Complete.** All 7 planned phases are implemented, verified, and passing TypeScript strict checks, production Vite PWA build, and Vitest unit tests.

---

## Post-MVP Enhancement: User Profile Body Weight (`UserProfile.weight`)
- **Data Model & Backup (`src/types/profile.ts`, `src/types/ai.ts`, `src/services/backupService.ts`):** Added optional `weight?: number` to `UserProfile` (stored in the user's active `unit_pref`, backwards-compatible with existing IndexedDB records and JSON backups without a Dexie schema bump) and `weight?: UserProfile['weight']` to `RefineWorkoutContext`.
- **Onboarding & Settings (`src/components/onboarding/onboardingHelpers.ts`, `OnboardingFlow.tsx`, `RoutineGenerationStep.tsx`, `src/pages/Settings.tsx`):** Added body weight validation (`30–300 kg` / `66–660 lbs`), unit conversion on `unit_pref` toggle, onboarding input persisted via `profileRepo`, and Preferences editability in Settings.
- **AI & Fallback Personalization (`src/services/aiService.ts`, `src/engine/fallbackSwap.ts`, `src/components/workout/PreWorkoutSheet.tsx`):** Injected formatted body weight (`<value> <unit>`) into `generateInitialRoutines` and `refineWorkout` prompts, wired `profile.weight` from `PreWorkoutSheet`, and lightly informed deterministic fallback exercise scoring and bodyweight rep/rest targets.
- **Tests:** Added Vitest coverage in `src/services/__tests__/aiService.test.ts`, `src/components/onboarding/onboardingHelpers.test.ts`, and `src/engine/fallbackSwap.test.ts`.
