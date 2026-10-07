"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

// The bar above a sheet that saves as a whole.
//
// The fields live in the table and belong to the form by its id, so this looks up that form, counts
// every field in it that has been changed, and says so. It is rendered inside that form, which is
// what lets it read whether the save is in the air and say so rather than leaving a button that
// looks like it did nothing.
//
// formId is not decoration: the button submits the form by that id, so a sheet that forgets to pass
// its own id gets a button bound to a form that is not on the page, which does nothing at all. The
// field names it watches differ per sheet, so the kind says which ones count as a change.
export function SaveBar({ formId = "seats", label = "Save changes", kind = "seats" }: { formId?: string; label?: string; kind?: "seats" | "order" }) {
  const [changed, setChanged] = useState(0);
  const { pending } = useFormStatus();

  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    // The roles sheet renames roles and switches them off; the running order names itself, names the
    // parts of its day, and says which of those parts guests see.
    const counts = kind === "order" ? /^(name|guests)-|^title$/ : /^(name|short|mode)-/;
    const fields = () => Array.from(form.elements).filter((el) => counts.test((el as HTMLInputElement).name ?? "")) as (HTMLInputElement | HTMLSelectElement)[];
    // What each field said when the page arrived. A select has no defaultValue, so comparing to the
    // first reading is the only way that works for both.
    const was = new Map(fields().map((el) => [el, el.value]));
    const count = () => setChanged(fields().filter((el) => was.get(el) !== el.value).length);
    const listen = (e: Event) => {
      const el = e.target as HTMLInputElement | null;
      if (el && el.form === form) count();
    };
    count();
    document.addEventListener("input", listen);
    document.addEventListener("change", listen);
    return () => {
      document.removeEventListener("input", listen);
      document.removeEventListener("change", listen);
    };
  }, [formId, kind]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button form={formId} type="submit" disabled={pending} className={`btn btn-sm ${changed > 0 ? "btn-solid" : ""}`}>
        {pending ? "Saving\u2026" : label}
      </button>
      <span className="text-xs text-muted" aria-live="polite">
        {pending
          ? "Jollimo is saving. It only takes a moment on a good connection."
          : changed === 0
            ? "Nothing changed yet."
            : changed === 1
              ? "One change not saved yet."
              : `${changed} changes not saved yet.`}
      </span>
    </div>
  );
}
