// HOW AN EVENT IS ADDRESSED.
//
// The database gives every event a slug from its title (christmas, dipont-subject-panel-meeting), and keeps the
// uuid working forever so that links already sent are never broken. Everything in the app therefore addresses an
// event by slug when it has one, and by id when it does not (a demo event, or a row from before slugs existed).
//
// One helper, so that a change of address is a change in one place rather than six.

export interface Addressable {
  id: string;
  slug?: string | null;
}

/** The path for a plan: /e/christmas, or /e/<uuid> where there is no slug yet. */
export function eventHref(event: Addressable): string {
  return `/e/${event.slug || event.id}`;
}

/** The path plus a tab, for links that should land somewhere specific. */
export function eventTabHref(event: Addressable, tab: "day" | "" = ""): string {
  return tab ? `${eventHref(event)}?tab=${tab}` : eventHref(event);
}

/** What to show a person when inviting them to copy the address. */
export function eventAddress(event: Addressable, origin?: string): string {
  const base = origin ?? (typeof window !== "undefined" ? window.location.origin : "https://jollimo.com");
  return `${base}${eventHref(event)}`;
}

/**
 * The same rules the database applies, so the field in Settings can show what will be saved before it is saved.
 * Apostrophes are dropped rather than turned into hyphens: "Mum's 70th" should be mums-70th, not mum-s-70th.
 */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60)
    .replace(/-$/, "");
}
