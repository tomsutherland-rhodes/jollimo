"use client";

import { startTransition, useRef, type FormHTMLAttributes, type ReactNode } from "react";
import { useToast } from "@/components/ui/toast";

// A form that saves itself when Joe leaves a box or changes a choice. No Save button to find.
//
// A button inside one of these that carries a NAME is a choice rather than a save: "Move to" with
// name="day" and value="3" means this line goes to day 3. Those are always sent, with whatever else is
// in the row at the time. It cannot be left to the change check below, because the button's pair is
// not one of the form's fields: comparing fields would find nothing changed and quietly do nothing.
//
// It also cannot be a button with its own formAction: Next rewrites that button's name to its own
// action reference, and the name is the whole point.
export function AutoSaveForm({ action, children, className, ...rest }: { action: (fd: FormData) => void | Promise<void>; children: ReactNode; className?: string } & Omit<FormHTMLAttributes<HTMLFormElement>, "action" | "onBlur" | "onChange">) {
  const ref = useRef<HTMLFormElement>(null);
  const last = useRef<string>("");
  const { say } = useToast();
  const send = (form: HTMLFormElement, choice?: Record<string, string>) => {
    const fd = new FormData(form);
    if (choice) for (const [k, v] of Object.entries(choice)) fd.set(k, v);
    startTransition(() => {
      void Promise.resolve(action(fd)).then(() => say("Saved"));
    });
  };
  const submitIfChanged = () => {
    const form = ref.current;
    if (!form) return;
    const snapshot = Array.from(new FormData(form).entries()).map(([k, v]) => `${k}=${String(v)}`).join("&");
    if (last.current === "") last.current = snapshot;
    if (snapshot !== last.current) {
      last.current = snapshot;
      // Call the action by hand rather than through the form's action prop. React resets a form after its action
      // runs, which wiped whatever Joe had started typing in the next box of the same line.
      send(form);
    }
  };
  return (
    <form
      ref={ref}
      action={action}
      onSubmit={(e) => {
        // Enter, or a Save button if there ever is one. Same path, no reset.
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        if (submitter && submitter.hasAttribute("formaction")) return; // the × button has its own action
        e.preventDefault();
        const form = ref.current;
        if (!form) return;
        const choice = submitter && submitter.name ? { [submitter.name]: submitter.value } : null;
        if (choice) send(form, choice);
        else submitIfChanged();
      }}
      className={className}
      onBlur={(e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) submitIfChanged();
      }}
      onChange={(e) => {
        const t = e.target as HTMLElement;
        if (t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && (t.type === "checkbox" || t.type === "time"))) submitIfChanged();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          submitIfChanged();
        }
      }}
      onFocus={() => {
        const form = ref.current;
        if (form && last.current === "") last.current = Array.from(new FormData(form).entries()).map(([k, v]) => `${k}=${String(v)}`).join("&");
      }}
      {...rest}
    >
      {children}
    </form>
  );
}
