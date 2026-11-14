import type { SupabaseClient, User } from "@supabase/supabase-js";
import type {
  Activity,
  AppState,
  Capability,
  Cost,
  CostCategory,
  CostStatus,
  Settlement,
  EventMember,
  EventRole,
  Invitation,
  InviteLink,
  JollimoEvent,
  Profile,
  Responsibility,
  ResponsibilityStatus,
  Task,
  TaskStatus,
  Guest,
  GuestStatus,
  DateOption,
  DateVote,
  DateAnswer,
} from "./types";
import type { EventInput, ResponsibilityInput, RoleInput, TaskInput } from "./store";

export type Action = { ok: true; id?: string; invited?: boolean; message?: string; link?: string } | { ok: false; error: string };

function fail(error: unknown, fallback = "Something went wrong."): Action {
  if (error && typeof error === "object" && "message" in error) {
    return { ok: false, error: String((error as { message: unknown }).message) };
  }
  return { ok: false, error: fallback };
}

function compactTime(value: string | null): string {
  return value ? value.slice(0, 5) : "";
}

export async function loadCloudState(supabase: SupabaseClient, user: User): Promise<AppState> {
  const [eventsRes, rolesRes, capsRes, membersRes, memberRolesRes, responsibilitiesRes, tasksRes, guestsRes, dateOptionsRes, dateVotesRes, inviteLinksRes, costsRes, costSharesRes, settlementsRes, invitationsRes, activitiesRes, profilesRes] = await Promise.all([
    supabase.from("events").select("*").order("start_date", { ascending: true }),
    supabase.from("roles").select("*"),
    supabase.from("role_capabilities").select("role_id, capability"),
    supabase.from("event_members").select("*"),
    supabase.from("member_roles").select("member_id, role_id"),
    supabase.from("responsibilities").select("*"),
    supabase.from("tasks").select("*").order("starts_at", { ascending: true }),
    supabase.from("guests").select("*").order("created_at", { ascending: true }),
    supabase.from("date_options").select("*").order("starts_on", { ascending: true }),
    supabase.from("date_votes").select("*"),
    supabase.from("invite_links").select("*").order("created_at", { ascending: false }),
    supabase.from("costs").select("*").order("sort_order", { ascending: true }),
    supabase.from("cost_shares").select("*"),
    supabase.from("settlements").select("*").order("settled_at", { ascending: false }),
    supabase.from("invitations").select("*").order("created_at", { ascending: false }),
    supabase.from("activities").select("*").order("created_at", { ascending: false }),
    supabase.from("profiles").select("*"),
  ]);

  const firstError = [eventsRes.error, rolesRes.error, capsRes.error, membersRes.error, memberRolesRes.error, responsibilitiesRes.error, guestsRes.error, dateOptionsRes.error, dateVotesRes.error, inviteLinksRes.error, costsRes.error, costSharesRes.error, settlementsRes.error, invitationsRes.error, activitiesRes.error, profilesRes.error].find(Boolean);
  if (firstError) throw new Error(firstError.message);

  const capabilitiesByRole = new Map<string, Capability[]>();
  for (const cap of capsRes.data ?? []) {
    const list = capabilitiesByRole.get(cap.role_id) ?? [];
    list.push(cap.capability as Capability);
    capabilitiesByRole.set(cap.role_id, list);
  }

  const roleIdsByMember = new Map<string, string[]>();
  for (const link of memberRolesRes.data ?? []) {
    const list = roleIdsByMember.get(link.member_id) ?? [];
    list.push(link.role_id);
    roleIdsByMember.set(link.member_id, list);
  }

  const profiles: Profile[] = (profilesRes.data ?? []).map((profile) => ({
    id: profile.id,
    name: profile.name,
    email: profile.email,
    initials: profile.initials || "??",
    color: profile.color || "#E4EAD8",
    ink: profile.ink || "#3B4727",
    timezone: profile.timezone || "Europe/London",
  }));
  if (!profiles.some((profile) => profile.id === user.id)) {
    profiles.push({
      id: user.id,
      name: user.user_metadata?.full_name || user.email?.split("@")[0] || "Organiser",
      email: user.email || "",
      initials: "ME",
      color: "#E4EAD8",
      ink: "#3B4727",
      timezone: "Europe/London",
    });
  }

  const events: JollimoEvent[] = (eventsRes.data ?? []).map((event) => ({
    id: event.id,
    ownerId: event.owner_id,
    title: event.title,
    slug: event.slug ?? "",
    summary: event.summary ?? "",
    location: event.location ?? "",
    dateMode: event.date_mode,
    startDate: event.start_date,
    endDate: event.end_date ?? event.start_date,
    startTime: compactTime(event.start_time),
    endTime: compactTime(event.end_time),
    allDay: event.all_day,
    timezone: event.timezone,
    accent: event.accent || "#4F5F32",
    status: event.status,
    publicRead: Boolean(event.public_read),
    collectingDates: Boolean(event.collecting_dates),
    createdAt: event.created_at,
    updatedAt: event.updated_at,
  }));

  const roles: EventRole[] = (rolesRes.data ?? []).map((role) => ({
    id: role.id,
    eventId: role.event_id,
    name: role.name,
    description: role.description ?? "",
    color: role.color || "#4F5F32",
    capabilities: capabilitiesByRole.get(role.id) ?? [],
    isOwner: role.is_owner,
    createdAt: role.created_at,
  }));

  const members: EventMember[] = (membersRes.data ?? []).map((member) => ({
    id: member.id,
    eventId: member.event_id,
    profileId: member.profile_id,
    roleIds: roleIdsByMember.get(member.id) ?? [member.primary_role_id],
    primaryRoleId: member.primary_role_id,
    status: member.status,
    joinedAt: member.joined_at,
  }));

  const responsibilities: Responsibility[] = (responsibilitiesRes.data ?? []).map((item) => ({
    id: item.id,
    eventId: item.event_id,
    title: item.title,
    notes: item.notes ?? "",
    assigneeMemberId: item.assignee_member_id,
    dueDate: item.due_date ?? "",
    dueOffsetDays: item.due_offset_days ?? null,
    status: item.status as ResponsibilityStatus,
    sortOrder: item.sort_order ?? 0,
    createdBy: item.created_by,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
  }));

  const tasks: Task[] = (tasksRes.data ?? []).map((row) => ({
    id: row.id,
    eventId: row.event_id,
    responsibilityId: row.responsibility_id,
    ownerMemberId: row.owner_member_id,
    title: row.title,
    notes: row.notes ?? "",
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    kind: row.kind ?? "plan",
    status: row.status as TaskStatus,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

const guests: Guest[] = (guestsRes.data ?? []).map((row) => ({
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    email: row.email ?? "",
    status: row.status as GuestStatus,
    partySize: row.party_size,
    token: row.token,
    dietary: row.dietary ?? "",
    notes: row.notes ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

const dateOptions: DateOption[] = (dateOptionsRes.data ?? []).map((row) => ({
    id: row.id,
    eventId: row.event_id,
    startsOn: row.starts_on,
    endsOn: row.ends_on ?? row.starts_on,
    note: row.note ?? "",
    createdAt: row.created_at,
  }));

  const dateVotes: DateVote[] = (dateVotesRes.data ?? []).map((row) => ({
    id: row.id,
    optionId: row.option_id,
    voter: row.voter,
    name: row.name,
    answer: row.answer as DateAnswer,
    createdAt: row.created_at,
  }));

const inviteLinks: InviteLink[] = (inviteLinksRes.data ?? []).map((row) => ({
    id: row.id,
    eventId: row.event_id,
    roleId: row.role_id,
    token: row.token,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
  }));

  const sharesByCost = new Map<string, string[]>();
  for (const row of costSharesRes.data ?? []) {
    sharesByCost.set(row.cost_id, [...(sharesByCost.get(row.cost_id) ?? []), row.member_id]);
  }

  const costs: Cost[] = (costsRes.data ?? []).map((row) => ({
    id: row.id,
    eventId: row.event_id,
    title: row.title,
    category: row.category,
    amountPence: Number(row.amount_pence),
    status: row.status,
    paidByMemberId: row.paid_by_member_id,
    shareMemberIds: sharesByCost.get(row.id) ?? [],
    notes: row.notes ?? "",
    sortOrder: row.sort_order ?? 0,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const settlements: Settlement[] = (settlementsRes.data ?? []).map((row) => ({
    id: row.id,
    eventId: row.event_id,
    fromMemberId: row.from_member_id,
    toMemberId: row.to_member_id,
    amountPence: Number(row.amount_pence),
    note: row.note ?? "",
    settledAt: row.settled_at,
    createdBy: row.created_by,
    createdAt: row.created_at,
  }));

  const invitations: Invitation[] = (invitationsRes.data ?? []).map((invitation) => ({
    id: invitation.id,
    eventId: invitation.event_id,
    email: invitation.email,
    roleId: invitation.role_id,
    invitedBy: invitation.invited_by,
    expiresAt: invitation.expires_at,
    acceptedAt: invitation.accepted_at,
    revokedAt: invitation.revoked_at,
    createdAt: invitation.created_at,
  }));

  const activities: Activity[] = (activitiesRes.data ?? []).map((activity) => ({
    id: activity.id,
    eventId: activity.event_id,
    actorId: activity.actor_id,
    message: activity.message,
    kind: activity.kind,
    createdAt: activity.created_at,
  }));

  return {
    version: 1,
    currentProfileId: user.id,
    profiles,
    events,
    roles,
    members,
    responsibilities,
    tasks,
    guests,
    dateOptions,
    dateVotes,
    inviteLinks,
    costs,
    settlements,
    invitations,
    activities,
  };
}

async function logActivity(supabase: SupabaseClient, eventId: string, actorId: string, message: string, kind: Activity["kind"]) {
  await supabase.from("activities").insert({ event_id: eventId, actor_id: actorId, message, kind });
}

export async function cloudCreateEvent(supabase: SupabaseClient, user: User, input: EventInput): Promise<Action> {
  const { data, error } = await supabase.from("events").insert({
    owner_id: user.id,
    title: input.title.trim(),
    summary: input.summary.trim(),
    location: input.location.trim(),
    date_mode: input.dateMode,
    start_date: input.startDate,
    end_date: input.dateMode === "range" ? input.endDate : null,
    start_time: input.allDay ? null : input.startTime,
    end_time: input.allDay ? null : input.endTime,
    all_day: input.allDay,
    timezone: input.timezone,
    accent: input.accent,
    status: "active",
  }).select("id").single();
  if (error) return fail(error);
  await logActivity(supabase, data.id, user.id, "created the event", "event");
  return { ok: true, id: data.id };
}

export async function cloudUpdateEvent(supabase: SupabaseClient, user: User, eventId: string, input: EventInput): Promise<Action> {
  const { error } = await supabase.from("events").update({
    title: input.title.trim(),
    summary: input.summary.trim(),
    location: input.location.trim(),
    date_mode: input.dateMode,
    start_date: input.startDate,
    end_date: input.dateMode === "range" ? input.endDate : null,
    start_time: input.allDay ? null : input.startTime,
    end_time: input.allDay ? null : input.endTime,
    all_day: input.allDay,
    timezone: input.timezone,
    accent: input.accent,
  }).eq("id", eventId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, "updated the event details", "event");
  return { ok: true };
}

export async function cloudSetEventStatus(supabase: SupabaseClient, user: User, eventId: string, status: "active" | "archived"): Promise<Action> {
  const { error } = await supabase.from("events").update({ status }).eq("id", eventId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, status === "archived" ? "archived the event" : "restored the event", "event");
  return { ok: true };
}

export async function cloudDeleteEvent(supabase: SupabaseClient, user: User, eventId: string): Promise<Action> {
  const { error } = await supabase.from("events").delete().eq("id", eventId);
  if (error) return fail(error);
  return { ok: true };
}

export async function cloudInviteMember(
  eventId: string,
  input: { name: string; email: string; roleId: string },
): Promise<Action> {
  const response = await fetch("/api/invitations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventId, email: input.email, name: input.name, roleId: input.roleId }),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    ok?: boolean;
    emailed?: boolean;
    link?: string;
    emailError?: string;
    error?: string;
  };
  if (!response.ok) {
    return { ok: false, error: payload.error || `Could not create the invitation (${response.status}).` };
  }
  // The invitation exists whatever the postman did. Say which happened, and say where the link is when the email
  // did not go — the person who wanted to invite somebody can still get it to them.
  if (payload.emailed === false) {
    return {
      ok: true,
      invited: false,
      link: payload.link,
      message: `Invitation created, but the email failed: ${payload.emailError ?? "unknown reason"}.`,
    };
  }
  return { ok: true, invited: true, message: "Invitation sent." };
}

export async function cloudRevokeInvitation(supabase: SupabaseClient, user: User, invitationId: string, eventId: string): Promise<Action> {
  const { error } = await supabase.from("invitations").update({ revoked_at: new Date().toISOString() }).eq("id", invitationId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, "revoked an invitation", "people");
  return { ok: true };
}

export async function cloudRemoveMember(supabase: SupabaseClient, user: User, memberId: string, eventId: string): Promise<Action> {
  const { data: actor } = await supabase
    .from("event_members")
    .select("id")
    .eq("event_id", eventId)
    .eq("profile_id", user.id)
    .maybeSingle();
  if (!actor) return { ok: false, error: "You are not an organiser on this event." };
  if (actor.id === memberId) return { ok: false, error: "You cannot remove yourself from the event." };

  const { data: tasks, error: taskError } = await supabase
    .from("responsibilities")
    .select("id,status")
    .eq("assignee_member_id", memberId);
  if (taskError) return fail(taskError);
  const open = (tasks ?? []).filter((task) => task.status !== "done");
  if (open.length) {
    return { ok: false, error: `Reassign ${open.length} open ${open.length === 1 ? "responsibility" : "responsibilities"} first.` };
  }
  if (tasks?.length) {
    const { error: reassignError } = await supabase
      .from("responsibilities")
      .update({ assignee_member_id: actor.id })
      .eq("assignee_member_id", memberId);
    if (reassignError) return fail(reassignError);
  }

  const { error } = await supabase.from("event_members").delete().eq("id", memberId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, "removed an organiser", "people");
  return { ok: true };
}

export async function cloudUpdateMemberRoles(
  supabase: SupabaseClient,
  user: User,
  memberId: string,
  eventId: string,
  roleIds: string[],
  primaryRoleId: string,
): Promise<Action> {
  const { error: deleteError } = await supabase.from("member_roles").delete().eq("member_id", memberId);
  if (deleteError) return fail(deleteError);
  const { error: insertError } = await supabase.from("member_roles").insert(roleIds.map((roleId) => ({ member_id: memberId, role_id: roleId })));
  if (insertError) return fail(insertError);
  const { error } = await supabase.from("event_members").update({ primary_role_id: primaryRoleId }).eq("id", memberId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, "updated role access", "people");
  return { ok: true };
}

export async function cloudTransferOwnership(supabase: SupabaseClient, user: User, eventId: string, memberId: string): Promise<Action> {
  const { error } = await supabase.rpc("transfer_event_ownership", { p_event: eventId, p_member: memberId });
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, "transferred ownership", "people");
  return { ok: true };
}

export async function cloudCreateRole(supabase: SupabaseClient, user: User, eventId: string, input: RoleInput): Promise<Action> {
  const { data, error } = await supabase.from("roles").insert({
    event_id: eventId,
    name: input.name.trim().slice(0, 40),
    description: input.description.trim().slice(0, 160),
    color: input.color,
    is_owner: false,
  }).select("id").single();
  if (error) return fail(error);
  const caps = input.capabilities.filter((capability) => capability !== "delete_event");
  const { error: capError } = caps.length
    ? await supabase.from("role_capabilities").insert(caps.map((capability) => ({ role_id: data.id, capability })))
    : { error: null };
  if (capError) {
    await supabase.from("roles").delete().eq("id", data.id);
    return fail(capError);
  }
  await logActivity(supabase, eventId, user.id, `created the ${input.name.trim()} role`, "role");
  return { ok: true };
}

export async function cloudUpdateRole(supabase: SupabaseClient, user: User, roleId: string, eventId: string, isOwner: boolean, input: RoleInput): Promise<Action> {
  const { error } = await supabase.from("roles").update({
    name: input.name.trim().slice(0, 40),
    description: input.description.trim().slice(0, 160),
    color: input.color,
  }).eq("id", roleId);
  if (error) return fail(error);
  if (!isOwner) {
    const { error: deleteError } = await supabase.from("role_capabilities").delete().eq("role_id", roleId);
    if (deleteError) return fail(deleteError);
    const caps = input.capabilities.filter((capability) => capability !== "delete_event");
    const { error: capError } = caps.length
      ? await supabase.from("role_capabilities").insert(caps.map((capability) => ({ role_id: roleId, capability })))
      : { error: null };
    if (capError) return fail(capError);
  }
  await logActivity(supabase, eventId, user.id, `updated the ${input.name.trim()} role`, "role");
  return { ok: true };
}

export async function cloudDeleteRole(supabase: SupabaseClient, user: User, roleId: string, eventId: string): Promise<Action> {
  const { count, error: countError } = await supabase
    .from("member_roles")
    .select("member_id", { count: "exact", head: true })
    .eq("role_id", roleId);
  if (countError) return fail(countError);
  if ((count ?? 0) > 0) return { ok: false, error: "Reassign this role before deleting it." };
  const { error } = await supabase.from("roles").delete().eq("id", roleId);
  if (error) {
    // The trigger's message is already a sentence; it just needs to say what to do instead.
    if (/owner role cannot be deleted/i.test(error.message)) {
      return {
        ok: false,
        error: "The Owner role cannot be removed. Ownership moves by making somebody else the owner, from their row in People.",
      };
    }
    return fail(error);
  }
  await logActivity(supabase, eventId, user.id, "deleted a role", "role");
  return { ok: true };
}

export async function cloudCreateResponsibility(supabase: SupabaseClient, user: User, eventId: string, input: ResponsibilityInput): Promise<Action> {
  const { error } = await supabase.from("responsibilities").insert({
    event_id: eventId,
    title: input.title.trim().slice(0, 120),
    notes: input.notes.trim().slice(0, 2000),
    assignee_member_id: input.assigneeMemberId,
    due_date: input.dueOffsetDays != null ? null : (input.dueDate || null),
    due_offset_days: input.dueOffsetDays ?? null,
    status: input.status,
    created_by: user.id,
  });
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, `added “${input.title.trim()}”`, "responsibility");
  return { ok: true };
}

export async function cloudUpdateResponsibility(supabase: SupabaseClient, user: User, responsibilityId: string, eventId: string, input: ResponsibilityInput): Promise<Action> {
  const { error } = await supabase.from("responsibilities").update({
    title: input.title.trim().slice(0, 120),
    notes: input.notes.trim().slice(0, 2000),
    assignee_member_id: input.assigneeMemberId,
    due_date: input.dueOffsetDays != null ? null : (input.dueDate || null),
    due_offset_days: input.dueOffsetDays ?? null,
    status: input.status,
  }).eq("id", responsibilityId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, `updated “${input.title.trim()}”`, "responsibility");
  return { ok: true };
}

export async function cloudDeleteResponsibility(supabase: SupabaseClient, user: User, responsibilityId: string, eventId: string): Promise<Action> {
  const { error } = await supabase.from("responsibilities").delete().eq("id", responsibilityId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, "deleted a responsibility", "responsibility");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Tasks — time spent, as opposed to the work owed in responsibilities.
// ---------------------------------------------------------------------------

export async function cloudCreateTask(
  supabase: SupabaseClient,
  user: User,
  eventId: string,
  input: TaskInput,
): Promise<Action> {
  const title = input.title.trim().slice(0, 120);
  const { data, error } = await supabase
    .from("tasks")
    .insert({
      event_id: eventId,
      responsibility_id: input.responsibilityId || null,
      owner_member_id: input.ownerMemberId,
      title,
      notes: input.notes.trim().slice(0, 2000),
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      kind: input.kind || "plan",
      status: input.status,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, `put “${title}” in the day`, "responsibility");
  return { ok: true, id: data?.id };
}

export async function cloudUpdateTask(
  supabase: SupabaseClient,
  user: User,
  taskId: string,
  eventId: string,
  input: TaskInput,
): Promise<Action> {
  const title = input.title.trim().slice(0, 120);
  const { error } = await supabase
    .from("tasks")
    .update({
      responsibility_id: input.responsibilityId || null,
      owner_member_id: input.ownerMemberId,
      title,
      notes: input.notes.trim().slice(0, 2000),
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      kind: input.kind || "plan",
      status: input.status,
    })
    .eq("id", taskId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, `changed “${title}”`, "responsibility");
  return { ok: true, id: taskId };
}

export async function cloudDeleteTask(
  supabase: SupabaseClient,
  user: User,
  taskId: string,
  eventId: string,
): Promise<Action> {
  const { error } = await supabase.from("tasks").delete().eq("id", taskId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, "took something out of the day", "responsibility");
  return { ok: true };
}

/**
 * Change a plan's address.
 *
 * Deliberate only: the slug is assigned from the title once and never follows a rename, because a link somebody
 * sent yesterday must not quietly point at nothing. A taken address is the ordinary case of two plans wanting the
 * same word, so it gets a sentence rather than a raw unique violation.
 */
export async function cloudUpdateEventSlug(
  supabase: SupabaseClient,
  user: User,
  eventId: string,
  slug: string,
): Promise<Action> {
  const { error } = await supabase.from("events").update({ slug }).eq("id", eventId);
  if (error) {
    if (error.code === "23505") return { ok: false, error: "That address is already used by another plan. Try a different one." };
    if (error.code === "23514") return { ok: false, error: "An address can only use letters, numbers and hyphens." };
    return fail(error);
  }
  await logActivity(supabase, eventId, user.id, `changed the address to /e/${slug}`, "event");
  return { ok: true };
}

/** Mark a plan viewable by anybody with the link, or stop that. */
export async function cloudSetEventPublic(
  supabase: SupabaseClient,
  user: User,
  eventId: string,
  publicRead: boolean,
): Promise<Action> {
  const { error } = await supabase.from("events").update({ public_read: publicRead }).eq("id", eventId);
  if (error) return fail(error);
  await logActivity(
    supabase,
    eventId,
    user.id,
    publicRead ? "made the plan viewable by link" : "stopped sharing the plan by link",
    "event",
  );
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Guests — the people the plan is for, who never sign in.
// ---------------------------------------------------------------------------

export interface GuestInput {
  name: string;
  email?: string;
  status: GuestStatus;
  partySize: number;
  dietary?: string;
  notes?: string;
}

export async function cloudCreateGuest(
  supabase: SupabaseClient,
  user: User,
  eventId: string,
  input: GuestInput,
): Promise<Action> {
  const { data, error } = await supabase
    .from("guests")
    .insert({
      event_id: eventId,
      name: input.name.trim(),
      email: input.email?.trim() || null,
      status: input.status,
      party_size: input.partySize,
      dietary: input.dietary?.trim() || null,
      notes: input.notes?.trim() || null,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, `added ${input.name.trim()} to the guest list`, "people");
  return { ok: true, id: data.id };
}

export async function cloudUpdateGuest(
  supabase: SupabaseClient,
  user: User,
  guestId: string,
  eventId: string,
  input: Partial<GuestInput>,
): Promise<Action> {
  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.email !== undefined) patch.email = input.email.trim() || null;
  if (input.status !== undefined) patch.status = input.status;
  if (input.partySize !== undefined) patch.party_size = input.partySize;
  if (input.dietary !== undefined) patch.dietary = input.dietary.trim() || null;
  if (input.notes !== undefined) patch.notes = input.notes.trim() || null;
  const { error } = await supabase.from("guests").update(patch).eq("id", guestId);
  if (error) return fail(error);
  if (input.status) {
    await logActivity(supabase, eventId, user.id, `marked a guest as ${input.status}`, "people");
  }
  return { ok: true };
}

export async function cloudDeleteGuest(
  supabase: SupabaseClient,
  user: User,
  guestId: string,
  eventId: string,
): Promise<Action> {
  const { error } = await supabase.from("guests").delete().eq("id", guestId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, "removed a guest", "people");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Finding the date.
// ---------------------------------------------------------------------------

/** Open or close the availability poll. Closing it keeps the answers. */
export async function cloudSetCollectingDates(
  supabase: SupabaseClient,
  user: User,
  eventId: string,
  collecting: boolean,
): Promise<Action> {
  const { error } = await supabase.from("events").update({ collecting_dates: collecting }).eq("id", eventId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, collecting ? "opened the date poll" : "closed the date poll", "event");
  return { ok: true };
}

export async function cloudCreateDateOption(
  supabase: SupabaseClient,
  user: User,
  eventId: string,
  startsOn: string,
  endsOn: string,
  note: string,
): Promise<Action> {
  const { data, error } = await supabase
    .from("date_options")
    .insert({ event_id: eventId, starts_on: startsOn, ends_on: endsOn || null, note: note.trim() || null, created_by: user.id })
    .select("id")
    .single();
  if (error) return fail(error);
  return { ok: true, id: data.id };
}

export async function cloudDeleteDateOption(supabase: SupabaseClient, user: User, optionId: string, eventId: string): Promise<Action> {
  const { error } = await supabase.from("date_options").delete().eq("id", optionId);
  if (error) return fail(error);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// The budget.
// ---------------------------------------------------------------------------

export async function cloudCreateCost(
  supabase: SupabaseClient,
  user: User,
  eventId: string,
  input: { title: string; category: CostCategory; amountPence: number; status: CostStatus; paidByMemberId: string | null; shareMemberIds: string[]; notes: string },
): Promise<Action> {
  const { data, error } = await supabase
    .from("costs")
    .insert({
      event_id: eventId,
      title: input.title.trim().slice(0, 120),
      category: input.category,
      amount_pence: Math.round(input.amountPence),
      status: input.status,
      paid_by_member_id: input.status === "paid" ? input.paidByMemberId : null,
      notes: input.notes.trim().slice(0, 1000),
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error) return fail(error);
  if (input.shareMemberIds.length) {
    const { error: shareError } = await supabase
      .from("cost_shares")
      .insert(input.shareMemberIds.map((memberId) => ({ cost_id: data.id, member_id: memberId })));
    if (shareError) return fail(shareError);
  }
  await logActivity(supabase, eventId, user.id, `added “${input.title.trim()}” to the budget`, "budget");
  return { ok: true, id: data.id };
}

export async function cloudUpdateCost(
  supabase: SupabaseClient,
  user: User,
  costId: string,
  eventId: string,
  input: { title: string; category: CostCategory; amountPence: number; status: CostStatus; paidByMemberId: string | null; shareMemberIds: string[]; notes: string },
): Promise<Action> {
  const { error } = await supabase
    .from("costs")
    .update({
      title: input.title.trim().slice(0, 120),
      category: input.category,
      amount_pence: Math.round(input.amountPence),
      status: input.status,
      paid_by_member_id: input.status === "paid" ? input.paidByMemberId : null,
      notes: input.notes.trim().slice(0, 1000),
      updated_at: new Date().toISOString(),
    })
    .eq("id", costId);
  if (error) return fail(error);
  // Replace the participants wholesale: an edit to "who this is for" is a new answer, not a patch of the old one.
  const { error: clearError } = await supabase.from("cost_shares").delete().eq("cost_id", costId);
  if (clearError) return fail(clearError);
  if (input.shareMemberIds.length) {
    const { error: shareError } = await supabase
      .from("cost_shares")
      .insert(input.shareMemberIds.map((memberId) => ({ cost_id: costId, member_id: memberId })));
    if (shareError) return fail(shareError);
  }
  await logActivity(supabase, eventId, user.id, input.status === "paid" ? `marked “${input.title.trim()}” paid` : `changed “${input.title.trim()}”`, "budget");
  return { ok: true };
}

export async function cloudCreateSettlement(
  supabase: SupabaseClient,
  user: User,
  eventId: string,
  input: { fromMemberId: string; toMemberId: string; amountPence: number; note: string },
): Promise<Action> {
  const { data, error } = await supabase
    .from("settlements")
    .insert({
      event_id: eventId,
      from_member_id: input.fromMemberId,
      to_member_id: input.toMemberId,
      amount_pence: Math.round(input.amountPence),
      note: input.note,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, `recorded a payment of ${(input.amountPence / 100).toFixed(2)}`, "budget");
  return { ok: true, id: data.id };
}

export async function cloudDeleteSettlement(supabase: SupabaseClient, user: User, settlementId: string, eventId: string): Promise<Action> {
  const { error } = await supabase.from("settlements").delete().eq("id", settlementId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, "took back a recorded payment", "budget");
  return { ok: true };
}

export async function cloudDeleteCost(supabase: SupabaseClient, user: User, costId: string, eventId: string, title: string): Promise<Action> {
  const { error } = await supabase.from("costs").delete().eq("id", costId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, `removed “${title}” from the budget`, "budget");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Invite by link.
// ---------------------------------------------------------------------------

export async function cloudCreateInviteLink(
  supabase: SupabaseClient,
  user: User,
  eventId: string,
  roleId: string,
): Promise<Action> {
  const { data, error } = await supabase
    .from("invite_links")
    .insert({ event_id: eventId, role_id: roleId, created_by: user.id })
    .select("id, token")
    .single();
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, "made an invitation link", "people");
  return { ok: true, id: data.id, link: data.token };
}

export async function cloudRevokeInviteLink(supabase: SupabaseClient, user: User, linkId: string, eventId: string): Promise<Action> {
  const { error } = await supabase.from("invite_links").update({ revoked_at: new Date().toISOString() }).eq("id", linkId);
  if (error) return fail(error);
  await logActivity(supabase, eventId, user.id, "revoked an invitation link", "people");
  return { ok: true };
}

/**
 * Apply a template in one call.
 *
 * The client used to write a role, its capabilities and an activity row for every role, then a responsibility and an
 * activity for every job — thirty sequential requests, measured at 28 seconds, with the dialog frozen throughout. The
 * database does the same work in one round trip, and checks the same capabilities the policies would have.
 */
export async function cloudApplyTemplate(
  supabase: SupabaseClient,
  eventId: string,
  roles: { name: string; description: string; color: string; capabilities: string[] }[],
  jobs: { title: string; notes: string; offset: number }[],
): Promise<Action> {
  const { data, error } = await supabase.rpc("apply_plan_template", {
    p_event_id: eventId,
    p_roles: roles,
    p_jobs: jobs,
  });
  if (error) return fail(error);
  const payload = data as { ok?: boolean; error?: string; roles?: number; jobs?: number } | null;
  if (!payload?.ok) return { ok: false, error: payload?.error ?? "The template could not be applied." };
  return { ok: true };
}