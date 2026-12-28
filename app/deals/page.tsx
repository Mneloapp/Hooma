import { BadgePercent, Clock3 } from "lucide-react";
import { RefreshButton } from "@/components/RetryPage";
import { Button } from "@/components/Button";
import { ProductGrid } from "@/components/ProductGrid";
import { getDailyDeals } from "@/lib/daily-deals";
import { applyProductCardDeal } from "@/lib/product-card";
import { getStorefrontProductCardsByIds } from "@/lib/storefront-catalog";
import { LocalizedText } from "@/components/LocalizedText";

export const metadata = { title: "დღის შეთავაზებები" };
export const dynamic = "force-dynamic";

export default async function DailyDealsPage() {
  const { deals, isPreview } = await getDailyDeals();
  const dealByProductId = new Map(deals.map((deal) => [deal.productId, deal]));
  const dealCards = await getStorefrontProductCardsByIds(deals.map((deal) => deal.productId));
  const dealProducts = dealCards.map((product) => applyProductCardDeal(product, dealByProductId.get(product.id)));

  const unavailable = isPreview || (deals.length > 0 && !dealProducts.length);
  return (
    <section className="mx-auto min-h-[55vh] max-w-[1480px] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hooma-text/15 pb-6">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-hooma-accent">
            <BadgePercent size={18} aria-hidden /> Hooma
          </p>
          <h1 className="mt-2 text-2xl font-semibold sm:text-4xl">
            <LocalizedText ka="დღის შეთავაზებები" en="Daily deals" />
          </h1>
        </div>
        {dealProducts.length > 0 && (
          <p className="flex items-center gap-2 text-sm text-hooma-muted">
            <Clock3 size={16} aria-hidden />
            <LocalizedText ka="დღეს, თბილისის დროით 23:59-მდე" en="Until 23:59 today, Tbilisi time" />
          </p>
        )}
      </div>
      {dealProducts.length ? (
        <>
          <p className="my-5 text-sm font-medium">
            <LocalizedText ka={dealProducts.length + " ნივთი"} en={dealProducts.length + (dealProducts.length === 1 ? " item" : " items")} />
          </p>
          <ProductGrid products={dealProducts} />
        </>
      ) : (
        <div className="mx-auto max-w-lg py-16 text-center">
          <p role="status" className="text-lg font-medium">
            {unavailable
              ? <LocalizedText ka="შეთავაზებები დროებით ვერ ჩაიტვირთა." en="We couldn’t load the deals right now." />
              : <LocalizedText ka="დღეს აქტიური შეთავაზება არ გვაქვს." en="There are no active deals today." />}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {unavailable && <RefreshButton />}
            <Button href="/shop"><LocalizedText ka="კატალოგის ნახვა" en="Browse the catalog" /></Button>
          </div>
        </div>
      )}
    </section>
  );
}
