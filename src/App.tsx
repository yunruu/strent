import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import type { NavTab } from '@/components/layout/navigation';
import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';
import type { ActiveWorkoutLaunchConfig } from '@/components/workout/workoutHelpers';
import { profileRepo } from '@/db/repositories';
import { ActiveWorkout } from '@/pages/ActiveWorkout';
import { History } from '@/pages/History';
import { Home } from '@/pages/Home';
import { Settings } from '@/pages/Settings';
import { Shop } from '@/pages/Shop';
import { Workouts } from '@/pages/Workouts';
import { disposeActiveAIWorkers } from '@/services/aiService';
import type { UserProfile } from '@/types';

type BootState = 'loading' | 'onboarding' | 'ready';

export function App() {
  const [bootState, setBootState] = useState<BootState>('loading');
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkoutLaunchConfig | null>(null);
  const [dataVersion, setDataVersion] = useState(0);

  const hydrateProfile = useCallback(async () => {
    try {
      const existingProfile: UserProfile | undefined = await profileRepo.getActive();
      setBootState(existingProfile ? 'ready' : 'onboarding');
    } catch {
      setBootState('onboarding');
    }
  }, []);

  useEffect(() => {
    void hydrateProfile();
  }, [hydrateProfile]);

  const handleStartWorkout = useCallback((config: ActiveWorkoutLaunchConfig) => {
    disposeActiveAIWorkers();
    setActiveWorkout(config);
  }, []);

  if (bootState === 'loading') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background text-foreground">
        <img
          src="/icons/icon.svg"
          alt="Strent"
          className="size-12 animate-pulse rounded-2xl border border-border/80"
        />
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Loading Strent...
        </p>
      </div>
    );
  }

  if (bootState === 'onboarding') {
    return (
      <OnboardingFlow
        onComplete={() => {
          setActiveTab('home');
          setBootState('ready');
        }}
      />
    );
  }

  if (activeWorkout) {
    return (
      <ActiveWorkout
        config={activeWorkout}
        onExit={(destination) => {
          setActiveWorkout(null);
          setActiveTab(destination);
        }}
      />
    );
  }

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'home' && (
        <Home
          key={`home-${dataVersion}`}
          onNavigate={setActiveTab}
          onStartWorkout={handleStartWorkout}
        />
      )}
      {activeTab === 'workouts' && (
        <Workouts
          key={`workouts-${dataVersion}`}
          onStartWorkout={handleStartWorkout}
        />
      )}
      {activeTab === 'history' && <History key={`history-${dataVersion}`} />}
      {activeTab === 'shop' && <Shop key={`shop-${dataVersion}`} />}
      {activeTab === 'settings' && (
        <Settings
          onDataImported={() => {
            setDataVersion((prev) => prev + 1);
            void hydrateProfile();
          }}
        />
      )}
    </AppShell>
  );
}

export default App;
