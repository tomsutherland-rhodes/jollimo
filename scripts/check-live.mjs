const base = process.env.JOLLIMO_BASE || "https://jollimo.com";

const checks = [
  ["/health?deep=1", "/health deep"],
  ["/atlas", "/atlas"],
  ["/login", "/login"],
  ["/shelf", "/shelf"],
  ["/book/midsummer/1/", "reader"],
  ["/book/indian-home-rule/1/", "windowed reader"],
  ["/book/indian-home-rule/", "book landing"],
  ["/writers/m-k-gandhi/", "writer"],
  ["/poets/sarojini-naidu/", "poet"],
];

const results = [];
for (const [path, label] of checks) {
  const started = Date.now();
  try {
    const response = await fetch(base + path, { redirect: "follow", signal: AbortSignal.timeout(25000) });
    const body = await response.text();
    results.push({ label, path, status: response.status, ms: Date.now() - started, health: path.startsWith("/health") ? body.slice(0, 160) : undefined });
  } catch (error) {
    results.push({ label, path, status: 0, ms: Date.now() - started, error: error.name });
  }
}

const loginStarted = Date.now();
try {
  const loginResponse = await fetch(base + "/login", {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "code=000000&password=not-a-real-password",
    signal: AbortSignal.timeout(25000),
  });
  results.push({ label: "login database probe", path: "/login POST", status: loginResponse.status, ms: Date.now() - loginStarted });
} catch (error) {
  results.push({ label: "login database probe", path: "/login POST", status: 0, ms: Date.now() - loginStarted, error: error.name });
}

console.table(results.map((row) => ({ check: row.label, status: row.status, ms: row.ms })));

let failed = false;
for (const row of results) {
  if (row.path === "/login POST" ? row.status !== 401 : row.status !== 200) {
    failed = true;
    console.error(`FAIL ${row.label} ${row.path} → ${row.status || row.error}`);
  }
  if (row.health) {
    try {
      const health = JSON.parse(row.health);
      if (!health.ok || health.database !== "up" || (row.path.startsWith("/health?deep") && health.write !== "up")) {
        failed = true;
        console.error(`FAIL database health: ${row.health}`);
      }
    } catch {
      failed = true;
      console.error(`FAIL health response is not JSON: ${row.health}`);
    }
  }
}

if (failed) process.exit(1);
console.log("live check passed");
