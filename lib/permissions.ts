import { CAPABILITIES, type AppState, type Capability, type EventMember, type EventRole, type JollimoEvent } from "./types";

export const ALL_CAPABILITIES: Capability[] = CAPABILITIES.map((capability) => capability.id);

/** What an owner gets when a plan is created, and what a co-organiser is trusted with by default. */
export const BUDGET_CAPABILITY: Capability = "manage_budget";

/**
 * Find a plan by its id OR its address.
 *
 * Both must work, for ever: the slug is what people paste, and the uuid is what is already inside every link
 * sent before slugs existed — and inside every link an API might return. Resolving both in one place means no
 * caller has to know which it holds.
 */
export function getEvent(state: AppState, ref: string): JollimoEvent | undefined {
  return state.events.find((event) => event.id === ref) ?? state.events.find((event) => event.slug === ref);
}

export function getMember(state: AppState, eventId: string, profileId: string): EventMember | undefined {
  return state.members.find((member) => member.eventId === eventId && member.profileId === profileId);
}

export function getMemberById(state: AppState, memberId: string): EventMember | undefined {
  return state.members.find((member) => member.id === memberId);
}

export function getRoles(state: AppState, eventId: string): EventRole[] {
  return state.roles.filter((role) => role.eventId === eventId);
}

export function getRole(state: AppState, roleId: string): EventRole | undefined {
  return state.roles.find((role) => role.id === roleId);
}

export function getMemberRoles(state: AppState, member: EventMember): EventRole[] {
  return member.roleIds.map((id) => getRole(state, id)).filter((role): role is EventRole => Boolean(role));
}

export function getPrimaryRole(state: AppState, member: EventMember): EventRole | undefined {
  return getRole(state, member.primaryRoleId) ?? getMemberRoles(state, member)[0];
}

export function getEventMembers(state: AppState, eventId: string): EventMember[] {
  return state.members.filter((member) => member.eventId === eventId);
}

export function getOwnerMember(state: AppState, event: JollimoEvent): EventMember | undefined {
  return state.members.find((member) => member.eventId === event.id && member.profileId === event.ownerId);
}

export function getCapabilities(state: AppState, eventId: string, profileId: string): Set<Capability> {
  const event = getEvent(state, eventId);
  if (!event) return new Set();
  if (event.ownerId === profileId) return new Set(ALL_CAPABILITIES);
  const member = getMember(state, eventId, profileId);
  if (!member || member.status !== "active") return new Set();
  const caps = new Set<Capability>();
  getMemberRoles(state, member).forEach((role) => role.capabilities.forEach((capability) => caps.add(capability)));
  return caps;
}

export function hasCapability(state: AppState, eventId: string, profileId: string, capability: Capability): boolean {
  return getCapabilities(state, eventId, profileId).has(capability);
}

export function canUpdateResponsibility(
  state: AppState,
  eventId: string,
  profileId: string,
  assigneeMemberId: string,
): boolean {
  const caps = getCapabilities(state, eventId, profileId);
  if (caps.has("manage_responsibilities")) return true;
  if (!caps.has("update_own")) return false;
  const member = getMember(state, eventId, profileId);
  return Boolean(member && member.id === assigneeMemberId);
}

export function canComment(state: AppState, eventId: string, profileId: string): boolean {
  return hasCapability(state, eventId, profileId, "comment");
}

export function eventOpenResponsibilities(state: AppState, eventId: string) {
  return state.responsibilities.filter(
    (responsibility) => responsibility.eventId === eventId && responsibility.status !== "done",
  );
}

export function memberOpenResponsibilities(state: AppState, memberId: string) {
  return state.responsibilities.filter(
    (responsibility) => responsibility.assigneeMemberId === memberId && responsibility.status !== "done",
  );
}

/**
 * WHO CAN DO THIS, IN WORDS.
 *
 * Thirty-four controls in this app sit behind a capability check, and when the check fails the control simply
 * disappears — which reads as a broken page rather than a restricted one. The person is left inventing reasons.
 *
 * This answers the only question worth answering at that moment: who should I ask? It names the people who hold the
 * capability, as people, rather than naming the capability back at them.
 */
export function whoCan(state: AppState, eventId: string, capability: Capability): string {
  const event = getEvent(state, eventId);
  if (!event) return "somebody with access";
  const owner = state.profiles.find((profile) => profile.id === event.ownerId);
  const roleIds = new Set(
    state.roles
      .filter((role) => role.eventId === eventId && role.capabilities.includes(capability))
      .map((role) => role.id),
  );
  const names = state.members
    .filter((member) => member.eventId === eventId && member.status === "active")
    .filter((member) => member.profileId !== event.ownerId)
    .filter((member) => member.roleIds.some((roleId) => roleIds.has(roleId)))
    .map((member) => state.profiles.find((profile) => profile.id === member.profileId)?.name)
    .filter((name): name is string => Boolean(name));

  const ownerName = owner ? owner.name : "the owner";
  if (!names.length) return `${ownerName} (the owner)`;
  const listed = names.slice(0, 2).join(" or ");
  return names.length > 2 ? `${ownerName}, ${listed}, or ${names.length - 2} others` : `${ownerName} or ${listed}`;
}