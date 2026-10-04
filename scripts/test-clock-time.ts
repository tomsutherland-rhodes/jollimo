import { clockTime } from "../src/lib/dates";

// The RSVP work added a start time and a reply-by date, both of which are printed to
// guests verbatim. If clockTime mangles a value it will mangle it in an invitation.
// Run with: npx tsx scripts/test-clock-time.ts

let failed = 0;
function check(name: string, got: string, want: string) {
  const ok = got === want;
  if (!ok) failed++;
  console.log(`${ok ? "  pass" : "  FAIL"}  ${name}${ok ? "" : `  (got "${got}", wanted "${want}")`}`);
}

check("midday hour stays on the hour", clockTime("12:00"), "12.00pm");
check("midnight is twelve am, not zero", clockTime("00:00"), "12.00am");
check("one minute past midnight", clockTime("00:01"), "12.01am");
check("afternoon", clockTime("18:30"), "6.30pm");
check("just before noon is still am", clockTime("11:59"), "11.59am");
check("noon is pm", clockTime("12:00"), "12.00pm");
check("one minute past midnight is not pm", clockTime("00:01"), "12.01am");
check("evening", clockTime("21:05"), "9.05pm");
check("leading zero hours survive", clockTime("09:30"), "9.30am");
check("single digit hour is accepted", clockTime("9:30"), "9.30am");
check("blank means nothing at all", clockTime(""), "");
check("null means nothing at all", clockTime(null), "");
check("undefined means nothing at all", clockTime(undefined), "");
check("nonsense is passed through rather than invented", clockTime("half nine"), "half nine");
check("an hour past 23 is passed through, not rolled over", clockTime("25:00"), "25:00");

console.log(failed === 0 ? "\nall good" : `\n${failed} failed`);
process.exit(failed === 0 ? 0 : 1);