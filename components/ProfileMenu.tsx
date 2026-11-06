"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, LogIn, LogOut, RotateCcw } from "lucide-react";
import { useApp } from "@/lib/store";
import { Avatar } from "./Avatar";
import { useToast } from "./ToastProvider";

export function ProfileMenu() {
  const { state, currentProfile, switchProfile, resetDemo, mode, signOut } = useApp();
  const { notify } = useToast();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function choose(profileId: string, name: string) {
    switchProfile(profileId);
    setOpen(false);
    notify(`Viewing the workspace as ${name}.`);
  }

  function reset() {
    if (!window.confirm("Reset the demo workspace? All local changes will be replaced with the seed data.")) return;
    resetDemo();
    setOpen(false);
    notify("Demo workspace reset.");
  }

  return (
    <div className="profile-wrap" ref={wrapRef}>
      <button
        type="button"
        className="profile-button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <Avatar profile={currentProfile} />
        <span className="sr-only">Profile menu</span>
        <span className="name">{currentProfile.name}</span>
        <ChevronDown className="icon" style={{ width: 13, height: 13 }} />
      </button>
      {open ? (
        <div className="profile-menu" role="menu" aria-label={mode === "cloud" ? "Account menu" : "Switch profile"}>
          <div className="profile-menu-head">
            <strong>{mode === "cloud" ? "Signed in" : "Viewing as"}</strong>
            <p>{mode === "cloud" ? "Your account is connected to the shared workspace." : "Switch profiles to see the same plan through another organiser’s permissions."}</p>
          </div>
          {mode === "cloud" ? (
            <>
              <div className="profile-option is-current">
                <Avatar profile={currentProfile} />
                <span className="profile-copy">
                  <strong>{currentProfile.name}</strong>
                  <span>{currentProfile.email}</span>
                </span>
                <Check className="icon" style={{ width: 14, height: 14 }} />
              </div>
              <hr />
              <button type="button" className="menu-action" onClick={() => { setOpen(false); void signOut(); }}>
                <LogOut className="icon" /> Sign out
              </button>
            </>
          ) : state.profiles.map((profile) => {
            const eventCount = state.members.filter((member) => member.profileId === profile.id).length;
            const current = profile.id === currentProfile.id;
            return (
              <button
                key={profile.id}
                type="button"
                role="menuitemradio"
                aria-checked={current}
                className={`profile-option${current ? " is-current" : ""}`}
                onClick={() => choose(profile.id, profile.name)}
              >
                <Avatar profile={profile} />
                <span className="profile-copy">
                  <strong>{profile.name}</strong>
                  <span>{profile.email} · {eventCount} {eventCount === 1 ? "plan" : "plans"}</span>
                </span>
                {current ? <Check className="icon" style={{ width: 14, height: 14 }} /> : null}
              </button>
            );
          })}
          {mode === "local" ? (
            <>
              <hr />
              {/* THE DEMO NEEDS A WAY BACK.
                  Somebody who pressed "look around" and later signed up — or whose session quietly expired —
                  lands here and finds their own plans replaced by demo strangers, with nothing to click that
                  says "your account is over there". This is that door. */}
              <Link className="menu-action" href="/signin" onClick={() => setOpen(false)} style={{ textDecoration: "none" }}>
                <LogIn className="icon" /> Sign in to your account
              </Link>
              <button type="button" className="menu-action" onClick={reset}>
                <RotateCcw className="icon" /> Reset demo workspace
              </button>
              <p style={{ fontSize: 8.5, lineHeight: 1.5, color: "var(--muted)", padding: "5px 9px 3px" }}>
                Local demo · data stays in this browser. Signing in opens your own plans instead.
              </p>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
