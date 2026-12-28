"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "./Button";
import { LocalizedText } from "./LocalizedText";

export default function RetryPage({ reset }: { reset: () => void }) {
  return <div className="mx-auto max-w-xl px-5 py-16">
    <h1 className="text-xl font-medium" role="alert"><LocalizedText ka="მონაცემები ვერ ჩაიტვირთა" en="Unable to load this page" /></h1>
    <button className="mt-5 rounded-lg bg-hooma-text px-5 py-3 text-white" onClick={reset}>
      <LocalizedText ka="ხელახლა ცდა" en="Try again" />
    </button>
  </div>;
}

export function RefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button type="button" variant="secondary" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
      {pending ? <LocalizedText ka="იტვირთება…" en="Loading…" /> : <LocalizedText ka="თავიდან ცდა" en="Try again" />}
    </Button>
  );
}
