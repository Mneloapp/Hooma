"use client";

import { useState, useTransition } from "react";
import { checkBogRoutesAction } from "./actions";

export function BogRouteCheck() {
  const [busy, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <div className="mt-3 space-y-2 text-xs leading-5">
      <button type="button" disabled={busy} className="rounded-xl border px-4 py-3 font-medium hover:bg-stone-50 disabled:opacity-60"
        onClick={() => start(async () => {
          try { setMessage(await checkBogRoutesAction()); }
          catch { setMessage("შემოწმება ვერ დასრულდა. სცადე მოგვიანებით."); }
        })}>
        {busy ? "მოწმდება…" : "BOG მისამართების შემოწმება"}
      </button>
      <p role="status" className="whitespace-pre-line">{busy ? "" : message}</p>
    </div>
  );
}
