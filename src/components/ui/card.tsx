import * as React from "react";
import { cn } from "@/lib/utils";

// A soft card. Lifts a little, no hard border.
const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("rounded-2xl bg-paper border border-rule/70 shadow-card", className)} {...props} />
));
Card.displayName = "Card";

export { Card };
