import { motion } from 'framer-motion';
import {
  Clock,
  Coins,
  Dumbbell,
  Flame,
  Heart,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  formatDurationShort,
  formatVolume,
  formatWeightNumber,
} from '@/components/workout/workoutHelpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { WorkoutRewardResult } from '@/engine/petStateMachine';
import type { UnitPreference } from '@/types';

export interface PrHighlight {
  exerciseName: string;
  weight: number;
  reps: number;
}

export interface WorkoutSummaryData {
  routineName: string;
  durationSeconds: number;
  totalVolume: number;
  completedSets: number;
  prHighlights: PrHighlight[];
  petName: string;
  reward: WorkoutRewardResult;
}

export interface WorkoutSummaryModalProps {
  summary: WorkoutSummaryData;
  unitPref: UnitPreference;
  onViewHistory: () => void;
  onDone: () => void;
}

export function WorkoutSummaryModal({
  summary,
  unitPref,
  onViewHistory,
  onDone,
}: WorkoutSummaryModalProps) {
  const { reward, prHighlights } = summary;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Workout completed summary"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', damping: 24, stiffness: 300 }}
        className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-primary/35 bg-card shadow-2xl"
      >
        <div className="flex-1 overflow-y-auto p-5">
          <div className="flex flex-col items-center text-center">
            <motion.div
              initial={{ scale: 0.5, rotate: -12 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', damping: 14, stiffness: 260, delay: 0.08 }}
              className="flex size-16 items-center justify-center rounded-3xl bg-primary/18 text-primary"
            >
              <Trophy className="size-8" />
            </motion.div>
            <Badge variant="default" className="mt-3">
              Workout Complete
            </Badge>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground">
              {summary.routineName}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Session saved locally and rewards synced to {summary.petName}.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-border bg-secondary/45 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Clock className="size-3.5 text-primary" />
                <span>Duration</span>
              </div>
              <p className="mt-1 text-xl font-extrabold tabular-nums text-foreground">
                {formatDurationShort(summary.durationSeconds)}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-secondary/45 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Dumbbell className="size-3.5 text-primary" />
                <span>Volume</span>
              </div>
              <p className="mt-1 text-xl font-extrabold tabular-nums text-foreground">
                {formatVolume(summary.totalVolume, unitPref)}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-secondary/45 p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Sets Logged
              </div>
              <p className="mt-1 text-xl font-extrabold tabular-nums text-foreground">
                {summary.completedSets}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-secondary/45 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Trophy className="size-3.5 text-warning" />
                <span>PRs Hit</span>
              </div>
              <p className="mt-1 text-xl font-extrabold tabular-nums text-warning">
                {prHighlights.length}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-primary/35 bg-primary/10 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                {summary.petName} Rewards
              </span>
              <div className="flex items-center gap-1.5">
                {reward.thrivingBonusApplied && (
                  <Badge variant="default" className="text-[10px]">
                    1.25× Thriving
                  </Badge>
                )}
                {reward.revived && (
                  <Badge variant="warning" className="text-[10px]">
                    Revived!
                  </Badge>
                )}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-background/70 px-2 py-2.5">
                <div className="flex items-center justify-center gap-1 text-warning">
                  <Coins className="size-3.5" />
                  <span className="text-base font-extrabold tabular-nums">
                    +{reward.coinsEarned}
                  </span>
                </div>
                <span className="text-[10px] font-semibold text-muted-foreground">Coins</span>
              </div>

              <div className="rounded-xl bg-background/70 px-2 py-2.5">
                <div className="flex items-center justify-center gap-1 text-primary">
                  <Sparkles className="size-3.5" />
                  <span className="text-base font-extrabold tabular-nums">
                    +{reward.xpEarned}
                  </span>
                </div>
                <span className="text-[10px] font-semibold text-muted-foreground">XP</span>
              </div>

              <div className="rounded-xl bg-background/70 px-2 py-2.5">
                <div className="flex items-center justify-center gap-1 text-info">
                  <Flame className="size-3.5" />
                  <span className="text-base font-extrabold tabular-nums">
                    {reward.nextState.streak_count}
                  </span>
                </div>
                <span className="text-[10px] font-semibold text-muted-foreground">Streak</span>
              </div>
            </div>

            {reward.healthRestored > 0 && (
              <div className="mt-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-foreground">
                <Heart className="size-3.5 text-primary" />
                <span>
                  Health restored +{reward.healthRestored} ({reward.nextState.health}/100)
                </span>
              </div>
            )}
          </div>

          {prHighlights.length > 0 && (
            <div className="mt-4 rounded-2xl border border-warning/30 bg-warning/10 p-3.5">
              <p className="pb-2 text-xs font-bold uppercase tracking-wider text-warning">
                New Personal Records
              </p>
              <div className="flex flex-col gap-1.5">
                {prHighlights.map((pr, idx) => (
                  <div
                    key={`${pr.exerciseName}-${idx}`}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate font-semibold text-foreground">
                      {pr.exerciseName}
                    </span>
                    <span className="shrink-0 font-bold tabular-nums text-warning">
                      {pr.weight > 0
                        ? `${formatWeightNumber(pr.weight)}${unitPref} × ${pr.reps}`
                        : `BW × ${pr.reps}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-border/70 p-4">
          <Button type="button" size="lg" className="w-full font-bold" onClick={onViewHistory}>
            View History
          </Button>
          <Button type="button" variant="secondary" className="w-full" onClick={onDone}>
            Back to Workouts
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
