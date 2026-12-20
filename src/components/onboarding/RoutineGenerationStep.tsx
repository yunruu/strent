import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Download,
  RefreshCw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useRef, useState } from 'react';
import {
  extractProgressFileName,
  formatProgressBytes,
} from '@/components/onboarding/onboardingHelpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { getExerciseById } from '@/data';
import { routineRepo } from '@/db/repositories';
import { generateDeterministicRoutines } from '@/engine/fallbackSwap';
import {
  EXPERIENCE_LABELS,
  GOAL_LABELS,
  getDayLabel,
} from '@/lib/fitnessLabels';
import { generateInitialRoutines } from '@/services/aiService';
import type { LLMWorkerProgress, Routine, UserProfile } from '@/types';

export interface RoutineGenerationStepProps {
  profile: UserProfile;
  petName: string;
  onBack: () => void;
  onFinish: (routines: Routine[]) => void;
}

type GenerationPhase = 'choice' | 'generating' | 'preview';

export function RoutineGenerationStep({
  profile,
  petName,
  onBack,
  onFinish,
}: RoutineGenerationStepProps) {
  const [phase, setPhase] = useState<GenerationPhase>('choice');
  const [progress, setProgress] = useState<LLMWorkerProgress | null>(null);
  const [savedRoutines, setSavedRoutines] = useState<Routine[]>([]);
  const [sourceMeta, setSourceMeta] = useState<{
    requestedAi: boolean;
    source: 'llm' | 'fallback';
    backend?: 'webgpu' | 'wasm';
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const runTokenRef = useRef(0);

  const handleGenerateWithAI = async () => {
    const token = ++runTokenRef.current;
    setErrorMessage(null);
    setProgress({
      status: 'initiate',
      progress: 0,
      message: 'Starting local AI worker...',
    });
    setPhase('generating');

    try {
      const result = await generateInitialRoutines(profile, (update) => {
        if (runTokenRef.current !== token) return;
        setProgress(update);
      });

      if (runTokenRef.current !== token) return;

      const persisted = await routineRepo.replaceAll(result.routines);
      if (runTokenRef.current !== token) return;

      setSavedRoutines(persisted);
      setSourceMeta({
        requestedAi: true,
        source: result.source,
        backend: result.backend,
      });
      setPhase('preview');
    } catch {
      if (runTokenRef.current !== token) return;
      try {
        const fallbackInputs = generateDeterministicRoutines(profile);
        const persisted = await routineRepo.replaceAll(fallbackInputs);
        if (runTokenRef.current !== token) return;
        setSavedRoutines(persisted);
        setSourceMeta({
          requestedAi: true,
          source: 'fallback',
        });
        setPhase('preview');
      } catch {
        setErrorMessage('Could not save generated routines locally. Please try again.');
        setPhase('choice');
      }
    }
  };

  const handleGenerateInstant = async () => {
    const token = ++runTokenRef.current;
    setErrorMessage(null);

    try {
      const inputs = generateDeterministicRoutines(profile);
      const persisted = await routineRepo.replaceAll(inputs);
      if (runTokenRef.current !== token) return;

      setSavedRoutines(persisted);
      setSourceMeta({
        requestedAi: false,
        source: 'fallback',
      });
      setPhase('preview');
    } catch {
      if (runTokenRef.current !== token) return;
      setErrorMessage('Could not save your instant plan locally. Please try again.');
      setPhase('choice');
    }
  };

  const progressPct =
    typeof progress?.progress === 'number' && Number.isFinite(progress.progress)
      ? Math.max(0, Math.min(100, Math.round(progress.progress)))
      : progress?.status === 'ready' || progress?.status === 'inferring'
        ? 100
        : 0;

  const isInferring = progress?.status === 'inferring' || progress?.status === 'ready';
  const fileName = extractProgressFileName(progress?.file);
  const byteSummary = formatProgressBytes(progress?.loaded, progress?.total);

  if (phase === 'generating') {
    return (
      <div className="flex flex-1 flex-col justify-between gap-6">
        <div className="flex flex-col gap-4">
          <div className="space-y-1.5">
            <Badge variant="default" className="w-fit">
              <Cpu className="size-3" />
              <span>On-Device AI</span>
            </Badge>
            <h2 className="text-2xl font-extrabold tracking-tight">
              {isInferring ? 'Building your custom split...' : 'Downloading local AI model'}
            </h2>
            <p className="text-sm text-muted-foreground">
              {isInferring
                ? 'Curating exercises for your goal, schedule, and equipment directly on your device.'
                : 'Fetching quantized weights to your browser cache for private, offline coaching.'}
            </p>
          </div>

          <Card className="border-primary/25 bg-card">
            <CardContent className="flex flex-col gap-4 pt-5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <div className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                  {isInferring ? (
                    <Sparkles className="size-4 shrink-0 animate-pulse text-primary" />
                  ) : (
                    <Download className="size-4 shrink-0 text-primary" />
                  )}
                  <span className="truncate">
                    {isInferring
                      ? progress?.message || 'Generating personalized routines...'
                      : fileName || progress?.message || 'Preparing model files...'}
                  </span>
                </div>
                <span className="shrink-0 tabular-nums font-bold text-primary">
                  {isInferring ? '100%' : `${progressPct}%`}
                </span>
              </div>

              <div
                role="progressbar"
                aria-valuenow={isInferring ? 100 : progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-3 w-full overflow-hidden rounded-full bg-secondary"
              >
                <div
                  className={`h-full rounded-full bg-primary transition-all duration-300 ${
                    isInferring ? 'animate-pulse' : ''
                  }`}
                  style={{ width: `${Math.max(4, isInferring ? 100 : progressPct)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {isInferring
                    ? 'Running quantized inference in Web Worker'
                    : progress?.status === 'done'
                      ? 'File cached locally'
                      : 'Caching weights in browser storage'}
                </span>
                {byteSummary && <span className="tabular-nums">{byteSummary}</span>}
              </div>

              <div className="rounded-xl border border-border bg-secondary/50 p-3.5 text-xs leading-relaxed text-muted-foreground">
                <strong className="text-foreground">One-time download (~350–500MB):</strong> Model
                weights are cached locally in your browser after the first download so future
                workouts and swaps run privately offline.
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full"
            onClick={handleGenerateInstant}
          >
            <Zap className="size-4" />
            <span>Skip AI & Generate Preloaded Plan</span>
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            On cellular data or low RAM? Switch to the instant preloaded plan anytime.
          </p>
        </div>
      </div>
    );
  }

  if (phase === 'preview') {
    const fellBackFromAi = sourceMeta?.requestedAi && sourceMeta.source === 'fallback';

    return (
      <div className="flex flex-1 flex-col justify-between gap-6">
        <div className="flex flex-col gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">
                <CheckCircle2 className="size-3" />
                <span>Split Ready</span>
              </Badge>
              <Badge variant="secondary">
                {sourceMeta?.source === 'llm'
                  ? `Local AI (${sourceMeta.backend === 'webgpu' ? 'WebGPU' : 'WASM'})`
                  : 'Instant Split Engine'}
              </Badge>
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight">
              Your {savedRoutines.length}-Day Training Plan
            </h2>
            <p className="text-sm text-muted-foreground">
              Saved locally for you and <strong className="text-foreground">{petName}</strong>. You
              can rename days, swap movements, or tune sets anytime in Workouts.
            </p>
          </div>

          {fellBackFromAi && (
            <div className="rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-xs leading-relaxed text-warning">
              Local AI could not complete on this device, so Strent automatically built your plan
              with the deterministic split engine using your exact equipment and injury settings.
            </div>
          )}

          <div className="flex flex-col gap-3">
            {savedRoutines.map((routine) => (
              <Card key={routine.id}>
                <CardHeader className="p-4 pb-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{routine.name}</CardTitle>
                    <Badge variant="outline">{getDayLabel(routine.day_index, 'short')}</Badge>
                  </div>
                  <CardDescription className="text-xs">
                    {routine.exercises.length}{' '}
                    {routine.exercises.length === 1 ? 'exercise' : 'exercises'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <ul className="flex flex-col gap-1.5">
                    {routine.exercises.map((item) => {
                      const meta = getExerciseById(item.exercise_id);
                      return (
                        <li
                          key={item.exercise_id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-secondary/50 px-3 py-2 text-xs"
                        >
                          <span className="truncate font-medium text-foreground">
                            {meta?.name ?? item.exercise_id}
                          </span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {item.target_sets} × {item.target_reps_min}–{item.target_reps_max}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <Button
            type="button"
            size="lg"
            className="w-full"
            onClick={() => onFinish(savedRoutines)}
          >
            <span>Enter Strent</span>
            <ArrowRight className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full text-muted-foreground"
            onClick={() => setPhase('choice')}
          >
            <RefreshCw className="size-3.5" />
            <span>Regenerate Plan</span>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col justify-between gap-6">
      <div className="flex flex-col gap-4">
        <div className="space-y-1.5">
          <Badge variant="default" className="w-fit">
            <Sparkles className="size-3" />
            <span>Profile & Pet Saved</span>
          </Badge>
          <h2 className="text-2xl font-extrabold tracking-tight">Build your starting split</h2>
          <p className="text-sm text-muted-foreground">
            Choose how Strent should generate your weekly routines for{' '}
            <strong className="text-foreground">{petName}</strong>&apos;s training schedule.
          </p>
        </div>

        <Card>
          <CardHeader className="p-4">
            <CardTitle className="text-sm font-semibold text-muted-foreground">
              Your Setup Summary
            </CardTitle>
            <div className="flex flex-wrap gap-2 pt-1.5">
              <Badge variant="secondary">{GOAL_LABELS[profile.goal]}</Badge>
              <Badge variant="secondary">{EXPERIENCE_LABELS[profile.experience]}</Badge>
              {profile.weight !== undefined && (
                <Badge variant="secondary" className="tabular-nums">
                  {profile.weight} {profile.unit_pref}
                </Badge>
              )}
              <Badge variant="secondary">
                {profile.days_per_week} {profile.days_per_week === 1 ? 'day' : 'days'}/week
              </Badge>
              <Badge variant="secondary">{profile.equipment.length} gear types</Badge>
              <Badge variant="outline">
                {profile.scheduled_days.map((d) => getDayLabel(d, 'short')).join(' · ')}
              </Badge>
            </div>
          </CardHeader>
        </Card>

        {errorMessage && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-sm text-destructive">
            {errorMessage}
          </div>
        )}

        <Card className="border-primary/30 bg-gradient-to-b from-card to-secondary/40">
          <CardHeader className="p-5 pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-primary">
                <Sparkles className="size-4" />
                <span className="text-xs font-bold uppercase tracking-wider">Recommended</span>
              </div>
              <Badge variant="outline" className="text-[11px]">
                ~350–500MB once
              </Badge>
            </div>
            <CardTitle className="pt-1 text-lg">Generate with Local AI</CardTitle>
            <CardDescription>
              Runs a quantized Qwen2.5 model privately in your browser. Weights download once and
              stay cached locally for offline use.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <Button
              type="button"
              size="lg"
              className="w-full"
              onClick={handleGenerateWithAI}
            >
              <Sparkles className="size-4" />
              <span>Generate with Local AI</span>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-5 pb-3">
            <div className="flex items-center gap-2 text-info">
              <Zap className="size-4" />
              <span className="text-xs font-bold uppercase tracking-wider">Zero Download</span>
            </div>
            <CardTitle className="pt-1 text-lg">Instant Deterministic Plan</CardTitle>
            <CardDescription>
              Ideal for slow connections or low-RAM phones. Builds a balanced split immediately
              using your equipment, goal, and injury filters.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={handleGenerateInstant}
            >
              <Zap className="size-4" />
              <span>Skip AI & Generate Preloaded Plan</span>
            </Button>
          </CardContent>
        </Card>
      </div>

      <Button
        type="button"
        variant="ghost"
        className="w-full text-muted-foreground"
        onClick={onBack}
      >
        <ArrowLeft className="size-4" />
        <span>Edit Questionnaire Answers</span>
      </Button>
    </div>
  );
}
