"use client";

import { ChevronDown, ListFilter, LoaderCircle, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { catalogCategories, getCategory } from "@/data/catalog";
import { categoryPath } from "@/lib/seo";
import { useLanguage } from "./LanguageProvider";

export function CatalogSearch() {
  const path = usePathname();
  const params = useSearchParams();
  const inShop = path === "/shop" || path.startsWith("/shop/");
  const slug = inShop ? path.split("/")[2] || params.get("category") || "" : "";
  const category = getCategory(slug)?.slug ?? "";
  const query = inShop ? params.get("q") ?? "" : "";

  return <SearchForm key={path + "?" + params.toString()} category={category} query={query} />;
}

function SearchForm({ category, query }: { category: string; query: string }) {
  const { language } = useLanguage();
  const ka = language === "ka";
  const router = useRouter();
  const params = useSearchParams();
  const path = usePathname();
  const [pending, startTransition] = useTransition();
  const [scope, setScope] = useState(category);
  const selected = getCategory(scope);
  const label = ka ? selected?.nameKa : selected?.name;
  const all = ka ? "ყველა კატეგორია" : "All categories";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    const next = new URLSearchParams();
    if (term) next.set("q", term);
    if ((path === "/shop" || path.startsWith("/shop/")) && scope === category) {
      for (const key of ["subcategory", "material", "sort"]) {
        const value = params.get(key);
        if (value) next.set(key, value);
      }
    }
    const base = selected ? categoryPath(selected.slug) : "/shop";
    startTransition(() => router.push(next.size ? base + "?" + next.toString() : base));
  }

  return (
    <form role="search" aria-busy={pending} action="/shop" onSubmit={submit}
      className="flex min-w-0 items-center overflow-hidden rounded-lg border border-hooma-text/10 bg-hooma-panel/70 transition focus-within:border-hooma-accent focus-within:ring-2 focus-within:ring-hooma-accent/15">
      <div className="relative flex h-11 shrink-0 items-center border-r border-hooma-text/10">
        <span className="pointer-events-none absolute inset-0 grid place-items-center lg:hidden">
          <ListFilter size={17} className={selected ? "text-hooma-accent" : "text-hooma-muted"} />
        </span>
        <select name="category" aria-label={ka ? "ძიების კატეგორია" : "Search category"}
          value={scope} onChange={event => setScope(event.target.value)}
          className="relative h-11 w-11 cursor-pointer appearance-none bg-transparent text-transparent lg:w-44 lg:truncate lg:pl-3 lg:pr-7 lg:text-xs lg:text-hooma-text">
          <option value="" className="text-hooma-text">{all}</option>
          {catalogCategories.map(item => <option key={item.slug} value={item.slug} className="text-hooma-text">{ka ? item.nameKa : item.name}</option>)}
        </select>
        <ChevronDown size={14} className="pointer-events-none absolute right-2 hidden lg:block" />
      </div>
      <input name="q" type="search" defaultValue={query} maxLength={120}
        aria-label={ka ? "პროდუქტის ძიება" : "Search products"}
        placeholder={label ? (ka ? "ძიება · " : "Search · ") + label : ka ? "მოძებნე პროდუქტი" : "Search products"}
        className="h-11 min-w-0 flex-1 bg-transparent px-3 text-base placeholder:text-hooma-muted md:text-sm" />
      <button disabled={pending} type="submit" aria-label={ka ? "ძიება" : "Search"}
        className="grid size-11 shrink-0 place-items-center transition hover:bg-hooma-text hover:text-white">
        {pending ? <LoaderCircle size={19} className="motion-safe:animate-spin" /> : <Search size={19} />}
      </button>
    </form>
  );
}
