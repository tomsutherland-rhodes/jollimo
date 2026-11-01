import type { EventRole } from "@/lib/types";

export function RolePill({ role, large = false }: { role: EventRole; large?: boolean }) {
  return (
    <span className={`role-pill${large ? " role-pill-lg" : ""}`}>
      <span className="role-dot" style={{ "--dot": role.color } as React.CSSProperties} />
      {role.name}
    </span>
  );
}
