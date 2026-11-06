import { CAPABILITIES, type AppState, type Capability, type EventMember, type EventRole, type JollimoEvent } from "./types";

export const ALL_CAPABILITIES: Capability[] = CAPABILITIES.map((capability) => capability.id);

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
