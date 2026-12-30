import { createAdminClient } from "@/lib/supabase/admin";

type Pending = {
  code: string;
  createdAt: string;
  attempt?: { id: string; provider_payment_id: string | null };
};

const messages: Record<string, string> = {
  missing: "ბანკის ქვითარი დასრულებულია. ხელმოწერილი დასტური ჯერ არ დამუშავებულა. ხელმეორედ ნუ გადაახდევინებ.",
  mismatch: "ქვითრის მონაცემები ან სტატუსი გადასამოწმებელია. დაუკავშირდი ბანკს.",
  unavailable: "ქვითრის წაკითხვა ვერ მოხერხდა. გადახდა ჯერ არ დადასტურებულა.",
};

// Only rendered by the owner-gated server page. Never pass the queue to clients.
export async function BogRecoveryAlerts({ pending }: { pending: Pending[] }) {
  const admin = createAdminClient() as any;
  if (!admin) return null;
  const ids = pending.flatMap(row => row.attempt ? [row.attempt.id] : []);
  const [verified, checks] = await Promise.all([
    admin.from("bog_verified_callbacks").select("bank_id,tries,failure")
      .is("finished_at", null).lt("received_at", new Date(Date.now() - 90_000).toISOString())
      .order("received_at").limit(25),
    ids.length ? admin.from("bog_receipt_checks").select("attempt_id,outcome")
      .in("attempt_id", ids) : { data: [], error: null },
  ]);
  const alerts: string[] = [];
  if (process.env.VERCEL_ENV === "production" && !process.env.CRON_SECRET?.trim()) {
    alerts.push("ავტომატური შემოწმება გამორთულია. საჭიროა სერვერის პარამეტრების გადამოწმება.");
  }
  if (verified.error || checks.error) alerts.push("საბანკო შემოწმებების სია სრულად ვერ ჩაიტვირთა.");
  const waiting = new Set<string>();
  for (const job of verified.data ?? []) {
    const item = pending.find(row => row.attempt?.provider_payment_id === job.bank_id);
    waiting.add(job.bank_id);
    const label = item ? "#" + item.code : "BOG " + job.bank_id;
    const step = job.failure === "delivery" ? "ჩაბარების აღრიცხვა" : "ხელმოწერილი შეტყობინების დამუშავება";
    alerts.push(label + " · " + step + (job.tries >= 8
      ? " ვერ დასრულდა. საჭიროა ხელით შემოწმება."
      : " შეფერხდა. სისტემა ხელახლა სცდის."));
  }
  for (const row of pending) {
    if (row.attempt?.provider_payment_id && waiting.has(row.attempt.provider_payment_id)) continue;
    const check = checks.data?.find((item: { attempt_id: string }) => item.attempt_id === row.attempt?.id);
    const age = Date.now() - Date.parse(row.createdAt);
    const message = check ? messages[check.outcome] :
      (age >= 15 * 60_000 && age <= 24 * 3600_000 ? "გადახდის შედეგი ჯერ უცნობია. შეამოწმე ქვითარი გადახდის სესიებში." : null);
    if (message) alerts.push("#" + row.code + " · " + message);
  }
  if (!alerts.length) return null;
  return (
    <section role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
      <h2 className="font-semibold">დაგვიანებული საბანკო დადასტურებები</h2>
      <ul className="mt-2 grid grid-cols-1 gap-2 break-words text-xs leading-5 sm:text-sm">
        {alerts.map((line, i) => <li key={i}>{line}</li>)}
      </ul>
    </section>
  );
}
