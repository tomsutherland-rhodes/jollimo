"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

// A submit button that says what it is doing.
//
// Every save in Jollimo is a server action, so a press means a round trip to the database before the
// page comes back. On a slow connection the button looks like it did nothing, and people press it
// again. This is the smallest honest answer: the button says what it is doing, and it refuses a
// second press while the first is still in the air, which also stops the same change being written
// twice.
//
// It has to be rendered inside the form it belongs to, because that is where React keeps the pending
// state it reads.
export function Submit({
  children,
  className = "btn btn-sm",
  busy = "Saving\u2026",
  disabled = false,
  name,
  value,
  formAction,
}: {
  children: ReactNode;
  className?: string;
  busy?: string;
  disabled?: boolean;
  name?: string;
  value?: string;
  formAction?: (fd: FormData) => void | Promise<void>;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || disabled} name={name} value={value} formAction={formAction}>
      {pending ? busy : children}
    </button>
  );
}
