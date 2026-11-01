import type { Profile } from "@/lib/types";

export function Avatar({ profile, size = "md", className = "" }: { profile: Profile; size?: "sm" | "md" | "lg"; className?: string }) {
  const sizeClass = size === "sm" ? "avatar-sm" : size === "lg" ? "avatar-lg" : "";
  return (
    <span
      className={`avatar ${sizeClass} ${className}`.trim()}
      style={{ "--avatar": profile.color, "--avatar-ink": profile.ink } as React.CSSProperties}
      aria-hidden="true"
    >
      {profile.initials}
    </span>
  );
}

export function AvatarStack({ profiles, max = 4, label }: { profiles: Profile[]; max?: number; label?: string }) {
  const shown = profiles.slice(0, max);
  const extra = profiles.length - shown.length;
  return (
    <div className="avatar-row">
      {shown.map((profile) => <Avatar key={profile.id} profile={profile} size="sm" />)}
      {extra > 0 ? <span className="avatar avatar-sm avatar-more" aria-hidden="true">+{extra}</span> : null}
      {label ? <span className="avatar-stack-label">{label}</span> : null}
    </div>
  );
}
