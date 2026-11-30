"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireProfile, requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CHANNELS, str } from "@/lib/workspace";
import { BUDGET_KINDS, BUDGET_STATUSES, CURRENCIES } from "@/lib/money";

function back(clientId: string, month?: string, error?: string): never {
  revalidatePath(`/c/${clientId}/budget`);
  revalidatePath("/budgets");
  const p = new URLSearchParams();
  if (month) p.set("m", month.slice(0, 7));
  if (error) p.set("error", error);
  const qs = p.toString();
  redirect(`/c/${clientId}/budget${qs ? `?${qs}` : ""}`);
}
const amount = (v: string) => {
  const n = Number(v.replace(/,/g, ""));
  return Number.isFinite(n) && n >= 0 && n < 1e9 ? Math.round(n * 100) / 100 : null;
};

// The usual monthly figure, and its currency.
export async function setBudget(clientId: string, formData: FormData) {
  await requireStaff();
  const value = str(formData, "amount") ? amount(str(formData, "amount")) : null;
  const currency = CURRENCIES.includes(str(formData, "currency")) ? str(formData, "currency") : "USD";
  if (str(formData, "amount") && value === null) back(clientId, str(formData, "month"), "Type the budget as a number.");
  const supabase = await createClient();
  const { error } = await supabase.from("clients").update({ monthly_budget: value, budget_currency: currency }).eq("id", clientId);
  back(clientId, str(formData, "month"), error ? "The budget did not save." : undefined);
}

// A different figure for this month only. Empty goes back to the usual one.
export async function setMonthBudget(clientId: string, month: string, formData: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const raw = str(formData, "amount");
  if (!raw) {
    await supabase.from("budget_months").delete().eq("client_id", clientId).eq("month", month);
    back(clientId, month);
  }
  const value = amount(raw);
  if (value === null) back(clientId, month, "Type the budget as a number.");
  const { error } = await supabase.from("budget_months").upsert({ client_id: clientId, month, amount: value });
  back(clientId, month, error ? "That did not save." : undefined);
}

export async function addItem(clientId: string, formData: FormData) {
  await requireStaff();
  const date = str(formData, "date");
  const title = str(formData, "title");
  const kind = str(formData, "kind");
  const value = amount(str(formData, "amount"));
  if (!date || !title || !BUDGET_KINDS.includes(kind) || value === null) back(clientId, date, "Add the date, what it is and what it costs.");
  const supabase = await createClient();
  const { error } = await supabase.from("budget_items").insert({
    client_id: clientId,
    on_date: date,
    kind,
    title,
    amount: value,
    channel: CHANNELS.includes(str(formData, "channel")) ? str(formData, "channel") : null,
    notes: str(formData, "notes") || null,
  });
  back(clientId, date, error ? "That did not save." : undefined);
}

export async function setItemStatus(clientId: string, itemId: string, month: string, status: string) {
  await requireStaff();
  if (!BUDGET_STATUSES.includes(status)) back(clientId, month, "Unknown status.");
  const supabase = await createClient();
  const { error } = await supabase.from("budget_items").update({ status }).eq("id", itemId).eq("client_id", clientId);
  back(clientId, month, error ? "Could not update that." : undefined);
}

export async function deleteItem(clientId: string, itemId: string, month: string) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.from("budget_items").delete().eq("id", itemId).eq("client_id", clientId);
  back(clientId, month, error ? "Could not delete that." : undefined);
}

export async function addWinner(clientId: string, itemId: string, month: string, formData: FormData) {
  await requireStaff();
  const username = str(formData, "username");
  const prize = str(formData, "prize");
  if (!username || !prize) back(clientId, month, "Add the winner's username and what they won.");
  const supabase = await createClient();
  const { error } = await supabase.from("giveaway_winners").insert({
    item_id: itemId,
    client_id: clientId,
    username,
    prize,
    platform: CHANNELS.includes(str(formData, "platform")) ? str(formData, "platform") : null,
    pay_to: str(formData, "pay_to") || null,
  });
  back(clientId, month, error ? "The winner did not save." : undefined);
}

export async function deleteWinner(clientId: string, winnerId: string, month: string) {
  await requireStaff();
  const supabase = await createClient();
  await supabase.from("giveaway_winners").delete().eq("id", winnerId).eq("client_id", clientId);
  back(clientId, month);
}

// Clients and staff. The database function checks the person belongs to this client.
export async function markPaid(clientId: string, winnerId: string, month: string, paid: boolean) {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_winner_paid", { p_winner: winnerId, p_paid: paid });
  back(clientId, month, error ? "Could not update that winner." : undefined);
}
