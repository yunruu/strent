import { ArrowRight, Flame, ShieldCheck, Sparkles } from 'lucide-react';
import type { NavTab } from '@/components/layout/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export interface HomePageProps {
  onNavigate: (tab: NavTab) => void;
}

export function HomePage({ onNavigate }: HomePageProps) {
  return (
    <div className="flex flex-col gap-4">
      <Card className="border-primary/25 bg-gradient-to-b from-card to-secondary/50">
        <CardHeader>
          <div className="flex items-center justify-between">
            <Badge variant="default">
              <Sparkles className="size-3" />
              <span>PWA Ready</span>
            </Badge>
            <Badge variant="secondary">100% Local-First</Badge>
          </div>
          <CardTitle className="pt-2 text-2xl font-extrabold">
            Train hard. Keep your buddy thriving.
          </CardTitle>
          <CardDescription>
            One-handed gym logging, private in-browser AI adjustments, and schedule-aware mascot
            accountability.
          </CardDescription>
        </CardHeader>
        <CardFooter className="gap-2.5">
          <Button className="flex-1" size="lg" onClick={() => onNavigate('workouts')}>
            <span>Open Workouts</span>
            <ArrowRight className="size-4" />
          </Button>
          <Button variant="secondary" size="lg" onClick={() => onNavigate('shop')}>
            Shop
          </Button>
        </CardFooter>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader className="p-4">
            <div className="flex items-center gap-2 text-primary">
              <Flame className="size-4" />
              <span className="text-xs font-bold uppercase tracking-wider">Overload</span>
            </div>
            <CardTitle className="tabular-nums text-xl">Deterministic</CardTitle>
            <CardDescription className="text-xs">
              Rule-based progression math with local AI swaps.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="p-4">
            <div className="flex items-center gap-2 text-info">
              <ShieldCheck className="size-4" />
              <span className="text-xs font-bold uppercase tracking-wider">Privacy</span>
            </div>
            <CardTitle className="text-xl">On-Device</CardTitle>
            <CardDescription className="text-xs">
              Zero paid APIs. Data stays in your browser.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Quick Navigation</CardTitle>
          <CardDescription>
            Jump directly to routines, training logs, or local settings.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-2.5">
          <Button variant="outline" onClick={() => onNavigate('history')}>
            View History
          </Button>
          <Button variant="outline" onClick={() => onNavigate('settings')}>
            App Settings
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
