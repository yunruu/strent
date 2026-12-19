import type * as React from 'react';
import { cn } from '@/lib/utils';

export interface SafeAreaViewProps extends React.HTMLAttributes<HTMLDivElement> {
  edges?: Array<'top' | 'bottom'>;
}

export function SafeAreaView({
  edges = ['top', 'bottom'],
  className,
  children,
  ...props
}: SafeAreaViewProps) {
  return (
    <div
      className={cn(
        edges.includes('top') && 'safe-top',
        edges.includes('bottom') && 'safe-bottom',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
