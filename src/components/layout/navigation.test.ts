import { describe, expect, it } from 'vitest';
import { getNavItem, NAV_ITEMS } from '@/components/layout/navigation';

describe('navigation config', () => {
  it('defines the 5 core mobile tabs in order', () => {
    expect(NAV_ITEMS.map((item) => item.id)).toEqual([
      'home',
      'workouts',
      'history',
      'shop',
      'settings',
    ]);
  });

  it('resolves tab metadata via getNavItem', () => {
    expect(getNavItem('shop').title).toBe('Mascot Shop');
    expect(getNavItem('home').label).toBe('Home');
  });
});
