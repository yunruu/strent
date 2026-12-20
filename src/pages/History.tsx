import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Dumbbell,
  Flame,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  type ExercisePersonalRecord,
  derivePersonalRecords,
  formatDurationShort,
  formatVolume,
  formatWeightNumber,
  groupLogsByExerciseOrder,
} from '@/components/workout/workoutHelpers';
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
import { petRepo, profileRepo, routineRepo, workoutRepo } from '@/db/repositories';
import { cn } from '@/lib/utils';
import type { ExerciseLog, UnitPreference, WorkoutSession } from '@/types';

function formatSessionDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatSessionDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function History() {
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [allLogs, setAllLogs] = useState<ExerciseLog[]>([]);
  const [routineNames, setRoutineNames] = useState<Record<string, string>>({});
  const [unitPref, setUnitPref] = useState<UnitPreference>('kg');
  const [streakCount, setStreakCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [showAllPrs, setShowAllPrs] = useState(false);
  const [selectedSession, setSelectedSession] = useState<WorkoutSession | null>(null);
  const [selectedSessionLogs, setSelectedSessionLogs] = useState<ExerciseLog[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const [completedSessions, completedLogs, namesMap, profile, pet] = await Promise.all([
        workoutRepo.listCompletedSessions(),
        workoutRepo.listAllCompletedLogs(),
        routineRepo.listNamesMap(),
        profileRepo.getActive(),
        petRepo.getActive(),
      ]);

      setSessions(completedSessions);
      setAllLogs(completedLogs);
      setRoutineNames(namesMap);
      setUnitPref(profile?.unit_pref ?? 'kg');
      setStreakCount(pet?.streak_count ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleOpenSession = async (session: WorkoutSession) => {
    setSelectedSession(session);
    setConfirmDelete(false);
    setDetailLoading(true);
    try {
      const logs = await workoutRepo.getLogsBySession(session.id);
      setSelectedSessionLogs(logs.filter((log) => log.is_completed));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    await workoutRepo.softDeleteSession(sessionId);
    setSelectedSession(null);
    setConfirmDelete(false);
    await loadHistory();
  };

  const totalVolume = useMemo(
    () => sessions.reduce((sum, session) => sum + session.total_volume, 0),
    [sessions],
  );

  const sessionMetaMap = useMemo(() => {
    const map = new Map<string, { setCount: number; prCount: number }>();
    for (const log of allLogs) {
      const entry = map.get(log.session_id) ?? { setCount: 0, prCount: 0 };
      entry.setCount += 1;
      if (log.is_pr) entry.prCount += 1;
      map.set(log.session_id, entry);
    }
    return map;
  }, [allLogs]);

  const personalRecords = useMemo<ExercisePersonalRecord[]>(() => {
    const dateById = new Map<string, string>();
    for (const session of sessions) {
      dateById.set(session.id, session.completed_at ?? session.started_at);
    }
    return derivePersonalRecords(allLogs, dateById);
  }, [allLogs, sessions]);

  const visiblePrs = showAllPrs ? personalRecords : personalRecords.slice(0, 5);

  const groupedDetailLogs = useMemo(
    () => groupLogsByExerciseOrder(selectedSessionLogs),
    [selectedSessionLogs],
  );

  const getRoutineLabel = (routineId: string | null) =>
    (routineId && routineNames[routineId]) || 'Custom Workout';

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2.5">
        <Card>
          <CardHeader className="p-3.5">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              <CalendarClock className="size-3.5 text-primary" />
              <span>Workouts</span>
            </div>
            <CardTitle className="pt-1 text-xl font-extrabold tabular-nums">
              {sessions.length}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="p-3.5">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              <Dumbbell className="size-3.5 text-primary" />
              <span>Volume</span>
            </div>
            <CardTitle className="truncate pt-1 text-xl font-extrabold tabular-nums">
              {formatVolume(totalVolume, unitPref, true)}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="p-3.5">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              <Flame className="size-3.5 text-warning" />
              <span>Streak</span>
            </div>
            <CardTitle className="pt-1 text-xl font-extrabold tabular-nums">
              {streakCount}
              <span className="ml-0.5 text-xs font-semibold text-muted-foreground">d</span>
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {personalRecords.length > 0 && (
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 p-4 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-xl bg-warning/15 text-warning">
                <Trophy className="size-4" />
              </div>
              <div>
                <CardTitle className="text-base">Personal Records</CardTitle>
                <CardDescription className="text-xs">
                  Top logged set per exercise
                </CardDescription>
              </div>
            </div>
            <Badge variant="warning" className="tabular-nums">
              {personalRecords.length}
            </Badge>
          </CardHeader>

          <CardContent className="flex flex-col gap-2 p-4 pt-2">
            {visiblePrs.map((pr) => {
              const meta = getExerciseById(pr.exercise_id);
              return (
                <div
                  key={pr.exercise_id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-secondary/40 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">
                      {meta?.name ?? pr.exercise_id}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatSessionDate(pr.achievedAt)}
                      {pr.bestEstimated1RM > 0
                        ? ` · Est. 1RM ${formatWeightNumber(pr.bestEstimated1RM)}${unitPref}`
                        : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="text-sm font-extrabold text-primary">
                      {pr.bestWeight > 0
                        ? `${formatWeightNumber(pr.bestWeight)}${unitPref} × ${pr.bestWeightReps}`
                        : `BW × ${pr.bestWeightReps}`}
                    </p>
                  </div>
                </div>
              );
            })}

            {personalRecords.length > 5 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-1 w-full text-xs text-muted-foreground"
                onClick={() => setShowAllPrs((prev) => !prev)}
              >
                {showAllPrs ? (
                  <>
                    <ChevronUp className="size-4" />
                    <span>Show Fewer PRs</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="size-4" />
                    <span>Show All {personalRecords.length} PRs</span>
                  </>
                )}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold tracking-tight text-foreground">
            Past Sessions
          </h2>
          {sessions.length > 0 && (
            <span className="text-xs font-medium text-muted-foreground">
              Tap a session for set breakdown
            </span>
          )}
        </div>

        {loading ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((skeleton) => (
              <Card key={skeleton} className="h-24 animate-pulse" />
            ))}
          </div>
        ) : sessions.length === 0 ? (
          <Card className="border-dashed">
            <CardHeader className="items-center text-center">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                <CalendarClock className="size-6" />
              </div>
              <CardTitle className="pt-2">No workouts logged yet</CardTitle>
              <CardDescription>
                Start a routine from the Workouts tab to record your first session and unlock PR
                tracking.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <div className="flex flex-col gap-2.5">
            {sessions.map((session) => {
              const meta = sessionMetaMap.get(session.id) ?? { setCount: 0, prCount: 0 };
              const displayDate = session.completed_at ?? session.started_at;

              return (
                <Card key={session.id} className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => void handleOpenSession(session)}
                    className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-secondary/40 active:scale-[0.99]"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-muted-foreground">
                          {formatSessionDate(displayDate)}
                        </span>
                        {meta.prCount > 0 && (
                          <Badge variant="warning" className="gap-1 text-[11px]">
                            <Trophy className="size-3" />
                            <span>
                              {meta.prCount} {meta.prCount === 1 ? 'PR' : 'PRs'}
                            </span>
                          </Badge>
                        )}
                      </div>

                      <p className="truncate text-base font-extrabold text-foreground">
                        {getRoutineLabel(session.routine_id)}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5 text-primary" />
                          {formatDurationShort(session.duration_seconds)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Dumbbell className="size-3.5 text-primary" />
                          {formatVolume(session.total_volume, unitPref)}
                        </span>
                        <span>
                          {meta.setCount} {meta.setCount === 1 ? 'set' : 'sets'}
                        </span>
                      </div>
                    </div>

                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                  </button>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <AnimatePresence>
        {selectedSession && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Session details for ${getRoutineLabel(selectedSession.routine_id)}`}
            className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          >
            <motion.button
              type="button"
              aria-label="Close session detail"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedSession(null)}
              className="absolute inset-0 bg-black/75 backdrop-blur-xs"
            />

            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="safe-bottom relative z-10 flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-border bg-card shadow-2xl sm:rounded-3xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-border/70 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {formatSessionDateTime(
                      selectedSession.completed_at ?? selectedSession.started_at,
                    )}
                  </p>
                  <h3 className="truncate pt-0.5 text-lg font-extrabold text-foreground">
                    {getRoutineLabel(selectedSession.routine_id)}
                  </h3>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs tabular-nums text-muted-foreground">
                    <Badge variant="secondary">
                      {formatDurationShort(selectedSession.duration_seconds)}
                    </Badge>
                    <Badge variant="secondary">
                      {formatVolume(selectedSession.total_volume, unitPref)}
                    </Badge>
                    {(sessionMetaMap.get(selectedSession.id)?.prCount ?? 0) > 0 && (
                      <Badge variant="warning">
                        <Trophy className="size-3" />
                        <span>{sessionMetaMap.get(selectedSession.id)?.prCount} PR</span>
                      </Badge>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Close session detail"
                  onClick={() => setSelectedSession(null)}
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4">
                {selectedSession.notes && (
                  <div className="mb-4 rounded-2xl border border-border bg-secondary/40 px-3.5 py-2.5 text-xs text-muted-foreground">
                    <span className="font-bold text-foreground">Notes: </span>
                    {selectedSession.notes}
                  </div>
                )}

                {detailLoading ? (
                  <div className="space-y-2.5">
                    {[0, 1].map((idx) => (
                      <div
                        key={idx}
                        className="h-24 animate-pulse rounded-2xl bg-secondary/50"
                      />
                    ))}
                  </div>
                ) : groupedDetailLogs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No exercise sets recorded for this session.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {groupedDetailLogs.map((group) => {
                      const meta = getExerciseById(group.exercise_id);
                      return (
                        <div
                          key={group.exercise_id}
                          className="rounded-2xl border border-border bg-secondary/35 p-3.5"
                        >
                          <p className="pb-2 text-sm font-extrabold text-foreground">
                            {meta?.name ?? group.exercise_id}
                          </p>
                          <div className="flex flex-col gap-1.5">
                            {group.sets.map((set) => (
                              <div
                                key={set.id}
                                className={cn(
                                  'flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs tabular-nums',
                                  set.is_pr
                                    ? 'border border-warning/35 bg-warning/10'
                                    : 'bg-background/60',
                                )}
                              >
                                <div className="flex items-center gap-2">
                                  <span className="w-10 font-bold text-muted-foreground">
                                    Set {set.set_number}
                                  </span>
                                  <span className="font-bold text-foreground">
                                    {set.weight > 0
                                      ? `${formatWeightNumber(set.weight)}${unitPref} × ${set.reps}`
                                      : `BW × ${set.reps}`}
                                  </span>
                                  {set.rpe !== null && (
                                    <span className="text-muted-foreground">
                                      RPE {set.rpe}
                                    </span>
                                  )}
                                </div>
                                {set.is_pr && (
                                  <Badge variant="warning" className="gap-1 text-[10px]">
                                    <Trophy className="size-2.5" />
                                    <span>PR</span>
                                  </Badge>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="border-t border-border/70 px-5 py-3.5">
                {confirmDelete ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-destructive">
                      Delete this workout log?
                    </span>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setConfirmDelete(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => void handleDeleteSession(selectedSession.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmDelete(true)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                      <span>Delete Session</span>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setSelectedSession(null)}
                    >
                      Close
                    </Button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default History;
