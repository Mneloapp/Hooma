"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { manageDraftAutomation } from "@/app/admin/catalog-agent/audit-actions";

export function DraftAutomation() {
  const router = useRouter();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    manageDraftAutomation("status").then(result => {
      if (result.error) setMessage(result.error);
      else setEnabled(result.enabled);
    }).catch(() => setMessage("სტატუსი ვერ ჩაიტვირთა."));
  }, []);

  async function run(operation: "enable" | "disable" | "batch") {
    setBusy(true);
    setMessage("");
    let scanned = 0;
    let prepared = 0;
    try {
      if (operation !== "batch") {
        const result = await manageDraftAutomation(operation);
        if (result.error) { setMessage(result.error); return; }
        setEnabled(result.enabled);
        if (!result.enabled) return;
      }
      let cursor: string | null = null;
      do {
        let result = await manageDraftAutomation("batch", cursor);
        for (let retry = 1; result.error && retry <= 3; retry++) {
          setMessage(`კავშირი შეფერხდა. ხელახალი ცდა ${retry}/3`);
          await new Promise(resolve => setTimeout(resolve, retry * 1500));
          result = await manageDraftAutomation("batch", cursor);
        }
        if (result.error) { setMessage(result.error); return; }
        if (!result.enabled) { setEnabled(false); return; }
        scanned += result.scanned;
        prepared += result.prepared;
        cursor = result.next;
        setMessage(`შემოწმდა ${scanned} · მომზადდა ${prepared} · გადასახედია ${scanned - prepared}`);
      } while (cursor);
    } catch {
      setMessage("დამუშავება შეწყდა. შენახული შედეგები დაცულია, შეგიძლია გააგრძელო.");
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  return <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-hooma-text/10 bg-white/70 p-4">
    <div>
      <h2 className="font-semibold">Draft-ის ავტომატური მომზადება</h2>
      <p className="mt-1 text-sm text-hooma-muted">აუდიტის ტექსტი, ფოტოები და მიახლოებითი ზომები · გამოქვეყნება მხოლოდ ხელით</p>
      {message && <p role="status" className="mt-2 text-sm">{message}</p>}
    </div>
    <div className="flex flex-wrap items-center gap-3">
      {busy && <LoaderCircle size={18} className="animate-spin" />}
      {enabled && <button type="button" disabled={busy} onClick={() => run("batch")} className="rounded-lg border px-4 py-3 text-sm disabled:opacity-50">დარჩენილი აუდიტების გადატანა</button>}
      {enabled !== null && <button type="button" disabled={busy}
        onClick={() => run(enabled ? "disable" : "enable")}
        className="rounded-lg bg-hooma-text px-4 py-3 text-sm text-white disabled:opacity-50">
        {enabled ? "ავტომატიზაციის გამორთვა" : "ჩართვა და წინა აუდიტების გადატანა"}
      </button>}
    </div>
  </section>;
}
