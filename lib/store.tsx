"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ALL_CAPABILITIES,
  canUpdateResponsibility,
  getEvent,
  getMember,
  getOwnerMember,
  getRole,
  hasCapability,
  memberOpenResponsibilities,
} from "./permissions";
import { createSeedState } from "./seed";
import { slugify } from "./urls";
import { getTemplate } from "./templates";
import { getSupabaseBrowser } from "./supabase/client";
import {
  cloudCreateEvent,
  cloudCreateResponsibility,
  cloudCreateRole,
  cloudCreateTask,
  cloudDeleteEvent,
  cloudDeleteResponsibility,
  cloudDeleteRole,
  cloudCreateDateOption,
  cloudApplyTemplate,
  cloudCreateGuest,
  cloudCreateCost,
  cloudCreateSettlement,
  cloudDeleteSettlement,
  cloudDeleteCost,
  cloudUpdateCost,
  cloudCreateInviteLink,
  cloudDeleteDateOption,
  cloudDeleteGuest,
  cloudDeleteTask,
  cloudInviteMember,
  cloudRemoveMember,
  cloudRevokeInvitation,
  cloudRevokeInviteLink,
  cloudSetEventPublic,
  cloudSetEventStatus,
  cloudTransferOwnership,
  cloudUpdateEvent,
  cloudUpdateEventSlug,
  cloudSetCollectingDates,
  cloudUpdateGuest,
  cloudUpdateMemberRoles,
  cloudUpdateResponsibility,
  cloudUpdateRole,
  cloudUpdateTask,
  loadCloudState,
  type Action as CloudAction,
  type GuestInput,
} from "./cloud";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type {
  Activity,
  ActivityKind,
  AppState,
  Capability,
  DateMode,
  DateOption,
  EventMember,
  InviteLink,
  Cost,
  CostCategory,
  CostStatus,
  Settlement,
  EventRole,
  Guest,
  JollimoEvent,
  Profile,
  Responsibility,
  ResponsibilityStatus,
  Task,
  TaskStatus,
} from "./types";

const STORAGE_KEY = "jollimo.app.v1";

type Result = CloudAction;
type AuthState = "local" | "loading" | "unauthenticated" | "authenticated" | "error";

export interface EventInput {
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
}

export interface ResponsibilityInput {
  title: string;
  notes: string;
  assigneeMemberId: string;
  dueDate: string;
  /** Days relative to the plan's start; when set the due date is derived. */
  dueOffsetDays?: number | null;
  status: ResponsibilityStatus;
}

export interface TaskInput {
  title: string;
  notes: string;
  /** Never empty: the composer defaults it to the plan owner and lets the person choose otherwise. */
  ownerMemberId: string;
  /** The responsibility this time was set aside for, if it came from one. */
  responsibilityId: string;
  startsAt: string;
  endsAt: string;
  kind: string;
  status: TaskStatus;
}

/** The two rules a task must satisfy before anything else sees it. */
function checkTaskInput(input: TaskInput): string | null {
  if (!input.title.trim()) return "Give the task a name.";
  if (!input.ownerMemberId) return "Choose who is on it — no task is unowned.";
  const starts = Date.parse(input.startsAt);
  const ends = Date.parse(input.endsAt);
  if (Number.isNaN(starts) || Number.isNaN(ends)) return "Give the task a start and an end.";
  if (ends <= starts) return "The end has to come after the start.";
  return null;
}

export interface RoleInput {
  name: string;
  description: string;
  color: string;
  capabilities: Capability[];
}

interface AppContextValue {
  state: AppState;
  ready: boolean;
  mode: "local" | "cloud";
  authState: AuthState;
  authError: string;
  /** When the snapshot on screen was taken, if the workspace is being served from cache. */
  offlineSince: string | null;
  currentProfile: Profile;
  currentEvent: (eventId: string) => JollimoEvent | undefined;
  switchProfile: (profileId: string) => void;
  resetDemo: () => void;
  signOut: () => Promise<void>;
  createEvent: (input: EventInput, options?: { reload?: boolean }) => Promise<Result>;
  updateEvent: (eventId: string, input: EventInput) => Promise<Result>;
  updateEventSlug: (eventId: string, slug: string) => Promise<Result>;
setEventPublic: (eventId: string, publicRead: boolean) => Promise<Result>;
  createGuest: (eventId: string, input: GuestInput) => Promise<Result>;
  updateGuest: (guestId: string, patch: Partial<GuestInput>) => Promise<Result>;
deleteGuest: (guestId: string) => Promise<Result>;
  createDateOption: (eventId: string, startsOn: string, endsOn: string, note: string) => Promise<Result>;
  deleteDateOption: (optionId: string) => Promise<Result>;
  setCollectingDates: (eventId: string, collecting: boolean) => Promise<Result>;
  applyDateOption: (eventId: string, startsOn: string, endsOn: string) => Promise<Result>;
  applyTemplate: (eventId: string, templateId: string) => Promise<Result>;
  createInviteLink: (eventId: string, roleId: string) => Promise<Result>;
  createCost: (eventId: string, input: CostInput) => Promise<Result>;
  updateCost: (costId: string, input: CostInput) => Promise<Result>;
  deleteCost: (costId: string) => Promise<Result>;
  recordSettlement: (
    eventId: string,
    input: { fromMemberId: string; toMemberId: string; amountPence: number; note?: string },
  ) => Promise<Result>;
  deleteSettlement: (settlementId: string) => Promise<Result>;
  revokeInviteLink: (linkId: string) => Promise<Result>;
  archiveEvent: (eventId: string) => Promise<Result>;
  restoreEvent: (eventId: string) => Promise<Result>;
  deleteEvent: (eventId: string) => Promise<Result>;
  addMember: (eventId: string, input: { name: string; email: string; roleId: string }) => Promise<Result>;
  revokeInvitation: (invitationId: string, eventId: string) => Promise<Result>;
  removeMember: (memberId: string) => Promise<Result>;
  updateMemberRoles: (memberId: string, roleIds: string[], primaryRoleId: string) => Promise<Result>;
  transferOwnership: (eventId: string, memberId: string) => Promise<Result>;
  createRole: (eventId: string, input: RoleInput) => Promise<Result>;
  updateRole: (roleId: string, input: RoleInput) => Promise<Result>;
  deleteRole: (roleId: string) => Promise<Result>;
  createResponsibility: (eventId: string, input: ResponsibilityInput) => Promise<Result>;
  updateResponsibility: (responsibilityId: string, input: ResponsibilityInput) => Promise<Result>;
  deleteResponsibility: (responsibilityId: string) => Promise<Result>;
  createTask: (eventId: string, input: TaskInput) => Promise<Result>;
  updateTask: (taskId: string, input: TaskInput) => Promise<Result>;
  deleteTask: (taskId: string) => Promise<Result>;
  logActivity: (eventId: string, message: string, kind?: ActivityKind) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function uid(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * A cloud workspace is made of uuids. A demo workspace is made of readable ids ("mums", "m-53cc9303").
 *
 * The two must never be mistaken for each other: posting a demo id to Postgres produces
 * `invalid input syntax for type uuid`, which tells the person nothing and hides the actual fault. These
 * helpers let the store refuse that write with a sentence instead, and stop a half-loaded cloud workspace
 * from being edited as though it were real.
 */
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isCloudId(value: string | null | undefined): boolean {
  return typeof value === "string" && UUID_SHAPE.test(value);
}

/** True when every id in the loaded workspace looks like a row from Postgres rather than from the seed. */
function looksLikeCloud(state: AppState): boolean {
  return (
    state.events.every((event) => isCloudId(event.id)) &&
    state.members.every((member) => isCloudId(member.id)) &&
    state.roles.every((role) => isCloudId(role.id))
  );
}

/**
 * What the demo had last time, or the seed.
 *
 * The demo writes to this browser and is *supposed* to come back after a reload; without reading it back the
 * reset button was the only way to see the seed, and every refresh silently discarded somebody's clicking
 * about. Anything unreadable falls back to the seed rather than to an empty workspace.
 */
function readStoredState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw) as AppState;
    if (parsed?.version !== 1 || !Array.isArray(parsed.events) || !Array.isArray(parsed.members)) {
      return createSeedState();
    }
    return { ...parsed, tasks: parsed.tasks ?? [], invitations: parsed.invitations ?? [] };
  } catch {
    return createSeedState();
  }
}

/** The demo id that reached a cloud write, if any. */
function staleDemoId(ids: (string | null | undefined)[]): string | null {
  for (const id of ids) {
    if (id && !isCloudId(id)) return id;
  }
  return null;
}

function nowISO(): string {
  return new Date().toISOString();
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function initials(name: string): string {
  const bits = name.trim().split(/\s+/).filter(Boolean);
  if (!bits.length) return "??";
  if (bits.length === 1) return bits[0].slice(0, 2).toUpperCase();
  return `${bits[0][0]}${bits[bits.length - 1][0]}`.toUpperCase();
}

const PROFILE_COLORS = [
  ["#E4EAD8", "#3B4727"],
  ["#E9DFC9", "#5C4A25"],
  ["#DCE3CC", "#3B4727"],
  ["#F0E3D2", "#7A4A2F"],
  ["#E7EBDF", "#58623F"],
  ["#F1E8D5", "#6A5331"],
] as const;

function makeProfile(name: string, email: string): Profile {
  const index = Math.floor(Math.random() * PROFILE_COLORS.length);
  const [color, ink] = PROFILE_COLORS[index];
  return {
    id: uid("p"),
    name: name.trim(),
    email: email.trim().toLowerCase(),
    initials: initials(name),
    color,
    ink,
    timezone: "Europe/London",
  };
}

function addActivityTo(
  state: AppState,
  eventId: string,
  actorId: string,
  message: string,
  kind: ActivityKind,
): Activity[] {
  return [
    {
      id: uid("a"),
      eventId,
      actorId,
      message,
      kind,
      createdAt: nowISO(),
    },
    ...state.activities,
  ];
}

function assertCapability(state: AppState, eventId: string, capability: Capability): string | null {
  if (!hasCapability(state, eventId, state.currentProfileId, capability)) {
    return "You do not have permission to do that.";
  }
  return null;
}

function defaultRolesForEvent(eventId: string): EventRole[] {
  const stamp = nowISO();
  return [
    {
      id: uid(`r-${eventId}-owner`),
      eventId,
      name: "Owner",
      description: "Accountable for the event, access and billing.",
      color: "#3B4727",
      capabilities: ALL_CAPABILITIES,
      isOwner: true,
      createdAt: stamp,
    },
    {
      id: uid(`r-${eventId}-co`),
      eventId,
      name: "Co-organiser",
      description: "A trusted partner who can run the plan day to day.",
      color: "#4F5F32",
      capabilities: ["view_event", "edit_event", "manage_people", "manage_responsibilities", "comment", "export_event"],
      isOwner: false,
      createdAt: stamp,
    },
    {
      id: uid(`r-${eventId}-contributor`),
      eventId,
      name: "Contributor",
      description: "Someone with a lane. They act on their own work.",
      color: "#7D8F5B",
      capabilities: ["view_event", "update_own", "comment"],
      isOwner: false,
      createdAt: stamp,
    },
    {
      id: uid(`r-${eventId}-viewer`),
      eventId,
      name: "Viewer",
      description: "A trusted observer who needs the plan but not edit rights.",
      color: "#C08A3E",
      capabilities: ["view_event"],
      isOwner: false,
      createdAt: stamp,
    },
  ];
}

function validateEvent(input: EventInput): string | null {
  if (!input.title.trim()) return "Give the event a title.";
  if (!input.startDate) return "Choose a start date.";
  if (input.dateMode === "range") {
    if (!input.endDate) return "Choose an end date.";
    if (input.endDate < input.startDate) return "The end date must be on or after the start date.";
  }
  if (!input.allDay && input.dateMode === "single") {
    if (!input.startTime || !input.endTime) return "Add both times, or make the event all-day.";
    if (input.endTime <= input.startTime) return "The end time must be after the start time.";
  }
  return null;
}

// THE DEMO IS A DOOR, NOT A CONSOLATION PRIZE.
//
// With a cloud project connected, the app used to stop at a sign-in wall: no session, no workspace, and the
// seed data sitting in memory unread. Somebody deciding whether this is worth an account should be able to
// look at a real workspace first — and the owner of the product should be able to show it to a room without
// waiting for an email to arrive.
//
// So the demo is opt-in and repeatable: it runs the local store against the seed, touches no database, and
// keeps its plans in this browser. Signing in later still opens the real account; the demo data stays where
// it was.
export const DEMO_KEY = "jollimo:demo";

/**
 * THE LAST THING THIS DEVICE SAW.
 *
 * A snapshot of the workspace is written after every successful load. It is what makes the day readable at a venue with
 * no signal — and it is deliberately a copy, not a queue: nothing read from here is ever written back to the database, so
 * a stale snapshot can inform somebody but can never corrupt a plan.
 */
const SNAPSHOT_KEY = "jollimo:snapshot";

interface Snapshot {
  at: string;
  state: AppState;
}

function writeSnapshot(state: AppState) {
  try {
    window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({ at: new Date().toISOString(), state } satisfies Snapshot));
  } catch {
    // Storage full or disabled. Offline support is an enhancement; it must never break the app.
  }
}

export function readSnapshotAt(): string | null {
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Snapshot;
    return parsed.at ?? null;
  } catch {
    return null;
  }
}

function readSnapshot(): Snapshot | null {
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Snapshot;
    return parsed?.state ? parsed : null;
  } catch {
    return null;
  }
}

export interface CostInput {
  title: string;
  category: CostCategory;
  amountPence: number;
  status: CostStatus;
  paidByMemberId: string | null;
  /** Empty means everybody on the plan; a list means exactly those people. */
  shareMemberIds: string[];
  notes: string;
}

/** What the form must satisfy before the database is asked. The same rule the table enforces, said in a sentence. */
function checkCostInput(input: CostInput): string | null {
  if (!input.title.trim()) return "Give the cost a name.";
  if (input.title.trim().length > 120) return "That name is a bit long — 120 characters at most.";
  if (!Number.isFinite(input.amountPence) || input.amountPence < 0) return "The amount needs to be a number of pounds.";
  if (input.amountPence > 100_000_000) return "That is more than a million pounds; check the amount.";
  if (input.status === "paid" && !input.paidByMemberId) return "Say who paid it.";
  return null;
}

/** Leave the sign-in wall and open the demo workspace. Used by the landing page's second button. */
export function startDemo(): void {
  window.localStorage.setItem(DEMO_KEY, "1");
  window.location.assign("/");
}

/** Stop pretending, and let the cloud session take over again. */
export function endDemo(): void {
  window.localStorage.removeItem(DEMO_KEY);
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<"local" | "cloud">("local");
  const [authState, setAuthState] = useState<AuthState>("loading");
  const [authError, setAuthError] = useState("");
  const [offlineSince, setOfflineSince] = useState<string | null>(null);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const stateRef = useRef<AppState | null>(null);
  const mismatchRetry = useRef(false);
  const supabaseRef = useRef<SupabaseClient | null>(null);

  useEffect(() => {
    const client = getSupabaseBrowser();
    // Somebody who chose the demo keeps it across navigations - but a session always wins. An account is a
    // stronger statement of intent than a button pressed once, and the bug this fix is for was the demo badge
    // still showing after signing in, which reads as "my plans did not load".
    const wantsDemo = window.localStorage.getItem(DEMO_KEY) === "1";
    if (!client) {
      setMode("local");
      setAuthState("local");
      const restoredLocal = readStoredState();
      stateRef.current = restoredLocal;
      setState(restoredLocal);
      setReady(true);
      return;
    }

    const cloud = client;
    supabaseRef.current = cloud;
    setMode("cloud");
    let active = true;

    async function boot(user: User | null) {
      if (!active) return;
      if (!user) {
        if (wantsDemo) {
          // No session, and this browser asked to look around: the demo, quietly, in local mode.
          setMode("local");
          setAuthState("local");
          setCloudUser(null);
          const restoredDemo = readStoredState();
          stateRef.current = restoredDemo;
          setState(restoredDemo);
          setReady(true);
          return;
        }
        setCloudUser(null);
        const seed = createSeedState();
        stateRef.current = seed;
        setState(seed);
        setAuthState("unauthenticated");
        setReady(true);
        return;
      }
      // Signed in: the demo choice has done its job and must not come back on the next visit.
      window.localStorage.removeItem(DEMO_KEY);
      setMode("cloud");
      try {
        const next = await loadCloudState(cloud, user);
        if (!looksLikeCloud(next)) throw new Error("Your plans came back in the wrong shape. Reload to try again.");
        if (!active) return;
        stateRef.current = next;
        setState(next);
        writeSnapshot(next);
        setCloudUser(user);
        setAuthState("authenticated");
        setAuthError("");
        setReady(true);
      } catch (error) {
        if (!active) return;
        // No connection is not an error: it is a different, more useful state. Serve the last copy this device saw, and
        // say so in the interface, so nobody thinks they are looking at live data.
        const offline = typeof navigator !== "undefined" && navigator.onLine === false;
        const snapshot = offline ? readSnapshot() : null;
        if (snapshot) {
          stateRef.current = snapshot.state;
          setState(snapshot.state);
          setCloudUser(user);
          setAuthState("authenticated");
          setAuthError("");
          setOfflineSince(snapshot.at);
          setReady(true);
          return;
        }
        const seed = createSeedState();
        stateRef.current = seed;
        setState(seed);
        setAuthError(error instanceof Error ? error.message : "Could not load your cloud workspace.");
        setAuthState("error");
        setReady(true);
      }
    }

    void client.auth.getSession().then(({ data }) => boot(data.session?.user ?? null));
    const { data: subscription } = client.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION") return;
      void boot(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    stateRef.current = state;
    if (!ready || !state || mode !== "local") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage can be unavailable in private mode; the in-memory app still works.
    }
  }, [ready, state, mode]);

  useEffect(() => {
    if (mode !== "local") return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try {
        const parsed = JSON.parse(event.newValue) as AppState;
        if (parsed?.version === 1) setState({ ...parsed, invitations: parsed.invitations ?? [] });
      } catch {
        // Ignore malformed cross-tab writes.
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [mode]);

  const refreshCloud = useCallback(async () => {
    const client = supabaseRef.current;
    if (!client || !cloudUser) return;
    try {
      const next = await loadCloudState(client, cloudUser);
      if (!looksLikeCloud(next)) throw new Error("Your plans came back in the wrong shape. Reload to try again.");
      stateRef.current = next;
      setState(next);
      setAuthState("authenticated");
      setAuthError("");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Could not refresh the cloud workspace.");
      setAuthState("error");
    }
  }, [cloudUser]);

  // A MIXED WORKSPACE MUST NOT BE USABLE — AND MUST NOT BE ACCUSED TOO SOON.
  //
  // Twice a cloud write has gone out carrying a demo id — a modal opened while the demo was on screen and
  // submitted after the account arrived — and Postgres answered `invalid input syntax for type uuid`, which tells
  // the person nothing and hides the real fault. So a signed-in workspace holding demo rows is refused outright.
  //
  // Two things that guard got wrong at first, both found by somebody hitting them:
  //
  //   * it ran while signed OUT, where the store deliberately parks the demo seed behind the sign-in wall — so
  //     every signed-out visit became "we couldn't open your plans". The fault is a signed-in workspace.
  //   * it treated a *moment* as a state. When a session arrives, mode flips to cloud before the cloud rows have
  //     landed, so for one render the workspace looks mixed while the load is still in flight. The honest answer
  //     to that is to fetch again, not to accuse somebody's data — so the first mismatch reloads the workspace,
  //     and only a mismatch that survives the reload is an error worth showing.
  useEffect(() => {
    if (mode !== "cloud" || authState !== "authenticated" || !state) return;
    if (looksLikeCloud(state)) {
      mismatchRetry.current = false;
      return;
    }
    if (!mismatchRetry.current) {
      mismatchRetry.current = true;
      void refreshCloud();
      return;
    }
    setAuthError("This workspace was showing a demo, not your account. Reload to open your own plans.");
    setAuthState("error");
  }, [mode, authState, state, refreshCloud]);

  const set = useCallback((updater: (previous: AppState) => AppState) => {
    const previous = stateRef.current;
    if (!previous) return;
    const next = updater(previous);
    stateRef.current = next;
    setState(next);
  }, []);

  const switchProfile = useCallback((profileId: string) => {
    if (mode === "cloud") return;
    set((previous) => ({ ...previous, currentProfileId: profileId }));
  }, [set, mode]);

  const resetDemo = useCallback(() => {
    if (mode === "cloud") return;
    const next = clone(createSeedState());
    stateRef.current = next;
    setState(next);
  }, [mode]);

  const signOut = useCallback(async () => {
    await supabaseRef.current?.auth.signOut();
    setCloudUser(null);
    setAuthState("unauthenticated");
    window.location.href = "/signin";
  }, []);

  const createEvent = useCallback(async (input: EventInput, options?: { reload?: boolean }): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to create an event." };
      const remote = await cloudCreateEvent(client, cloudUser, input);
      if (!remote.ok) return remote;
      // A caller that is about to add a template reloads afterwards instead, so the whole workspace is fetched once.
      if (options?.reload !== false) await refreshCloud();
      return remote;
    }
    const eventId = uid("e");
    const stamp = nowISO();
    set((previous) => {
      // The demo names its plans the way the database does, collision suffix included: two plans called Christmas
      // become /e/christmas and /e/christmas-2, and no plan is ever left without an address.
      const base = slugify(input.title) || "plan";
      let slug = base;
      let suffix = 1;
      while (previous.events.some((item) => item.slug === slug)) {
        suffix += 1;
        slug = `${base.slice(0, 55)}-${suffix}`;
      }
      const roles = defaultRolesForEvent(eventId);
      const ownerRole = roles[0];
      const event: JollimoEvent = {
        id: eventId,
        slug,
        ownerId: previous.currentProfileId,
        title: input.title.trim(),
        summary: input.summary.trim(),
        location: input.location.trim(),
        dateMode: input.dateMode,
        startDate: input.startDate,
        endDate: input.dateMode === "range" ? input.endDate : input.startDate,
        startTime: input.allDay ? "" : input.startTime,
        endTime: input.allDay ? "" : input.endTime,
        allDay: input.allDay,
        timezone: input.timezone,
        accent: input.accent,
        status: "active",
        publicRead: false,
        collectingDates: false,
        createdAt: stamp,
        updatedAt: stamp,
      };
      const ownerMember: EventMember = {
        id: uid("m"),
        eventId,
        profileId: previous.currentProfileId,
        roleIds: [ownerRole.id],
        primaryRoleId: ownerRole.id,
        status: "active",
        joinedAt: stamp,
      };
      return {
        ...previous,
        events: [event, ...previous.events],
        roles: [...previous.roles, ...roles],
        members: [...previous.members, ownerMember],
        activities: addActivityTo(previous, eventId, previous.currentProfileId, "created the event", "event"),
      };
    });
    return { ok: true, id: eventId };
  }, [set, mode, cloudUser, refreshCloud]);

  const updateEvent = useCallback(async (eventId: string, input: EventInput): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to edit this event." };
      const remote = await cloudUpdateEvent(client, cloudUser, eventId, input);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "edit_event");
      const validation = validateEvent(input);
      if (error || validation) {
        result = { ok: false, error: error ?? validation ?? "Could not save the event." };
        return previous;
      }
      return {
        ...previous,
        events: previous.events.map((event) =>
          event.id === eventId
            ? {
                ...event,
                title: input.title.trim(),
                summary: input.summary.trim(),
                location: input.location.trim(),
                dateMode: input.dateMode,
                startDate: input.startDate,
                endDate: input.dateMode === "range" ? input.endDate : input.startDate,
                startTime: input.allDay ? "" : input.startTime,
                endTime: input.allDay ? "" : input.endTime,
                allDay: input.allDay,
                timezone: input.timezone,
                accent: input.accent,
                updatedAt: nowISO(),
              }
            : event,
        ),
        activities: addActivityTo(previous, eventId, previous.currentProfileId, "updated the event details", "event"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const archiveEvent = useCallback(async (eventId: string): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to archive this event." };
      const remote = await cloudSetEventStatus(client, cloudUser, eventId, "archived");
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "edit_event");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      return {
        ...previous,
        events: previous.events.map((event) => event.id === eventId ? { ...event, status: "archived", updatedAt: nowISO() } : event),
        activities: addActivityTo(previous, eventId, previous.currentProfileId, "archived the event", "event"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const restoreEvent = useCallback(async (eventId: string): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to restore this event." };
      const remote = await cloudSetEventStatus(client, cloudUser, eventId, "active");
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "edit_event");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      return {
        ...previous,
        events: previous.events.map((event) => event.id === eventId ? { ...event, status: "active", updatedAt: nowISO() } : event),
        activities: addActivityTo(previous, eventId, previous.currentProfileId, "restored the event", "event"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const deleteEvent = useCallback(async (eventId: string): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to delete this event." };
      const remote = await cloudDeleteEvent(client, cloudUser, eventId);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const event = getEvent(previous, eventId);
      if (!event || event.ownerId !== previous.currentProfileId) {
        result = { ok: false, error: "Only the owner can delete this event." };
        return previous;
      }
      return {
        ...previous,
        events: previous.events.filter((item) => item.id !== eventId),
        roles: previous.roles.filter((role) => role.eventId !== eventId),
        members: previous.members.filter((member) => member.eventId !== eventId),
        responsibilities: previous.responsibilities.filter((item) => item.eventId !== eventId),
        activities: previous.activities.filter((activity) => activity.eventId !== eventId),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const addMember = useCallback(async (eventId: string, input: { name: string; email: string; roleId: string }): Promise<Result> => {
    if (mode === "cloud") {
      if (!cloudUser) return { ok: false, error: "Sign in to invite an organiser." };
      const remote = await cloudInviteMember(eventId, input);
      if (remote.ok) await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "manage_people");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      const eventMembers = previous.members.filter((member) => member.eventId === eventId);
      if (eventMembers.length >= 10) {
        result = { ok: false, error: "This event has reached its 10-organiser limit." };
        return previous;
      }
      const email = input.email.trim().toLowerCase();
      if (!email || !email.includes("@")) {
        result = { ok: false, error: "Enter a valid email address." };
        return previous;
      }
      if (!input.name.trim()) {
        result = { ok: false, error: "Add a name for this organiser." };
        return previous;
      }
      let profile = previous.profiles.find((item) => item.email.toLowerCase() === email);
      if (profile && eventMembers.some((member) => member.profileId === profile?.id)) {
        result = { ok: false, error: "That person is already an organiser on this event." };
        return previous;
      }
      if (!profile) profile = makeProfile(input.name, email);
      const role = previous.roles.find((item) => item.id === input.roleId && item.eventId === eventId);
      if (!role) {
        result = { ok: false, error: "Choose a role for this organiser." };
        return previous;
      }
      const newMember: EventMember = {
        id: uid("m"),
        eventId,
        profileId: profile.id,
        roleIds: [role.id],
        primaryRoleId: role.id,
        status: "active",
        joinedAt: nowISO(),
      };
      const next = {
        ...previous,
        profiles: previous.profiles.some((item) => item.id === profile?.id) ? previous.profiles : [...previous.profiles, profile],
        members: [...previous.members, newMember],
      };
      return {
        ...next,
        activities: addActivityTo(next, eventId, previous.currentProfileId, `invited ${profile.name} as ${role.name}`, "people"),
      };
    });
    return result;
  }, [set]);

  const revokeInvitation = useCallback(async (invitationId: string, eventId: string): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to revoke an invitation." };
      const remote = await cloudRevokeInvitation(client, cloudUser, invitationId, eventId);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    const invitation = stateRef.current?.invitations.find((item) => item.id === invitationId);
    if (!invitation) return { ok: false, error: "Invitation not found." };
    set((previous) => ({
      ...previous,
      invitations: previous.invitations.map((item) => item.id === invitationId ? { ...item, revokedAt: nowISO() } : item),
    }));
    return { ok: true };
  }, [set, mode, cloudUser, refreshCloud]);

  const removeMember = useCallback(async (memberId: string): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to remove an organiser." };
      if (staleDemoId([memberId])) {
        void refreshCloud();
        return { ok: false, error: "That organiser came from a demo workspace, not your account. Reloading your plans — try again in a moment." };
      }
      const target = stateRef.current?.members.find((member) => member.id === memberId);
      if (!target) return { ok: false, error: "That organiser no longer exists." };
      const remote = await cloudRemoveMember(client, cloudUser, memberId, target.eventId);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const member = previous.members.find((item) => item.id === memberId);
      if (!member) {
        result = { ok: false, error: "That organiser no longer exists." };
        return previous;
      }
      const error = assertCapability(previous, member.eventId, "manage_people");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      const event = getEvent(previous, member.eventId);
      if (!event) return previous;
      if (event.ownerId === member.profileId) {
        result = { ok: false, error: "Transfer ownership before removing the owner." };
        return previous;
      }
      const open = memberOpenResponsibilities(previous, memberId);
      if (open.length) {
        result = { ok: false, error: `Reassign ${open.length} open ${open.length === 1 ? "responsibility" : "responsibilities"} first.` };
        return previous;
      }
      const profile = previous.profiles.find((item) => item.id === member.profileId);
      const next = {
        ...previous,
        members: previous.members.filter((item) => item.id !== memberId),
      };
      return {
        ...next,
        activities: addActivityTo(next, member.eventId, previous.currentProfileId, `removed ${profile?.name ?? "an organiser"}`, "people"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const updateMemberRoles = useCallback(async (memberId: string, roleIds: string[], primaryRoleId: string): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to change roles." };
      const stale = staleDemoId([memberId, ...roleIds, primaryRoleId]);
      if (stale) {
        // A demo id reached a cloud write: the workspace on screen is not the one the account has. Say so,
        // reload the real one, and let them press Save again rather than leaking a Postgres uuid error.
        void refreshCloud();
        return { ok: false, error: "That organiser came from a demo workspace, not your account. Reloading your plans — try again in a moment." };
      }
      const target = stateRef.current?.members.find((member) => member.id === memberId);
      if (!target) return { ok: false, error: "That organiser no longer exists." };
      const remote = await cloudUpdateMemberRoles(client, cloudUser, memberId, target.eventId, roleIds, primaryRoleId);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const member = previous.members.find((item) => item.id === memberId);
      if (!member) {
        result = { ok: false, error: "That organiser no longer exists." };
        return previous;
      }
      const error = assertCapability(previous, member.eventId, "manage_people");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      const unique = [...new Set(roleIds)].filter((id) => previous.roles.some((role) => role.id === id && role.eventId === member.eventId));
      if (!unique.length) {
        result = { ok: false, error: "An organiser needs at least one role." };
        return previous;
      }
      const primary = unique.includes(primaryRoleId) ? primaryRoleId : unique[0];
      const event = getEvent(previous, member.eventId);
      const ownerRole = previous.roles.find((role) => role.eventId === member.eventId && role.isOwner);
      if (event && ownerRole) {
        if (event.ownerId === member.profileId && !unique.includes(ownerRole.id)) {
          result = { ok: false, error: "The owner must keep the Owner role." };
          return previous;
        }
        if (event.ownerId !== member.profileId && unique.includes(ownerRole.id)) {
          result = { ok: false, error: "Transfer ownership instead of assigning the Owner role." };
          return previous;
        }
      }
      const next = {
        ...previous,
        members: previous.members.map((item) =>
          item.id === memberId ? { ...item, roleIds: unique, primaryRoleId: primary } : item,
        ),
      };
      return {
        ...next,
        activities: addActivityTo(next, member.eventId, previous.currentProfileId, "updated role access", "people"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const transferOwnership = useCallback(async (eventId: string, memberId: string): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to transfer ownership." };
      const remote = await cloudTransferOwnership(client, cloudUser, eventId, memberId);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const event = getEvent(previous, eventId);
      if (!event) {
        result = { ok: false, error: "Event not found." };
        return previous;
      }
      if (event.ownerId !== previous.currentProfileId) {
        result = { ok: false, error: "Only the current owner can transfer ownership." };
        return previous;
      }
      const target = previous.members.find((item) => item.id === memberId && item.eventId === eventId);
      const ownerRole = previous.roles.find((role) => role.eventId === eventId && role.isOwner);
      const oldOwner = previous.members.find((item) => item.eventId === eventId && item.profileId === event.ownerId);
      if (!target || !ownerRole || !oldOwner) {
        result = { ok: false, error: "That organiser cannot become owner." };
        return previous;
      }
      if (target.profileId === event.ownerId) {
        result = { ok: false, error: "They are already the owner." };
        return previous;
      }
      let roles = previous.roles;
      let coRole = roles.find((role) => role.eventId === eventId && !role.isOwner && role.name === "Co-organiser");
      if (!coRole) {
        coRole = {
          id: uid(`r-${eventId}-co`),
          eventId,
          name: "Co-organiser",
          description: "A trusted partner who can run the plan day to day.",
          color: "#4F5F32",
          capabilities: ["view_event", "edit_event", "manage_people", "manage_responsibilities", "comment", "export_event"],
          isOwner: false,
          createdAt: nowISO(),
        };
        roles = [...roles, coRole];
      }
      const nextMembers = previous.members.map((member) => {
        if (member.id === target.id) {
          return { ...member, roleIds: [...new Set([...member.roleIds, ownerRole.id])], primaryRoleId: ownerRole.id };
        }
        if (member.id === oldOwner.id) {
          const remaining = member.roleIds.filter((id) => id !== ownerRole.id);
          const withCo = remaining.length ? remaining : [coRole.id];
          return { ...member, roleIds: withCo, primaryRoleId: withCo[0] };
        }
        return member.roleIds.includes(ownerRole.id)
          ? { ...member, roleIds: member.roleIds.filter((id) => id !== ownerRole.id) }
          : member;
      });
      const next = {
        ...previous,
        roles,
        members: nextMembers,
        events: previous.events.map((item) => item.id === eventId ? { ...item, ownerId: target.profileId, updatedAt: nowISO() } : item),
      };
      const targetProfile = previous.profiles.find((profile) => profile.id === target.profileId);
      return {
        ...next,
        activities: addActivityTo(next, eventId, previous.currentProfileId, `made ${targetProfile?.name ?? "an organiser"} the owner`, "people"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const createRole = useCallback(async (eventId: string, input: RoleInput): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to create a role." };
      const remote = await cloudCreateRole(client, cloudUser, eventId, input);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "manage_roles");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      if (previous.roles.filter((role) => role.eventId === eventId).length >= 20) {
        result = { ok: false, error: "This event has reached its 20-role limit." };
        return previous;
      }
      if (!input.name.trim()) {
        result = { ok: false, error: "Give the role a name." };
        return previous;
      }
      const newRole: EventRole = {
        id: uid(`r-${eventId}`),
        eventId,
        name: input.name.trim().slice(0, 40),
        description: input.description.trim().slice(0, 160),
        color: input.color,
        capabilities: [...new Set(input.capabilities.filter((capability) => capability !== "delete_event"))],
        isOwner: false,
        createdAt: nowISO(),
      };
      const next = { ...previous, roles: [...previous.roles, newRole] };
      return {
        ...next,
        activities: addActivityTo(next, eventId, previous.currentProfileId, `created the ${newRole.name} role`, "role"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const updateRole = useCallback(async (roleId: string, input: RoleInput): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to update this role." };
      const role = stateRef.current?.roles.find((item) => item.id === roleId);
      if (!role) return { ok: false, error: "Role not found." };
      const remote = await cloudUpdateRole(client, cloudUser, roleId, role.eventId, role.isOwner, input);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const role = previous.roles.find((item) => item.id === roleId);
      if (!role) {
        result = { ok: false, error: "Role not found." };
        return previous;
      }
      const error = assertCapability(previous, role.eventId, "manage_roles");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      if (!input.name.trim()) {
        result = { ok: false, error: "Give the role a name." };
        return previous;
      }
      const next = {
        ...previous,
        roles: previous.roles.map((item) =>
          item.id === roleId
            ? {
                ...item,
                name: input.name.trim().slice(0, 40),
                description: input.description.trim().slice(0, 160),
                color: input.color,
                capabilities: item.isOwner
                  ? ALL_CAPABILITIES
                  : [...new Set(input.capabilities.filter((capability) => capability !== "delete_event"))],
              }
            : item,
        ),
      };
      return {
        ...next,
        activities: addActivityTo(next, role.eventId, previous.currentProfileId, `updated the ${input.name.trim()} role`, "role"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const deleteRole = useCallback(async (roleId: string): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to delete this role." };
      const role = stateRef.current?.roles.find((item) => item.id === roleId);
      if (!role) return { ok: false, error: "Role not found." };
      // The Owner role is not deletable. Saying so here means the person gets the reason rather than the
      // database's verdict: ownership moves by making somebody else the owner, never by removing a role.
      if (role.isOwner) {
        return {
          ok: false,
          error: "The Owner role cannot be removed. Ownership moves by making somebody else the owner, from their row in People.",
        };
      }
      const remote = await cloudDeleteRole(client, cloudUser, roleId, role.eventId);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const role = previous.roles.find((item) => item.id === roleId);
      if (!role) {
        result = { ok: false, error: "Role not found." };
        return previous;
      }
      const error = assertCapability(previous, role.eventId, "manage_roles");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      if (role.isOwner) {
        result = { ok: false, error: "The Owner role cannot be deleted." };
        return previous;
      }
      if (previous.members.some((member) => member.roleIds.includes(roleId))) {
        result = { ok: false, error: "Reassign this role before deleting it." };
        return previous;
      }
      const next = { ...previous, roles: previous.roles.filter((item) => item.id !== roleId) };
      return {
        ...next,
        activities: addActivityTo(next, role.eventId, previous.currentProfileId, `deleted the ${role.name} role`, "role"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const createResponsibility = useCallback(async (eventId: string, input: ResponsibilityInput): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to add a responsibility." };
      const remote = await cloudCreateResponsibility(client, cloudUser, eventId, input);
      if (!remote.ok) return remote;
      set((previous) => {
        const job: Responsibility = {
          id: remote.id ?? uid("t"),
          eventId,
          title: input.title.trim(),
          notes: input.notes.trim(),
          assigneeMemberId: input.assigneeMemberId,
          dueDate: input.dueDate,
          dueOffsetDays: input.dueOffsetDays ?? null,
          status: input.status,
          sortOrder: Math.max(0, ...previous.responsibilities.filter((item) => item.eventId === eventId).map((item) => item.sortOrder)) + 1,
          createdBy: previous.currentProfileId,
          createdAt: nowISO(),
          updatedAt: nowISO(),
        };
        return { ...previous, responsibilities: [...previous.responsibilities, job] };
      });
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "manage_responsibilities");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      if (!input.title.trim()) {
        result = { ok: false, error: "Give the responsibility a title." };
        return previous;
      }
      const assignee = previous.members.find((member) => member.id === input.assigneeMemberId && member.eventId === eventId);
      if (!assignee) {
        result = { ok: false, error: "Choose an organiser for this responsibility." };
        return previous;
      }
      const maxOrder = Math.max(0, ...previous.responsibilities.filter((item) => item.eventId === eventId).map((item) => item.sortOrder));
      const stamp = nowISO();
      const responsibility: Responsibility = {
        id: uid("t"),
        eventId,
        title: input.title.trim().slice(0, 120),
        notes: input.notes.trim().slice(0, 2000),
        assigneeMemberId: input.assigneeMemberId,
        dueDate: input.dueDate,
        dueOffsetDays: input.dueOffsetDays ?? null,
        status: input.status,
        sortOrder: maxOrder + 1,
        createdBy: previous.currentProfileId,
        createdAt: stamp,
        updatedAt: stamp,
      };
      const next = { ...previous, responsibilities: [...previous.responsibilities, responsibility] };
      return {
        ...next,
        activities: addActivityTo(next, eventId, previous.currentProfileId, `added “${responsibility.title}”`, "responsibility"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const updateResponsibility = useCallback(async (responsibilityId: string, input: ResponsibilityInput): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to update this responsibility." };
      const task = stateRef.current?.responsibilities.find((item) => item.id === responsibilityId);
      if (!task) return { ok: false, error: "Responsibility not found." };
      const remote = await cloudUpdateResponsibility(client, cloudUser, responsibilityId, task.eventId, input);
      if (!remote.ok) return remote;
      set((previous) => ({
        ...previous,
        responsibilities: previous.responsibilities.map((item) =>
          item.id === responsibilityId
            ? {
                ...item,
                title: input.title.trim(),
                notes: input.notes.trim(),
                assigneeMemberId: input.assigneeMemberId,
                dueDate: input.dueDate,
                dueOffsetDays: input.dueOffsetDays ?? null,
                status: input.status,
                updatedAt: nowISO(),
              }
            : item,
        ),
      }));
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const responsibility = previous.responsibilities.find((item) => item.id === responsibilityId);
      if (!responsibility) {
        result = { ok: false, error: "Responsibility not found." };
        return previous;
      }
      if (!canUpdateResponsibility(previous, responsibility.eventId, previous.currentProfileId, responsibility.assigneeMemberId)) {
        result = { ok: false, error: "You do not have permission to update this responsibility." };
        return previous;
      }
      const canManage = hasCapability(previous, responsibility.eventId, previous.currentProfileId, "manage_responsibilities");
      if (!canManage && input.assigneeMemberId !== responsibility.assigneeMemberId) {
        result = { ok: false, error: "Only a manager can reassign this responsibility." };
        return previous;
      }
      if (!input.title.trim()) {
        result = { ok: false, error: "Give the responsibility a title." };
        return previous;
      }
      const assignee = previous.members.find((member) => member.id === input.assigneeMemberId && member.eventId === responsibility.eventId);
      if (!assignee) {
        result = { ok: false, error: "Choose an active organiser." };
        return previous;
      }
      const next = {
        ...previous,
        responsibilities: previous.responsibilities.map((item) =>
          item.id === responsibilityId
            ? {
                ...item,
                title: input.title.trim().slice(0, 120),
                notes: input.notes.trim().slice(0, 2000),
                assigneeMemberId: input.assigneeMemberId,
                dueDate: input.dueDate,
        dueOffsetDays: input.dueOffsetDays ?? null,
                status: input.status,
                updatedAt: nowISO(),
              }
            : item,
        ),
      };
      const statusChanged = input.status !== responsibility.status;
      return {
        ...next,
        activities: addActivityTo(
          next,
          responsibility.eventId,
          previous.currentProfileId,
          statusChanged
            ? `moved “${input.title.trim()}” to ${input.status === "done" ? "Done" : input.status === "doing" ? "In progress" : input.status === "blocked" ? "Blocked" : "Open"}`
            : `updated “${input.title.trim()}”`,
          "responsibility",
        ),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const deleteResponsibility = useCallback(async (responsibilityId: string): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to delete this responsibility." };
      const task = stateRef.current?.responsibilities.find((item) => item.id === responsibilityId);
      if (!task) return { ok: false, error: "Responsibility not found." };
      const remote = await cloudDeleteResponsibility(client, cloudUser, responsibilityId, task.eventId);
      if (!remote.ok) return remote;
      set((previous) => ({
        ...previous,
        responsibilities: previous.responsibilities.filter((item) => item.id !== responsibilityId),
      }));
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const responsibility = previous.responsibilities.find((item) => item.id === responsibilityId);
      if (!responsibility) {
        result = { ok: false, error: "Responsibility not found." };
        return previous;
      }
      const error = assertCapability(previous, responsibility.eventId, "manage_responsibilities");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      const next = { ...previous, responsibilities: previous.responsibilities.filter((item) => item.id !== responsibilityId) };
      return {
        ...next,
        activities: addActivityTo(next, responsibility.eventId, previous.currentProfileId, `deleted “${responsibility.title}”`, "responsibility"),
      };
    });
    return result;
  }, [set]);

  /**
   * CHANGE A PLAN'S ADDRESS.
   *
   * Deliberate, never automatic. The slug is written from the title when the plan is made, and after that it only
   * moves when somebody asks — because a link sent yesterday must keep pointing at the same plan, and a rename
   * is not a request to move.
   *
   * A taken address is the ordinary case of two plans wanting the same word, so it gets a sentence.
   */
  const updateEventSlug = useCallback(async (eventId: string, slug: string): Promise<Result> => {
    const clean = slugify(slug);
    if (!clean) return { ok: false, error: "An address needs at least one letter or number." };

    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to change the address." };
      const remote = await cloudUpdateEventSlug(client, cloudUser, eventId, clean);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }

    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "edit_event");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      if (previous.events.some((item) => item.slug === clean && item.id !== eventId)) {
        result = { ok: false, error: "That address is already used by another plan. Try a different one." };
        return previous;
      }
      const next = {
        ...previous,
        events: previous.events.map((item) => (item.id === eventId ? { ...item, slug: clean, updatedAt: nowISO() } : item)),
      };
      return {
        ...next,
        activities: addActivityTo(next, eventId, previous.currentProfileId, `changed the address to /e/${clean}`, "event"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  // -------------------------------------------------------------------------
  // Guests — the people the plan is for.
  //
  // Not members: no profile, no access, no ten-organiser cap. A dinner for thirty has thirty guests and three
  // organisers, and the two lists must not be the same list.
  // -------------------------------------------------------------------------
  const createGuest = useCallback(async (eventId: string, input: GuestInput): Promise<Result> => {
    if (!input.name.trim()) return { ok: false, error: "Every guest needs a name." };
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to add a guest." };
      const remote = await cloudCreateGuest(client, cloudUser, eventId, input);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "manage_people");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      const stamp = nowISO();
      const guest: Guest = {
        id: uid("g"),
        eventId,
        name: input.name.trim(),
        email: input.email?.trim() ?? "",
        status: input.status,
        partySize: input.partySize,
        token: crypto.randomUUID(),
        dietary: input.dietary?.trim() ?? "",
        notes: input.notes?.trim() ?? "",
        createdAt: stamp,
        updatedAt: stamp,
      };
      const next = { ...previous, guests: [...previous.guests, guest] };
      return {
        ...next,
        activities: addActivityTo(next, eventId, previous.currentProfileId, `added ${guest.name} to the guest list`, "people"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const updateGuest = useCallback(async (guestId: string, patch: Partial<GuestInput>): Promise<Result> => {
    const existing = stateRef.current?.guests.find((item) => item.id === guestId);
    if (!existing) return { ok: false, error: "That guest is no longer on the list." };
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to change the guest list." };
      const remote = await cloudUpdateGuest(client, cloudUser, guestId, existing.eventId, patch);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, existing.eventId, "manage_people");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      return {
        ...previous,
        guests: previous.guests.map((item) =>
          item.id === guestId
            ? { ...item, ...patch, name: patch.name !== undefined ? patch.name.trim() : item.name, updatedAt: nowISO() }
            : item,
        ),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const deleteGuest = useCallback(async (guestId: string): Promise<Result> => {
    const existing = stateRef.current?.guests.find((item) => item.id === guestId);
    if (!existing) return { ok: true };
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to change the guest list." };
      const remote = await cloudDeleteGuest(client, cloudUser, guestId, existing.eventId);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, existing.eventId, "manage_people");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      return { ...previous, guests: previous.guests.filter((item) => item.id !== guestId) };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);



  /**
   * INVITE BY LINK.
   *
   * The same invitation without the postman: a token that grants one role when somebody signs in and opens it. The link
   * is the credential, so it is revocable and does not leak anything when revoked.
   */
  const createInviteLink = useCallback(async (eventId: string, roleId: string): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to make an invitation link." };
      const remote = await cloudCreateInviteLink(client, cloudUser, eventId, roleId);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true, link: "" };
    set((previous) => {
      const error = assertCapability(previous, eventId, "manage_people");
      if (error) { result = { ok: false, error }; return previous; }
      const token = crypto.randomUUID();
      const link: InviteLink = {
        id: uid("l"),
        eventId,
        roleId,
        token,
        revokedAt: null,
        createdAt: nowISO(),
      };
      result = { ok: true, link: token };
      const next = { ...previous, inviteLinks: [...previous.inviteLinks, link] };
      return {
        ...next,
        activities: addActivityTo(next, eventId, previous.currentProfileId, "made an invitation link", "people"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const revokeInviteLink = useCallback(async (linkId: string): Promise<Result> => {
    const link = stateRef.current?.inviteLinks.find((item) => item.id === linkId);
    if (!link) return { ok: true };
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to revoke a link." };
      const remote = await cloudRevokeInviteLink(client, cloudUser, linkId, link.eventId);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    set((previous) => ({
      ...previous,
      inviteLinks: previous.inviteLinks.map((item) =>
        item.id === linkId ? { ...item, revokedAt: nowISO() } : item,
      ),
    }));
    return { ok: true };
  }, [set, mode, cloudUser, refreshCloud]);
  // -------------------------------------------------------------------------
  // THE BUDGET.
  //
  // Patched locally like the day's blocks: the panel is where somebody types eight costs in a row, and eight full
  // workspace reloads would make that feel like a bad connection.
  // -------------------------------------------------------------------------

  const createCost = useCallback(async (eventId: string, input: CostInput): Promise<Result> => {
    const problem = checkCostInput(input);
    if (problem) return { ok: false, error: problem };

    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to add a cost." };
      const remote = await cloudCreateCost(client, cloudUser, eventId, input);
      if (!remote.ok) return remote;
      set((previous) => {
        const cost: Cost = {
          id: remote.id ?? uid("c"),
          eventId,
          title: input.title.trim(),
          category: input.category,
          amountPence: input.amountPence,
          status: input.status,
          paidByMemberId: input.status === "paid" ? input.paidByMemberId : null,
          shareMemberIds: input.shareMemberIds,
          notes: input.notes.trim(),
          sortOrder: Math.max(0, ...previous.costs.filter((item) => item.eventId === eventId).map((item) => item.sortOrder)) + 1,
          createdBy: previous.currentProfileId,
          createdAt: nowISO(),
          updatedAt: nowISO(),
        };
        return { ...previous, costs: [...previous.costs, cost] };
      });
      return remote;
    }

    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "manage_budget");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      const cost: Cost = {
        id: uid("c"),
        eventId,
        title: input.title.trim(),
        category: input.category,
        amountPence: input.amountPence,
        status: input.status,
        paidByMemberId: input.status === "paid" ? input.paidByMemberId : null,
        shareMemberIds: input.shareMemberIds,
        notes: input.notes.trim(),
        sortOrder: Math.max(0, ...previous.costs.filter((item) => item.eventId === eventId).map((item) => item.sortOrder)) + 1,
        createdBy: previous.currentProfileId,
        createdAt: nowISO(),
        updatedAt: nowISO(),
      };
      const next = { ...previous, costs: [...previous.costs, cost] };
      return { ...next, activities: addActivityTo(next, eventId, previous.currentProfileId, `added “${cost.title}” to the budget`, "budget") };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const updateCost = useCallback(async (costId: string, input: CostInput): Promise<Result> => {
    const problem = checkCostInput(input);
    if (problem) return { ok: false, error: problem };
    const existing = stateRef.current?.costs.find((item) => item.id === costId);
    if (!existing) return { ok: false, error: "Cost not found." };

    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to change a cost." };
      const remote = await cloudUpdateCost(client, cloudUser, costId, existing.eventId, input);
      if (!remote.ok) return remote;
      set((previous) => ({
        ...previous,
        costs: previous.costs.map((cost) =>
          cost.id === costId
            ? {
                ...cost,
                title: input.title.trim(),
                category: input.category,
                amountPence: input.amountPence,
                status: input.status,
                paidByMemberId: input.status === "paid" ? input.paidByMemberId : null,
                shareMemberIds: input.shareMemberIds,
                notes: input.notes.trim(),
                updatedAt: nowISO(),
              }
            : cost,
        ),
      }));
      return remote;
    }

    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, existing.eventId, "manage_budget");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      return {
        ...previous,
        costs: previous.costs.map((cost) =>
          cost.id === costId
            ? {
                ...cost,
                title: input.title.trim(),
                category: input.category,
                amountPence: input.amountPence,
                status: input.status,
                paidByMemberId: input.status === "paid" ? input.paidByMemberId : null,
                shareMemberIds: input.shareMemberIds,
                notes: input.notes.trim(),
                updatedAt: nowISO(),
              }
            : cost,
        ),
      };
    });
    return result;
  }, [set, mode, cloudUser]);

  const deleteCost = useCallback(async (costId: string): Promise<Result> => {
    const existing = stateRef.current?.costs.find((item) => item.id === costId);
    if (!existing) return { ok: true };
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to remove a cost." };
      const remote = await cloudDeleteCost(client, cloudUser, costId, existing.eventId, existing.title);
      if (!remote.ok) return remote;
      set((previous) => ({ ...previous, costs: previous.costs.filter((cost) => cost.id !== costId) }));
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, existing.eventId, "manage_budget");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      return { ...previous, costs: previous.costs.filter((cost) => cost.id !== costId) };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  /**
   * SETTLING UP.
   *
   * Recording a payment between two organisers closes the loop: the balance moves, so the app stops saying somebody owes
   * money they have already paid. Undoing one is allowed — people get it wrong, and a ledger you cannot correct is worse
   * than one you can.
   */
  const recordSettlement = useCallback(async (
    eventId: string,
    input: { fromMemberId: string; toMemberId: string; amountPence: number; note?: string },
  ): Promise<Result> => {
    if (input.fromMemberId === input.toMemberId) return { ok: false, error: "Somebody cannot pay themselves." };
    if (!Number.isFinite(input.amountPence) || input.amountPence <= 0) return { ok: false, error: "The amount needs to be more than nothing." };

    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to record a payment." };
      const remote = await cloudCreateSettlement(client, cloudUser, eventId, {
        fromMemberId: input.fromMemberId,
        toMemberId: input.toMemberId,
        amountPence: input.amountPence,
        note: input.note ?? "",
      });
      if (!remote.ok) return remote;
      set((previous) => ({
        ...previous,
        settlements: [
          {
            id: remote.id ?? uid("s"),
            eventId,
            fromMemberId: input.fromMemberId,
            toMemberId: input.toMemberId,
            amountPence: input.amountPence,
            note: input.note ?? "",
            settledAt: new Date().toISOString().slice(0, 10),
            createdBy: previous.currentProfileId,
            createdAt: nowISO(),
          },
          ...previous.settlements,
        ],
      }));
      return remote;
    }

    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "manage_budget");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      const settlement: Settlement = {
        id: uid("s"),
        eventId,
        fromMemberId: input.fromMemberId,
        toMemberId: input.toMemberId,
        amountPence: input.amountPence,
        note: input.note ?? "",
        settledAt: new Date().toISOString().slice(0, 10),
        createdBy: previous.currentProfileId,
        createdAt: nowISO(),
      };
      const next = { ...previous, settlements: [settlement, ...previous.settlements] };
      return { ...next, activities: addActivityTo(next, eventId, previous.currentProfileId, "recorded a payment", "budget") };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const deleteSettlement = useCallback(async (settlementId: string): Promise<Result> => {
    const existing = stateRef.current?.settlements.find((item) => item.id === settlementId);
    if (!existing) return { ok: true };
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to take back a payment." };
      const remote = await cloudDeleteSettlement(client, cloudUser, settlementId, existing.eventId);
      if (!remote.ok) return remote;
      set((previous) => ({ ...previous, settlements: previous.settlements.filter((item) => item.id !== settlementId) }));
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, existing.eventId, "manage_budget");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      return { ...previous, settlements: previous.settlements.filter((item) => item.id !== settlementId) };
    });
    return result;
  }, [set, mode, cloudUser]);

  /**
   * APPLY A TEMPLATE.
   *
   * The roles and the jobs a plan of this kind always needs, with their distances from the day. The jobs are assigned
   * to the person applying it, because they are the only member so far, and each one notes the role it belongs to —
   * "For: Venue" — so reassigning is a matter of handing it to whoever takes that role.
   */
  const applyTemplate = useCallback(async (eventId: string, templateId: string): Promise<Result> => {
    const template = getTemplate(templateId);
    if (!template || template.id === "blank") return { ok: true };

    const members = stateRef.current?.members.filter((member) => member.eventId === eventId) ?? [];
    const owner = members.find((member) => member.profileId === stateRef.current?.currentProfileId) ?? members[0];
    if (!owner) return { ok: false, error: "That plan has no organisers yet." };

    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to use a template." };
      // One call, not thirty sequential ones. The database writes the roles, their capabilities and the jobs, and
      // checks the same capabilities the policies would have.
      const remote = await cloudApplyTemplate(
        client,
        eventId,
        template.roles.map((role) => ({
          name: role.name,
          description: role.description,
          color: role.color,
          capabilities: role.capabilities,
        })),
        template.jobs.map((job) => ({
          title: job.title,
          notes: template.roles[job.role]?.name
            ? `For: ${template.roles[job.role].name}${job.notes ? ` · ${job.notes}` : ""}`
            : job.notes,
          offset: job.offset,
        })),
      );
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }

    let result: Result = { ok: true };
    set((previous) => {
      const stamp = nowISO();
      const roles: EventRole[] = template.roles.map((role) => ({
        id: uid("r"),
        eventId,
        name: role.name,
        description: role.description,
        color: role.color,
        ink: role.ink,
        capabilities: role.capabilities,
        isOwner: false,
        sortOrder: 0,
        createdAt: stamp,
        updatedAt: stamp,
      }));
      const jobs: Responsibility[] = template.jobs.map((job, index) => ({
        id: uid("t"),
        eventId,
        title: job.title,
        notes: template.roles[job.role]?.name
          ? `For: ${template.roles[job.role].name}${job.notes ? ` · ${job.notes}` : ""}`
          : job.notes,
        assigneeMemberId: owner.id,
        dueDate: "",
        dueOffsetDays: job.offset,
        status: "open",
        sortOrder: index,
        createdBy: previous.currentProfileId,
        createdAt: stamp,
        updatedAt: stamp,
      }));
      const next = {
        ...previous,
        roles: [...previous.roles, ...roles],
        responsibilities: [...previous.responsibilities, ...jobs],
      };
      return {
        ...next,
        activities: addActivityTo(next, eventId, previous.currentProfileId, `started from the “${template.name}” template`, "event"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  // -------------------------------------------------------------------------
  // Finding the date. The poll is public, the answers are the plan's.
  // -------------------------------------------------------------------------
  const createDateOption = useCallback(async (eventId: string, startsOn: string, endsOn: string, note: string): Promise<Result> => {
    if (!startsOn) return { ok: false, error: "Pick a date for this option." };
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to add a date." };
      const remote = await cloudCreateDateOption(client, cloudUser, eventId, startsOn, endsOn, note);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "manage_people");
      if (error) { result = { ok: false, error }; return previous; }
      const option: DateOption = {
        id: uid("d"),
        eventId,
        startsOn,
        endsOn: endsOn || startsOn,
        note: note.trim(),
        createdAt: nowISO(),
      };
      return { ...previous, dateOptions: [...previous.dateOptions, option] };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const deleteDateOption = useCallback(async (optionId: string): Promise<Result> => {
    const option = stateRef.current?.dateOptions.find((item) => item.id === optionId);
    if (!option) return { ok: true };
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to change the poll." };
      const remote = await cloudDeleteDateOption(client, cloudUser, optionId, option.eventId);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    set((previous) => ({
      ...previous,
      dateOptions: previous.dateOptions.filter((item) => item.id !== optionId),
      dateVotes: previous.dateVotes.filter((vote) => vote.optionId !== optionId),
    }));
    return { ok: true };
  }, [set, mode, cloudUser, refreshCloud]);

  const setCollectingDates = useCallback(async (eventId: string, collecting: boolean): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to share the poll." };
      const remote = await cloudSetCollectingDates(client, cloudUser, eventId, collecting);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "edit_event");
      if (error) { result = { ok: false, error }; return previous; }
      return {
        ...previous,
        events: previous.events.map((item) => (item.id === eventId ? { ...item, collectingDates: collecting } : item)),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  /** Settle the plan on one of the candidate dates. */
  const applyDateOption = useCallback(async (eventId: string, startsOn: string, endsOn: string): Promise<Result> => {
    let result: Result = { ok: true };
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to change the dates." };
      const remote = await cloudUpdateEvent(client, cloudUser, eventId, { startDate: startsOn, endDate: endsOn || startsOn } as never);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    set((previous) => {
      const error = assertCapability(previous, eventId, "edit_event");
      if (error) { result = { ok: false, error }; return previous; }
      return {
        ...previous,
        events: previous.events.map((item) =>
          item.id === eventId
            ? { ...item, startDate: startsOn, endDate: endsOn || startsOn, dateMode: endsOn && endsOn !== startsOn ? "range" : "single", updatedAt: nowISO() }
            : item,
        ),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);
  /**
   * SHARE A PLAN BY LINK, READ-ONLY.
   *
   * The loop this product exists for: send the plan to the people in it and let them see it without an account.
   * What they see is a projection built in the database — no emails, no ids, no activity log — and only while the
   * plan is marked public.
   */
  const setEventPublic = useCallback(async (eventId: string, publicRead: boolean): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to change sharing." };
      const remote = await cloudSetEventPublic(client, cloudUser, eventId, publicRead);
      if (!remote.ok) return remote;
      await refreshCloud();
      return remote;
    }
    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "edit_event");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      const next = {
        ...previous,
        events: previous.events.map((item) => (item.id === eventId ? { ...item, publicRead, updatedAt: nowISO() } : item)),
      };
      return {
        ...next,
        activities: addActivityTo(
          next,
          eventId,
          previous.currentProfileId,
          publicRead ? "made the plan viewable by link" : "stopped sharing the plan by link",
          "event",
        ),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);
  // -------------------------------------------------------------------------
  // Tasks — time spent.
  //
  // A task is not a responsibility with a time on it: it is a piece of a day, and it can point at the
  // responsibility it came from. The local branch below mirrors the cloud branch line for line, including the
  // two rules the database enforces: the owner must be an active organiser of this event, and the times must be
  // in order.
  // -------------------------------------------------------------------------
  const createTask = useCallback(async (eventId: string, input: TaskInput): Promise<Result> => {
    const problem = checkTaskInput(input);
    if (problem) return { ok: false, error: problem };

    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to put something in the day." };
      const remote = await cloudCreateTask(client, cloudUser, eventId, input);
      if (!remote.ok) return remote;
      // Patch rather than reload: this happens several times a minute on the day surface.
      set((previous) => {
        const task: Task = {
          id: remote.id ?? uid("k"),
          eventId,
          responsibilityId: input.responsibilityId || null,
          ownerMemberId: input.ownerMemberId,
          title: input.title,
          notes: input.notes ?? "",
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          kind: input.kind ?? "plan",
          status: input.status ?? "planned",
          createdBy: previous.currentProfileId,
          createdAt: nowISO(),
          updatedAt: nowISO(),
        };
        return { ...previous, tasks: [...previous.tasks, task] };
      });
      return remote;
    }

    let result: Result = { ok: true };
    set((previous) => {
      const error = assertCapability(previous, eventId, "manage_responsibilities");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      const ownerOk = previous.members.some(
        (member) => member.id === input.ownerMemberId && member.eventId === eventId && member.status === "active",
      );
      if (!ownerOk) {
        result = { ok: false, error: "A task needs an active organiser from this event." };
        return previous;
      }
      const stamp = nowISO();
      const created: Task = {
        id: uid("k"),
        eventId,
        responsibilityId: input.responsibilityId || null,
        ownerMemberId: input.ownerMemberId,
        title: input.title.trim().slice(0, 120),
        notes: input.notes.trim().slice(0, 2000),
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        kind: input.kind || "plan",
        status: input.status,
        createdBy: previous.currentProfileId,
        createdAt: stamp,
        updatedAt: stamp,
      };
      const next = { ...previous, tasks: [...previous.tasks, created] };
      return {
        ...next,
        activities: addActivityTo(next, eventId, previous.currentProfileId, `put “${created.title}” in the day`, "responsibility"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const updateTask = useCallback(async (taskId: string, input: TaskInput): Promise<Result> => {
    const problem = checkTaskInput(input);
    if (problem) return { ok: false, error: problem };

    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to change this task." };
      const existing = stateRef.current?.tasks.find((item) => item.id === taskId);
      if (!existing) return { ok: false, error: "Task not found." };
      const remote = await cloudUpdateTask(client, cloudUser, taskId, existing.eventId, input);
      if (!remote.ok) return remote;
      // A drag lands here. Reloading the whole workspace for a fifteen-minute nudge made the day surface feel broken.
      set((previous) => ({
        ...previous,
        tasks: previous.tasks.map((task) =>
          task.id === taskId
            ? {
                ...task,
                title: input.title,
                notes: input.notes ?? "",
                ownerMemberId: input.ownerMemberId,
                responsibilityId: input.responsibilityId || null,
                startsAt: input.startsAt,
                endsAt: input.endsAt,
                kind: input.kind ?? task.kind,
                status: input.status ?? task.status,
                updatedAt: nowISO(),
              }
            : task,
        ),
      }));
      return remote;
    }

    let result: Result = { ok: true };
    set((previous) => {
      const existing = previous.tasks.find((item) => item.id === taskId);
      if (!existing) {
        result = { ok: false, error: "Task not found." };
        return previous;
      }
      const error = assertCapability(previous, existing.eventId, "manage_responsibilities");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      const ownerOk = previous.members.some(
        (member) => member.id === input.ownerMemberId && member.eventId === existing.eventId && member.status === "active",
      );
      if (!ownerOk) {
        result = { ok: false, error: "A task needs an active organiser from this event." };
        return previous;
      }
      const next = {
        ...previous,
        tasks: previous.tasks.map((item) =>
          item.id === taskId
            ? {
                ...item,
                responsibilityId: input.responsibilityId || null,
                ownerMemberId: input.ownerMemberId,
                title: input.title.trim().slice(0, 120),
                notes: input.notes.trim().slice(0, 2000),
                startsAt: input.startsAt,
                endsAt: input.endsAt,
                kind: input.kind || "plan",
                status: input.status,
                updatedAt: nowISO(),
              }
            : item,
        ),
      };
      return {
        ...next,
        activities: addActivityTo(next, existing.eventId, previous.currentProfileId, `changed “${input.title.trim()}”`, "responsibility"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const deleteTask = useCallback(async (taskId: string): Promise<Result> => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return { ok: false, error: "Sign in to remove this task." };
      const existing = stateRef.current?.tasks.find((item) => item.id === taskId);
      if (!existing) return { ok: false, error: "Task not found." };
      const remote = await cloudDeleteTask(client, cloudUser, taskId, existing.eventId);
      if (!remote.ok) return remote;
      set((previous) => ({ ...previous, tasks: previous.tasks.filter((task) => task.id !== taskId) }));
      return remote;
    }

    let result: Result = { ok: true };
    set((previous) => {
      const existing = previous.tasks.find((item) => item.id === taskId);
      if (!existing) {
        result = { ok: false, error: "Task not found." };
        return previous;
      }
      const error = assertCapability(previous, existing.eventId, "manage_responsibilities");
      if (error) {
        result = { ok: false, error };
        return previous;
      }
      const next = { ...previous, tasks: previous.tasks.filter((item) => item.id !== taskId) };
      return {
        ...next,
        activities: addActivityTo(next, existing.eventId, previous.currentProfileId, `took “${existing.title}” out of the day`, "responsibility"),
      };
    });
    return result;
  }, [set, mode, cloudUser, refreshCloud]);

  const logActivity = useCallback((eventId: string, message: string, kind: ActivityKind = "event") => {
    if (mode === "cloud") {
      const client = supabaseRef.current;
      if (!client || !cloudUser) return;
      void client.from("activities").insert({ event_id: eventId, actor_id: cloudUser.id, message, kind }).then(() => refreshCloud());
      return;
    }
    set((previous) => ({
      ...previous,
      activities: addActivityTo(previous, eventId, previous.currentProfileId, message, kind),
    }));
  }, [set, mode, cloudUser, refreshCloud]);

  useEffect(() => {
    if (mode !== "cloud" || !cloudUser || authState !== "authenticated") return;
    const client = supabaseRef.current;
    if (!client) return;
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { void refreshCloud(); }, 350);
    };
    let channel = client.channel("jollimo-workspace-live");
    for (const table of ["events", "roles", "role_capabilities", "event_members", "member_roles", "responsibilities", "activities"]) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
    }
    channel.subscribe();
    return () => {
      window.clearTimeout(timer);
      void client.removeChannel(channel);
    };
  }, [mode, cloudUser, authState, refreshCloud]);

  const currentProfile = useMemo(() => {
    if (!state) return undefined;
    return state.profiles.find((profile) => profile.id === state.currentProfileId) ?? state.profiles[0];
  }, [state]);

  if (!state || !currentProfile) {
    return (
      <div className="app-loading" role="status" aria-live="polite">
        <span className="app-loading-mark" />
        <p>Preparing your plans…</p>
      </div>
    );
  }

  const value: AppContextValue = {
    state,
    ready,
    mode,
    authState,
    authError,
    offlineSince,
    currentProfile,
    currentEvent: (eventId) => getEvent(state, eventId),
    switchProfile,
    resetDemo,
    signOut,
    createEvent,
    updateEvent,
    updateEventSlug,
    setEventPublic,
    createGuest,
    updateGuest,
    deleteGuest,
    createDateOption,
    deleteDateOption,
    setCollectingDates,
    applyDateOption,
    applyTemplate,
    createCost,
    updateCost,
    deleteCost,
    recordSettlement,
    deleteSettlement,
    createInviteLink,
    revokeInviteLink,
    archiveEvent,
    restoreEvent,
    deleteEvent,
    addMember,
    revokeInvitation,
    removeMember,
    updateMemberRoles,
    transferOwnership,
    createRole,
    updateRole,
    deleteRole,
    createResponsibility,
    updateResponsibility,
    deleteResponsibility,
    createTask,
    updateTask,
    deleteTask,
    logActivity,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
}

export function useEvent(eventId: string): JollimoEvent | undefined {
  const { state } = useApp();
  return getEvent(state, eventId);
}

export function useMembers(eventId: string): EventMember[] {
  const { state } = useApp();
  return state.members.filter((member) => member.eventId === eventId);
}

export function useOwner(eventId: string): EventMember | undefined {
  const { state, currentEvent } = useApp();
  const event = currentEvent(eventId);
  return event ? getOwnerMember(state, event) : undefined;
}

export function useMember(eventId: string): EventMember | undefined {
  const { state, currentProfile } = useApp();
  return getMember(state, eventId, currentProfile.id);
}

export function useRole(roleId: string): EventRole | undefined {
  const { state } = useApp();
  return getRole(state, roleId);
}
