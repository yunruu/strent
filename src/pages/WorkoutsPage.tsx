import { Dumbbell } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function WorkoutsPage() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Dumbbell className="size-5" />
          </div>
          <Badge variant="secondary">Routines</Badge>
        </div>
        <CardTitle className="pt-2">Your Training Split</CardTitle>
        <CardDescription>
          Custom routines, AI-assisted curation, and one-handed active set logging appear here once
          the local database and workout modules are initialized.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="rounded-xl border border-dashed border-border bg-secondary/40 p-4 text-sm text-muted-foreground">
          No routines saved yet.
        </div>
      </CardContent>
    </Card>
  );
}
