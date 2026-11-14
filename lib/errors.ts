// WHAT TO TELL A PERSON WHEN THE DATABASE SAYS NO.
//
// Postgres is precise and unkind: "null value in column \"primary_role_id\" of relation \"event_members\" violates
// not-null constraint" is a sentence for the person who wrote the insert, not for the person who followed a link. It
// appeared on a public invitation page, which is how this helper came to exist.
//
// The rule: keep deliberate messages (ours are raised with `raise exception` and read as sentences), replace anything
// that looks like Postgres internals, and always give the reader something to do.

const INTERNAL = [
  /violates (not-null|foreign key|unique|check) constraint/i,
  /null value in column/i,
  /duplicate key value/i,
  /relation ".*" does not exist/i,
  /column ".*" does not exist/i,
  /invalid input syntax/i,
  /permission denied for/i,
  /row-level security/i,
];

export function readableError(message: string | undefined, fallback = "That did not work. Try again in a moment."): string {
  const text = (message ?? "").trim();
  if (!text) return fallback;
  // A browser says "Failed to fetch"; a person needs to know that it is the connection, not their mistake.
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(text)) {
    return "You appear to be offline. Nothing was saved — make the change again when you have a connection.";
  }
  if (INTERNAL.some((pattern) => pattern.test(text))) {
    // The detail is still useful to whoever is looking at the console; the person gets an instruction.
    if (typeof console !== "undefined") console.error("[jollimo] database said:", text);
    return `${fallback} If it keeps happening, ask for a new link.`;
  }
  return text;
}

export function readableRpcError(error: { message?: string } | null | undefined, fallback?: string): string {
  return readableError(error?.message, fallback);
}
