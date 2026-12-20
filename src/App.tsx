import { useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import type { NavTab } from '@/components/layout/navigation';
import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';
import type { ActiveWorkoutLaunchConfig } from '@/components/workout/workoutHelpers';
import { profileRepo } from '@/db/repositories';
import { ActiveWorkout } from '@/pages/ActiveWorkout';
import { History } from '@/pages/History';
import { HomePage } from '@/pages/HomePage';
import { SettingsPage } from '@/pages/SettingsPage';
import { ShopPage } from '@/pages/ShopPage';
import { Workouts } from '@/pages/Workouts';
import { disposeActiveAIWorkers } from '@/services/aiService';
import type { UserProfile } from '@/types';

type BootState = 'loading' | 'onboarding' | 'ready';

export function App() {
  const [bootState, setBootState] = useState<BootState>('loading');
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkoutLaunchConfig | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function hydrateProfile() {
      try {
        const existingProfile: UserProfile | undefined = await profileRepo.getActive();
        if (cancelled) return;
        setBootState(existingProfile ? 'ready' : 'onboarding');
      } catch {
        if (cancelled) return;
        setBootState('onboarding');
      }
    }

    void hydrateProfile();

    return () => {
      cancelled = true;
    };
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
          setActiveTab('workouts');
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
      {activeTab === 'home' && <HomePage onNavigate={setActiveTab} />}
      {activeTab === 'workouts' && (
        <Workouts
          onStartWorkout={(config) => {
            disposeActiveAIWorkers();
            setActiveWorkout(config);
          }}
        />
      )}
      {activeTab === 'history' && <History />}
      {activeTab === 'shop' && <ShopPage />}
      {activeTab === 'settings' && <SettingsPage />}
    </AppShell>
  );
}

export default App;
