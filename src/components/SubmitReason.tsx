"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

// A Start button that answers the browser's refusal in Jollimo's own words.
//
// The browser will not send a form whose required boxes are empty, and all it leaves behind is a small
// bubble on the field it refused. On the create form that field is at the bottom of a long page, so the
// button looks dead: the first event anybody makes was pressed four times over six minutes before the
// person found the bubble. The reason now appears directly above the button he pressed, in the words he
// would use for the field rather than "Please check this box if you want to proceed."
//
// The reason is per-field on purpose. "Something is missing" makes the reader hunt; naming the one box
// that is stopping the form is the whole fix.
const REASON: Record<string, string> = {
  name: "Give the event a name.",
  date: "Pick a date.",
  headcount: "Say roughly how many people are coming.",
  agree: "Tick the fee box to agree to it. That tick is what starts the event.",
};

export function SubmitReason({ children, busy, className = "btn btn-accent" }: { children: React.ReactNode; busy: string; className?: string }) {
  const { pending } = useFormStatus();
  const ref = useRef<HTMLButtonElement>(null);
  const [said, setSaid] = useState<string | null>(null);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    // The browser fires invalid on each refused box, in document order, before it decides whether to
    // send anything — so the first reason kept is the first box it stopped at, which is where it has
    // put the cursor. There is no submit event when the form is refused, which is why the message has
    // to be written here rather than after a round trip.
    const refuse = (e: Event) => {
      const field = e.target as HTMLInputElement;
      const words = REASON[field.name];
      if (words) setSaid((prev) => prev ?? words);
    };
    // A send that goes through will unmount this page; clearing on the way means a typed-in box does
    // not leave yesterday's complaint sitting above the button.
    const clear = () => setSaid(null);
    form.addEventListener("invalid", refuse, true);
    form.addEventListener("submit", clear, true);
    form.addEventListener("input", clear);
    return () => {
      form.removeEventListener("invalid", refuse, true);
      form.removeEventListener("submit", clear, true);
      form.removeEventListener("input", clear);
    };
  }, []);

  return (
    <div className="flex flex-col gap-2 self-start">
      {said ? (
        <p id="submit-problem" role="alert" className="text-late text-sm font-medium">
          {said}
        </p>
      ) : null}
      <button ref={ref} className={className} type="submit" disabled={pending} aria-busy={pending} aria-describedby={said ? "submit-problem" : undefined}>
        {pending ? busy : children}
      </button>
    </div>
  );
}
