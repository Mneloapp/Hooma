import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronRight, Filter, SlidersHorizontal, X } from "lucide-react";
import { catalogCategories, getCategory } from "@/data/catalog";
import { ProductGrid } from "@/components/ProductGrid";
import { getDailyDeals } from "@/lib/daily-deals";
import { applyProductCardDeal } from "@/lib/product-card";
import { getStorefrontCatalogPage } from "@/lib/storefront-catalog";
import { cn } from "@/lib/utils";
import { LocalizedText } from "@/components/LocalizedText";
import { RefreshButton } from "@/components/RetryPage";
import { ShopSortSelect } from "@/components/ShopSortSelect";
import { categoryMetadata, categoryPath, privatePageMetadata, publicPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

type ShopParams = { category?: string; subcategory?: string; q?: string; material?: string; sort?: string; page?: string };

type ShopQuery = Partial<Record<keyof ShopParams, string | string[]>>;

function catalogParams(raw: ShopQuery): ShopParams {
  const result: ShopParams = {};
  for (const key of ["category", "subcategory", "q", "material", "sort", "page"] as const) {
    const value = raw[key];
    const first = Array.isArray(value) ? value[0] : value;
    if (first?.trim()) result[key] = first.trim().slice(0, 120);
  }
  return result;
}

const PRODUCTS_PER_PAGE = 36;

export async function generateMetadata({ searchParams }: { searchParams: Promise<ShopQuery> }): Promise<Metadata> {
  const params = catalogParams(await searchParams);
  const hasFilters = Object.values(params).some(Boolean);
  if (!hasFilters) {
    return publicPageMetadata({
      title: "მაღაზია",
      description: "დაათვალიერე Hooma-ს შეკვეთით დამზადებული პრაქტიკული ნივთების სრული კატალოგი.",
      path: "/shop",
    });
  }

  const category = params.category ? getCategory(params.category) : undefined;
  const filteredMetadata = category
    ? categoryMetadata(category, false)
    : publicPageMetadata({
      title: "კატალოგის შედეგები",
      description: "Hooma-ს კატალოგის გაფილტრული შედეგები.",
      path: "/shop",
      index: false,
    });
  return { ...filteredMetadata, robots: privatePageMetadata.robots };
}

export default async function Shop({ searchParams }: { searchParams: Promise<ShopQuery> }) {
  const params = catalogParams(await searchParams);
  const { category, subcategory, q = "", material, sort = "newest" } = params;
  const selectedCategory = category ? getCategory(category) : undefined;
  const catalogBasePath = selectedCategory ? categoryPath(selectedCategory.slug) : "/shop";
  const requestedPage = Number.parseInt(params.page ?? "1", 10);
  const safeRequestedPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= Math.floor(2147483647 / PRODUCTS_PER_PAGE) ? requestedPage : 1;
  const [initialCatalogPage, dailyDeals] = await Promise.all([
    getStorefrontCatalogPage({ category, subcategory, query: q, material, sort, page: safeRequestedPage, pageSize: PRODUCTS_PER_PAGE }),
    getDailyDeals(),
  ]);
  if (initialCatalogPage.unavailable) {
    return <div className="mx-auto max-w-[1480px] px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-semibold sm:text-3xl">
        <LocalizedText ka={selectedCategory?.nameKa ?? "კატალოგი"} en={selectedCategory?.name ?? "Catalog"} />
      </h1>
      <p role="status" className="mt-3 text-hooma-muted">
        <LocalizedText ka="პროდუქტების სია დროებით მიუწვდომელია." en="Product listings are temporarily unavailable." />
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-6 text-sm font-medium">
        <RefreshButton />
        <Link className="text-hooma-accent underline underline-offset-4" href="/contact">
          <LocalizedText ka="დაგვიკავშირდი" en="Contact us" />
        </Link>
        <Link className="underline underline-offset-4" href="/"><LocalizedText ka="მთავარი" en="Home" /></Link>
      </div>
      <ul className="mt-9 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
        {(selectedCategory ? [selectedCategory] : catalogCategories).map(c => (
          <li key={c.slug}>
            <Image src={`/homepage/${c.slug}-category-hero.webp`} width={600} height={375}
              alt="" className="aspect-[8/5] w-full rounded-lg object-cover object-right" />
            <h2 className="mt-2 text-sm font-medium"><LocalizedText ka={c.nameKa} en={c.name} /></h2>
          </li>
        ))}
      </ul>
    </div>;
  }
  let catalogPage = initialCatalogPage;
  const dailyDealByProductId = new Map(dailyDeals.deals.map((deal) => [deal.productId, deal]));

  const buildHref = (changes: Partial<ShopParams>, clear: Array<keyof ShopParams> = []) => {
    const next = new URLSearchParams();
    const merged = { ...params, ...changes };
    clear.forEach((key) => delete merged[key]);
    const changesCatalogView = [...Object.keys(changes), ...clear].some((key) => key !== "page");
    if (changesCatalogView) delete merged.page;
    const nextCategory = merged.category ? getCategory(merged.category) : undefined;
    delete merged.category;
    Object.entries(merged).forEach(([key, value]) => { if (value) next.set(key, value); });
    const value = next.toString();
    const basePath = nextCategory ? categoryPath(nextCategory.slug) : "/shop";
    return value ? `${basePath}?${value}` : basePath;
  };

  const selectedSubcategory = subcategory ? selectedCategory?.subcategories.find((item) => item.slug === subcategory) : undefined;
  const totalPages = Math.max(1, Math.ceil(catalogPage.totalCount / PRODUCTS_PER_PAGE));
  const currentPage = Math.min(safeRequestedPage, totalPages);
  if (currentPage !== safeRequestedPage) {
    catalogPage = await getStorefrontCatalogPage({ category, subcategory, query: q, material, sort, page: currentPage, pageSize: PRODUCTS_PER_PAGE });
  }
  const pagedProductCards = catalogPage.products.map((product) => applyProductCardDeal(product, dailyDealByProductId.get(product.id)));
  const activeFilters = [
    q ? { remove: buildHref({}, ["q"]), ka: `ძიება: ${q}`, en: `Search: ${q}` } : null,
    selectedCategory ? { remove: buildHref({}, ["category","subcategory"]), ka: selectedCategory.nameKa, en: selectedCategory.name } : null,
    selectedSubcategory ? { remove: buildHref({}, ["subcategory"]), ka: selectedSubcategory.nameKa, en: selectedSubcategory.name } : null,
    material ? { remove: buildHref({}, ["material"]), ka: material, en: material } : null,
  ].filter((item): item is { ka: string; en: string; remove:string } => Boolean(item));

  const CategoryTree = ({ mobile = false }: { mobile?: boolean }) => (
    <nav className={cn("grid text-sm", mobile ? "max-h-[55vh] gap-1 overflow-y-auto pr-1" : "gap-1")}>
      <Link href={buildHref({}, ["category", "subcategory"])} className={cn("rounded-lg px-2 py-2 transition", !category ? "bg-hooma-panel font-semibold text-hooma-accent" : "text-hooma-muted hover:bg-hooma-panel/70 hover:text-hooma-text")}><LocalizedText ka="ყველა კატეგორია" en="All categories" /></Link>
      {catalogCategories.map((item) => {
        const CategoryIcon = item.icon;
        const selected = category === item.slug;
        return (
          <div key={item.slug} className="border-t border-hooma-text/10 pt-2 first:border-0">
            <Link href={buildHref({ category: item.slug }, ["subcategory"])} className={cn("flex items-center gap-2 rounded-lg px-2 py-2 font-semibold transition", selected ? "bg-hooma-panel text-hooma-accent" : "text-hooma-text hover:bg-hooma-panel/70")}>
              <CategoryIcon size={16} className="shrink-0" />
              <span className="min-w-0 flex-1"><LocalizedText ka={item.nameKa} en={item.name} /></span>
              <ChevronRight size={14} className={cn("shrink-0 transition-transform", selected && "rotate-90")} />
            </Link>
            {selected ? <div className="mb-2 ml-6 grid border-l border-hooma-text/10 pl-3">
              {item.subcategories.map((child) => (
                <Link key={child.slug} href={buildHref({ category: item.slug, subcategory: child.slug })} className={cn("rounded-md px-2 py-1.5 text-[13px] leading-5 transition", selected && subcategory === child.slug ? "bg-hooma-accent/10 font-semibold text-hooma-accent" : "text-hooma-muted hover:bg-hooma-panel/70 hover:text-hooma-text")}><LocalizedText ka={child.nameKa} en={child.name} /></Link>
              ))}
            </div> : null}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="mx-auto max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 overflow-x-auto text-xs text-hooma-muted hide-scrollbar">
        <Link href="/" className="hover:text-hooma-text"><LocalizedText ka="მთავარი" en="Home" /></Link><ChevronRight size={13} /><Link href="/shop" className="hover:text-hooma-text"><LocalizedText ka="კატალოგი" en="Catalog" /></Link>{selectedCategory ? <><ChevronRight size={13} /><span className="text-hooma-text"><LocalizedText ka={selectedCategory.nameKa} en={selectedCategory.name} /></span></> : null}
      </nav>

      <h1 className="text-2xl font-semibold [overflow-wrap:anywhere] sm:text-3xl"><LocalizedText ka={q ? `ძიების შედეგები: “${q}”` : selectedCategory?.nameKa ?? "ყველა პროდუქტი"} en={q ? `Search results: “${q}”` : selectedCategory?.name ?? "All products"} /></h1>

      <div className="mt-5 flex gap-2 overflow-x-auto pb-2 hide-scrollbar">
        <Link href={buildHref({}, ["category", "subcategory"])} className={cn("shrink-0 rounded-full border px-4 py-2 text-sm transition", !category ? "border-hooma-text bg-hooma-text text-white" : "border-hooma-text/10 bg-white text-hooma-muted hover:text-hooma-text")}><LocalizedText ka="ყველა" en="All" /></Link>
        {catalogCategories.map((item) => <Link key={item.slug} href={buildHref({ category: item.slug }, ["subcategory"])} className={cn("shrink-0 rounded-full border px-4 py-2 text-sm transition", category === item.slug ? "border-hooma-text bg-hooma-text text-white" : "border-hooma-text/10 bg-white text-hooma-muted hover:text-hooma-text")}><LocalizedText ka={item.nameKa} en={item.name} /></Link>)}
      </div>

      <div className="mt-5 grid grid-cols-1 items-start gap-7 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="hidden max-h-[calc(100vh-9rem)] overflow-y-auto rounded-lg border border-hooma-text/10 bg-white/65 p-5 lg:block lg:sticky lg:top-32">
          <div className="flex items-center gap-2 border-b border-hooma-text/10 pb-4"><Filter size={17} /><h2 className="font-semibold"><LocalizedText ka="ფილტრები" en="Filters" /></h2></div>

          <div className="py-5">
            <h3 className="text-sm font-semibold"><LocalizedText ka="კატეგორია" en="Category" /></h3>
            <div className="mt-3"><CategoryTree /></div>
          </div>

          <div className="border-t border-hooma-text/10 py-5"><h3 className="text-sm font-semibold"><LocalizedText ka="მასალა" en="Material" /></h3><div className="mt-3 grid gap-2 text-sm">{["PLA+", "PETG", "ASA", "TPU"].map((item) => <Link key={item} href={material === item ? buildHref({}, ["material"]) : buildHref({ material: item })} className="flex items-center gap-2 text-hooma-muted hover:text-hooma-text"><span className={cn("h-4 w-4 rounded border", material === item ? "border-hooma-accent bg-hooma-accent" : "border-hooma-text/20 bg-white")} />{item}</Link>)}</div></div>

          <div className="border-t border-hooma-text/10 pt-5"><h3 className="text-sm font-semibold"><LocalizedText ka="მომზადების ვადა" en="Preparation time" /></h3><p className="mt-3 flex items-start gap-2 text-sm leading-5 text-hooma-muted"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-hooma-accent" /><LocalizedText ka="3 სამუშაო დღე" en="3 business days" /></p></div>
        </aside>

        <div className="min-w-0">
          <div className="flex min-w-0 flex-col gap-3 border-b border-hooma-text/10 pb-4 md:flex-row md:items-center md:justify-between">
            <div><p className="text-sm"><strong>{catalogPage.totalCount}</strong> <LocalizedText ka="შედეგი" en={catalogPage.totalCount === 1 ? "result" : "results"} /></p>{activeFilters.length ? <div className="mt-2 flex flex-wrap gap-2">{activeFilters.map((item) => <Link key={item.remove} href={item.remove} className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-full bg-hooma-panel px-3 text-xs hover:bg-black/10">
              <span className="sr-only"><LocalizedText ka="მოხსნა: " en="Remove: " /></span>
              <span className="truncate"><LocalizedText ka={item.ka} en={item.en} /></span>
              <X size={14} className="shrink-0" aria-hidden />
            </Link>)}<Link href="/shop" className="flex items-center gap-1 text-xs text-hooma-accent"><X size={12} /><LocalizedText ka="გასუფთავება" en="Clear" /></Link></div> : null}</div>
            <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 lg:block">
              <details className="relative lg:hidden">
                <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl border border-hooma-text/10 bg-white px-3 py-2 text-sm"><SlidersHorizontal size={15} /><LocalizedText ka="ფილტრები" en="Filters" /></summary>
                <div className="absolute left-0 top-12 z-20 max-h-[60vh] w-[min(18rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-hooma-text/10 bg-white p-4 shadow-xl">
                  <p className="text-sm font-semibold"><LocalizedText ka="კატეგორია" en="Category" /></p>
                  <div className="mt-3"><CategoryTree mobile /></div>
                  <p className="mt-4 border-t border-hooma-text/10 pt-4 text-sm font-semibold"><LocalizedText ka="მასალა" en="Material" /></p>
                  <div className="mt-3 flex flex-wrap gap-2">{["PLA+", "PETG", "ASA", "TPU"].map((item) => <Link key={item} href={material === item ? buildHref({}, ["material"]) : buildHref({ material: item })} className={cn("rounded-full border px-3 py-1.5 text-xs", material === item ? "border-hooma-accent bg-hooma-accent text-white" : "border-hooma-text/10 text-hooma-muted")}>{item}</Link>)}</div>
                </div>
              </details>
              <form action={catalogBasePath} className="relative min-w-0">
                {q ? <input type="hidden" name="q" value={q} /> : null}{subcategory ? <input type="hidden" name="subcategory" value={subcategory} /> : null}{material ? <input type="hidden" name="material" value={material} /> : null}
                <ShopSortSelect defaultValue={sort} />
              </form>
            </div>
          </div>

          <div className="mt-6">
            {catalogPage.totalCount ? <ProductGrid products={pagedProductCards} /> : <div className="rounded-lg border border-dashed border-hooma-text/20 bg-white/45 px-6 py-20 text-center"><p className="text-2xl font-semibold"><LocalizedText ka="შესაბამისი პროდუქტი ვერ მოიძებნა." en="No matching products found." /></p><p className="mt-3 text-sm text-hooma-muted"><LocalizedText ka="შეცვალე ძიების სიტყვა ან გაასუფთავე არჩეული ფილტრები." en="Change your search or clear the selected filters." /></p><Link href="/shop" className="mt-6 inline-flex rounded-full bg-hooma-text px-5 py-2.5 text-sm font-medium text-white"><LocalizedText ka="ყველა პროდუქტი" en="All products" /></Link></div>}
          </div>

          {totalPages > 1 ? <nav aria-label="Catalog pages" className="mt-8 flex flex-wrap items-center justify-center gap-2 border-t border-hooma-text/10 pt-6">
            {currentPage > 1 ? <Link href={buildHref({ page: String(currentPage - 1) })} className="rounded-full border border-hooma-text/10 bg-white px-4 py-2 text-sm font-medium hover:border-hooma-accent/40"><LocalizedText ka="წინა" en="Previous" /></Link> : <span className="cursor-not-allowed rounded-full border border-hooma-text/10 px-4 py-2 text-sm text-hooma-muted/45"><LocalizedText ka="წინა" en="Previous" /></span>}
            <form action={catalogBasePath} className="flex items-center gap-1.5 text-sm">
              {Object.entries({q,subcategory,material,sort}).map(([name,value])=>
                value ? <input type="hidden" key={name} name={name} value={value}/> : null)}
              <label className="flex items-center gap-1.5">
                <span className="sr-only"><LocalizedText ka="გვერდი" en="Page" /></span>
                <input key={currentPage} required type="number" inputMode="numeric" name="page"
                  min={1} max={totalPages} defaultValue={currentPage}
                  className="h-10 w-16 rounded-md border border-black/15 bg-white px-1 text-center tabular-nums" />
                / {totalPages}
              </label>
              <button className="grid size-10 place-items-center rounded-full hover:bg-hooma-panel" type="submit">
                <span className="sr-only"><LocalizedText ka="გვერდზე გადასვლა" en="Go to page" /></span>
                <ArrowRight size={16} aria-hidden />
              </button>
            </form>
            {currentPage < totalPages ? <Link href={buildHref({ page: String(currentPage + 1) })} className="rounded-full border border-hooma-text/10 bg-white px-4 py-2 text-sm font-medium hover:border-hooma-accent/40"><LocalizedText ka="შემდეგი" en="Next" /></Link> : <span className="cursor-not-allowed rounded-full border border-hooma-text/10 px-4 py-2 text-sm text-hooma-muted/45"><LocalizedText ka="შემდეგი" en="Next" /></span>}
          </nav> : null}
        </div>
      </div>
    </div>
  );
}
