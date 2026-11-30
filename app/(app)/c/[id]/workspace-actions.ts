"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireProfile, requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CHANNELS, OFFER_KINDS, OFFER_PRODUCTS, REQUEST_KINDS, STAGES, str } from "@/lib/workspace";
import { uploadClientFile } from "@/lib/files";

// Every action re-checks the role here, and the database rules check again.
function back(path: string, error?: string): never {
  revalidatePath(path.split("?")[0]);
  redirect(error ? `${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(error)}` : path);
}

export async function addCalendarEntry(clientId: string, formData: FormData) {
  await requireStaff();
  const path = `/c/${clientId}/calendar`;
  const date = str(formData, "date");
  const text = str(formData, "text");
  if (!date || !text) back(path, "Give the entry a date and a description.");
  const supabase = await createClient();
  const { error } = await supabase.from("calendar_entries").insert({
    client_id: clientId,
    date,
    kind: str(formData, "kind") === "note" ? "note" : "event",
    text,
  });
  back(path, error ? "Could not add that entry." : undefined);
}

export async function deleteCalendarEntry(clientId: string, entryId: string) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.from("calendar_entries").delete().eq("id", entryId).eq("client_id", clientId);
  back(`/c/${clientId}/calendar`, error ? "Could not remove that entry." : undefined);
}

export async function addRequest(clientId: string, formData: FormData) {
  await requireProfile();
  const path = `/c/${clientId}/calendar`;
  const kind = str(formData, "kind");
  const date = str(formData, "date");
  const details = str(formData, "details");
  if (!REQUEST_KINDS.includes(kind) || !date || !details) back(path, "Pick what it is, the date, and tell us about it.");
  const supabase = await createClient();
  const upload = await uploadClientFile(supabase, clientId, "requests", formData.get("file"), true);
  if (upload.error) back(path, upload.error);
  const { error } = await supabase
    .from("requests")
    .insert({ client_id: clientId, for_date: date, kind, details, attachment_path: upload.path });
  back(`${path}?m=${date.slice(0, 7)}`, error ? "That did not save. Try again." : undefined);
}

export async function setRequestStatus(clientId: string, requestId: string, status: string) {
  await requireStaff();
  const path = `/c/${clientId}/calendar`;
  if (!["New", "Scheduled", "Done"].includes(status)) back(path);
  const supabase = await createClient();
  const { error } = await supabase.from("requests").update({ status }).eq("id", requestId).eq("client_id", clientId);
  back(path, error ? "Could not update that request." : undefined);
}

export async function deleteRequest(clientId: string, requestId: string) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.from("requests").delete().eq("id", requestId).eq("client_id", clientId);
  back(`/c/${clientId}/calendar`, error ? "Could not delete that request." : undefined);
}

export async function addPost(clientId: string, formData: FormData) {
  await requireStaff();
  const path = `/c/${clientId}/posts`;
  const channels = formData.getAll("channels").map(String).filter((c) => CHANNELS.includes(c));
  const body = str(formData, "body");
  const date = str(formData, "date");
  const time = str(formData, "time");
  if (!channels.length) back(path, "Pick at least one channel.");
  if (!body || !date || !time) back(path, "Write the post and set a date and time.");
  const supabase = await createClient();
  const upload = await uploadClientFile(supabase, clientId, "posts", formData.get("image"));
  if (upload.error) back(path, upload.error);
  const isOffer = formData.get("is_offer") === "on";
  const product = str(formData, "offer_product");
  const kind = str(formData, "offer_kind");
  const { error } = await supabase.from("posts").insert({
    client_id: clientId,
    channels,
    publish_date: date,
    publish_time: time,
    body,
    image_path: upload.path,
    is_offer: isOffer,
    offer_product: isOffer && OFFER_PRODUCTS.includes(product) ? product : null,
    offer_kind: isOffer && OFFER_KINDS.includes(kind) ? kind : null,
    // Checked by the database against the shared list.
    ...(str(formData, "content_type") ? { content_type: str(formData, "content_type") } : {}),
  });
  back(path, error ? "Could not save that post." : undefined);
}

export async function setPostStage(clientId: string, postId: string, status: string) {
  await requireStaff();
  const path = `/c/${clientId}/posts`;
  if (!(STAGES as readonly string[]).includes(status)) back(path);
  const supabase = await createClient();
  if (status === "Posted") {
    const { data: c } = await supabase.from("clients").select("*").eq("id", clientId).maybeSingle();
    if (c?.paused_at) back(path, "Posting is paused for this client. Resume it on the Overview tab first.");
  }
  const { error } = await supabase.from("posts").update({ status }).eq("id", postId).eq("client_id", clientId);
  back(path, error ? "Could not move that post." : undefined);
}

export async function deletePost(clientId: string, postId: string) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.from("posts").delete().eq("id", postId).eq("client_id", clientId);
  back(`/c/${clientId}/posts`, error ? "Could not delete that post." : undefined);
}

// Operators approve a post or send it back with a note.
export async function reviewPost(clientId: string, postId: string, approve: boolean, formData: FormData) {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_post", {
    p_post: postId,
    p_approve: approve,
    p_feedback: approve ? null : str(formData, "feedback"),
  });
  const from = formData.get("from") === "calendar" ? "calendar" : "posts";
  back(`/c/${clientId}/${from}`, error ? "That post is no longer waiting for your review." : undefined);
}

export async function setLiveUrl(clientId: string, postId: string, formData: FormData) {
  await requireStaff();
  const path = `/c/${clientId}/posts`;
  const url = str(formData, "live_url");
  if (url && !/^https:\/\//.test(url)) back(path, "Paste the full link to the live post, starting with https://");
  const supabase = await createClient();
  const { error } = await supabase.from("posts").update({ live_url: url || null }).eq("id", postId).eq("client_id", clientId);
  back(path, error ? "Could not save that link." : undefined);
}

export async function setContentType(clientId: string, postId: string, formData: FormData) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.from("posts").update({ content_type: str(formData, "content_type") || null }).eq("id", postId).eq("client_id", clientId);
  back(`/c/${clientId}/posts`, error ? "Could not set the content type." : undefined);
}
