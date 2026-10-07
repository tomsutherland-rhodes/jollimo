"use client";

// Expand all, collapse all, print.
//
// The prototype toggled a class on every .day in the document and let CSS do the rest, and this
// does the same to .pl-day. It is the only script on the itinerary page, and the page is complete
// without it — a reader with JavaScript off gets every day expanded, which is the honest default.

function setAll(collapsed: boolean) {
  document.querySelectorAll<HTMLElement>(".pl-day").forEach((el) => {
    el.classList.toggle("is-collapsed", collapsed);
  });
}

export function DayControls({ perPersonLabel }: { perPersonLabel: string }) {
  return (
    <div className="pl-toolbar no-print">
      <button className="btn btn-sm" type="button" onClick={() => setAll(false)}>
        Expand all
      </button>
      <button className="btn btn-sm" type="button" onClick={() => setAll(true)}>
        Collapse all
      </button>
      <button className="btn btn-sm btn-solid" type="button" onClick={() => window.print()}>
        Print / save as PDF
      </button>
      <span style={{ fontSize: "0.85rem", color: "var(--color-muted)", marginLeft: "auto" }}>{perPersonLabel}</span>
    </div>
  );
}
