import Link from "next/link";
import VerifiedList from "./VerifiedList";
import { requirePermission } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function Verified() {
  const profile = await requirePermission("catalog.manage");
  const db = createAdminClient();
  if (!profile || !db) return <p>წვდომა შეზღუდულია</p>;
  const items = new Map<string,{id:string;name:string;revision:string}>();
  for (let start=0;;start+=100) {
    const {data:logs,error} = await db.from("audit_log").select("entity_id,metadata,id")
      .eq("action","draft_gallery_copy_review_v1").order("id").range(start,start+99);
    if (error) return <p>სია ვერ ჩაიტვირთა</p>;
    if (!logs.length) break;
    const {data:rows,error:failure} = await db.from("products").select("id,name_ka,updated_at")
      .eq("status","draft").not("catalog_audit_applied_at","is",null).in("id",logs.map(log=>log.entity_id));
    if (failure) return <p>პროდუქტები ვერ ჩაიტვირთა</p>;
    for (const row of rows) {
      if (logs.some(log=>log.entity_id===row.id && log.metadata?.revision===row.updated_at))
        items.set(row.id,{id:row.id,name:row.name_ka || row.id,revision:row.updated_at});
    }
    if (logs.length<100) break;
  }
  return <main className="space-y-5">
    <Link href="/admin/audited-products">აუდიტ-დამტკიცებული პროდუქტები</Link>
    <h1 className="text-2xl">ფოტოები და აღწერა შემოწმებულია ({items.size})</h1>
    {!items.size && <p>შემოწმებული Draft ჯერ არ არის.</p>}
    <VerifiedList items={[...items.values()]} canPublish={["owner","admin"].includes(profile.role)} />
  </main>;
}
