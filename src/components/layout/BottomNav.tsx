import { motion } from 'framer-motion';
import { NAV_ITEMS, type NavTab } from '@/components/layout/navigation';
import { cn } from '@/lib/utils';

export interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-background/95 backdrop-blur-md"
    >
      <div className="mx-auto grid h-16 w-full max-w-lg grid-cols-5 items-center px-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-x-1.5 inset-y-1 rounded-xl bg-primary/12 border border-primary/25"
                />
              )}
              <Icon className="relative z-10 size-5" strokeWidth={isActive ? 2.4 : 2} />
              <span className="relative z-10 leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
