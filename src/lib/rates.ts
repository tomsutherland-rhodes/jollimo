// Live exchange rates for the fee. Falls back to hardcoded estimates if the API is unreachable.

const FALLBACK: Record<string, number> = {
  SGD: 1,
  USD: 0.75,
  AUD: 1.1,
  GBP: 0.6,
  EUR: 0.7,
  CNY: 5.0,
  ZAR: 13,
};

let cached: Record<string, number> | null = null;
let lastFetch = 0;

// Free API, no key needed. Returns rates relative to SGD.
async function fetchRates(): Promise<Record<string, number>> {
  // Never let a slow rate API hold up someone starting an event.
  const resp = await fetch("https://open.er-api.com/v6/latest/SGD", { signal: AbortSignal.timeout(3000) });
  if (!resp.ok) throw new Error("API returned " + resp.status);
  const data = await resp.json();
  if (data.result !== "success") throw new Error("API result: " + data.result);
  const out: Record<string, number> = {};
  for (const [cur, rate] of Object.entries(data.rates)) {
    out[cur] = rate as number;
  }
  return out;
}

/** Get the exchange rate from SGD to the given currency. Cached for 1 hour. */
export async function rateFor(currency: string): Promise<number> {
  if (currency === "SGD") return 1;
  const now = Date.now();
  if (!cached || now - lastFetch > 3600000) {
    try {
      cached = await fetchRates();
      lastFetch = now;
    } catch {
      // Back off for the hour as well. Otherwise an API that is down adds its timeout to
      // every single conversion, and starting an event in a foreign currency crawls.
      cached = { ...FALLBACK };
      lastFetch = now;
    }
  }
  return cached[currency] ?? FALLBACK[currency] ?? 1;
}

/** Convert an SGD amount to the given currency, rounded to a sensible precision. */
export async function convertFee(sgd: number, toCurrency: string): Promise<number> {
  const rate = await rateFor(toCurrency);
  const raw = sgd * rate;
  // Round: 50+ → nearest 10, 5+ → nearest whole, else 2 decimal places
  if (raw >= 50) return Math.round(raw / 10) * 10;
  if (raw >= 5) return Math.round(raw);
  return Math.round(raw * 100) / 100;
}