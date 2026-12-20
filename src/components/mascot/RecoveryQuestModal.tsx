import { AnimatePresence, motion } from 'framer-motion';
import { Check, HeartPulse, Pause, Play, RotateCcw, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const QUEST_DURATION_SECONDS = 10 * 60;

const RECOVERY_STEPS = [
  {
    id: 'move',
    title: '5–10 min walk or light mobility',
    detail: 'Get blood flowing with shoulder circles, hip openers, or a brisk walk.',
  },
  {
    id: 'hydrate',
    title: 'Hydrate & take 5 deep breaths',
    detail: 'Drink a full glass of water and reset your nervous system.',
  },
  {
    id: 'commit',
    title: 'Pick your next training session',
    detail: 'Commit to your next scheduled gym day to rebuild momentum.',
  },
] as const;

export interface RecoveryQuestModalProps {
  open: boolean;
  petName: string;
  onClose: () => void;
  onComplete: () => Promise<void> | void;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function RecoveryQuestModal({
  open,
  petName,
  onClose,
  onComplete,
}: RecoveryQuestModalProps) {
  const [remainingSeconds, setRemainingSeconds] = useState(QUEST_DURATION_SECONDS);
  const [running, setRunning] = useState(false);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const endTimestampRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setRunning(false);
      endTimestampRef.current = null;
      return;
    }
    setRemainingSeconds(QUEST_DURATION_SECONDS);
    setRunning(false);
    setCheckedIds([]);
    setSubmitting(false);
    endTimestampRef.current = null;
  }, [open]);

  useEffect(() => {
    if (!running || !open) return;

    endTimestampRef.current = Date.now() + remainingSeconds * 1000;

    const timer = window.setInterval(() => {
      if (endTimestampRef.current === null) return;
      const left = Math.max(0, Math.ceil((endTimestampRef.current - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left <= 0) {
        setRunning(false);
        endTimestampRef.current = null;
      }
    }, 250);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, open]);

  const toggleStep = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const allChecked = checkedIds.length === RECOVERY_STEPS.length;
  const timerDone = remainingSeconds === 0;
  const canComplete = allChecked || timerDone;

  const handleComplete = async () => {
    if (!canComplete || submitting) return;
    setSubmitting(true);
    try {
      await onComplete();
    } finally {
      setSubmitting(false);
    }
  };

  const elapsedRatio = 1 - remainingSeconds / QUEST_DURATION_SECONDS;

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="10-Min Recovery Quest"
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
        >
          <motion.button
            type="button"
            aria-label="Close recovery quest"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-xs"
          />

          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="safe-bottom relative z-10 flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-border bg-card shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border/70 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                  <HeartPulse className="size-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-extrabold tracking-tight text-foreground">
                    10-Min Recovery Quest
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Nurse {petName} back to health (+35 HP, +20 coins)
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* Countdown Timer */}
              <div className="rounded-2xl border border-border bg-secondary/45 p-4 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Recovery Timer
                </p>
                <p className="mt-1 text-4xl font-extrabold tabular-nums tracking-tight text-foreground">
                  {formatCountdown(remainingSeconds)}
                </p>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-background">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.round(elapsedRatio * 100))}%` }}
                  />
                </div>
                <div className="mt-3 flex items-center justify-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={running ? 'secondary' : 'default'}
                    onClick={() => setRunning((prev) => !prev)}
                    disabled={timerDone}
                  >
                    {running ? <Pause className="size-4" /> : <Play className="size-4" />}
                    <span>{running ? 'Pause' : timerDone ? 'Complete' : 'Start 10:00'}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRunning(false);
                      endTimestampRef.current = null;
                      setRemainingSeconds(QUEST_DURATION_SECONDS);
                    }}
                  >
                    <RotateCcw className="size-3.5" />
                    <span>Reset</span>
                  </Button>
                </div>
              </div>

              {/* Interactive Checklist */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Or check off all 3 recovery steps
                </p>
                {RECOVERY_STEPS.map((step) => {
                  const checked = checkedIds.includes(step.id);
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => toggleStep(step.id)}
                      className={cn(
                        'flex min-h-14 w-full items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors',
                        checked
                          ? 'border-primary bg-primary/14'
                          : 'border-border bg-secondary/35 hover:bg-secondary/60',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border',
                          checked
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background',
                        )}
                      >
                        {checked && <Check className="size-3.5 stroke-[3]" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-foreground">
                          {step.title}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {step.detail}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-border/70 px-5 py-3.5">
              <Button
                type="button"
                size="lg"
                className="w-full font-bold"
                disabled={!canComplete || submitting}
                onClick={() => void handleComplete()}
              >
                <Sparkles className="size-4" />
                <span>
                  {submitting
                    ? `Reviving ${petName}...`
                    : canComplete
                      ? `Revive ${petName} Now`
                      : 'Complete timer or check all 3 steps'}
                </span>
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
