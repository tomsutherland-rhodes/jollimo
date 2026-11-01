export const CAPABILITIES = [
  { id: "view_event", label: "View event", description: "See the event, people and responsibilities." },
  { id: "edit_event", label: "Edit event details", description: "Title, dates, location and description." },
  { id: "manage_people", label: "Manage people", description: "Invite, remove and reassign organisers." },
  { id: "manage_roles", label: "Manage roles", description: "Create and change role capabilities." },
  { id: "manage_responsibilities", label: "Manage responsibilities", description: "Create and assign work for anyone." },
  { id: "update_own", label: "Update own work", description: "Move a responsibility assigned to them." },
  { id: "comment", label: "Comment", description: "Discuss the event and responsibilities." },
  { id: "export_event", label: "Export event", description: "Download the plan as JSON." },
  { id: "delete_event", label: "Delete event", description: "Owner only. Cannot be delegated." },
] as const;

export type Capability = (typeof CAPABILITIES)[number]["id"];
export type DateMode = "single" | "range";
export type EventStatus = "active" | "archived";
export type ResponsibilityStatus = "open" | "doing" | "done" | "blocked";
export type MemberStatus = "active" | "invited";

export interface Profile {
  id: string;
  name: string;
  email: string;
  initials: string;
  color: string;
  ink: string;
  timezone: string;
}

export interface EventRole {
  id: string;
  eventId: string;
  name: string;
  description: string;
  color: string;
  capabilities: Capability[];
  isOwner: boolean;
  createdAt: string;
}

export interface EventMember {
  id: string;
  eventId: string;
  profileId: string;
  roleIds: string[];
  primaryRoleId: string;
  status: MemberStatus;
  joinedAt: string;
}

export interface JollimoEvent {
  id: string;
  ownerId: string;
  title: string;
  summary: string;
  location: string;
  dateMode: DateMode;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  timezone: string;
  accent: string;
  status: EventStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Invitation {
  id: string;
  eventId: string;
  email: string;
  roleId: string;
  invitedBy: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface Responsibility {
  id: string;
  eventId: string;
  title: string;
  notes: string;
  assigneeMemberId: string;
  dueDate: string;
  status: ResponsibilityStatus;
  sortOrder: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ActivityKind = "event" | "people" | "role" | "responsibility";

export interface Activity {
  id: string;
  eventId: string;
  actorId: string;
  message: string;
  kind: ActivityKind;
  createdAt: string;
}

export interface AppState {
  version: 1;
  currentProfileId: string;
  profiles: Profile[];
  events: JollimoEvent[];
  roles: EventRole[];
  members: EventMember[];
  responsibilities: Responsibility[];
  invitations: Invitation[];
  activities: Activity[];
}

export const RESPONSIBILITY_LABELS: Record<ResponsibilityStatus, string> = {
  open: "Open",
  doing: "In progress",
  done: "Done",
  blocked: "Blocked",
};

export const ACCENTS = ["#4F5F32", "#C08A3E", "#A94F33", "#7D8F5B", "#8A6A4B", "#2E3920"] as const;
export const ROLE_COLORS = ["#4F5F32", "#7D8F5B", "#C08A3E", "#A94F33", "#B47B5A", "#697A4A", "#2E3920", "#8A6A4B"] as const;
