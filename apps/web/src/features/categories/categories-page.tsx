import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";

import { CategoryLabel } from "#/components/category-label.tsx";
import { DeleteButton } from "#/components/delete-button.tsx";
import { RowActions, TableCard } from "#/components/table-card.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Table, TableBody, TableCell, TableRow } from "#/components/ui/table.tsx";
import { refreshFamilyData } from "#/lib/queries.ts";

import { CategoryDialog } from "./category-dialog.tsx";
import { deleteCategory } from "./api.ts";
import { categoriesQuery } from "./queries.ts";

export function CategoriesPage() {
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const queryClient = useQueryClient();

  return (
    <section className="grid grid-cols-1 gap-6">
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
        <p className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
          No categories yet.
        </p>
      ) : (
        <TableCard>
          <Table>
            <TableBody>
              {categories.map((category) => (
                <TableRow key={category.id}>
                  <TableCell className="@max-xl:col-span-2 @max-xl:whitespace-normal @max-xl:[overflow-wrap:anywhere]">
                    <CategoryLabel {...category} />
                  </TableCell>
                  <TableCell className="w-24 @max-xl:w-auto">
                    <RowActions>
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
                          await refreshFamilyData(queryClient);
                        }}
                      />
                    </RowActions>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </section>
  );
}
