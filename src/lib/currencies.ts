// The currencies an event can be in, and how each one is written.
//
// The ten most-traded currencies, with two substitutions: this account plans in rand and Singapore
// dollars and neither is in the top ten, so HKD and NZD give up their places. Adding one back is a
// line here and a line in the test that counts them.
//
// A code with no entry here still works — the figures print without a symbol, which is better than
// printing the wrong one — but the editor will not let one be chosen.
//
// `name` is used in prose ("costs are per person in yuan"), `symbol` in a figure. Two of these share
// a symbol in common use; the yen takes the disambiguated form so that a yuan figure reads as ¥.

export interface Currency {
  code: string;
  symbol: string;
  /** As it reads mid-sentence — "per person in yuan", "per person in US dollars". */
  name: string;
}

/** Roughly by how much they are traded, which is what "big ten" means. */
export const CURRENCIES: Currency[] = [
  { code: "USD", symbol: "$", name: "US dollars" },
  { code: "EUR", symbol: "€", name: "euros" },
  { code: "JPY", symbol: "JP¥", name: "yen" },
  { code: "GBP", symbol: "£", name: "pounds" },
  { code: "CNY", symbol: "¥", name: "yuan" },
  { code: "AUD", symbol: "A$", name: "Australian dollars" },
  { code: "CAD", symbol: "C$", name: "Canadian dollars" },
  { code: "CHF", symbol: "CHF", name: "Swiss francs" },
  { code: "SGD", symbol: "S$", name: "Singapore dollars" },
  { code: "ZAR", symbol: "R", name: "rand" },
];

export const DEFAULT_CURRENCY = "SGD";

/** True for a code the app offers. What the editor checks before accepting one. */
export function isCurrency(code: string | null | undefined): boolean {
  const wanted = String(code ?? "").trim().toUpperCase();
  return CURRENCIES.some((c) => c.code === wanted);
}

export function currencyFor(code: string | null | undefined): Currency {
  const wanted = String(code ?? "").trim().toUpperCase();
  return (
    CURRENCIES.find((c) => c.code === wanted) ?? {
      code: wanted || DEFAULT_CURRENCY,
      symbol: "",
      name: wanted || CURRENCIES[0].name,
    }
  );
}
