import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { Button } from "#/components/ui/button.tsx";

/** The family invite code; clicking copies it. */
export function InviteCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      className="font-mono tracking-wider"
      aria-label={`Copy invite code ${code}`}
      onClick={() => {
        void navigator.clipboard.writeText(code).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {code}
      {copied ? <Check /> : <Copy />}
    </Button>
  );
}
