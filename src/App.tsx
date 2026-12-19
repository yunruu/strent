import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import type { NavTab } from '@/components/layout/navigation';
import { HistoryPage } from '@/pages/HistoryPage';
import { HomePage } from '@/pages/HomePage';
import { SettingsPage } from '@/pages/SettingsPage';
import { ShopPage } from '@/pages/ShopPage';
import { WorkoutsPage } from '@/pages/WorkoutsPage';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'home' && <HomePage onNavigate={setActiveTab} />}
      {activeTab === 'workouts' && <WorkoutsPage />}
      {activeTab === 'history' && <HistoryPage />}
      {activeTab === 'shop' && <ShopPage />}
      {activeTab === 'settings' && <SettingsPage />}
    </AppShell>
  );
}

export default App;
