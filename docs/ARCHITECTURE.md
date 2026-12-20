# Strent Architecture

## 1. Overview & Constraints
Strent is a 100% free, mobile-first, local-first workout Progressive Web App (PWA) combining Hevy-style one-handed workout logging, an in-browser quantized LLM for routine curation and exercise swaps, and a schedule-aware 2D Tamagotchi retention loop.

Core architectural constraints:
- **Zero-Cost / Local-First V1:** No required backend or paid APIs. All state lives in browser IndexedDB (`dexie`), and all AI inference executes locally in a dedicated Web Worker using quantized Hugging Face weights.
- **Sync-Ready Persistence:** Every database record uses client-generated UUIDs (`crypto.randomUUID()`) and sync metadata (`updated_at`, `deleted_at`, `is_synced`), isolated behind repositories so a free-tier backend (e.g., Supabase) can be attached without modifying UI components.
- **Mobile-First Gym Ergonomics:** High-contrast dark-first palette (`#09090b` obsidian canvas, `#8a8aff` periwinkle indigo primary accent), large thumb-reachable tap targets (min 44px), `env(safe-area-inset-*)` support, and a fixed bottom tab navigation bar on mobile that scales cleanly to desktop viewports.

## 2. Tech Stack
- **Build & UI:** Vite 6, React 19, TypeScript (strict mode), Tailwind CSS v4 (`@tailwindcss/vite`), shadcn/ui primitives (`@radix-ui/react-slot`, `class-variance-authority`, `clsx`, `tailwind-merge`), `lucide-react`, `framer-motion`.
- **PWA:** `vite-plugin-pwa` with Workbox precaching for offline app-shell startup.
- **Persistence (Phase 2):** `dexie` + `dexie-react-hooks`.
- **In-Browser LLM (Phase 4):** `@huggingface/transformers` (Transformers.js v3) running `onnx-community/Qwen2.5-0.5B-Instruct` (4-bit quantized) via WebGPU with automatic WASM fallback.
- **Testing:** Vitest (`vitest.config.ts`).

## 3. Target Module Boundaries
```text
src/
├── lib/           # Pure utilities (e.g., cn class merger)
├── types/         # Shared domain types (Phase 2+)
├── data/          # Bundled exercise catalog (100+) and shop items (Phase 2)
├── db/            # Dexie schema & repository layer (Phase 2)
├── engine/        # Deterministic overload math, fallback swapper, pet state machine (Phase 3)
├── workers/       # Dedicated Web Worker for Load -> Infer -> Dispose LLM lifecycle (Phase 4)
├── services/      # Main-thread AI bridge + JSON export/import backup service (Phase 4, 7)
├── components/
│   ├── ui/        # shadcn/ui primitives (Button, Card, Badge, etc.)
│   ├── layout/    # AppShell, BottomNav, TopHeader, SafeArea wrappers (Phase 1)
│   ├── onboarding/# Multi-step questionnaire (Phase 5)
│   ├── workout/   # Pre-workout sheet, active logger, rest timer (Phase 6)
│   └── mascot/    # Layered 2D SVG mascot + Framer Motion states (Phase 7)
└── pages/         # Top-level route views: Home, Workouts, ActiveWorkout, History, Shop, Settings
```

## 4. Data Layer Design (Sync-Ready)
All entities implement a shared `SyncMetadata` base:
- `id: string` (`crypto.randomUUID()`)
- `updated_at: string` (ISO-8601 UTC)
- `deleted_at: string | null` (soft delete marker)
- `is_synced: boolean` (default `false`)

Planned tables:
1. `user_profiles`
2. `routines`
3. `workout_sessions`
4. `exercise_logs`
5. `pet_state`

UI components and pages must only read/write through `src/db/repositories/*` and never import `src/db/database.ts` directly.

## 5. Hybrid AI & Deterministic Engine Architecture
- **Deterministic Overload (`src/engine/overload.ts`):** Pure TypeScript calculates all weight/rep progressions from recent `exercise_logs` (no LLM arithmetic).
- **In-Browser LLM (`src/workers/llm.worker.ts`):** Handles contextual onboarding routine curation, equipment/fatigue swaps, and 1-sentence coaching cues. Follows a strict **Load -> Infer -> Dispose** pattern so weights are never resident during active workout logging.
- **Grounding & Fallback (`src/services/aiService.ts` + `src/engine/fallbackSwap.ts`):** Only filtered subsets of `exercises.json` are passed to prompts. All returned IDs are validated against `exercises.json`; any hallucination, timeout, or OOM transparently falls back to deterministic rules.

## 6. Higher-Stakes 2D Tamagotchi Loop
- Evaluated on app launch against `user_profiles.scheduled_days` since `pet_state.last_evaluated_at`. Rest days do not cause decay.
- Mood tiers: `thriving` (0 missed, 80-100 health, 1.25x coins), `hungry` (1 missed, 55-79), `tired` (2 missed, 25-54), `sick` (3+ missed, 0-24; revived by workout or 10-min Recovery Quest).
- Retention safety valve: purchasable **Vacation Shield** freezes decay for 3 days.
- Rendered with layered 2D SVG + Framer Motion (zero WebGL/3D overhead so WebGPU remains uncontested).

## 7. Verification Gate
Every phase must pass before moving forward:
1. `npx tsc --noEmit` (0 errors)
2. `npm run build` (clean Vite + PWA build)
3. `npm test` (Vitest suite passing)
4. `docs/PROGRESS.md` updated with exact exports, decisions, and next phase.
