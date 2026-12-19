import { HardDrive, Smartphone } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function SettingsPage() {
  const isStandalone =
    typeof window !== 'undefined' &&
    window.matchMedia('(display-mode: standalone)').matches;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex size-10 items-center justify-center rounded-xl bg-secondary text-foreground">
              <Smartphone className="size-5" />
            </div>
            <Badge variant={isStandalone ? 'default' : 'secondary'}>
              {isStandalone ? 'Installed PWA' : 'Browser Mode'}
            </Badge>
          </div>
          <CardTitle className="pt-2">App Shell & Offline Mode</CardTitle>
          <CardDescription>
            Strent installs as a standalone Progressive Web App with offline precaching for gym
            environments without cell signal.
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-muted-foreground">
            <HardDrive className="size-4" />
            <span className="text-xs font-bold uppercase tracking-wider">Storage Policy</span>
          </div>
          <CardTitle className="text-base">Zero-Cost Local Architecture</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          All profiles, routines, logs, and AI weights remain strictly on-device with JSON backup
          portability and sync-ready UUID schemas.
        </CardContent>
      </Card>
    </div>
  );
}
