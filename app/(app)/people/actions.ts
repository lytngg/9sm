"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { str, TEAMS } from "@/lib/workspace";

// Admins only. The database function checks this again.
export async function updateStaff(id: string, formData: FormData) {
  const me = await requireStaff();
  if (!me.is_admin) redirect("/people");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_profile", {
    p_id: id,
    p_title: str(formData, "title"),
    p_team: TEAMS.includes(str(formData, "team")) ? str(formData, "team") : "",
    p_admin: formData.get("admin") === "on",
    p_lead: formData.get("lead") === "on",
  });
  revalidatePath("/", "layout");
  redirect(error ? `/people?error=${encodeURIComponent("That did not save.")}` : "/people");
}
