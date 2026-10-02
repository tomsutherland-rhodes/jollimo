import Link from "next/link";

// The stamp. Jollimo in a green pill. One component, three sizes, used everywhere the name appears.
export function Logo({ size = "md", href = "/", tone = "ink" }: { size?: "sm" | "md" | "lg"; href?: string | null; tone?: "green" | "ink" | "paper" }) {
  const dims = { sm: "h-8 px-3.5 text-[1.05rem]", md: "h-10 px-4 text-[1.3rem]", lg: "h-14 px-6 text-[1.9rem]" }[size];
  const colours = { green: "bg-accent text-paper", ink: "bg-ink text-paper", paper: "bg-paper text-accent border border-accent/30" }[tone];
  const mark = (
    <span className={`inline-flex items-center justify-center rounded-full font-display leading-none select-none ${dims} ${colours}`} style={{ fontFamily: "var(--font-display)", fontVariationSettings: '"opsz" 72', letterSpacing: "-0.03em", fontWeight: 400, paddingBottom: "0.1em" }} aria-label="Jollimo">
      Jollimo
    </span>
  );
  return href ? <Link href={href} className="no-underline inline-flex" aria-label="Jollimo home">{mark}</Link> : mark;
}
