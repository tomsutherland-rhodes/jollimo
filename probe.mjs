const label = process.env.PROBE_LABEL || "probe";
const started = Date.now();
try {
  const response = await fetch("https://api.vercel.com/", { signal: AbortSignal.timeout(15000) });
  console.log(`${label} -> ${response.status} in ${Date.now() - started}ms`);
} catch (error) {
  console.log(`${label} -> FAIL ${error.cause?.code || error.cause?.message || error.message} after ${Date.now() - started}ms`);
}
