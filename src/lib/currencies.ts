// The currencies an event can be in, and how each one is written.
//
// The list is the one the old product offered, which is the list this app's first users need. A code
// with no entry here still works — the figures just print without a symbol, which is better than
// printing the wrong one.
//
// `name` is used in prose ("costs are per person in euros"), `symbol` in a figure.

export interface Currency {
  code: string;
  symbol: string;
  /** Lower case, plural, as it reads mid-sentence. */
  name: string;
}

export const CURRENCIES: Currency[] = [
  { code: "SGD", symbol: "S$", name: "Singapore dollars" },
  { code: "ZAR", symbol: "R", name: "rand" },
  { code: "CNY", symbol: "¥", name: "yuan" },
  { code: "USD", symbol: "$", name: "US dollars" },
  { code: "GBP", symbol: "£", name: "pounds" },
  { code: "EUR", symbol: "€", name: "euros" },
  { code: "AUD", symbol: "A$", name: "Australian dollars" },
];

export const DEFAULT_CURRENCY = "SGD";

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
