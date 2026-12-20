import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, SkipForward, Timer } from 'lucide-react';
import { formatElapsedTimer } from '@/components/workout/workoutHelpers';
import { Button } from '@/components/ui/button';

export interface RestTimerState {
  exerciseName: string;
  totalSeconds: number;
  endsAtMs: number;
}

export interface RestTimerBannerProps {
  timer: RestTimerState | null;
  remainingSeconds: number;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
}

export function RestTimerBanner({
  timer,
  remainingSeconds,
  onAdjust,
  onSkip,
}: RestTimerBannerProps) {
  const progressPct =
    timer && timer.totalSeconds > 0
      ? Math.max(0, Math.min(100, (remainingSeconds / timer.totalSeconds) * 100))
      : 0;

  return (
    <AnimatePresence>
      {timer && remainingSeconds > 0 && (
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: 'spring', damping: 26, stiffness: 320 }}
          role="region"
          aria-label="Rest timer"
          className="safe-bottom fixed inset-x-0 bottom-0 z-40 px-3 pb-3"
        >
          <div className="mx-auto w-full max-w-lg overflow-hidden rounded-2xl border border-primary/40 bg-card/95 shadow-2xl backdrop-blur-md">
            <div className="h-1 w-full bg-secondary">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Timer className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold text-muted-foreground">
                    Rest · {timer.exerciseName}
                  </p>
                  <p className="text-xl font-extrabold leading-tight tabular-nums text-foreground">
                    {formatElapsedTimer(remainingSeconds)}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label="Subtract 15 seconds"
                  onClick={() => onAdjust(-15)}
                  className="min-h-10 px-2.5 tabular-nums"
                >
                  <Minus className="size-3.5" />
                  <span>15s</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label="Add 15 seconds"
                  onClick={() => onAdjust(15)}
                  className="min-h-10 px-2.5 tabular-nums"
                >
                  <Plus className="size-3.5" />
                  <span>15s</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  aria-label="Skip rest timer"
                  onClick={onSkip}
                  className="min-h-10 px-3"
                >
                  <SkipForward className="size-3.5" />
                  <span>Skip</span>
                </Button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
