// import { Wifi, WifiOff } from 'lucide-react';
// import { useEffect, useState } from 'react';
// import { Badge } from '@/components/ui/badge';

export interface TopHeaderProps {
  title: string;
}

export function TopHeader({ title }: TopHeaderProps) {
  // const [isOnline, setIsOnline] = useState<boolean>(() =>
  //   typeof navigator !== 'undefined' ? navigator.onLine : true,
  // );
  //
  // useEffect(() => {
  //   const handleOnline = () => setIsOnline(true);
  //   const handleOffline = () => setIsOnline(false);
  //   window.addEventListener('online', handleOnline);
  //   window.addEventListener('offline', handleOffline);
  //   return () => {
  //     window.removeEventListener('online', handleOnline);
  //     window.removeEventListener('offline', handleOffline);
  //   };
  // }, []);

  return (
    <header className="safe-top sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-lg items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/icons/icon.svg"
            alt="Strent"
            className="size-7 rounded-lg border border-border/80"
          />
          <h1 className="text-lg font-extrabold tracking-tight text-foreground">{title}</h1>
        </div>
        {/* <Badge variant={isOnline ? 'secondary' : 'warning'} className="gap-1.5">
          {isOnline ? <Wifi className="size-3 text-primary" /> : <WifiOff className="size-3" />}
          <span>{isOnline ? 'Local-First' : 'Offline Ready'}</span>
        </Badge> */}
      </div>
    </header>
  );
}
