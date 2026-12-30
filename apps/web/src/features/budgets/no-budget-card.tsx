import { Plus } from "lucide-react";

import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent } from "#/components/ui/card.tsx";

import { BudgetDialog } from "./budget-dialog.tsx";

/** Stands in for the current budget's cards when no budget covers today. */
export const NoBudgetCard = () => (
  <Card>
    <CardContent>
      <div className="text-muted-foreground flex flex-col items-center gap-4 py-6 text-center">
        No budget for today
        <BudgetDialog
          trigger={
            <Button>
              <Plus />
              Create budget
            </Button>
          }
        />
      </div>
    </CardContent>
  </Card>
);
