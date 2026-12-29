import { Plus } from "lucide-react";

import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent } from "#/components/ui/card.tsx";

import { PeriodDialog } from "./period-dialog.tsx";

/** Stands in for the current period's cards when no period covers today. */
export const NoPeriodCard = () => (
  <Card>
    <CardContent>
      <div className="text-muted-foreground flex flex-col items-center gap-4 py-6 text-center">
        No period for today
        <PeriodDialog
          trigger={
            <Button>
              <Plus />
              Create period
            </Button>
          }
        />
      </div>
    </CardContent>
  </Card>
);
