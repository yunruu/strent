# Strent Build Progress

## Current Status
- **Completed:** Phase 1 — Project Scaffolding, PWA & Design System; Phase 2 — Sync-Ready Data Layer & Bundled Libraries
- **Active Branch:** `feat/phase-2-data-layer`
- **Next Phase:** Phase 3 — Deterministic Engines (Overload, Fallback Swapper, Pet State Machine)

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

## Next Phase To Execute
**Phase 3: Deterministic Engines (Overload, Fallback Swapper, Pet State Machine)**
- Implement `src/engine/overload.ts` (progressive overload math from past logs).
- Implement `src/engine/fallbackSwap.ts` (deterministic routine generator & equipment swapper).
- Implement `src/engine/petStateMachine.ts` (schedule-aware decay, Vacation Shield freeze, workout XP/coin rewards, feeding/revival logic).
- Write comprehensive Vitest unit tests for all three engines.
