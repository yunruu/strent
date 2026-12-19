import { ShoppingBag } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function ShopPage() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex size-10 items-center justify-center rounded-xl bg-warning/15 text-warning">
            <ShoppingBag className="size-5" />
          </div>
          <Badge variant="secondary">Mascot Gear</Badge>
        </div>
        <CardTitle className="pt-2">Mascot Shop</CardTitle>
        <CardDescription>
          Spend coins earned from completed workouts on nutrition, cosmetic accessories, and the
          3-day Vacation Shield.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="rounded-xl border border-dashed border-border bg-secondary/40 p-4 text-sm text-muted-foreground">
          Shop catalog activates in the next milestone.
        </div>
      </CardContent>
    </Card>
  );
}
