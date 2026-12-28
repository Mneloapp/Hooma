"use server";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function recordReview(id: string, revision: string) {
  const profile = await requirePermission("catalog.manage");
  const db = createAdminClient();
  if (!profile || !db || !["owner","admin"].includes(profile.role)) throw Error("Forbidden");
  const {data} = await db.from("products").select("id,updated_at,hero_image,short_description_ka,short_description")
    .eq("id",id).eq("status","draft").not("catalog_audit_applied_at","is",null).single();
  if (!data?.hero_image || !data.short_description_ka?.trim() || !data.short_description?.trim() || data.updated_at !== revision)
    throw Error("Draft შეიცვალა ან ფოტო ან აღწერა აკლია");
  const {error} = await db.from("audit_log").insert({actor_id:profile.id,action:"draft_gallery_copy_review_v1",entity_type:"product",entity_id:id,metadata:{revision:data.updated_at}});
  if (error) throw Error("შემოწმება ვერ შეინახა");
  redirect("/admin/audited-products/verified");
}
