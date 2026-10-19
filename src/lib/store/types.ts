// What this app stores.
//
// The product this used to be held twenty tables. Nineteen of them are still on the database and
// nothing here reads them. Two are read now: `accounts`, because the login creates one, and
// `events`, because an event is the unit this app is built around.
//
// Field names are camelCase here and snake_case in Postgres: the store below does that translation,
// which is why nothing above it knows the difference.

export interface Account {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  createdAt: string;
}

/**
 * One event — the columns this app actually uses, out of the twenty-odd on the table.
 *
 * Two things are worth knowing before you read it.
 *
 * `type` is the deleted product's "kind of event", and it now holds the **module**: travel, and
 * whatever comes next. lib/events.ts maps it to a field called `module`, so every other file says
 * what it means and the column keeps its name until a migration says otherwise.
 *
 * `endDate` is how long the event runs: the last day, inclusive. Equal to `date` for a one-day
 * event, which is n = 0. Migration 0020 added it for the deleted product's multi-day events, and it
 * is exactly the column this app needs.
 *
 * The rest of the row — fee_tier, trial_state, is_live, comped, icon, header, header_focus,
 * rsvp_by, start_time, committee_name, ticketing_off, running_order_name, running_order_sections,
 * calendar_token — belongs to the deleted product. None of it is read here. Most of it has a
 * default, so an insert does not have to mention it; where this app does write one, it is because
 * the column has no default and would otherwise be null.
 */
export interface Event {
  id: string;
  accountId: string;
  name: string;
  /** The module that owns this event. The column is called `type`. */
  type: string;
  /**
   * Who the event is for. Migration 0033. ABSENT MEANS "us", which is what every row was before the
   * column existed and what the column's own default says — so a row read from a database that has not
   * had the migration is not a row this app has to refuse.
   */
  audience?: string;
  /** First day, YYYY-MM-DD. */
  date: string;
  /** Last day, inclusive. The same as `date` for a single-day event. */
  endDate: string | null;
  place: string;
  headcount: number;
  purpose: string;
  target: number | null;
  currency: string;
  hotWeather: boolean;
  /**
   * The event's plan, in whatever shape its module writes. Migration 0032. The app never reads
   * inside it: only the module that wrote it does, through src/lib/planner/fromEvent.ts for travel.
   */
  data: unknown | null;
  /**
   * The plan as it was before the last write, so that write can be put back. Migration 0034.
   *
   * ABSENT OR NULL MEANS THERE IS NOTHING TO UNDO, which is every row until something is changed and
   * every row on a database that has not had the migration. Written by savePlan() on its way past,
   * which is why no action has to remember it, and read by the editor's undo.
   *
   * `unknown` for the same reason `data` is: what a module's undo point holds is the module's
   * business. planner/edit.ts writes and reads it as {data, endDate, headcount}.
   */
  undoPoint?: unknown | null;
  /**
   * When the per-event fee was paid. Migration 0035.
   *
   * ABSENT OR NULL MEANS UNPAID — the free event, and every event on a database that has not had the
   * migration. Written by the Stripe webhook (lib/payments.ts) and by nothing else: a plan write must never
   * be able to say an event was paid for.
   */
  paidAt?: string | null;
  /** What was charged, in the smallest currency unit — whole yen for JPY. 0035. */
  feeCents?: number | null;
  /** The currency it was charged in. 0035. */
  feeCurrency?: string | null;
  /** The Checkout session that paid for it, which is how the webhook finds the row. 0035. */
  feeSession?: string | null;
  /**
   * Whether this event sells tickets at all. Migration 0037.
   *
   * ABSENT MEANS NO: the money on it is a cost being split between the people on it, not a sale. Tickets
   * exist only where money changes hands for admission — an event arranged for other people, or a type that
   * sells whose organiser answered yes to "do people pay to come?".
   */
  ticketed?: boolean | null;
  /**
   * The compare-and-set token for concurrent writers. Migration 0035.
   *
   * A plan write is read-modify-write of the whole `data` column, which loses writes when two arrive at
   * once — forty guests answering one invitation in an evening is exactly that. ABSENT on an un-migrated
   * database, where writes fall back to last-one-wins rather than failing.
   */
  rev?: number | null;
  /**
   * Whether a ticket is a place with a name on it, or a head. Migration 0036.
   *
   * ABSENT MEANS NOT SEATED — every event made before the question existed, and every event on a database
   * that has not had the migration. A seated event keeps a name and a dietary note per ticket; an unseated
   * one needs a count and nothing else.
   */
  seated?: boolean | null;
  /**
   * Whether Jollimo's 5% of a ticket is added to the buyer's total instead of coming out of the organiser's
   * proceeds. Migration 0036.
   *
   * ABSENT MEANS THE ORGANISER CARRIES IT, because that is the choice somebody has to make on purpose
   * rather than fall into.
   */
  passFeeOn?: boolean | null;
  /** No default on the column, so every insert supplies one. */
  publicToken: string;
  createdAt: string;
}

export type Tables = { accounts: Account; events: Event; people: Person };
export type TableName = keyof Tables;

/**
 * Somebody who is working on an event, or was asked to.
 *
 * This is the deleted product's `people` table, and it is used again because it was already the
 * right shape: which event, which address, and which login has claimed it. `role` is free text and
 * the old product used it for a committee seat, which meant the same thing this means — a person
 * whose job this event partly is.
 *
 *   role: "member"   somebody who can see and change the whole plan
 *   userId           set the first time they sign in with that address. Until then the invitation
 *                    is matched on the address alone, which is what lets it be sent before they
 *                    have ever been here.
 */
export interface Person {
  id: string;
  eventId: string;
  name: string;
  email: string;
  role: string;
  userId: string | null;
  /** No default on the column, so every insert supplies one. Nothing reads it back. */
  token: string;
  phone: string;
  isAdmin: boolean;
  createdAt: string;
}

export type Row<T extends TableName> = Tables[T];
export type Where<T extends TableName> = Partial<Row<T>>;

export interface Store {
  list<T extends TableName>(table: T, where?: Where<T>): Promise<Row<T>[]>;
  get<T extends TableName>(table: T, id: string): Promise<Row<T> | null>;
  findOne<T extends TableName>(table: T, where: Where<T>): Promise<Row<T> | null>;
  insert<T extends TableName>(table: T, row: Row<T>): Promise<Row<T>>;
  insertMany<T extends TableName>(table: T, rows: Row<T>[]): Promise<Row<T>[]>;
  update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>): Promise<Row<T>>;
  /**
   * Update a row, but only if it still looks like the row the caller read.
   *
   * `expect` is compared field by field against the stored row; any mismatch updates nothing and answers
   * null. This is the only way to write a plan without losing a simultaneous write — forty guests
   * answering one invitation in an evening is the case it exists for — and it compares columns that are
   * already in the row rather than inventing a lock.
   */
  compareAndUpdate<T extends TableName>(
    table: T,
    id: string,
    patch: Partial<Row<T>>,
    expect: Partial<Row<T>>,
  ): Promise<Row<T> | null>;
  remove<T extends TableName>(table: T, id: string): Promise<void>;
}

export function newId(): string {
  return crypto.randomUUID();
}

export function now(): string {
  return new Date().toISOString();
}
