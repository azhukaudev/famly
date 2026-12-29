import { Check, Copy } from "lucide-react";

import { Button } from "#/components/ui/button.tsx";
import { useFlash } from "#/lib/use-flash.ts";

/** The household invite code; clicking copies it. */
export const InviteCode = ({ code }: { code: string }) => {
  const copied = useFlash();

  return (
    <Button
      type="button"
      variant="outline"
      aria-label={`${copied.on ? "Copied" : "Copy"} invite code ${code}`}
      onClick={() => {
        void navigator.clipboard.writeText(code).then(copied.flash);
      }}
    >
      <span className="font-mono tracking-wider">{code}</span>
      {copied.on ? <Check /> : <Copy />}
    </Button>
  );
};
