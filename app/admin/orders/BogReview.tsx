import { createAdminClient } from "@/lib/supabase/admin";
import { describeBogReview, type BogEvent } from "@/lib/payments/bog-callback";
import { BogRouteCheck } from "./BogRouteCheck";

type ReviewItem = {
  code: string;
  date: string;
  total: number;
  attempt?: { id: string; provider_payment_id: string | null };
};

type EventRow = BogEvent & { payment_attempt_id: string; provider_payment_id: string };
const time = new Intl.DateTimeFormat("ka-GE", {
  timeZone: "Asia/Tbilisi", dateStyle: "short", timeStyle: "short",
});

// Server component. Only the owner sees bank references. Never pass event
// payloads, customer data or payment identifiers through to client controls.
export async function BogReview({ entries }: { entries: ReviewItem[] }) {
  const admin = createAdminClient() as any;
  const ids = entries.flatMap(item => item.attempt ? [item.attempt.id] : []);
  const { data, error } = admin && ids.length ? await admin.from("payment_provider_events")
    .select("payment_attempt_id,provider_payment_id,provider_status,signature_verified,receipt_verified,processing_status,failure_reason,received_at")
    .eq("provider", "bog").in("payment_attempt_id", ids)
    .order("received_at", { ascending: false }).limit(501) : { data: [], error: null };
  const incomplete = !admin || error || !data || data.length > 500;
  return (
    <details className="rounded-2xl border border-stone-200 bg-white p-4 text-sm" open={entries.length > 0}>
      <summary className="cursor-pointer font-semibold">საქართველოს ბანკი · შესამოწმებელი გადახდები ({entries.length})</summary>
      {entries.length > 0 && <p className="mt-3 text-xs leading-5">ხელახლა ნუ გადაახდევინებ. უკვე ჩაბარებული შეკვეთა წარმოებაში აღარ გაუშვა.</p>}
      {incomplete ? <p role="alert" className="mt-3">ისტორია სრულად ვერ ჩაიტვირთა. განაახლე გვერდი.</p> :
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {entries.map(({ code, date, total, attempt }) => {
            const rows = (data as EventRow[]).filter(e => e.payment_attempt_id === attempt?.id &&
              e.provider_payment_id === attempt.provider_payment_id);
            const { receipt, signed, message, reason } = describeBogReview(rows);
            return (
              <section key={code} className="min-w-0 rounded-xl bg-stone-50 p-4 text-xs leading-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm">#{code} · {total.toFixed(2)} ₾</strong><span>{date}</span>
                </div>
                <p className="mt-2">BOG order_id <code className="select-all break-all">{attempt?.provider_payment_id || "უცნობია"}</code></p>
                <p>ქვითარი · {receipt ? [receipt.provider_status, time.format(new Date(receipt.received_at))].join(" · ") : "ჩანაწერი არ ჩანს"}</p>
                <p>ხელმოწერილი შეტყობინება · {signed ? [signed.provider_status, signed.processing_status, time.format(new Date(signed.received_at))].join(" · ") : "ჩანაწერი არ ჩანს"}</p>
                <p className="mt-2 font-medium text-amber-900">{message} {reason && <code className="break-all">{reason}</code>}</p>
              </section>
            );
          })}
        </div>}
      <BogRouteCheck />
    </details>
  );
}
