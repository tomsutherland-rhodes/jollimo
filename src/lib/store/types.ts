import type { TableName, Tables } from "@/lib/types";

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

export function newToken(): string {
  // Short, URL safe, hard to guess. Used in email links.
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString("base64url");
}

export function now(): string {
  return new Date().toISOString();
}
