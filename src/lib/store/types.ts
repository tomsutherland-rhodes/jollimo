// What this app stores. One table, because all that is left of it is who is signed in.
//
// Everything else the product held — events, seats, people, money, guests, tickets — went with the
// product. Those tables are still on the database and nothing here reads them. If a new thing needs
// a table, it goes in this map, and the field names are camelCase here and snake_case in Postgres:
// the store below does that translation, which is why nothing above it knows the difference.

export interface Account {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  createdAt: string;
}

export type Tables = { accounts: Account };
export type TableName = keyof Tables;

export type Row<T extends TableName> = Tables[T];
export type Where<T extends TableName> = Partial<Row<T>>;

export interface Store {
  list<T extends TableName>(table: T, where?: Where<T>): Promise<Row<T>[]>;
  get<T extends TableName>(table: T, id: string): Promise<Row<T> | null>;
  findOne<T extends TableName>(table: T, where: Where<T>): Promise<Row<T> | null>;
  insert<T extends TableName>(table: T, row: Row<T>): Promise<Row<T>>;
  insertMany<T extends TableName>(table: T, rows: Row<T>[]): Promise<Row<T>[]>;
  update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>): Promise<Row<T>>;
  remove<T extends TableName>(table: T, id: string): Promise<void>;
}

export function newId(): string {
  return crypto.randomUUID();
}

export function now(): string {
  return new Date().toISOString();
}
