import * as React from "react";
import { cn } from "@/lib/utils";

const base =
  "flex w-full rounded-xl border border-rule bg-white/70 px-3.5 text-ink placeholder:text-muted/70 transition-all duration-150 focus-visible:outline-none focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/15 focus-visible:bg-white read-only:bg-shade/60 read-only:text-muted disabled:opacity-50";

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(base, "min-h-12 py-2", className)} {...props} />
));
Input.displayName = "Input";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(base, "min-h-[120px] py-3 leading-relaxed", className)} {...props} />
));
Textarea.displayName = "Textarea";

const NativeSelect = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...props }, ref) => (
  <select ref={ref} className={cn(base, "min-h-12 py-2 pr-9 appearance-none bg-no-repeat bg-[right_0.9rem_center] bg-[length:12px] select-chevron", className)} {...props} />
));
NativeSelect.displayName = "NativeSelect";

export { Input, Textarea, NativeSelect };
