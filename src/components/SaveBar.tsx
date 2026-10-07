"use client";

import { useEffect, useState } from "react";

// The bar above a sheet that saves as a whole.
//
// The fields live in the table and belong to the form by its id, so this looks up that form, counts
// every field in it that has been changed, and says so. The button is a real submit button for that
// form, so pressing it works with JavaScript switched off — the count is all this adds.
export function SaveBar({ formId = "seats", label = "Save changes" }: { formId?: string; label?: string }) {
  const [changed, setChanged] = useState(0);

  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    const fields = () =>
      Array.from(form.elements).filter((el) => /^(name|short|mode)-/.test((el as HTMLInputElement).name ?? "")) as (HTMLInputElement | HTMLSelectElement)[];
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
  }, [formId]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button form={formId} type="submit" className={`btn btn-sm ${changed > 0 ? "btn-solid" : ""}`}>
        {label}
      </button>
      <span className="text-xs text-muted" aria-live="polite">
        {changed === 0 ? "Nothing changed yet." : changed === 1 ? "One change not saved yet." : `${changed} changes not saved yet.`}
      </span>
    </div>
  );
}
