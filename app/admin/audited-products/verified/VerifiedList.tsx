"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { publishVerifiedAction } from "@/app/admin/products/actions";

type Item = { id: string; name: string; revision: string };
const key = (item: Item) => item.id + ":" + item.revision;

export default function VerifiedList({ items, canPublish }: { items: Item[]; canPublish: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState(new Set<string>());
  const [pending, setPending] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);
  const chosen = items.filter(item => selected.has(key(item)));
  const all = chosen.length === items.length;

  async function publish() {
    if (pending || !chosen.length || !window.confirm(
      "ადასტურებ, რომ ყველა მონიშნული პროდუქტის კომერციული გამოყენებისა და ფოტოების გამოქვეყნების უფლებები გადამოწმებულია და დოკუმენტურად დასტურდება?\n\nგაყიდვაში გამოქვეყნდება " + chosen.length + " პროდუქტი."
    )) return;
    setPending(true);
    setMessages([]);
    try {
      for (let offset = 0; offset < chosen.length; offset += 50) {
        const data = new FormData();
        data.set("confirm_bulk_publication", "true");
        for (const item of chosen.slice(offset, offset + 50)) {
          data.append("product_ids", item.id);
          data.set("revision:" + item.id, item.revision);
        }
        const result = await publishVerifiedAction(data);
        setMessages(previous => [...previous, result.message || "შედეგი უცნობია.",
          ...(result.failures ?? []).map(f => f.name + ": " + f.message)]);
        if (!result.ok && !result.failures?.length) break;
      }
    } catch {
      setMessages(previous => [...previous, "კავშირი შეწყდა. ხელახლა ცდამდე გადაამოწმე სია."]);
    } finally {
      setSelected(new Set());
      setPending(false);
      router.refresh();
    }
  }

  return <section>
    {canPublish && items.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-stone-100 p-4">
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" disabled={pending} checked={all}
          ref={node => { if (node) node.indeterminate = !all && chosen.length > 0; }}
          onChange={() => setSelected(new Set(all ? [] : items.map(key)))} />
        ყველას მონიშვნა ({chosen.length}/{items.length})
      </label>
      <button type="button" disabled={pending || !chosen.length} onClick={publish}
        className="rounded-lg bg-emerald-900 px-4 py-3 text-sm text-white disabled:opacity-50">
        {pending ? "მიმდინარეობს გამოქვეყნება…" : "მონიშნულების გამოქვეყნება (" + chosen.length + ")"}
      </button>
    </div>}
    <div role="status" className="text-sm">{messages.map((message,index) =>
      <p className="my-2" key={index}>{message}</p>)}</div>
    {items.map(item => <div key={key(item)} className="flex items-center gap-3 border-b py-3">
      {canPublish && <input type="checkbox" aria-label={item.name} disabled={pending}
        checked={selected.has(key(item))} onChange={event => {
          const next = new Set(selected);
          if (event.target.checked) next.add(key(item));
          else next.delete(key(item));
          setSelected(next);
        }} />}
      <Link className="min-w-0 break-words underline" href={"/admin/products/"+item.id}>{item.name}</Link>
    </div>)}
  </section>;
}
