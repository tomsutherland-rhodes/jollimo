import { loadEvent } from "@/lib/events";
import { ICONS, PRESETS, headerStyle, iconFor } from "@/lib/look";
import { PageTitle, Why } from "@/components/ui";
import { saveLook } from "../actions";
import { PhotoPicker } from "@/components/PhotoPicker";

export const dynamic = "force-dynamic";

// Change the look. Tap an emoji. Tap a header, or add a photo. Each tap saves and takes you home.

export default async function Look({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  const b = await loadEvent(id);
  const current = iconFor(b.event);
  const hs = headerStyle(b.event);
  const action = saveLook.bind(null, id);
  const focus = b.event.headerFocus ?? 50;

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow="The look" title="Pick one" />

      <div className="h-40 md:h-56 rounded-3xl shadow-card flex items-end p-5" style={{ background: hs.background }}>
        <span className="text-6xl md:text-7xl drop-shadow">{current}</span>
      </div>

      {hs.isPhoto ? (
        <form action={action} className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-muted">Adjust photo:</span>
          <button name="focus" value="0" type="submit" className={`btn btn-sm ${focus <= 10 ? "btn-solid" : ""}`}>Top</button>
          <button name="focus" value="25" type="submit" className={`btn btn-sm ${focus > 10 && focus <= 35 ? "btn-solid" : ""}`}>Up</button>
          <button name="focus" value="50" type="submit" className={`btn btn-sm ${focus > 35 && focus <= 65 ? "btn-solid" : ""}`}>Centre</button>
          <button name="focus" value="75" type="submit" className={`btn btn-sm ${focus > 65 && focus <= 90 ? "btn-solid" : ""}`}>Down</button>
          <button name="focus" value="100" type="submit" className={`btn btn-sm ${focus >= 90 ? "btn-solid" : ""}`}>Bottom</button>
        </form>
      ) : null}

      <section className="flex flex-col gap-3">
        <span className="eyebrow">Icon</span>
        <form action={action} className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-2">
          {ICONS.map((ic) => (
            <button key={ic} name="icon" value={ic} type="submit" className={`aspect-square text-3xl md:text-4xl flex items-center justify-center rounded-2xl border transition-all hover:bg-shade hover:scale-105 cursor-pointer ${ic === current ? "border-accent bg-accent-soft" : "border-rule"}`} aria-label={`Use ${ic}`} disabled={b.readOnly}>
              {ic}
            </button>
          ))}
        </form>
      </section>

      <section className="flex flex-col gap-3">
        <span className="eyebrow">Header</span>
        <form action={action} className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {PRESETS.map((p) => (
            <button key={p.key} name="preset" value={p.key} type="submit" className={`h-20 flex items-end p-2 text-xs font-semibold text-white/90 border-2 ${(b.event.header ?? "") === `preset:${p.key}` ? "border-accent" : "border-transparent"}`} style={{ background: p.css }} disabled={b.readOnly}>
              {p.name}
            </button>
          ))}
        </form>
        {!b.readOnly ? (
          <form action={action} className="flex flex-wrap items-center gap-3 pt-2">
            <PhotoPicker label="Or add a photo" />
            <Why label="What happens to the photo">It is shrunk to fit across the top of the page, so a big phone photo is fine. Use the adjust buttons above to move the crop up or down. Pick a ready-made header to take the photo off again.</Why>
          </form>
        ) : null}
        {err === "big" ? <p className="text-late">That photo is too big. Anything under 25 MB is fine.</p> : null}
      </section>
    </div>
  );
}
