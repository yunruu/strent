import { AnimatePresence, motion } from 'framer-motion';
import type * as React from 'react';
import { BottomNav } from '@/components/layout/BottomNav';
import { getNavItem, type NavTab } from '@/components/layout/navigation';
import { TopHeader } from '@/components/layout/TopHeader';

export interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  children: React.ReactNode;
}

export function AppShell({ activeTab, onSelectTab, children }: AppShellProps) {
  const current = getNavItem(activeTab);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <TopHeader title={current.title} />

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 pb-24 pt-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="flex flex-1 flex-col gap-4"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      <BottomNav activeTab={activeTab} onSelectTab={onSelectTab} />
    </div>
  );
}
