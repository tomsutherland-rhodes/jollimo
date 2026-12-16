import { createHash } from "node:crypto";

export const ULID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function deterministicUlid(key) {
  const bytes = createHash("sha256").update(String(key)).digest();
  let value = BigInt("0x" + bytes.subarray(0, 16).toString("hex"));
  let out = "";
  for (let index = 0; index < 26; index += 1) {
    out = ULID_ALPHABET[Number(value & 31n)] + out;
    value >>= 5n;
  }
  return out;
}

export function deterministicUuid(key) {
  const hex = createHash("sha256").update(String(key)).digest("hex");
  const variant = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export const sha256 = (value) => createHash("sha256").update(String(value)).digest("hex");

export async function insertRows(client, table, rows, batchSize = 200) {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]);
  for (let start = 0; start < rows.length; start += batchSize) {
    const batch = rows.slice(start, start + batchSize);
    const params = [];
    const tuples = batch.map((row) => "(" + columns.map((column) => {
      params.push(row[column] ?? null);
      return `$${params.length}`;
    }).join(", ") + ")");
    await client.query(
      `INSERT INTO ${table} (${columns.join(", ")}) VALUES ${tuples.join(", ")}`,
      params,
    );
  }
}
