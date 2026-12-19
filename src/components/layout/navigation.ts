import {
  CalendarClock,
  Dumbbell,
  Home,
  type LucideIcon,
  Settings,
  ShoppingBag,
} from 'lucide-react';

export type NavTab = 'home' | 'workouts' | 'history' | 'shop' | 'settings';

export interface NavItem {
  id: NavTab;
  label: string;
  title: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: 'home', label: 'Home', title: 'Strent', icon: Home },
  { id: 'workouts', label: 'Workouts', title: 'Workouts', icon: Dumbbell },
  { id: 'history', label: 'History', title: 'History', icon: CalendarClock },
  { id: 'shop', label: 'Shop', title: 'Mascot Shop', icon: ShoppingBag },
  { id: 'settings', label: 'Settings', title: 'Settings', icon: Settings },
] as const;

export function getNavItem(tab: NavTab): NavItem {
  const found = NAV_ITEMS.find((item) => item.id === tab);
  return found ?? NAV_ITEMS[0];
}
