"use client";

import { useEffect, useMemo, useState } from "react";

// The packing list, and its ticks.
//
// The prototype kept ticks in localStorage, keyed by category + item text so that reordering a list
// does not scramble which boxes are ticked. Both of those are kept, including the key itself, so a
// browser that used the prototype still finds its ticks.
//
// What is deliberately NOT here yet: sharing. Two people on one trip each tick their own browser.
// The ticks are the one piece of state on these pages that changes, so the moment there is anywhere
// to put shared state, this component is the only thing that has to change.

export interface PackItem {
  key: string;
  text: string;
  /** Already resolved to something readable, or null for "everybody". */
  owner: string | null;
}

export interface PackCategory {
  category: string;
  items: PackItem[];
}

export function PackingList({ slug, categories }: { slug: string; categories: PackCategory[] }) {
  const storageKey = `tripplanner:${slug}:packing`;
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [known, setKnown] = useState(false);

  // Read after mount, never during render: the server has no localStorage, and rendering ticks on
  // the server would hydrate into a mismatch.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      setDone(raw ? (JSON.parse(raw) as Record<string, boolean>) : {});
    } catch {
      // A browser with storage switched off still gets a working list for this visit.
    }
    setKnown(true);
  }, [storageKey]);

  const all = useMemo(() => categories.flatMap((c) => c.items.map((i) => i.key)), [categories]);
  const checked = all.filter((k) => done[k]).length;
  const pct = all.length ? Math.round((checked / all.length) * 100) : 0;

  function save(next: Record<string, boolean>) {
    setDone(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Nothing to do: the visit still works, it just will not be remembered.
    }
  }

  function setAll(value: boolean) {
    const next = { ...done };
    all.forEach((k) => {
      next[k] = value;
    });
    save(next);
  }

  if (!categories.length) return null;

  return (
    <>
      <div className="pl-progress">
        <div className="pl-bar">
          <span style={{ width: `${pct}%` }} />
        </div>
        <div className="pct">{pct}%</div>
        <div style={{ fontSize: "0.85rem", color: "var(--color-muted)", whiteSpace: "nowrap" }}>
          {checked} of {all.length}
        </div>
      </div>

      <div className="pl-toolbar no-print">
        <button className="btn btn-sm" type="button" onClick={() => setAll(true)}>
          Check all
        </button>
        <button className="btn btn-sm" type="button" onClick={() => setAll(false)}>
          Clear all
        </button>
        <button className="btn btn-sm btn-solid" type="button" onClick={() => window.print()}>
          Print the list
        </button>
      </div>

      <div className="pl-grid pl-grid-2">
        {categories.map((cat, ci) => (
          <section className="card" key={cat.category}>
            <div className="pl-card-head">
              <h3>{cat.category}</h3>
              <span className="pl-badge">{cat.items.length}</span>
            </div>
            {cat.items.map((item, ii) => {
              const id = `pk-${ci}-${ii}`;
              return (
                <label className="pl-check" htmlFor={id} key={item.key}>
                  <input
                    type="checkbox"
                    id={id}
                    checked={known && !!done[item.key]}
                    onChange={(e) => save({ ...done, [item.key]: e.target.checked })}
                  />
                  <span className="pl-check-text">
                    {item.text}
                    {item.owner ? <span className="pl-check-owner"> — {item.owner}</span> : null}
                  </span>
                </label>
              );
            })}
          </section>
        ))}
      </div>
    </>
  );
}
