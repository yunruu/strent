# Strent Build Progress

## Current Status
- **Completed:** Phase 1 — Project Scaffolding, PWA & Design System; Phase 2 — Sync-Ready Data Layer & Bundled Libraries; Phase 3 — Deterministic Engines (Overload, Fallback Swapper, Pet State Machine)
- **Active Branch:** `feat/phase-3-deterministic-engines` (stacked on `feat/phase-2-data-layer`)
- **Next Phase:** Phase 4 — In-Browser LLM Web Worker & AI Service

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

## Next Phase To Execute
**Phase 4: In-Browser LLM Web Worker & AI Service**
- Install `@huggingface/transformers`.
- Implement `src/workers/llm.worker.ts` (WebGPU with automatic WASM fallback, `onnx-community/Qwen2.5-0.5B-Instruct` 4-bit quantized, progress streaming, strict Load -> Infer -> Dispose lifecycle).
- Implement `src/services/aiService.ts` (prompt builders for onboarding curation & pre-workout swaps, strict JSON extraction/validation against `exercises.json`, and automatic fallback to `src/engine/fallbackSwap.ts`).
