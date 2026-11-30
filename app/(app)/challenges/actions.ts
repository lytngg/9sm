"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/workspace";
import { uploadClientFile } from "@/lib/files";

function back(error?: string): never {
  revalidatePath("/challenges");
  redirect(error ? `/challenges?error=${encodeURIComponent(error)}` : "/challenges");
}
const HOURS: Record<string, number> = { "24": 24, "48": 48, "72": 72, "120": 120, "168": 168 };

// Leads and admins only. The database checks this too.
export async function setChallenge(formData: FormData) {
  const me = await requireStaff();
  if (!me.is_admin && !me.is_lead) back("Only a lead can set a challenge.");
  const title = str(formData, "title");
  const prompt = str(formData, "prompt");
  const hours = HOURS[str(formData, "hours")] ?? 48;
  if (!title || !prompt) back("Give the challenge a name and say what people should write.");
  const supabase = await createClient();
  const upload = await uploadClientFile(supabase, "internal", "challenges", formData.get("image"));
  if (upload.error) back(upload.error);
  const { data, error } = await supabase
    .from("challenges")
    .insert({ title, prompt, image_path: upload.path, closes_at: new Date(Date.now() + hours * 3600000).toISOString() })
    .select("id")
    .single();
  if (error || !data) back("That challenge did not save.");
  // Tell the social and community teams it is open.
  const { data: team } = await supabase.from("profiles").select("id").eq("role", "staff").in("team", ["Social", "Community"]);
  const notes = (team ?? []).filter((p) => p.id !== me.id).map((p) => ({ user_id: p.id, body: `New challenge: ${title}`, link: "/challenges" }));
  if (notes.length) await supabase.from("notifications").insert(notes);
  back();
}

export async function enter(challengeId: string, formData: FormData) {
  const me = await requireStaff();
  const body = str(formData, "body");
  if (!body) back("Write your entry first.");
  const supabase = await createClient();
  const { error } = await supabase.from("challenge_entries").upsert({ challenge_id: challengeId, author: me.id, body }, { onConflict: "challenge_id,author" });
  back(error ? "Entries are closed for that one." : undefined);
}

export async function pickWinner(challengeId: string, entryId: string, formData: FormData) {
  const me = await requireStaff();
  if (!me.is_admin && !me.is_lead) back("Only a lead can pick the winner.");
  const supabase = await createClient();
  const { data: entry } = await supabase.from("challenge_entries").select("id, author").eq("id", entryId).eq("challenge_id", challengeId).maybeSingle();
  if (!entry) back("That entry could not be found.");
  const { data: ch, error } = await supabase
    .from("challenges")
    .update({ winner_entry: entryId, feedback: str(formData, "feedback") || null })
    .eq("id", challengeId)
    .select("title")
    .single();
  if (error || !ch) back("Could not save the winner.");
  const { data: all } = await supabase.from("challenge_entries").select("author").eq("challenge_id", challengeId);
  const notes = (all ?? [])
    .filter((e) => e.author !== me.id)
    .map((e) => ({ user_id: e.author, body: e.author === entry!.author ? `You won: ${ch!.title}` : `Result is in: ${ch!.title}`, link: "/challenges" }));
  if (notes.length) await supabase.from("notifications").insert(notes);
  back();
}

export async function deleteChallenge(challengeId: string) {
  const me = await requireStaff();
  if (!me.is_admin && !me.is_lead) back("Only a lead can remove a challenge.");
  const supabase = await createClient();
  await supabase.from("challenges").delete().eq("id", challengeId);
  back();
}
