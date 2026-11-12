"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, CornerDownLeft, Search } from "lucide-react";

// THE COMMAND PALETTE.
//
// The difference between a website and a tool is often whether you can get to the thing without hunting. ⌘K (or Ctrl+K)
// opens a list of everywhere and everything, filtered as you type, honest about what runs.
//
// It navigates rather than duplicating actions: a plan's sections are URLs (?tab=work), so a palette command is a link
// that happens to be typed.
interface Command {
  id: string;
  label: string;
  hint: string;
  run: () => void;
}

export function CommandPalette() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const planMatch = pathname.match(/^\/e\/([^/]+)/);
  const planRef = planMatch?.[1] ?? null;

  const commands = useMemo<Command[]>(() => {
    const list: Command[] = [
      { id: "home", label: "Plans", hint: "The calendar", run: () => router.push("/") },
      { id: "list", label: "List", hint: "Every plan, as a table", run: () => router.push("/plans") },
      { id: "new", label: "New plan", hint: "Start something", run: () => { window.dispatchEvent(new Event("jollimo:new-event")); router.push("/"); } },
      { id: "account", label: "Account and sign-in", hint: "Profile menu", run: () => router.push("/signin") },
    ];
    if (planRef) {
      const base = `/e/${planRef}`;
      // Already on the plan: a command should move the page, not reload it.
      const go = (tab: string) => () => window.dispatchEvent(new CustomEvent("jollimo:goto-tab", { detail: { tab } }));
      list.unshift(
        { id: "plan", label: "Plan — where are we?", hint: "The plan's face", run: go("plan") },
        { id: "work", label: "Work — who is doing what", hint: "Jobs and owners", run: go("work") },
        { id: "day", label: "Day — what happens when", hint: "The running order", run: go("day") },
        { id: "people", label: "People — organisers and guests", hint: "Who is involved", run: go("people") },
        { id: "settings", label: "Settings — sharing, address, export", hint: "How the plan behaves", run: go("settings") },
        { id: "addjob", label: "Add a job", hint: "One owner, one date", run: () => { window.dispatchEvent(new CustomEvent("jollimo:new-job")); go("work")(); } },
      );
    }
    return list;
  }, [planRef, router]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuery("");
        setIndex(0);
        setOpen((was) => !was);
        return;
      }
      if (event.key === "Escape" && open) {
        event.preventDefault();
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const filtered = commands.filter((command) =>
    `${command.label} ${command.hint}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  if (!open) return null;

  function run(command: Command | undefined) {
    if (!command) return;
    setOpen(false);
    command.run();
  }

  return (
    <div className="palette-backdrop" onClick={() => setOpen(false)} role="presentation">
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="palette-input">
          <Search className="icon" />
          <input
            ref={inputRef}
            value={query}
            placeholder="Where to? Add a job, open the day, find a plan…"
            aria-label="Search commands"
            onChange={(event) => { setQuery(event.target.value); setIndex(0); }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") { event.preventDefault(); setIndex((i) => Math.min(i + 1, filtered.length - 1)); }
              if (event.key === "ArrowUp") { event.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
              if (event.key === "Enter") { event.preventDefault(); run(filtered[index]); }
            }}
          />
          <kbd>esc</kbd>
        </div>
        <ul className="palette-list" role="listbox" aria-label="Commands">
          {filtered.length === 0 ? <li className="palette-empty">Nothing matches “{query}”.</li> : null}
          {filtered.map((command, position) => (
            <li key={command.id}>
              <button
                type="button"
                role="option"
                aria-selected={position === index}
                className={`palette-item${position === index ? " is-active" : ""}`}
                onMouseEnter={() => setIndex(position)}
                onClick={() => run(command)}
              >
                <span className="palette-label">{command.label}</span>
                <span className="palette-hint">{command.hint}</span>
                {position === index ? <CornerDownLeft className="icon" /> : <ArrowRight className="icon palette-arrow" />}
              </button>
            </li>
          ))}
        </ul>
        <p className="palette-foot">Type to filter · ↑↓ to move · Enter to go</p>
      </div>
    </div>
  );
}
