"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { reportPriorDelivery } from "@/app/admin/orders/actions";

export function PriorDelivery({ id, label, date, paid, owner }: {
  id: string; label: string; date: string | null; paid: boolean; owner: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [status, setStatus] = useState("");
  const [tracking, setTracking] = useState("");
  const [day, setDay] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const valid = confirmed && tracking === label.slice(1) && Boolean(date || day);
  return (
    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950">
      {date && <div role="status">
        <p className="font-semibold">უკვე ჩაბარებულია · {date.split("-").reverse().join(".")}</p>
        <p>ხელახალი წარმოება დაბლოკილია. {paid ? "გადაამოწმე ჩაბარების დასრულება." : "ველოდებით ბანკის ხელმოწერილ დასტურს."}</p>
      </div>}
      {owner && (!date || paid) && <details>
        <summary className="cursor-pointer font-semibold">{date ? "ჩაბარების დასრულება" : "შეკვეთა უკვე ჩააბარე?"}</summary>
        <form className="mt-2 space-y-3" onSubmit={event => {
          event.preventDefault();
          if (!valid || pending) return;
          start(async () => {
            try {
              const result = await reportPriorDelivery({ id, tracking, date: day, confirmed, finalize: Boolean(date) });
              setStatus(result.message);
              router.refresh();
            } catch { setStatus("კავშირი შეწყდა. ხელახლა ცდამდე განაახლე გვერდი."); }
          });
        }}>
          {!date && <>
            <p>ჩანაწერი დაბლოკავს ხელახალ ბეჭდვას. ბანკის ხელმოწერილი დასტურის შემდეგ შეკვეთა მიწოდებულად აღირიცხება. თუ გადახდა უკვე დადასტურებულია, ჩაბარება ცალკე დაასრულე.</p>
            <label className="block">ჩაბარების თარიღი
              <input className="mt-1 block w-full min-w-0 rounded-lg border bg-white p-2" type="date" required value={day} onChange={e => setDay(e.target.value)} />
            </label>
          </>}
          <label className="block">შეკვეთის ნომერი # ნიშნის გარეშე
            <input className="mt-1 block w-full rounded-lg border bg-white p-2" autoComplete="off" required value={tracking} onChange={e => setTracking(e.target.value.trim().toUpperCase())} />
          </label>
          <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />ვადასტურებ, რომ მომხმარებელმა შეკვეთა მიიღო.</label>
          <button className="w-full rounded-lg bg-stone-900 p-2 text-white disabled:opacity-50" disabled={pending || !valid}>
            {pending ? "ინახება…" : date ? "დასრულება ხელახალი ბეჭდვის გარეშე" : "შიდა ჩანაწერის შენახვა"}
          </button>
        </form>
      </details>}
      {status && <p role="status">{status}</p>}
    </div>
  );
}
