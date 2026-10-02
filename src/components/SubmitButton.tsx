"use client";

import { useFormStatus } from "react-dom";

// A button that shows it is working and cannot be pressed twice.
export function SubmitButton({ children, busy, className = "btn btn-accent" }: { children: React.ReactNode; busy: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={pending} aria-busy={pending}>
      {pending ? busy : children}
    </button>
  );
}
