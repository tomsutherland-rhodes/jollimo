"use client";

import { useEffect } from "react";

// Hold the page still across a save.
//
// Every write on the plan is a form post that ends in a redirect back to the plan, and that is not
// going to change: it is what makes the page work with the scripts off. What the redirect costs is the
// scroll position. It carries `#day-N`, so saving something halfway down a day puts you back at the top
// of that day; on a phone a day is most of a screen, and losing your place every time you change a
// price is the sort of thing that makes a tool feel like it is fighting you.
//
// THE HOLD LIVES OUTSIDE THE COMPONENT, and that is the whole trick. A redirect is a client-side
// navigation, so this component UNMOUNTS as the new page arrives — an effect that cancelled its own
// frame on the way out would stop holding at exactly the moment the new page scrolls itself to the top.
// The position and the loop are module state, which survives the remount; the component is only what
// attaches the listeners.
//
// It lets go the moment somebody touches the page: a wheel, a thumb, a scrollbar drag or a key means
// the person has decided where they want to be. The cap is the belt to that brace.
//
// A form that says `data-jump` is one that is meant to take you somewhere — "another day" lands on the
// day it has just made — and it is left alone.

/** How long a position may be held, at the outside. A wheel or a key ends it far sooner. */
const CAP_MS = 6000;

/** Where the page was, and until when it is being held there. */
let held = 0;
let until = 0;
let frame = 0;

function settle() {
  window.scrollTo(0, held);
  if (performance.now() < until) frame = requestAnimationFrame(settle);
  else until = 0;
}

function release() {
  until = 0;
  cancelAnimationFrame(frame);
}

export function KeepScroll() {
  useEffect(() => {
    const onsubmit = (event: Event) => {
      const form = event.target instanceof HTMLFormElement ? event.target : null;
      if (form?.hasAttribute("data-jump")) return;
      held = window.scrollY;
      until = performance.now() + CAP_MS;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(settle);
    };

    document.addEventListener("submit", onsubmit, true);
    document.addEventListener("wheel", release, { passive: true });
    document.addEventListener("touchstart", release, { passive: true });
    // A scrollbar drag sends no wheel and no key: the press is the only sign of a person.
    document.addEventListener("pointerdown", release);
    document.addEventListener("keydown", release);

    return () => {
      // The listeners go with this instance; the hold does not. See the note above.
      document.removeEventListener("submit", onsubmit, true);
      document.removeEventListener("wheel", release);
      document.removeEventListener("touchstart", release);
      document.removeEventListener("pointerdown", release);
      document.removeEventListener("keydown", release);
    };
  }, []);

  return null;
}
