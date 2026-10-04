"use client";

import { useState } from "react";

// A banner image you can click and drag to adjust the vertical crop.
// Only used when a photo is set — presets render as a plain div.

export function DraggableBanner({ eventId, headerUrl, currentFocus, icon }: { eventId: string; headerUrl: string; currentFocus: number; icon: string }) {
  const [focus, setFocus] = useState(currentFocus);
  const [dragging, setDragging] = useState(false);
  const [startY, setStartY] = useState(0);
  const [startFocus, setStartFocus] = useState(0);
  const [saving, setSaving] = useState(false);

  function beginDrag(y: number) {
    setDragging(true);
    setStartY(y);
    setStartFocus(focus);
  }

  function doDrag(y: number) {
    if (!dragging) return;
    const delta = (startY - y) / 3;
    setFocus(Math.min(100, Math.max(0, Math.round(startFocus + delta))));
  }

  async function endDrag() {
    if (!dragging || saving) return;
    setDragging(false);
    setSaving(true);
    try {
      await fetch("/api/header-focus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, focus }),
      });
    } catch { /* ignore */ }
    setSaving(false);
  }

  const bgPos = `center ${focus}%`;

  return (
    <div
      className="relative h-28 md:h-44 -mt-2 rounded-3xl overflow-hidden shadow-card select-none"
      style={{ background: `url("${headerUrl}") ${bgPos} / cover no-repeat` }}
      onMouseDown={(e) => beginDrag(e.clientY)}
      onMouseMove={(e) => { if (dragging) doDrag(e.clientY); }}
      onMouseUp={() => { if (dragging) endDrag(); }}
      onMouseLeave={() => { if (dragging) endDrag(); }}
      onTouchStart={(e) => beginDrag(e.touches[0].clientY)}
      onTouchMove={(e) => { if (dragging) doDrag(e.touches[0].clientY); }}
      onTouchEnd={() => { if (dragging) endDrag(); }}
    >
      <a href={`/e/${eventId}/look`} className="absolute inset-0 no-underline group" aria-label="Change the look">
        <span className="absolute left-5 bottom-4 text-5xl md:text-6xl drop-shadow">{icon}</span>
      </a>
      {dragging ? (
        <div className="absolute inset-x-0 bottom-2 flex justify-center">
          <span className="text-xs font-semibold text-white bg-black/60 px-2 py-0.5 rounded-full">{focus}%</span>
        </div>
      ) : (
        <div className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
          <span className="text-[10px] text-muted px-1 py-0.5 whitespace-nowrap">Drag photo</span>
        </div>
      )}
    </div>
  );
}