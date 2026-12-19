import { CalendarClock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function HistoryPage() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex size-10 items-center justify-center rounded-xl bg-info/15 text-info">
            <CalendarClock className="size-5" />
          </div>
          <Badge variant="secondary">Workout Logs</Badge>
        </div>
        <CardTitle className="pt-2">Session History & PRs</CardTitle>
        <CardDescription>
          Completed workout sessions, total tonnage, and personal records are stored locally and
          displayed chronologically here.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="rounded-xl border border-dashed border-border bg-secondary/40 p-4 text-sm text-muted-foreground">
          No completed sessions recorded yet.
        </div>
      </CardContent>
    </Card>
  );
}
