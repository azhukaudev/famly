import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";

import { CategoryLabel } from "#/components/category-label.tsx";
import { DeleteButton } from "#/components/delete-button.tsx";
import { TableCard } from "#/components/table-card.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "#/components/ui/table.tsx";
import { refreshHouseholdData } from "#/lib/queries.ts";

import { deleteCategory } from "./api.ts";
import { CategoryDialog } from "./category-dialog.tsx";
import { categoriesQuery } from "./queries.ts";

export const CategoriesPage = () => {
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const queryClient = useQueryClient();

  return (
    <section className="grid gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Categories</h1>
        <CategoryDialog
          trigger={
            <Button>
              <Plus />
              Add category
            </Button>
          }
        />
      </div>

      {categories.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center">
          No categories yet.
        </p>
      ) : (
        <TableCard>
          <Table>
            <TableBody>
              {categories.map((category) => (
                <TableRow key={category.id}>
                  <TableCell>
                    <CategoryLabel {...category} />
                  </TableCell>
                  <TableCell className="w-24">
                    <div className="flex justify-end gap-1">
                      <CategoryDialog
                        category={category}
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${category.name}`}
                          >
                            <Pencil />
                          </Button>
                        }
                      />
                      <DeleteButton
                        label={`Delete ${category.name}`}
                        title={`Delete "${category.name}"?`}
                        description="Its spends stay, and show as Uncategorized."
                        onDelete={async () => {
                          await deleteCategory({ data: { id: category.id } });
                          await refreshHouseholdData(queryClient);
                        }}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </section>
  );
};
