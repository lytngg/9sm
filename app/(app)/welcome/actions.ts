"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Takes over a placeholder profile: its name, title, team, clients and tasks.
export async function claim(placeholderId: string) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_profile", { p_placeholder: placeholderId });
  if (error) redirect(`/welcome?error=${encodeURIComponent("That did not work. Pick again, or set your profile up by hand.")}`);
  revalidatePath("/", "layout");
  redirect("/briefs?who=mine");
}
