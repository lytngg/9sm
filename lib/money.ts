export const CURRENCIES = ["USD", "EUR", "GBP", "USDT", "USDC"];

// Shows an amount with its currency. Stablecoins have no symbol, so they get the code.
export function money(amount: number, currency: string) {
  const n = Math.round(amount * 100) / 100;
  if (["USD", "EUR", "GBP"].includes(currency)) {
    return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
  }
  return `${n.toLocaleString("en", { maximumFractionDigits: 2 })} ${currency}`;
}

export const BUDGET_KINDS = ["Giveaway", "Codes", "Activation", "Other"];
export const BUDGET_STATUSES = ["Planned", "Live", "Done", "Cancelled"];

type Item = { amount: number | string; status: string };
// Spent is what has happened. Planned is what is still to come. Cancelled counts for nothing.
export function totals(items: Item[], budget: number | null) {
  const sum = (list: Item[]) => list.reduce((a, i) => a + Number(i.amount), 0);
  const spent = sum(items.filter((i) => i.status === "Done"));
  const planned = sum(items.filter((i) => i.status === "Planned" || i.status === "Live"));
  const used = spent + planned;
  return { spent, planned, used, left: budget === null ? null : budget - used, over: budget !== null && used > budget ? used - budget : 0 };
}
