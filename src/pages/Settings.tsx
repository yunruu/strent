import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Check,
  Cpu,
  Download,
  Dumbbell,
  HardDrive,
  Scale,
  Trash2,
  Upload,
  Weight,
  X,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import {
  convertBodyWeight,
  getBodyWeightRange,
  matchEquipmentPreset,
  parseBodyWeightInput,
  toggleEquipmentItem,
  toggleScheduledDay,
} from '@/components/onboarding/onboardingHelpers';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { profileRepo } from '@/db/repositories';
import {
  DAYS_OF_WEEK,
  EQUIPMENT_OPTIONS,
  EQUIPMENT_PRESETS,
} from '@/lib/fitnessLabels';
import { cn } from '@/lib/utils';
import {
  clearAICache,
  exportAllData,
  importAllData,
} from '@/services/backupService';
import type { EquipmentType, UnitPreference, UserProfile } from '@/types';

export interface SettingsProps {
  onDataImported?: () => void;
}

interface StatusBanner {
  kind: 'success' | 'error';
  text: string;
}

export function Settings({ onDataImported }: SettingsProps) {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [weightInput, setWeightInput] = useState('');
  const [weightError, setWeightError] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState(0);
  const savedFlag = savedCount > 0;

  const [backupStatus, setBackupStatus] = useState<StatusBanner | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    jsonText: string;
  } | null>(null);

  const [confirmClearAI, setConfirmClearAI] = useState(false);
  const [clearingAI, setClearingAI] = useState(false);
  const [aiCacheStatus, setAiCacheStatus] = useState<StatusBanner | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      setLoading(true);
      try {
        const active = await profileRepo.getActive();
        if (!cancelled) {
          setProfile(active ?? null);
          setWeightInput(active?.weight !== undefined ? String(active.weight) : '');
          setWeightError(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (savedCount === 0) return;
    const timer = window.setTimeout(() => setSavedCount(0), 2500);
    return () => window.clearTimeout(timer);
  }, [savedCount]);

  const persistProfilePatch = async (patch: Partial<UserProfile>) => {
    if (!profile) return;
    const updated = await profileRepo.update(profile.id, patch);
    if (updated) {
      setProfile(updated);
      setSavedCount((count) => count + 1);
    }
  };

  const handleUnitChange = (unit: UnitPreference) => {
    if (!profile || profile.unit_pref === unit) return;
    setWeightError(null);
    if (profile.weight !== undefined && Number.isFinite(profile.weight)) {
      const converted = convertBodyWeight(profile.weight, profile.unit_pref, unit);
      setWeightInput(String(converted));
      void persistProfilePatch({ unit_pref: unit, weight: converted });
      return;
    }
    const parsedDraft = parseBodyWeightInput(weightInput, profile.unit_pref);
    if (parsedDraft.valid && parsedDraft.value !== undefined) {
      setWeightInput(String(convertBodyWeight(parsedDraft.value, profile.unit_pref, unit)));
    }
    void persistProfilePatch({ unit_pref: unit });
  };

  const handleSaveWeight = (event: FormEvent) => {
    event.preventDefault();
    if (!profile) return;
    const parsed = parseBodyWeightInput(weightInput, profile.unit_pref);
    if (!parsed.valid) {
      setWeightError(parsed.error ?? 'Invalid body weight.');
      return;
    }
    setWeightError(null);
    if (parsed.value === profile.weight) {
      if (parsed.value !== undefined) {
        setWeightInput(String(parsed.value));
      }
      return;
    }
    setWeightInput(parsed.value !== undefined ? String(parsed.value) : '');
    void persistProfilePatch({ weight: parsed.value });
  };

  const handleToggleDay = (dayIndex: number) => {
    if (!profile) return;
    const nextDays = toggleScheduledDay(profile.scheduled_days, dayIndex);
    if (nextDays === profile.scheduled_days) return;
    void persistProfilePatch({
      scheduled_days: nextDays,
      days_per_week: nextDays.length,
    });
  };

  const handleToggleEquipment = (item: EquipmentType) => {
    if (!profile) return;
    const nextEquipment = toggleEquipmentItem(profile.equipment, item);
    if (nextEquipment === profile.equipment) return;
    void persistProfilePatch({ equipment: nextEquipment });
  };

  const handleApplyPreset = (equipment: readonly EquipmentType[]) => {
    if (!profile) return;
    void persistProfilePatch({ equipment: [...equipment] });
  };

  const handleExportBackup = async () => {
    setExporting(true);
    setBackupStatus(null);
    try {
      const result = await exportAllData();
      setBackupStatus({
        kind: 'success',
        text: `Downloaded ${result.filename} (${result.payload.routines.length} routines, ${result.payload.workout_sessions.length} workouts).`,
      });
    } catch {
      setBackupStatus({
        kind: 'error',
        text: 'Failed to export backup file. Please try again.',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBackupStatus(null);
    try {
      const text = await file.text();
      setPendingImport({ fileName: file.name, jsonText: text });
    } catch {
      setBackupStatus({
        kind: 'error',
        text: 'Could not read the selected file.',
      });
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setImporting(true);
    setBackupStatus(null);
    try {
      const result = await importAllData(pendingImport.jsonText);
      if (!result.ok) {
        setBackupStatus({ kind: 'error', text: result.error });
        setPendingImport(null);
        return;
      }

      const refreshedProfile = await profileRepo.getActive();
      setProfile(refreshedProfile ?? null);
      setWeightInput(
        refreshedProfile?.weight !== undefined ? String(refreshedProfile.weight) : '',
      );
      setWeightError(null);
      setPendingImport(null);
      setBackupStatus({ kind: 'success', text: result.message });
      onDataImported?.();
    } finally {
      setImporting(false);
    }
  };

  const handleClearAICache = async () => {
    setClearingAI(true);
    setAiCacheStatus(null);
    try {
      const result = await clearAICache();
      setAiCacheStatus({
        kind: result.ok ? 'success' : 'error',
        text: result.message,
      });
    } catch {
      setAiCacheStatus({
        kind: 'error',
        text: 'Failed to clear browser AI cache.',
      });
    } finally {
      setClearingAI(false);
      setConfirmClearAI(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-4 py-6">
        <div className="h-56 animate-pulse rounded-2xl border border-border bg-card" />
        <div className="h-44 animate-pulse rounded-2xl border border-border bg-card" />
      </div>
    );
  }

  const activePreset = profile ? matchEquipmentPreset(profile.equipment) : null;
  const weightRange = profile ? getBodyWeightRange(profile.unit_pref) : { min: 30, max: 300 };
  const parsedWeightDraft = profile ? parseBodyWeightInput(weightInput, profile.unit_pref) : null;
  const normalizedSavedWeight = profile?.weight !== undefined ? String(profile.weight) : '';
  const hasWeightChanges = profile
    ? parsedWeightDraft?.valid
      ? parsedWeightDraft.value !== profile.weight
      : weightInput.trim() !== normalizedSavedWeight
    : false;

  return (
    <div className="flex flex-col gap-4">
      {/* <div className="min-w-0">
        <h1 className="text-xl font-extrabold tracking-tight text-foreground">
          Settings
        </h1>
        <p className="text-xs text-muted-foreground">
          Preferences, JSON backups, and local AI storage
        </p>
      </div> */}

      <AnimatePresence>
        {savedFlag && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top,0px)+4rem)] z-40 px-4"
          >
            <div className="pointer-events-auto mx-auto flex w-full max-w-lg items-center justify-between gap-2.5 rounded-2xl border border-primary/40 bg-card/95 px-3.5 py-2.5 text-xs font-semibold text-foreground shadow-xl backdrop-blur-md">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Check className="size-3.5" />
                </span>
                <span className="truncate">Setting saved</span>
              </div>
              <button
                type="button"
                aria-label="Dismiss saved alert"
                onClick={() => setSavedCount(0)}
                className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Preferences Card */}
      {profile && (
        <Card className="border-border/90">
          <CardHeader className="border-b border-border/90 py-4">
            <div className="flex items-center gap-2">
              <Scale className="size-4 text-primary" />
              <CardTitle className="text-base font-extrabold">
                Training Preferences
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 pt-4">
            {/* <CardDescription>
              Changes apply immediately.
            </CardDescription> */}
            {/* Unit Toggle */}
            <div className="space-y-2 pb-2">
              <div className="flex items-center gap-1.5">
                <Weight className="size-3.5 text-primary" />
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Weight Unit
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['kg', 'lbs'] as const).map((unit) => {
                  const active = profile.unit_pref === unit;
                  return (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => handleUnitChange(unit)}
                      className={cn(
                        'min-h-11 rounded-xl border text-sm font-bold uppercase transition-colors',
                        active
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-secondary/50 text-foreground hover:bg-secondary',
                      )}
                    >
                      {unit === 'kg' ? 'Kilograms (kg)' : 'Pounds (lbs)'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Body Weight */}
            <form onSubmit={handleSaveWeight} className="space-y-2 pb-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="settings-body-weight"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground"
                >
                  <Scale className="size-3.5 text-primary" />
                  <span>Body Weight ({profile.unit_pref})</span>
                </label>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {weightRange.min}–{weightRange.max} {profile.unit_pref}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex flex-1 items-center">
                  <input
                    id="settings-body-weight"
                    type="number"
                    inputMode="decimal"
                    min={weightRange.min}
                    max={weightRange.max}
                    step="0.5"
                    value={weightInput}
                    placeholder={profile.unit_pref === 'kg' ? 'e.g. 70' : 'e.g. 155'}
                    aria-invalid={Boolean(weightError)}
                    onChange={(e) => {
                      setWeightInput(e.target.value);
                      if (weightError) setWeightError(null);
                    }}
                    className={cn(
                      'h-11 w-full rounded-xl border bg-secondary/50 pl-3.5 pr-12 text-sm font-bold tabular-nums text-foreground placeholder:font-normal placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/40',
                      weightError
                        ? 'border-destructive focus:border-destructive'
                        : 'border-border focus:border-primary',
                    )}
                  />
                  <span className="pointer-events-none absolute right-3 text-xs font-bold uppercase text-muted-foreground">
                    {profile.unit_pref}
                  </span>
                </div>
                <Button
                  type="submit"
                  variant="secondary"
                  className="min-h-11 shrink-0 px-4 text-xs font-bold"
                  disabled={!hasWeightChanges}
                >
                  Save
                </Button>
              </div>
              {weightError && (
                <p className="text-xs font-medium text-destructive">{weightError}</p>
              )}
            </form>

            {/* Scheduled Days */}
            <div className="space-y-2.5 pb-2">
              <div className="flex items-center justify-between">
                <div className='flex items-center gap-1.5'>
                  <Calendar className="size-3.5 text-primary" />
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Workout Days
                  </span>
                </div>
                <span className="text-xs font-semibold text-primary tabular-nums">
                  {profile.scheduled_days.length} days / week
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {DAYS_OF_WEEK.map((day) => {
                  const active = profile.scheduled_days.includes(day.index);
                  return (
                    <button
                      key={day.index}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleToggleDay(day.index)}
                      className={cn(
                        'flex min-h-11 items-center justify-center rounded-xl border text-xs font-bold transition-colors',
                        active
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-secondary/45 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
              {/* <p className="text-[11px] text-muted-foreground">
                Pet rests on days without a workout scheduled.
              </p> */}
            </div>

            {/* Equipment */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5">
                <Dumbbell className="size-3.5 text-primary" />
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Available Equipment
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {EQUIPMENT_PRESETS.map((preset) => {
                  const isActive = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset.equipment)}
                      className={cn(
                        'min-h-10 rounded-xl border px-2 py-1.5 text-[11px] font-bold transition-colors',
                        isActive
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-border bg-secondary/45 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {EQUIPMENT_OPTIONS.map((option) => {
                  const active = profile.equipment.includes(option.id);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleToggleEquipment(option.id)}
                      className={cn(
                        'min-h-9 rounded-full border px-3 text-xs font-semibold transition-colors',
                        active
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Data Portability Card */}
      <Card className="border-border/90">
        <CardHeader className="border-b border-border/90 py-4">
          <div className="flex items-center gap-2">
            <HardDrive className="size-4 text-primary" />
            <CardTitle className="text-base font-extrabold">
              Data Portability
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 pt-4">
          <CardDescription>
            Export or restore your profile, routines, workout history, and pet as local JSON.
          </CardDescription>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void handleFileSelected(e)}
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              type="button"
              variant="default"
              disabled={exporting}
              onClick={() => void handleExportBackup()}
            >
              <Download className="size-4" />
              <span>{exporting ? 'Exporting...' : 'Export JSON Backup'}</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="size-4 text-primary" />
              <span>Import JSON Backup</span>
            </Button>
          </div>

          {pendingImport && (
            <div className="space-y-2.5 rounded-2xl border border-warning/40 bg-warning/10 p-3.5">
              <p className="text-xs font-bold text-foreground">
                Restore &ldquo;{pendingImport.fileName}&rdquo;?
              </p>
              <p className="text-xs text-muted-foreground">
                This replaces your current local profile, routines, workout logs, and pet with the backup file.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={importing}
                  onClick={() => void handleConfirmImport()}
                >
                  {importing ? 'Restoring...' : 'Confirm Restore'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={importing}
                  onClick={() => setPendingImport(null)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {backupStatus && (
            <div
              className={cn(
                'rounded-xl border px-3 py-2 text-xs font-semibold',
                backupStatus.kind === 'error'
                  ? 'border-destructive/40 bg-destructive/15 text-foreground'
                  : 'border-primary/40 bg-primary/15 text-foreground',
              )}
            >
              {backupStatus.text}
            </div>
          )}
        </CardContent>
      </Card>

      {/* AI Model Cache Card */}
      <Card className="border-border/90">
        <CardHeader className="border-b border-border/90 py-4">
          <div className="flex items-center gap-2">
            <Cpu className="size-4 text-primary" />
            <CardTitle className="text-base font-extrabold">
              Local AI Model Cache
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 pt-4">
          <CardDescription>
            Quantized on-device LLM weights (~350–500 MB) are cached in your browser after first download.
          </CardDescription>
          {!confirmClearAI ? (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => {
                setAiCacheStatus(null);
                setConfirmClearAI(true);
              }}
            >
              <Trash2 className="size-4 text-destructive" />
              <span>Clear Cached AI Model</span>
            </Button>
          ) : (
            <div className="space-y-2.5 rounded-2xl border border-destructive/40 bg-destructive/10 p-3.5">
              <p className="text-xs font-bold text-foreground">
                Remove cached AI model weights?
              </p>
              <p className="text-xs text-muted-foreground">
                Your workouts and pet are untouched. If you run Local AI later, weights will re-download.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={clearingAI}
                  onClick={() => void handleClearAICache()}
                >
                  {clearingAI ? 'Clearing...' : 'Confirm Clear'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={clearingAI}
                  onClick={() => setConfirmClearAI(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {aiCacheStatus && (
            <div
              className={cn(
                'rounded-xl border px-3 py-2 text-xs font-semibold',
                aiCacheStatus.kind === 'error'
                  ? 'border-destructive/40 bg-destructive/15 text-foreground'
                  : 'border-primary/40 bg-primary/15 text-foreground',
              )}
            >
              {aiCacheStatus.text}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default Settings;
