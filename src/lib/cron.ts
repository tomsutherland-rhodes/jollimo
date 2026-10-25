// Who is allowed to make a scheduled endpoint send mail.
//
// Kept out of the route module because Next only allows handlers to be exported from one, and kept as a plain
// function because the three outcomes are the whole security story of the digest and they deserve a test:
//
//   no secret configured  → nothing to do. A healthy cron with the feature switched off.
//   secret set, wrong key → somebody is knocking.
//   secret set, right key → run.
//
// The distinction between the first two is not pedantry. Treating "switched off" as "unauthorised" made Vercel
// report a failed job every morning for a feature nobody had turned on, which reads as a broken product and is
// really a broken status code.

export type CronVerdict = "ok" | "not-configured" | "not-authorised";

export function cronVerdict(secret: string | undefined, header: string | null): CronVerdict {
  const key = secret?.trim();
  if (!key) return "not-configured";
  return header === `Bearer ${key}` ? "ok" : "not-authorised";
}
