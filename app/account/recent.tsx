import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { createClient, requireRole } from "@/lib/supabase/server";
import { LocalizedText } from "@/components/LocalizedText";
import { ORDER_HISTORY_POSTGREST_FILTER } from "@/lib/orders/visibility";

type Recent = { tracking_code:string; id:string; total:number; fulfillment_status:string; payment_status:string; test_mode:boolean };
const stages: Record<string,[string,string]> = {
  order_received:["მიღებულია","Received"], confirmed:["დადასტურებულია","Confirmed"],
  production_queued:["დადასტურებულია","Confirmed"], in_production:["მზადდება","In production"],
  quality_check:["ხარისხის კონტროლი","Quality check"], ready_for_delivery:["მზადაა","Ready"],
  out_for_delivery:["კურიერთანაა","Out for delivery"],delivered:["მიწოდებულია","Delivered"],
  cancelled:["გაუქმებულია","Cancelled"],review_required:["გადახდა მოწმდება","Checking payment"],
  refunded:["თანხა დაბრუნებულია","Refunded"],
};

export async function RecentOrders() {
  const profile = await requireRole("customer");
  if (!profile) return null;
  const db = await createClient();
  const owner = await db?.from("customers").select("id").eq("profile_id", profile.id).maybeSingle();
  const customer = owner?.data as { id: string } | null;
  const result = customer ? await db?.from("orders")
    .select("id,tracking_code,total,fulfillment_status,payment_status,test_mode")
    .eq("customer_id", customer.id)
    .or(ORDER_HISTORY_POSTGREST_FILTER).order("updated_at",{ascending:false}).limit(3) : owner && !owner.error ? { data: [], error: null } : null;
  const rows = (result?.data ?? []) as unknown as Recent[];
  return <section>
    <Link href="/account/orders" className="flex items-center justify-between py-3 text-lg font-medium">
      <LocalizedText ka="ბოლო შეკვეთები" en="Recent orders"/><ArrowUpRight size={20}/>
    </Link>
    {!result || result.error ? <p role="alert"><LocalizedText ka="შეკვეთები ვერ ჩაიტვირთა" en="Unable to load orders"/></p>
      : !rows.length ? <p className="text-sm text-hooma-muted"><LocalizedText ka="ჯერ შეკვეთები არ გაქვს" en="No orders yet"/></p>
      : rows.map(o=>{
        const stage=stages[o.payment_status] ?? stages[o.fulfillment_status] ?? ["მოწმდება","Checking"];
        return <Link href={"/account/orders#order-"+o.id} key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 py-4 text-sm">
          <span>#{o.tracking_code ?? o.id.slice(0,8)}{o.test_mode && " · TEST"}</span>
          <span><LocalizedText ka={stage[0]} en={stage[1]}/></span>
          <strong className="tabular-nums">{Number(o.total).toFixed(2)} ₾</strong>
        </Link>;
      })}
  </section>;
}
