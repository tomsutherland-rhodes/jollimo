"use client";

import type { ReactNode } from "react";

// AN ACTION YOU CANNOT TAKE, SHOWN HONESTLY.
//
// The app used to hide controls the viewer lacked permission for. That produced the worst screen in the product: a
// guest list reading "Nobody yet. Add the first name" with no way to add anybody and no explanation — which reads
// as broken, not as restricted.
//
// The control is now always rendered. When it is not allowed it is disabled and carries the reason in its title,
// and the sentence itself lives once as a footnote at the foot of the card (see WhyLine) rather than as a paragraph
// wedged beside the button, which is where it started and which looked like a layout accident.
export function GuardedAction({
  allowed,
  why,
  onClick,
  children,
  className = "btn btn-primary btn-sm",
  title,
}: {
  allowed: boolean;
  /** The sentence used for the tooltip and by the footnote below. */
  why: string;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      className={className}
      onClick={allowed ? onClick : undefined}
      disabled={!allowed}
      aria-disabled={!allowed}
      title={allowed ? title : why}
    >
      {children}
    </button>
  );
}

/** The footnote that explains why the action above it is not available. One per card, at the foot. */
export function WhyLine({ show, children }: { show: boolean; children: ReactNode }) {
  if (!show) return null;
  return <p className="why-line">{children}</p>;
}
