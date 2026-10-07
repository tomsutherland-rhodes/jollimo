"use client";

import { useEffect, useState } from "react";

// Light, dark, or whatever the machine says.
//
// This is one of the very few things in Jollimo that needs JavaScript at all, and it is worth being
// plain about why: the choice lives in the browser (localStorage) rather than in the database or a
// cookie, so that every page stays static and no page has to be rendered per request just to know what
// colour it is. Without JavaScript the site still works - it follows the system, which is what most
// people want anyway - and the script in layout.tsx sets the attribute before the first paint, so a
// dark visitor never sees a white flash while React wakes up.
//
// Three states rather than two, because "follow my machine" is a real answer and the one most people
// mean: a toggle that forces light in the evening is a toggle that gets switched back.

export const THEME_KEY = "jollimo-theme";

type Choice = "light" | "dark" | "system";

function apply(choice: Choice) {
  const root = document.documentElement;
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
  // The browser's own furniture - form controls, scrollbars, the address bar on a phone - follows
  // color-scheme, which the attribute above sets in the stylesheet.
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [choice, setChoice] = useState<Choice>("system");
  const [known, setKnown] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(THEME_KEY);
    setChoice(stored === "light" || stored === "dark" ? stored : "system");
    setKnown(true);
  }, []);

  function pick(next: Choice) {
    setChoice(next);
    try {
      if (next === "system") window.localStorage.removeItem(THEME_KEY);
      else window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // A browser with storage switched off still gets the change for this visit.
    }
    apply(next);
  }

  const options: { key: Choice; label: string }[] = [
    { key: "light", label: "Light" },
    { key: "dark", label: "Dark" },
    { key: "system", label: "Auto" },
  ];

  return (
    <div className={`no-print flex items-center gap-1 rounded-full border border-rule bg-paper/90 px-1 py-1 shadow-sm backdrop-blur ${className}`} role="group" aria-label="Colour">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => pick(o.key)}
          data-theme-choice={o.key}
          aria-pressed={known && choice === o.key}
          title={o.key === "system" ? "Follow this device" : `${o.label} always`}
          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
            known && choice === o.key ? "bg-ink text-paper" : "text-muted hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
