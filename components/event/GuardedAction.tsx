"use client";

import type { ReactNode } from "react";

// AN ACTION YOU CANNOT TAKE, SHOWN HONESTLY.
//
// The app used to hide controls the viewer lacked permission for. That produced the worst screen in the product: a
// guest list reading "Nobody yet. Add the first name" with no way to add anybody and no explanation — which reads
// as broken, not as restricted.
//
// This renders the action anyway: disabled, with the reason underneath, naming who to ask. Nothing is hidden, so the
// shape of the product stays the same for everybody and the only variable is whether you can press it.
export function GuardedAction({
  allowed,
  why,
  onClick,
  children,
  className = "btn btn-primary btn-sm",
  title,
  hintStyle,
}: {
  allowed: boolean;
  /** The sentence shown when it is not allowed — "Only Maya Chen (the owner) can add guests." */
  why: string;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
  title?: string;
  hintStyle?: React.CSSProperties;
}) {
  if (allowed) {
    return (
      <button type="button" className={className} onClick={onClick} title={title}>
        {children}
      </button>
    );
  }
  return (
    <span className="guarded">
      <button type="button" className={className} disabled aria-disabled="true" title={why}>
        {children}
      </button>
      <span className="guarded-why" style={hintStyle}>{why}</span>
    </span>
  );
}
