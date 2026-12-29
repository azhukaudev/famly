import { cn } from "cn";

/** How one choice in a row of choices looks: a filter link, or a radio's label. */
export const segment = (isOn: boolean) =>
  cn(
    "inline-flex h-8 items-center rounded-md border px-3 text-sm font-medium",
    isOn
      ? "bg-card shadow-xs"
      : "text-muted-foreground hover:text-foreground border-transparent"
  );
